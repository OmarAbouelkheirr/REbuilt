import asyncio
import json

import pytest

from app.agent.loop import MAX_CODE_RETRIES, Agent
from app.agent.session import Session
from app.llm.fake import ScriptedProvider
from app.llm.provider import TextChunk, ToolCall
from app.protocol import TurnContext, UserMessage

LONG_CODE = "```\na\nb\nc\n```"


class Game:
    """Records what the loop sends and answers tool calls from a dict."""

    def __init__(self, results=None):
        self.sent = []
        self.tool_calls = []
        self.results = results or {}

    async def send(self, msg):
        self.sent.append(msg)

    async def call_tool(self, name, args):
        self.tool_calls.append((name, args))
        return self.results.get(name, {"ok": True, "result": {}})

    def types(self):
        return [m.type for m in self.sent]

    def text(self):
        return "".join(m.text for m in self.sent if m.type == "assistant_delta")


def msg(text="what now?", lesson=False):
    ctx = TurnContext(objective="Count trips", in_code_lesson=True) if lesson else None
    return UserMessage(type="user_message", text=text, context=ctx)


async def test_text_reply_streams_and_finishes():
    provider = ScriptedProvider([[TextChunk("Hi "), TextChunk("there")]])
    game, session = Game(), Session("s")
    await Agent(provider).run_turn(session, msg(), game.send, game.call_tool)
    assert game.types() == ["assistant_delta", "assistant_delta", "assistant_done"]
    assert game.text() == "Hi there"
    assert [m["role"] for m in session.history] == ["user", "assistant"]


async def test_system_prompt_is_first_and_context_is_in_user_turn():
    provider = ScriptedProvider([[TextChunk("ok")]])
    await Agent(provider).run_turn(Session("s"), msg(lesson=True), Game().send, Game().call_tool)
    messages = provider.calls[0]["messages"]
    assert messages[0]["role"] == "system" and "HUB" in messages[0]["content"]
    assert "<game_context>" in messages[1]["content"] and "Count trips" in messages[1]["content"]


async def test_tool_call_round_trip():
    provider = ScriptedProvider(
        [
            [ToolCall(id="c1", name="get_current_objective", args={})],
            [TextChunk("Your task is to count trips.")],
        ]
    )
    game = Game({"get_current_objective": {"ok": True, "result": {"objective_text": "Count trips"}}})
    session = Session("s")
    await Agent(provider).run_turn(session, msg(), game.send, game.call_tool)
    assert game.tool_calls == [("get_current_objective", {})]
    tool_msg = provider.calls[1]["messages"][-1]
    assert tool_msg["role"] == "tool" and tool_msg["tool_call_id"] == "c1"
    assert json.loads(tool_msg["content"])["result"]["objective_text"] == "Count trips"
    assert [m["role"] for m in session.history] == ["user", "assistant", "tool", "assistant"]


async def test_unknown_tool_is_not_sent_to_game():
    provider = ScriptedProvider([[ToolCall(id="c1", name="delete_world", args={})], [TextChunk("ok")]])
    game = Game()
    await Agent(provider).run_turn(Session("s"), msg(), game.send, game.call_tool)
    assert game.tool_calls == []
    assert "unknown_tool" in provider.calls[1]["messages"][-1]["content"]


async def test_invalid_arguments_return_error():
    provider = ScriptedProvider([[ToolCall(id="c1", name="get_player_code", args=None)], [TextChunk("ok")]])
    game = Game()
    await Agent(provider).run_turn(Session("s"), msg(), game.send, game.call_tool)
    assert game.tool_calls == []
    assert "invalid_arguments" in provider.calls[1]["messages"][-1]["content"]


async def test_tool_limit_then_model_must_answer():
    call = [ToolCall(id="c", name="get_world_summary", args={})]
    provider = ScriptedProvider([call, call, [TextChunk("done")]])
    game = Game()
    await Agent(provider, max_tool_calls=2).run_turn(Session("s"), msg(), game.send, game.call_tool)
    assert len(game.tool_calls) == 2
    assert provider.calls[2]["tools"] == []  # no tools offered after the limit
    assert game.types()[-1] == "assistant_done"


async def test_long_code_in_lesson_is_regenerated():
    provider = ScriptedProvider([[TextChunk("Here:\n" + LONG_CODE)], [TextChunk("Add a variable before the loop.")]])
    game = Game()
    session = Session("s")
    await Agent(provider).run_turn(session, msg(lesson=True), game.send, game.call_tool)
    assert "assistant_reset" in game.types()
    assert "[Server note]" in provider.calls[1]["messages"][-1]["content"]
    assert session.history[-1]["content"] == "Add a variable before the loop."
    assert "a\nb\nc" not in game.text()


async def test_long_code_keeps_failing_then_is_replaced():
    provider = ScriptedProvider([[TextChunk(LONG_CODE)]] * (MAX_CODE_RETRIES + 1))
    game = Game()
    await Agent(provider).run_turn(Session("s"), msg(lesson=True), game.send, game.call_tool)
    assert game.types().count("assistant_reset") == MAX_CODE_RETRIES
    assert "removed a long code example" in game.text()
    assert game.types()[-1] == "assistant_done"


async def test_long_code_allowed_outside_lesson():
    provider = ScriptedProvider([[TextChunk(LONG_CODE)]])
    game = Game()
    await Agent(provider).run_turn(Session("s"), msg(lesson=False), game.send, game.call_tool)
    assert "assistant_reset" not in game.types()
    assert game.text() == LONG_CODE


async def test_model_error_sends_error_and_keeps_history_valid():
    class Broken:
        async def stream(self, messages, tools):
            raise RuntimeError("boom")
            yield

    game, session = Game(), Session("s")
    await Agent(Broken(), retry_delays=(0, 0)).run_turn(session, msg(), game.send, game.call_tool)
    assert game.sent[-1].type == "error" and game.sent[-1].code == "model_error"
    assert [m["role"] for m in session.history] == ["user", "assistant"]


class FlakyProvider:
    """Fails the first call (optionally after some text), then answers."""

    def __init__(self, partial_text=""):
        self.partial_text = partial_text
        self.calls = 0

    async def stream(self, messages, tools):
        self.calls += 1
        if self.calls == 1:
            if self.partial_text:
                yield TextChunk(self.partial_text)
            raise RuntimeError("rate limited")
        yield TextChunk("Answer")


async def test_transient_error_is_retried_silently():
    game = Game()
    provider = FlakyProvider()
    await Agent(provider, retry_delays=(0,)).run_turn(Session("s"), msg(), game.send, game.call_tool)
    assert provider.calls == 2
    assert game.types() == ["assistant_delta", "assistant_done"]
    assert game.text() == "Answer"


async def test_error_after_partial_text_resets_then_retries():
    game = Game()
    await Agent(FlakyProvider("Half a"), retry_delays=(0,)).run_turn(Session("s"), msg(), game.send, game.call_tool)
    assert game.types() == ["assistant_delta", "assistant_reset", "assistant_delta", "assistant_done"]


async def test_quoting_player_code_is_allowed_in_lesson():
    player_source = 'repeat 3 times:\n    go to scrap pile\n    pick up materials\n    say "Trip done!"'
    quote = "```\nrepeat 3 times:\n  go to scrap pile\n  pick up materials\n```"
    provider = ScriptedProvider(
        [
            [ToolCall(id="c1", name="get_player_code", args={})],
            [TextChunk("Your code:\n" + quote)],
        ]
    )
    game = Game({"get_player_code": {"ok": True, "result": {"owner": "machine:cart-1", "source": player_source}}})
    await Agent(provider).run_turn(Session("s"), msg(lesson=True), game.send, game.call_tool)
    assert "assistant_reset" not in game.types()
    assert quote in game.text()


async def test_new_code_mixed_with_player_code_is_still_blocked():
    player_source = "repeat 3 times:\n    go to scrap pile\n    drop all"
    answer = "```\nset trips to 0\nrepeat 3 times:\n    go to scrap pile\n    drop all\n    set trips to trips + 1\n```"
    provider = ScriptedProvider(
        [
            [ToolCall(id="c1", name="get_player_code", args={})],
            [TextChunk(answer)],
            [TextChunk("Add a variable before the loop.")],
        ]
    )
    game = Game({"get_player_code": {"ok": True, "result": {"owner": "m", "source": player_source}}})
    await Agent(provider).run_turn(Session("s"), msg(lesson=True), game.send, game.call_tool)
    assert "assistant_reset" in game.types()
    assert "set trips to trips + 1" not in game.text()


async def test_reply_language_is_set_from_the_question():
    provider = ScriptedProvider([[TextChunk("ok")], [TextChunk("ok")]])
    agent, game = Agent(provider), Game()
    await agent.run_turn(Session("a"), msg("اعمل ايه؟"), game.send, game.call_tool)
    await agent.run_turn(Session("b"), msg("what now?"), game.send, game.call_tool)
    assert "<reply_language>Egyptian Arabic (عامية مصرية)</reply_language>" in provider.calls[0]["messages"][-1]["content"]
    assert "<reply_language>English</reply_language>" in provider.calls[1]["messages"][-1]["content"]


async def test_syntax_reference_is_in_system_prompt():
    provider = ScriptedProvider([[TextChunk("ok")]])
    await Agent(provider).run_turn(Session("s"), msg(), Game().send, Game().call_tool)
    assert "set trips to 0" in provider.calls[0]["messages"][0]["content"]


async def test_cancel_rolls_back_half_finished_turn():
    class Slow:
        async def stream(self, messages, tools):
            yield ToolCall(id="c1", name="get_world_summary", args={})

    gate = asyncio.Event()

    async def hanging_tool(name, args):
        gate.set()
        await asyncio.sleep(10)

    session = Session("s")
    task = asyncio.create_task(Agent(Slow()).run_turn(session, msg(), Game().send, hanging_tool))
    await gate.wait()
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    # The assistant tool call without a result must not stay in history.
    assert [m["role"] for m in session.history] == ["user", "assistant"]
    assert "cancelled" in session.history[-1]["content"]


def test_session_trim_cuts_at_user_turn():
    s = Session("s")
    for i in range(30):
        s.history += [
            {"role": "user", "content": str(i)},
            {"role": "assistant", "tool_calls": []},
            {"role": "tool", "content": ""},
        ]
    s.trim(limit=10)
    assert len(s.history) <= 10
    assert s.history[0]["role"] == "user"


def test_retry_after_parses_groq_headers_and_message():
    from types import SimpleNamespace
    from app.agent.loop import _retry_after

    # Groq error message without response headers
    exc_msg = RuntimeError("Rate limit reached for model qwen. Please try again in 14.32s.")
    assert _retry_after(exc_msg) == pytest.approx(14.82)

    # Groq x-ratelimit-reset-tokens Go-style duration header
    exc_hdr = RuntimeError("429")
    exc_hdr.response = SimpleNamespace(headers={"x-ratelimit-reset-tokens": "1m5s"})  # type: ignore[attr-defined]
    assert _retry_after(exc_hdr) == 60.0  # capped at MAX_RETRY_AFTER_S

    # Standard numeric Retry-After header
    exc_num = RuntimeError("429")
    exc_num.response = SimpleNamespace(headers={"retry-after": "8"})  # type: ignore[attr-defined]
    assert _retry_after(exc_num) == pytest.approx(8.5)


async def test_learner_memory_injected_after_profile_in_system_prompt():
    from app.agent.memory import LearnerMemory
    from app.protocol import LearnerProfile

    provider = ScriptedProvider([[TextChunk("Welcome back!")]])
    session = Session(
        "s",
        profile=LearnerProfile(name="Nour", age_band="14_17", experience="knows_language"),
        player_id="p-1",
        memory=LearnerMemory(
            player_id="p-1",
            understood_concepts=["repeat loops"],
            recurring_mistakes=["off-by-one"],
            chapters=["Chapter 1"],
        ),
    )
    await Agent(provider).run_turn(session, msg("help"), Game().send, Game().call_tool)
    system = provider.calls[0]["messages"][0]["content"]
    assert "<learner_profile>" in system
    assert "<learner_memory>" in system
    assert system.index("<learner_profile>") < system.index("<learner_memory>")
    assert "repeat loops" in system
    assert "off-by-one" in system
    assert session.needs_summary is True

