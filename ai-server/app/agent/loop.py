"""Agent loop orchestrated with LangGraph: agent -> tools -> guard -> END.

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
from typing import Any, Literal, TypedDict

try:
    from langgraph.graph import END, START, StateGraph
except ImportError:  # Cloudflare Python Workers cannot install langgraph's native deps.
    END = "__end__"
    START = "__start__"
    StateGraph = None

from app.agent.code_guard import CodeBlockFilter, CodeTooLong, player_code_lines
from app.agent.guard import ReplyGuard
from app.agent.memory import render_memory
from app.agent.profile import render_profile
from app.agent.prompt import CODE_RETRY_NOTE, mode_prompt, render_user_message, reply_language, system_prompt
from app.agent.router import MODE_CONFIGS, RouteDecision, SemanticRouter
from app.agent.session import Session
from app.agent.tools import tool_definitions, tool_names
from app.llm.provider import Provider, TextChunk, ToolCall
from app.protocol import AssistantDelta, AssistantDone, AssistantReset, ErrorMessage, ServerMessage, UserMessage

log = logging.getLogger(__name__)
_uvicorn_log = logging.getLogger("uvicorn.error")

MAX_LESSON_CODE_LINES = 2
MAX_CODE_RETRIES = 2
MAX_GUARD_RETRIES = 1
GUARD_FALLBACK_EN = (
    "Let's take it one step at a time without spoiling the solution—check the last line you edited "
    "or ask me about the specific step that feels stuck."
)
GUARD_FALLBACK_AR = (
    "خلّينا ناخدها خطوة بخطوة من غير ما أحرقلك الحل: جرّب تبص على آخر سطر عدّلته "
    "أو اسألني عن الجزء المحدد اللي واقف معاك."
)
# Seconds to wait before retrying a failed model call (rate limits, dropped streams).
DEFAULT_RETRY_DELAYS = (2.0, 6.0)

Send = Callable[[ServerMessage], Awaitable[None]]
CallTool = Callable[[str, dict[str, Any]], Awaitable[dict[str, Any]]]


class TurnState(TypedDict):
    draft_text: str
    pending_calls: list[ToolCall]
    tool_calls_used: int
    violations: int
    guard_retries: int
    guard_feedback: str
    provider_errors: int
    llm_calls: int
    guard_calls: int
    called_tools: list[str]
    rounds: int
    outcome: Literal["continue", "tools", "guard", "retry_agent", "done", "round_limit"]


class Agent:
    def __init__(
        self,
        provider: Provider,
        max_tool_calls: int = 6,
        retry_delays: tuple[float, ...] = DEFAULT_RETRY_DELAYS,
        guard: ReplyGuard | None = None,
        router: SemanticRouter | None = None,
        fast_provider: Provider | None = None,
    ) -> None:
        self.provider = provider
        self.fast_provider = fast_provider
        self.router = router
        self.max_tool_calls = max_tool_calls
        self.retry_delays = retry_delays
        self.guard = guard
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
        started = time.monotonic()
        max_rounds = self.max_tool_calls + MAX_CODE_RETRIES + MAX_GUARD_RETRIES + len(self.retry_delays) + 2

        decision: RouteDecision | None = await self.router.route(message) if self.router is not None else None
        if decision is not None:
            mode_cfg = MODE_CONFIGS[decision.mode]
            active_provider = self.fast_provider if (mode_cfg.use_fast_model and self.fast_provider is not None) else self.provider
            active_tool_names = self.known_tools & mode_cfg.tool_names
            active_tools = [t for t in self.tools if t["function"]["name"] in active_tool_names]
        else:
            active_provider = self.provider
            active_tool_names = self.known_tools
            active_tools = self.tools

        # Buffer sensitive turns (code lessons or debugger mode) until ReplyGuard approves so a leaked solution
        # never flashes on screen before being reset. Non-sensitive guide/tutor turns keep instant streaming.
        buffer_for_guard = self.guard is not None and (
            in_lesson or (decision is not None and decision.mode == "debugger")
        )

        # Static system prompt first (for prompt caching), followed by mode addendum, profile, and memory.
        system_parts = [self.system]
        if decision is not None:
            system_parts.append(mode_prompt(decision.mode))
        if session.profile is not None:
            system_parts.append(render_profile(session.profile))
        memory_block = render_memory(session.memory)
        if memory_block:
            system_parts.append(memory_block)
        system_content = "\n\n".join(system_parts)

        async def agent_node(state: TurnState) -> dict[str, Any]:
            rounds = state["rounds"] + 1
            if rounds > max_rounds:
                log.warning("turn hit the round limit")
                await send(ErrorMessage(code="round_limit", message="HUB got stuck. Try asking again."))
                return {"rounds": rounds, "outcome": "round_limit"}

            tool_calls_used = state["tool_calls_used"]
            violations = state["violations"]
            guard_feedback = state["guard_feedback"]
            provider_errors = state["provider_errors"]
            llm_calls = state["llm_calls"] + 1

            tools = active_tools if tool_calls_used < self.max_tool_calls else []
            messages = [{"role": "system", "content": system_content}, *session.history]
            if violations:
                messages.append({"role": "user", "content": CODE_RETRY_NOTE})
            if guard_feedback:
                messages.append(
                    {
                        "role": "user",
                        "content": (
                            f"[Server note] Your previous draft was rejected by the reviewer: {guard_feedback} "
                            "Rewrite the reply fixing this issue while staying concise and in the requested language."
                        ),
                    }
                )

            emitted: list[str] = []

            async def emit(text: str) -> None:
                emitted.append(text)
                if not buffer_for_guard:
                    await send(AssistantDelta(text=text))

            code_filter = CodeBlockFilter(
                emit,
                max_lines=MAX_LESSON_CODE_LINES if in_lesson else None,
                replace=violations >= MAX_CODE_RETRIES,
                allowed_lines=session.player_code,
            )
            calls: list[ToolCall] = []
            stream = active_provider.stream(messages, tools)
            try:
                async for chunk in stream:
                    if isinstance(chunk, TextChunk):
                        await code_filter.feed(chunk.text)
                    else:
                        calls.append(chunk)
                await code_filter.close()
            except CodeTooLong:
                if not buffer_for_guard:
                    await send(AssistantReset())
                return {
                    "rounds": rounds,
                    "llm_calls": llm_calls,
                    "violations": violations + 1,
                    "draft_text": "",
                    "pending_calls": [],
                    "outcome": "retry_agent",
                }
            except Exception as exc:
                if provider_errors >= len(self.retry_delays):
                    raise
                delay = max(self.retry_delays[provider_errors], _retry_after(exc))
                log.warning("model call failed (%s), retry %d in %.0fs", type(exc).__name__, provider_errors + 1, delay)
                if emitted and not buffer_for_guard:  # the player saw part of a reply that will now be redone
                    await send(AssistantReset())
                await asyncio.sleep(delay)
                return {
                    "rounds": rounds,
                    "llm_calls": llm_calls,
                    "provider_errors": provider_errors + 1,
                    "draft_text": "",
                    "pending_calls": [],
                    "outcome": "retry_agent",
                }
            finally:
                await _close(stream)

            text = "".join(emitted)
            if calls and tools:
                return {
                    "rounds": rounds,
                    "llm_calls": llm_calls,
                    "draft_text": text,
                    "pending_calls": calls,
                    "outcome": "tools",
                }

            if self.guard is not None and text.strip():
                return {
                    "rounds": rounds,
                    "llm_calls": llm_calls,
                    "draft_text": text,
                    "pending_calls": [],
                    "outcome": "guard",
                }

            session.history.append({"role": "assistant", "content": text})
            await send(AssistantDone())
            return {
                "rounds": rounds,
                "llm_calls": llm_calls,
                "draft_text": text,
                "pending_calls": [],
                "outcome": "done",
            }

        async def tools_node(state: TurnState) -> dict[str, Any]:
            calls = state["pending_calls"]
            tool_calls_used = state["tool_calls_used"]
            called_tools = list(state["called_tools"])
            session.history.append(_assistant_tool_turn(state["draft_text"], calls))
            for call in calls:
                called_tools.append(call.name)
                result = await self._run_tool(call, tool_calls_used, call_tool, allowed_tools=active_tool_names)
                tool_calls_used += 1
                if call.name == "get_player_code" and result.get("ok"):
                    source = (result.get("result") or {}).get("source")
                    if isinstance(source, str):
                        session.player_code |= player_code_lines(source)
                session.history.append(
                    {"role": "tool", "tool_call_id": call.id, "content": json.dumps(result, ensure_ascii=False)}
                )
            return {
                "tool_calls_used": tool_calls_used,
                "called_tools": called_tools,
                "pending_calls": [],
                "draft_text": "",
                "outcome": "continue",
            }

        async def guard_node(state: TurnState) -> dict[str, Any]:
            assert self.guard is not None
            verdict = await self.guard.review(
                draft=state["draft_text"],
                player_message=message.text,
                context=message.context,
                profile=session.profile,
            )
            guard_calls = state["guard_calls"] + 1
            if verdict.ok:
                if buffer_for_guard and state["draft_text"]:
                    await send(AssistantDelta(text=state["draft_text"]))
                session.history.append({"role": "assistant", "content": state["draft_text"]})
                await send(AssistantDone())
                return {
                    "guard_calls": guard_calls,
                    "guard_feedback": "",
                    "outcome": "done",
                }

            log.info("guard rejected draft (session=%s): %s", session.id[:8], verdict.reason)
            _uvicorn_log.info("guard rejected draft (session=%s): %s", session.id[:8], verdict.reason)
            if not buffer_for_guard:
                await send(AssistantReset())
            if state["guard_retries"] < MAX_GUARD_RETRIES:
                return {
                    "guard_calls": guard_calls,
                    "guard_retries": state["guard_retries"] + 1,
                    "guard_feedback": verdict.reason,
                    "draft_text": "",
                    "outcome": "retry_agent",
                }

            fallback = _guard_fallback_reply(message.text)
            log.warning("guard retries exhausted (session=%s); sending safe fallback", session.id[:8])
            _uvicorn_log.warning("guard retries exhausted (session=%s); sending safe fallback", session.id[:8])
            session.history.append({"role": "assistant", "content": fallback})
            await send(AssistantDelta(text=fallback))
            await send(AssistantDone())
            return {
                "guard_calls": guard_calls,
                "guard_feedback": "",
                "draft_text": fallback,
                "outcome": "done",
            }

        def route_after_agent(state: TurnState) -> str:
            outcome = state["outcome"]
            if outcome == "tools":
                return "tools"
            if outcome == "guard":
                return "guard"
            if outcome == "retry_agent":
                return "agent"
            return END

        def route_after_guard(state: TurnState) -> str:
            return "agent" if state["outcome"] == "retry_agent" else END

        initial: TurnState = {
            "draft_text": "",
            "pending_calls": [],
            "tool_calls_used": 0,
            "violations": 0,
            "guard_retries": 0,
            "guard_feedback": "",
            "provider_errors": 0,
            "llm_calls": 0,
            "guard_calls": 0,
            "called_tools": [],
            "rounds": 0,
            "outcome": "continue",
        }
        if StateGraph is None:
            state: dict[str, Any] = dict(initial)
            node = "agent"
            for _ in range(max_rounds * 3 + 10):
                if node == "agent":
                    state.update(await agent_node(state))  # type: ignore[arg-type]
                    nxt = route_after_agent(state)  # type: ignore[arg-type]
                elif node == "tools":
                    state.update(await tools_node(state))  # type: ignore[arg-type]
                    nxt = "agent"
                else:
                    state.update(await guard_node(state))  # type: ignore[arg-type]
                    nxt = route_after_guard(state)  # type: ignore[arg-type]
                if nxt == END:
                    break
                node = nxt
            final = state
        else:
            graph = StateGraph(TurnState)
            graph.add_node("agent", agent_node)
            graph.add_node("tools", tools_node)
            graph.add_node("guard", guard_node)
            graph.add_edge(START, "agent")
            graph.add_conditional_edges(
                "agent",
                route_after_agent,
                {"tools": "tools", "guard": "guard", "agent": "agent", END: END},
            )
            graph.add_edge("tools", "agent")
            graph.add_conditional_edges("guard", route_after_guard, {"agent": "agent", END: END})
            compiled = graph.compile()
            final = await compiled.ainvoke(initial, config={"recursion_limit": max_rounds * 3 + 10})
        if final["outcome"] == "done":
            route_info = f" route={decision.mode}({decision.source}:{decision.confidence:.2f})" if decision is not None else ""
            summary = (
                f"turn done: session={session.id[:8]}{route_info} llm_calls={final['llm_calls']} "
                f"guard_calls={final['guard_calls']} tools={final['called_tools'] or 'none'} "
                f"retries={final['violations'] + final['guard_retries']} elapsed={time.monotonic() - started:.2f}s"
            )
            log.info(summary)
            _uvicorn_log.info(summary)

    async def _run_tool(
        self,
        call: ToolCall,
        used: int,
        call_tool: CallTool,
        allowed_tools: set[str] | None = None,
    ) -> dict[str, Any]:
        if used >= self.max_tool_calls:
            return {"ok": False, "error": "tool_limit_reached"}
        valid_tools = allowed_tools if allowed_tools is not None else self.known_tools
        if call.name not in valid_tools:
            return {"ok": False, "error": f"unknown_tool: {call.name}"}
        if call.args is None:
            return {"ok": False, "error": "invalid_arguments"}
        return await call_tool(call.name, call.args)


def _guard_fallback_reply(player_text: str) -> str:
    return GUARD_FALLBACK_AR if reply_language(player_text) != "English" else GUARD_FALLBACK_EN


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


def _parse_go_duration(raw: str) -> float:
    units = {"ms": 0.001, "s": 1.0, "m": 60.0, "h": 3600.0}
    return sum(float(v) * units[u] for v, u in DURATION_PART_RE.findall(raw))


def _retry_after(exc: Exception) -> float:
    """Honour the provider's Retry-After or Groq reset header/message, capped so the player is not stuck."""
    response = getattr(exc, "response", None)
    headers = getattr(response, "headers", None) or {}
    lower = {str(k).lower(): str(v) for k, v in headers.items()}
    header = lower.get("retry-after")
    if header is not None:
        try:
            return min(max(float(header), 0.0) + RETRY_BUFFER_S, MAX_RETRY_AFTER_S)
        except ValueError:
            pass
    for key in ("x-ratelimit-reset-tokens", "x-ratelimit-reset-requests"):
        val = lower.get(key)
        if val:
            secs = _parse_go_duration(val)
            if secs > 0:
                return min(secs + RETRY_BUFFER_S, MAX_RETRY_AFTER_S)
    match = TRY_AGAIN_RE.search(str(exc))
    if match:
        total = _parse_go_duration(match.group(1))
        return min(total + RETRY_BUFFER_S, MAX_RETRY_AFTER_S)
    return 0.0


async def _close(stream: Any) -> None:
    aclose = getattr(stream, "aclose", None)
    if aclose is not None:
        await aclose()
