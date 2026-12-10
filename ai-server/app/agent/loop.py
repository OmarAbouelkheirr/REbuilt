"""Agent loop: model -> tool_request -> tool_result -> model, until the model answers.

The loop does not know about WebSockets. It gets two callables from the connection:
- send(msg): send one ServerMessage to the game.
- call_tool(name, args): ask the game to run a tool; returns {"ok": True, "result": ...}
  or {"ok": False, "error": "..."} (a timeout is returned as an error, not raised).
"""

import asyncio
import json
import logging
import re
import time
from collections.abc import Awaitable, Callable
from typing import Any

from app.agent.code_guard import CodeBlockFilter, CodeTooLong, player_code_lines
from app.agent.memory import render_memory
from app.agent.profile import render_profile
from app.agent.prompt import CODE_RETRY_NOTE, render_user_message, system_prompt
from app.agent.session import Session
from app.agent.tools import tool_definitions, tool_names
from app.llm.provider import Provider, TextChunk, ToolCall
from app.protocol import AssistantDelta, AssistantDone, AssistantReset, ErrorMessage, ServerMessage, UserMessage

log = logging.getLogger(__name__)

MAX_LESSON_CODE_LINES = 2
MAX_CODE_RETRIES = 2
# Seconds to wait before retrying a failed model call (rate limits, dropped streams).
DEFAULT_RETRY_DELAYS = (2.0, 6.0)

Send = Callable[[ServerMessage], Awaitable[None]]
CallTool = Callable[[str, dict[str, Any]], Awaitable[dict[str, Any]]]


class Agent:
    def __init__(
        self,
        provider: Provider,
        max_tool_calls: int = 6,
        retry_delays: tuple[float, ...] = DEFAULT_RETRY_DELAYS,
    ) -> None:
        self.provider = provider
        self.max_tool_calls = max_tool_calls
        self.retry_delays = retry_delays
        self.tools = tool_definitions()
        self.known_tools = tool_names()
        self.system = system_prompt()

    async def run_turn(self, session: Session, message: UserMessage, send: Send, call_tool: CallTool) -> None:
        start = len(session.history)
        user_turn = {"role": "user", "content": render_user_message(message)}
        session.history.append(user_turn)
        try:
            await self._respond(session, message, send, call_tool)
        except asyncio.CancelledError:
            _rollback(session, start, user_turn, "[reply cancelled by the player]")
            raise
        except Exception as exc:  # model or network failure: keep the game usable
            log.error("turn failed: %s", type(exc).__name__)
            _rollback(session, start, user_turn, "[reply failed]")
            await send(ErrorMessage(code="model_error", message="HUB could not answer. Try again."))
            return
        session.needs_summary = True
        session.trim()

    async def _respond(self, session: Session, message: UserMessage, send: Send, call_tool: CallTool) -> None:
        in_lesson = bool(message.context and message.context.in_code_lesson)
        tool_calls_used = 0
        violations = 0
        provider_errors = 0
        llm_calls = 0
        called_tools: list[str] = []
        started = time.monotonic()

        # Static system prompt first (for prompt caching), followed by dynamic profile and memory.
        system_parts = [self.system]
        if session.profile is not None:
            system_parts.append(render_profile(session.profile))
        memory_block = render_memory(session.memory)
        if memory_block:
            system_parts.append(memory_block)
        system_content = "\n\n".join(system_parts)

        # Each round is one model call. Bounded so a misbehaving model cannot loop forever.
        for _ in range(self.max_tool_calls + MAX_CODE_RETRIES + len(self.retry_delays) + 2):
            tools = self.tools if tool_calls_used < self.max_tool_calls else []
            messages = [{"role": "system", "content": system_content}, *session.history]
            if violations:
                messages.append({"role": "user", "content": CODE_RETRY_NOTE})

            emitted: list[str] = []

            async def emit(text: str) -> None:
                emitted.append(text)
                await send(AssistantDelta(text=text))

            guard = CodeBlockFilter(
                emit,
                max_lines=MAX_LESSON_CODE_LINES if in_lesson else None,
                replace=violations >= MAX_CODE_RETRIES,
                allowed_lines=session.player_code,
            )
            calls: list[ToolCall] = []
            llm_calls += 1
            stream = self.provider.stream(messages, tools)
            try:
                async for chunk in stream:
                    if isinstance(chunk, TextChunk):
                        await guard.feed(chunk.text)
                    else:
                        calls.append(chunk)
                await guard.close()
            except CodeTooLong:
                violations += 1
                await send(AssistantReset())
                continue
            except Exception as exc:
                if provider_errors >= len(self.retry_delays):
                    raise
                delay = max(self.retry_delays[provider_errors], _retry_after(exc))
                provider_errors += 1
                log.warning("model call failed (%s), retry %d in %.0fs", type(exc).__name__, provider_errors, delay)
                if emitted:  # the player saw part of a reply that will now be redone
                    await send(AssistantReset())
                await asyncio.sleep(delay)
                continue
            finally:
                await _close(stream)

            text = "".join(emitted)
            if calls and tools:
                session.history.append(_assistant_tool_turn(text, calls))
                for call in calls:
                    called_tools.append(call.name)
                    result = await self._run_tool(call, tool_calls_used, call_tool)
                    tool_calls_used += 1
                    if call.name == "get_player_code" and result.get("ok"):
                        source = (result.get("result") or {}).get("source")
                        if isinstance(source, str):
                            session.player_code |= player_code_lines(source)
                    session.history.append(
                        {"role": "tool", "tool_call_id": call.id, "content": json.dumps(result, ensure_ascii=False)}
                    )
                continue

            session.history.append({"role": "assistant", "content": text})
            summary = (
                f"turn done: session={session.id[:8]} llm_calls={llm_calls} "
                f"tools={called_tools or 'none'} retries={violations} elapsed={time.monotonic() - started:.2f}s"
            )
            log.info(summary)
            logging.getLogger("uvicorn.error").info(summary)
            await send(AssistantDone())
            return

        log.warning("turn hit the round limit")
        session.history.append({"role": "assistant", "content": "[no answer]"})
        await send(ErrorMessage(code="round_limit", message="HUB got stuck. Try asking again."))

    async def _run_tool(self, call: ToolCall, used: int, call_tool: CallTool) -> dict[str, Any]:
        if used >= self.max_tool_calls:
            return {"ok": False, "error": "tool_limit_reached"}
        if call.name not in self.known_tools:
            return {"ok": False, "error": f"unknown_tool: {call.name}"}
        if call.args is None:
            return {"ok": False, "error": "invalid_arguments"}
        return await call_tool(call.name, call.args)


def _assistant_tool_turn(text: str, calls: list[ToolCall]) -> dict[str, Any]:
    return {
        "role": "assistant",
        "content": text or None,
        "tool_calls": [
            {
                "id": c.id,
                "type": "function",
                "function": {"name": c.name, "arguments": json.dumps(c.args or {}, ensure_ascii=False)},
            }
            for c in calls
        ],
    }


def _rollback(session: Session, start: int, user_turn: dict[str, Any], note: str) -> None:
    """Drop a half-finished turn (it may hold tool calls without results) but keep the question."""
    del session.history[start:]
    session.history.append(user_turn)
    session.history.append({"role": "assistant", "content": note})


MAX_RETRY_AFTER_S = 60.0
RETRY_BUFFER_S = 0.5
DURATION_PART_RE = re.compile(r"(\d+(?:\.\d+)?)(ms|s|m|h)")
TRY_AGAIN_RE = re.compile(r"try again in\s+((?:\d+(?:\.\d+)?(?:ms|s|m|h))+)", re.IGNORECASE)


def _parse_duration(raw: str) -> float:
    """Parse numeric seconds ('12') or Go-style Groq durations ('1m14.32s', '500ms')."""
    raw = raw.strip()
    try:
        return float(raw)
    except ValueError:
        pass
    total = 0.0
    matched = False
    for amount, unit in DURATION_PART_RE.findall(raw):
        matched = True
        val = float(amount)
        if unit == "ms":
            total += val / 1000.0
        elif unit == "s":
            total += val
        elif unit == "m":
            total += val * 60.0
        elif unit == "h":
            total += val * 3600.0
    return total if matched else 0.0


def _retry_after(exc: Exception) -> float:
    """Seconds the provider asked us to wait (Groq headers or 'try again in ...' text), capped."""
    wait = 0.0
    headers = getattr(getattr(exc, "response", None), "headers", None)
    if headers:
        for key in ("retry-after", "x-ratelimit-reset-tokens", "x-ratelimit-reset-requests"):
            val = headers.get(key)
            if val:
                wait = max(wait, _parse_duration(str(val)))

    match = TRY_AGAIN_RE.search(str(exc))
    if match:
        wait = max(wait, _parse_duration(match.group(1)))

    if wait <= 0:
        return 0.0
    return min(wait + RETRY_BUFFER_S, MAX_RETRY_AFTER_S)


async def _close(stream: Any) -> None:
    aclose = getattr(stream, "aclose", None)
    if aclose is not None:
        await aclose()
