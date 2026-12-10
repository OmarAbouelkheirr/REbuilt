"""Unit tests for AI-5 ReplyGuard and LangGraph guard retry routing."""

from collections.abc import AsyncIterator
from typing import Any

import pytest

from app.agent.guard import GuardVerdict, ReplyGuard, parse_guard_verdict
from app.agent.loop import Agent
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
async def test_guard_rejects_leaked_draft_sends_reset_and_retries_via_langgraph():
    agent_provider = ScriptedProvider([
        'Write `set trips to 0`, then `set trips to trips + 1`, then `say trips`.',
        "Try keeping a counter variable before the loop and updating it after each trip!",
    ])
    guard_provider = ScriptedProvider([
        '{"ok": false, "reason": "Draft leaked the full solution via inline code."}',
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

    # First draft streamed -> guard rejected -> AssistantReset -> rewritten reply -> AssistantDone
    assert any(isinstance(m, AssistantReset) for m in sent)
    assert isinstance(sent[-1], AssistantDone)
    assert len(agent_provider.calls) == 2
    assert "Draft leaked the full solution" in agent_provider.calls[1]["messages"][-1]["content"]
    assert session.history[-1]["content"] == (
        "Try keeping a counter variable before the loop and updating it after each trip!"
    )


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
