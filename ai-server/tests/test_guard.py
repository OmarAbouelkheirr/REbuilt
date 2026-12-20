"""Unit tests for AI-5 ReplyGuard and LangGraph guard retry routing."""

from collections.abc import AsyncIterator
from typing import Any

import pytest

from app.agent.guard import GuardVerdict, ReplyGuard, parse_guard_verdict
from app.agent.loop import GUARD_FALLBACK_AR, GUARD_FALLBACK_EN, Agent
from app.agent.session import Session
from app.llm.provider import Chunk, TextChunk
from app.protocol import AssistantDelta, AssistantDone, AssistantReset, LearnerProfile, TurnContext, UserMessage


class ScriptedProvider:
    def __init__(self, responses: list[str | Exception]) -> None:
        self._responses = list(responses)
        self.calls: list[dict[str, Any]] = []

    async def stream(self, messages: list[dict[str, Any]], tools: list[dict[str, Any]]) -> AsyncIterator[Chunk]:
        self.calls.append({"messages": messages, "tools": tools})
        item = self._responses.pop(0)
        if isinstance(item, Exception):
            raise item
        yield TextChunk(item)


def test_parse_guard_verdict_handles_json_fences_and_fail_open():
    assert parse_guard_verdict('{"ok": true}') == GuardVerdict(ok=True)
    assert parse_guard_verdict('```json\n{"ok": false, "reason": "Leaked full solution"}\n```') == GuardVerdict(
        ok=False, reason="Leaked full solution"
    )
    # Malformed output fails open so gameplay is never blocked
    assert parse_guard_verdict("not json at all") == GuardVerdict(ok=True)


@pytest.mark.asyncio
async def test_guard_approves_valid_reply_without_reset():
    agent_provider = ScriptedProvider(["Check line 3: what does the loop count?"])
    guard_provider = ScriptedProvider(['{"ok": true}'])
    agent = Agent(agent_provider, guard=ReplyGuard(guard_provider))
    session = Session(id="s-ok", profile=LearnerProfile(name="Omar", age_band="under_10", experience="first_time"))
    sent = []

    async def send(msg):
        sent.append(msg)

    async def call_tool(name, args):
        return {"ok": False, "error": "unused"}

    await agent.run_turn(
        session,
        UserMessage(type="user_message", text="Help?", context=TurnContext(in_code_lesson=True)),
        send,
        call_tool,
    )

    assert not any(isinstance(m, AssistantReset) for m in sent)
    assert isinstance(sent[-1], AssistantDone)
    assert "".join(m.text for m in sent if isinstance(m, AssistantDelta)) == "Check line 3: what does the loop count?"
    assert len(guard_provider.calls) == 1


@pytest.mark.asyncio
async def test_guard_buffers_leaked_draft_in_lesson_and_rechecks_retry():
    leaked = "Write `set trips to 0`, then `set trips to trips + 1`, then `say trips`."
    safe = "Try keeping a counter variable before the loop and updating it after each trip!"
    agent_provider = ScriptedProvider([leaked, safe])
    guard_provider = ScriptedProvider([
        '{"ok": false, "reason": "Draft leaked the full solution via inline code."}',
        '{"ok": true}',
    ])
    agent = Agent(agent_provider, guard=ReplyGuard(guard_provider))
    session = Session(id="s-retry", profile=LearnerProfile(name="Omar", age_band="10_13", experience="first_time"))
    sent = []

    async def send(msg):
        sent.append(msg)

    async def call_tool(name, args):
        return {"ok": False, "error": "unused"}

    await agent.run_turn(
        session,
        UserMessage(type="user_message", text="How do I count trips?", context=TurnContext(in_code_lesson=True)),
        send,
        call_tool,
    )

    # Buffered in code lesson: leaked draft is never emitted to the player, no reset needed, retry is also reviewed.
    emitted_text = "".join(m.text for m in sent if isinstance(m, AssistantDelta))
    assert leaked not in emitted_text
    assert emitted_text == safe
    assert not any(isinstance(m, AssistantReset) for m in sent)
    assert isinstance(sent[-1], AssistantDone)
    assert len(agent_provider.calls) == 2
    assert len(guard_provider.calls) == 2
    assert "Draft leaked the full solution" in agent_provider.calls[1]["messages"][-1]["content"]
    assert session.history[-1]["content"] == safe


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("question", "expected_fallback"),
    [
        ("How do I count trips?", GUARD_FALLBACK_EN),
        ("إزاي أعد الرحلات؟", GUARD_FALLBACK_AR),
    ],
)
async def test_guard_exhausted_retries_sends_safe_fallback_in_player_language(question: str, expected_fallback: str):
    leaked_1 = "Write `set trips to 0` and `set trips to trips + 1`."
    leaked_2 = "Just put `set trips to trips + 1` inside the repeat loop."
    agent_provider = ScriptedProvider([leaked_1, leaked_2])
    guard_provider = ScriptedProvider([
        '{"ok": false, "reason": "Leaked solution."}',
        '{"ok": false, "reason": "Still leaked solution."}',
    ])
    agent = Agent(agent_provider, guard=ReplyGuard(guard_provider))
    session = Session(id="s-fallback")
    sent = []

    async def send(msg):
        sent.append(msg)

    async def call_tool(name, args):
        return {"ok": False, "error": "unused"}

    await agent.run_turn(
        session,
        UserMessage(type="user_message", text=question, context=TurnContext(in_code_lesson=True)),
        send,
        call_tool,
    )

    emitted_text = "".join(m.text for m in sent if isinstance(m, AssistantDelta))
    assert leaked_1 not in emitted_text
    assert leaked_2 not in emitted_text
    assert emitted_text == expected_fallback
    assert not any(isinstance(m, AssistantReset) for m in sent)
    assert isinstance(sent[-1], AssistantDone)
    assert len(guard_provider.calls) == 2
    assert session.history[-1]["content"] == expected_fallback


@pytest.mark.asyncio
async def test_guard_buffers_reviewed_young_player_turn_without_flashing_rejected_draft():
    agent_provider = ScriptedProvider([
        "Go click the Secret Teleport button.",
        "Open the Build menu to place a Solar Array.",
    ])
    guard_provider = ScriptedProvider([
        '{"ok": false, "reason": "Hallucinated UI control."}',
        '{"ok": true}',
    ])
    agent = Agent(agent_provider, guard=ReplyGuard(guard_provider))
    # Outside a code lesson the guard still reviews turns for players under 10.
    session = Session(id="s-non-lesson", profile=LearnerProfile(name="Mo", age_band="under_10", experience="first_time"))
    sent = []

    async def send(msg):
        sent.append(msg)

    async def call_tool(name, args):
        return {"ok": False, "error": "unused"}

    await agent.run_turn(
        session,
        UserMessage(type="user_message", text="What do I build next?", context=TurnContext(in_code_lesson=False)),
        send,
        call_tool,
    )

    emitted_text = "".join(m.text for m in sent if isinstance(m, AssistantDelta))
    assert "Secret Teleport" not in emitted_text
    assert emitted_text == "Open the Build menu to place a Solar Array."
    assert not any(isinstance(m, AssistantReset) for m in sent)
    assert isinstance(sent[-1], AssistantDone)
    assert len(guard_provider.calls) == 2
    assert session.history[-1]["content"] == "Open the Build menu to place a Solar Array."


@pytest.mark.asyncio
async def test_guard_fails_open_on_provider_error():
    agent_provider = ScriptedProvider(["Try right-clicking the scrap pile."])
    guard_provider = ScriptedProvider([RuntimeError("network blip")])
    agent = Agent(agent_provider, guard=ReplyGuard(guard_provider))
    session = Session(id="s-err")
    sent = []

    async def send(msg):
        sent.append(msg)

    async def call_tool(name, args):
        return {"ok": False, "error": "unused"}

    await agent.run_turn(session, UserMessage(type="user_message", text="What now?"), send, call_tool)
    assert not any(isinstance(m, AssistantReset) for m in sent)
    assert isinstance(sent[-1], AssistantDone)


@pytest.mark.asyncio
async def test_guard_is_skipped_and_reply_streams_when_no_rule_applies():
    agent_provider = ScriptedProvider(["Click the scrap pile, then the Hub."])
    guard_provider = ScriptedProvider([])
    agent = Agent(agent_provider, guard=ReplyGuard(guard_provider))
    sent = []

    async def send(msg):
        sent.append(msg)

    async def call_tool(name, args):
        return {"ok": False, "error": "unused"}

    await agent.run_turn(
        Session(id="s-skip"),
        UserMessage(type="user_message", text="What now?", context=TurnContext(objective="Carry 3 materials")),
        send,
        call_tool,
    )
    assert guard_provider.calls == []
    assert "".join(m.text for m in sent if isinstance(m, AssistantDelta)) == "Click the scrap pile, then the Hub."
    assert isinstance(sent[-1], AssistantDone)


def test_needs_review_rules():
    from app.agent.guard import needs_review

    adult = LearnerProfile(name="A", age_band="18_plus", experience="programmer")
    assert needs_review(TurnContext(in_code_lesson=True), None, None)
    assert needs_review(TurnContext(), None, 2)
    assert needs_review(None, LearnerProfile(name="K", age_band="under_10", experience="first_time"), None)
    assert not needs_review(TurnContext(), adult, None)
    assert not needs_review(None, None, None)


@pytest.mark.asyncio
async def test_guard_sees_unlocked_hints_and_open_editor():
    import json as _json

    guard_provider = ScriptedProvider(['{"ok": true}'])
    await ReplyGuard(guard_provider).review(
        draft="Click the scrap pile.",
        player_message="what now",
        context=TurnContext(objective="Carry", hints=["Click the scrap pile"], open_editor="machine:Cart-1"),
        profile=None,
    )
    payload = _json.loads(guard_provider.calls[0]["messages"][1]["content"])
    assert payload["unlocked_hints"] == ["Click the scrap pile"] and payload["open_editor"] == "machine:Cart-1"
