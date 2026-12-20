"""Graduated help ladder: the server decides how much help a code-lesson reply may give."""

import json

from app.agent.guard import ReplyGuard
from app.agent.hint_ladder import classify, next_rung, objective_key
from app.agent.loop import Agent
from app.agent.session import Session
from app.llm.fake import ScriptedProvider
from app.llm.provider import TextChunk
from app.protocol import AssistantDone, TurnContext, UserMessage


def lesson(text="what now?", intent=None, objective="Count trips", diagnostics=None):
    ctx = TurnContext(objective=objective, in_code_lesson=True, diagnostics=diagnostics or [])
    return UserMessage(type="user_message", text=text, intent=intent, context=ctx)


class Game:
    def __init__(self):
        self.sent = []

    async def send(self, msg):
        self.sent.append(msg)

    async def call_tool(self, name, args):
        return {"ok": True, "result": {}}


def test_classify_buttons_and_text():
    assert classify(lesson(intent="what_now"), None) == "clarify"
    assert classify(lesson(intent="explain_concept"), None) == "concept"
    assert classify(lesson(intent="explain_more"), None) == "hint"
    assert classify(lesson("give me a hint"), "guide") == "hint"
    assert classify(lesson("اكتبلي الحل"), "tutor") == "hint"
    assert classify(lesson("كده وصلت فين؟ مطلوب مني ايه تاني"), "guide") == "clarify"
    assert classify(lesson("يعني ايه متغير؟"), "tutor") == "concept"
    assert classify(lesson("why?", diagnostics=[{"line": 2}]), "debugger") == "debug"
    # The router sent the screenshot question to the debugger; with no diagnostics it still climbs.
    assert classify(lesson("كده صلت فين. مطلوب مني ايه تاني"), "debugger") == "clarify"
    # "حلو" (nice) is not a solution request.
    assert classify(lesson("حلو كده؟"), "guide") == "clarify"


def test_rungs_climb_one_at_a_time():
    assert next_rung(0, "clarify") == 1
    assert next_rung(1, "clarify") == 2
    assert next_rung(0, "hint") == 2  # a hint or solution request starts at the concept, never the answer
    assert next_rung(2, "hint") == 3
    assert next_rung(3, "hint") == 4
    assert next_rung(4, "hint") == 4
    assert next_rung(0, "concept") == 2
    assert next_rung(3, "concept") == 3
    assert next_rung(2, "debug") is None


def test_ladder_only_in_code_lessons():
    assert objective_key(UserMessage(type="user_message", text="hi")) is None
    outside = UserMessage(type="user_message", text="hi", context=TurnContext(objective="Build a pump"))
    assert objective_key(outside) is None
    assert objective_key(lesson()) == "Count trips"


async def test_repeated_what_now_climbs_and_new_objective_resets():
    provider = ScriptedProvider([[TextChunk("a")], [TextChunk("b")], [TextChunk("c")]])
    session, agent = Session("s"), Agent(provider)
    rungs = []
    for m in (lesson(intent="what_now"), lesson(intent="what_now"), lesson(intent="what_now", objective="Guard the Hub")):
        game = Game()
        await agent.run_turn(session, m, game.send, game.call_tool)
        rungs.append(game.sent[-1].help_rung)
    assert rungs == [1, 2, 1]
    assert '<help_rung level="1" request="1">' in provider.calls[0]["messages"][-1]["content"]
    assert '<help_rung level="2" request="2">' in provider.calls[1]["messages"][-1]["content"]


async def test_no_rung_outside_lessons_and_for_debugging():
    provider = ScriptedProvider([[TextChunk("a")], [TextChunk("b")]])
    session, agent = Session("s"), Agent(provider)
    for m in (UserMessage(type="user_message", text="hi"), lesson("why?", diagnostics=[{"line": 1}])):
        game = Game()
        await agent.run_turn(session, m, game.send, game.call_tool)
        assert isinstance(game.sent[-1], AssistantDone) and game.sent[-1].help_rung is None
    assert "<help_rung" not in provider.calls[0]["messages"][-1]["content"]
    assert session.help_rungs == {}


async def test_failed_turn_does_not_climb():
    class Broken:
        calls = []

        async def stream(self, messages, tools):
            raise RuntimeError("down")
            yield  # pragma: no cover

    session = Session("s")
    game = Game()
    await Agent(Broken(), retry_delays=()).run_turn(session, lesson(intent="what_now"), game.send, game.call_tool)
    assert session.help_rungs == {}


async def test_guard_sees_the_rung():
    guard_provider = ScriptedProvider([[TextChunk('{"ok": true}')]])
    agent = Agent(ScriptedProvider([[TextChunk("Press Run and listen. What does Cart-1 say?")]]), guard=ReplyGuard(guard_provider))
    game = Game()
    await agent.run_turn(Session("s"), lesson(intent="what_now"), game.send, game.call_tool)
    payload = json.loads(guard_provider.calls[0]["messages"][-1]["content"])
    assert payload["help_rung"] == 1
    assert game.sent[-1].help_rung == 1

def test_current_snapshot_reaches_model_and_editor_changes_keep_the_same_ladder():
    from app.agent.prompt import render_user_message

    msg = UserMessage.model_validate({
        "type": "user_message",
        "text": "What now?",
        "context": {
            "mission_id": "explore", "objective_id": "request-nadia-explore",
            "objective": "Explore", "progress": [1, 3], "in_code_lesson": True,
            "open_editor": "orders (Blocks editor)",
            "player": {"day": 2, "night": True, "action": "deliver", "carrying": {"kind": "materials", "amount": 2}},
            "active_work_order": {
                "id": "nadia-explore", "goal": "Explore", "target": "orders",
                "current_code": "wait 2", "status": "active",
            },
        },
    })
    rendered = render_user_message(msg)
    data = json.loads(rendered.split("<game_context>")[1].split("</game_context>")[0])
    assert data["progress"] == [1, 3]
    assert data["remaining"] == 2
    assert data["player"]["carrying"]["amount"] == 2
    assert data["active_work_order"]["target"] == "orders"
    assert data["active_work_order"]["current_code"] == "wait 2"
    key = objective_key(msg)
    msg.context.objective = "Explore in Code"
    msg.context.open_editor = "orders (Code editor)"
    assert objective_key(msg) == key == "request-nadia-explore"


def test_delivery_advice_only_counts_materials_in_hand_for_the_current_target():
    from app.agent.prompt import render_user_message

    msg = UserMessage.model_validate({
        "type": "user_message", "text": "What now?",
        "context": {
            "objective_id": "gather-hub", "available": {"chapter": 1}, "progress": [1, 3],
            "player": {"day": 1, "night": False, "action": "none", "carrying": {"kind": "materials", "amount": 2}},
        },
    })
    assert "Central Hub finishes this objective" in render_user_message(msg)
    msg.context.objective_id = "gather-gen"
    assert "Generator finishes this objective" in render_user_message(msg)
    msg.context.player.carrying.amount = 1
    assert "No more gathering" not in render_user_message(msg)
    msg.context.player.carrying = None
    assert "No more gathering" not in render_user_message(msg)
