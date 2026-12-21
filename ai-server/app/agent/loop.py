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

from app.bundled import prompt_text
from app.agent.code_guard import CodeBlockFilter, CodeTooLong, player_code_lines
from app.agent.guard import ReplyGuard, needs_review
from app.agent.hint_ladder import HelpStep, classify, next_rung, objective_key, render_rung
from app.agent.memory import render_memory
from app.agent.profile import render_profile
from app.agent.prompt import PROMPTS_DIR, CODE_RETRY_NOTE, compact_user_turn, render_user_message, reply_language, system_prompt
from app.agent.router import MODE_CONFIGS, RouteDecision, SemanticRouter
from app.agent.session import Session
from app.agent.tools import tool_definitions, tool_names
from app.agent.ui_markers import MarkerFilter
from app.llm.provider import Provider, TextChunk, ToolCall
from app.llm.usage import Usage, start_turn
from app.protocol import AssistantDelta, AssistantDone, AssistantReset, ErrorMessage, ServerMessage, UserMessage

log = logging.getLogger(__name__)
_uvicorn_log = logging.getLogger("uvicorn.error")

# Visual-only tools: they change what the player sees, never what the model knows. When a draft
# has reply text and calls only these, they run as the reply is shown, with no second model call.
UI_ACTION_TOOLS = frozenset({"highlight_code_line", "focus_camera", "point_at_hud", "open_library_page"})

# Modes where the reply almost always needs the player's program. In a code lesson the server reads
# it before the first model call, saving the model a full round trip just to ask for it.
PREFETCH_CODE_MODES = frozenset({"debugger", "tutor"})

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
    ui_calls: list[ToolCall]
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
        ui_markers: bool = False,
    ) -> None:
        self.provider = provider
        self.fast_provider = fast_provider
        self.router = router
        self.max_tool_calls = max_tool_calls
        self.retry_delays = retry_delays
        self.guard = guard
        self.ui_markers = ui_markers
        self.tools = tool_definitions()
        self.known_tools = tool_names()
        self.system = system_prompt()
        if ui_markers:
            # Markers replace the visual tools: the model no longer sees them as tools, and the
            # instructions join the static system prompt so it stays one cacheable prefix.
            self.tools = [t for t in self.tools if t["function"]["name"] not in UI_ACTION_TOOLS]
            self.system = f"{self.system}\n\n{prompt_text(PROMPTS_DIR / 'ui_markers.md', 'ui_markers.md')}"

    async def run_turn(self, session: Session, message: UserMessage, send: Send, call_tool: CallTool) -> None:
        decision: RouteDecision | None = await self.router.route(message) if self.router is not None else None
        key = objective_key(message)
        step: HelpStep | None = None
        if key is not None:
            ask = classify(message, decision.mode if decision else None)
            step = HelpStep(
                ask=ask,
                rung=next_rung(session.help_rungs.get(key, 0), ask),
                request_count=session.help_requests.get(key, 0) + 1,
            )
        player_code = await self._prefetch_code(session, message, decision, call_tool)
        _compact_history(session)
        start = len(session.history)
        user_turn = {
            "role": "user",
            "content": render_user_message(
                message,
                rung=render_rung(step) if step else None,
                mode=decision.mode if decision is not None else None,
                player_code=player_code,
                session_locale=session.locale,
            ),
        }
        session.history.append(user_turn)
        delivered = False

        async def tracked_send(msg: ServerMessage) -> None:
            nonlocal delivered
            # The reply is already in history when AssistantDone goes out. Mark it first, so a
            # disconnect right after the player got it does not roll it back or skip the summary.
            if isinstance(msg, AssistantDone):
                delivered = True
            await send(msg)

        try:
            await self._respond(session, message, tracked_send, call_tool, decision=decision, step=step)
        except asyncio.CancelledError:
            if delivered:
                session.needs_summary = True
                session.trim()
            else:
                _rollback(session, start, user_turn, "[reply cancelled by the player]")
            raise
        except Exception as exc:  # model or network failure: keep the game usable
            log.error("turn failed: %s", type(exc).__name__)
            _rollback(session, start, user_turn, "[reply failed]")
            await send(ErrorMessage(code="model_error", message="HUB could not answer. Try again."))
            return
        if key is not None and step is not None:
            session.help_requests[key] = step.request_count
            if step.rung is not None:
                session.help_rungs[key] = max(session.help_rungs.get(key, 0), step.rung)
        session.needs_summary = True
        session.trim()

    async def _respond(
        self,
        session: Session,
        message: UserMessage,
        send: Send,
        call_tool: CallTool,
        decision: RouteDecision | None = None,
        step: HelpStep | None = None,
    ) -> None:
        in_lesson = bool(message.context and message.context.in_code_lesson)
        started = time.monotonic()
        usage = start_turn()
        max_rounds = self.max_tool_calls + MAX_CODE_RETRIES + MAX_GUARD_RETRIES + len(self.retry_delays) + 2

        help_rung = step.rung if step is not None else None
        if decision is not None:
            mode_cfg = MODE_CONFIGS[decision.mode]
            active_provider = self.fast_provider if (mode_cfg.use_fast_model and self.fast_provider is not None) else self.provider
            active_tool_names = self.known_tools & mode_cfg.tool_names
            active_tools = [t for t in self.tools if t["function"]["name"] in active_tool_names]
        else:
            active_provider = self.provider
            active_tool_names = self.known_tools
            active_tools = self.tools

        # Review only the turns where the guard's rules apply; the rest stream straight through.
        guard = self.guard if self.guard is not None and needs_review(message.context, session.profile, help_rung) else None
        # Buffer reviewed turns so a rejected draft never flashes on screen before being replaced
        # with an approved rewrite or fallback reply.
        buffer_for_guard = guard is not None

        # Everything in the system prompt is stable for the whole session (static prompt, persona,
        # profile, memory), so it and the compacted history form a cacheable prefix. The routed
        # mode changes per turn, so it goes in the user turn (see render_user_message).
        system_parts = [self.system]
        system_parts.append(
            "As HUB, sound like a warm, curious robot teammate. For a setback, acknowledge the "
            "effort briefly and stay calm. For a concept, explain patiently. Celebrate only success "
            "confirmed by game evidence. Use occasional gentle humor, never teasing. Never invent "
            "past events or emotions. Keep the existing hint limits and language rules. "
            "Do not print mood labels or stage directions."
        )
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
            markers = MarkerFilter(code_filter.feed) if self.ui_markers else None
            stream = active_provider.stream(messages, tools)
            try:
                async for chunk in stream:
                    if isinstance(chunk, TextChunk):
                        await (markers.feed if markers is not None else code_filter.feed)(chunk.text)
                    else:
                        calls.append(chunk)
                if markers is not None:
                    await markers.close()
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
            ui_calls: list[ToolCall] = list(markers.calls) if markers is not None else []
            if calls and tools and text.strip() and all(c.name in UI_ACTION_TOOLS for c in calls):
                ui_calls, calls = ui_calls + calls, []
            if calls and tools:
                return {
                    "rounds": rounds,
                    "llm_calls": llm_calls,
                    "draft_text": text,
                    "pending_calls": calls,
                    "ui_calls": [],
                    "outcome": "tools",
                }

            if guard is not None and text.strip():
                return {
                    "rounds": rounds,
                    "llm_calls": llm_calls,
                    "draft_text": text,
                    "pending_calls": [],
                    "ui_calls": ui_calls,
                    "outcome": "guard",
                }

            ui_update = await run_ui_actions(ui_calls, state)
            session.history.append({"role": "assistant", "content": text})
            await send(AssistantDone(help_rung=help_rung))
            return {
                "rounds": rounds,
                "llm_calls": llm_calls,
                "draft_text": text,
                "pending_calls": [],
                "ui_calls": [],
                **ui_update,
                "outcome": "done",
            }

        async def run_ui_actions(calls: list[ToolCall], state: TurnState) -> dict[str, Any]:
            """Run visual tools for an approved reply. Their results are not needed by the model, so a
            failure (e.g. a locked library page) is logged and the reply stands."""
            used = state["tool_calls_used"]
            called = list(state["called_tools"])
            for call in calls:
                if _points_at_locked_hud(call, message):
                    log.info("ui action dropped: %s is not on screen yet", (call.args or {}).get("element"))
                    continue
                result = await self._run_tool(call, used, call_tool, allowed_tools=active_tool_names)
                used += 1
                called.append(call.name)
                if not result.get("ok"):
                    log.info("ui action %s failed: %s", call.name, result.get("error"))
            return {"tool_calls_used": used, "called_tools": called}

        async def tools_node(state: TurnState) -> dict[str, Any]:
            calls = state["pending_calls"]
            tool_calls_used = state["tool_calls_used"]
            called_tools = list(state["called_tools"])
            session.history.append(_assistant_tool_turn(state["draft_text"], calls))
            for call in calls:
                called_tools.append(call.name)
                if _points_at_locked_hud(call, message):
                    result: dict[str, Any] = {"ok": False, "error": "hud_element_locked"}
                else:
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
            assert guard is not None
            verdict = await guard.review(
                draft=state["draft_text"],
                player_message=message.text,
                context=message.context,
                profile=session.profile,
                help_rung=help_rung,
            )
            guard_calls = state["guard_calls"] + 1
            if verdict.ok:
                if buffer_for_guard and state["draft_text"]:
                    await send(AssistantDelta(text=state["draft_text"]))
                ui_update = await run_ui_actions(state["ui_calls"], state)
                session.history.append({"role": "assistant", "content": state["draft_text"]})
                await send(AssistantDone(help_rung=help_rung))
                return {
                    **ui_update,
                    "ui_calls": [],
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

            fallback = _guard_fallback_reply(message.text, session.locale)
            log.warning("guard retries exhausted (session=%s); sending safe fallback", session.id[:8])
            _uvicorn_log.warning("guard retries exhausted (session=%s); sending safe fallback", session.id[:8])
            session.history.append({"role": "assistant", "content": fallback})
            await send(AssistantDelta(text=fallback))
            await send(AssistantDone(help_rung=help_rung))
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
            "ui_calls": [],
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
                f"{_usage_info(usage)}"
            )
            log.info(summary)
            _uvicorn_log.info(summary)

    async def _prefetch_code(
        self,
        session: Session,
        message: UserMessage,
        decision: RouteDecision | None,
        call_tool: CallTool,
    ) -> str | None:
        """Read the open program up front for code-lesson turns that will need it. Any failure just
        means no prefetch: the model can still call get_player_code itself."""
        if not (message.context and message.context.in_code_lesson):
            return None
        if decision is not None and decision.mode not in PREFETCH_CODE_MODES:
            return None
        if "get_player_code" not in self.known_tools:
            return None
        try:
            result = await call_tool("get_player_code", {})
        except Exception as exc:  # the game must never lose a turn over a prefetch
            log.info("code prefetch failed (%s)", type(exc).__name__)
            return None
        payload = result.get("result") if result.get("ok") else None
        source = payload.get("source") if isinstance(payload, dict) else None
        if not isinstance(source, str):
            return None
        session.player_code |= player_code_lines(source)
        return json.dumps(payload, ensure_ascii=False)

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


def _points_at_locked_hud(call: ToolCall, message: UserMessage) -> bool:
    """A pulse on a button the player cannot see yet would point at nothing."""
    available = message.context.available if message.context else None
    if call.name != "point_at_hud" or available is None or not available.hud:
        return False
    return (call.args or {}).get("element") not in available.hud


def _usage_info(usage: Usage) -> str:
    return f" tokens[{usage.describe()}]" if usage.calls else ""


def _compact_history(session: Session) -> None:
    """Past user turns lose their context snapshot and per-turn instructions; only the current
    turn needs them. Entries are replaced, not mutated, so earlier request snapshots stay intact."""
    for i, entry in enumerate(session.history):
        if entry.get("role") != "user" or not isinstance(entry.get("content"), str):
            continue
        compact = compact_user_turn(entry["content"])
        if compact != entry["content"]:
            session.history[i] = {**entry, "content": compact}


def _guard_fallback_reply(player_text: str, session_locale: str = "en") -> str:
    return GUARD_FALLBACK_AR if reply_language(player_text, session_locale) != "English" else GUARD_FALLBACK_EN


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
