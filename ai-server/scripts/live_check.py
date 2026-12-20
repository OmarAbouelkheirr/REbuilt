"""One real model turn against a pretend game. Checks tool calls end to end with a real provider.

Run from ai-server/:  uv run python scripts/live_check.py
Pass --delivery to check that the same session updates from empty hands to carrying enough.
Uses ASSISTANT_MODEL and the provider key from .env. Prints tool calls and the reply only.
"""

import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.agent.loop import Agent  # noqa: E402
from app.agent.session import Session  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.llm.provider import make_provider  # noqa: E402
from app.protocol import TurnContext, UserMessage  # noqa: E402

# A snapshot shaped like Chapter 3, objective "variables".
GAME = {
    "get_current_objective": {
        "mission_id": "3",
        "mission_title": "Routes, Counters & Decisions",
        "objective_id": "variables",
        "objective_text": "Make Cart-1 count its trips out loud",
        "giver": "ruth",
        "dialogue": [{"speaker": "ruth", "text": "How many trips has Cart-1 made?"}],
        "lesson": {
            "fix": "Give Cart-1 a memory: a variable. Start it at 0 before the loop, add 1 after each drop, and say it.",
            "why": "A variable is a named box.",
        },
    },
    "get_objective_hints": {
        "hints": ['Press Run and listen: Cart-1 says "Trip done!" but never which trip.'],
        "has_more_hints": True,
    },
    "get_player_code": {
        "owner": "machine:cart-1",
        "source": 'repeat 3 times:\n    go to scrap pile\n    pick up materials\n    go to hub\n    drop all\n    say "Trip done!"',
    },
    "get_code_diagnostics": {"diagnostics": []},
}


async def main() -> None:
    settings = get_settings()
    print(f"model: {settings.model}")
    agent = Agent(make_provider(settings.model), max_tool_calls=settings.max_tool_calls)

    async def send(msg):
        if msg.type == "assistant_delta":
            print(msg.text, end="", flush=True)
        elif msg.type != "assistant_done":
            print(f"\n[{msg.type}] {msg.model_dump()}")

    async def call_tool(name, args):
        print(f"\n[tool] {name} {args}")
        if name in GAME:
            return {"ok": True, "result": GAME[name]}
        return {"ok": False, "error": "not in this snapshot"}

    if sys.argv[1:] == ["--delivery"]:
        async def no_tools(name, args):
            # Isolate the turn snapshot from the Chapter 3 tool fixtures above.
            return {"ok": False, "error": "not in this snapshot"}

        session = Session("delivery-check")
        goal = "Gather scrap and carry it to the Central Hub"
        for delivered, question in enumerate([
            "What am I carrying, how much is delivered and what should I do next?",
            "دلوقتي أنا شايل إيه وفاضل كام وأعمل إيه؟",
        ]):
            ctx = TurnContext.model_validate({
                "mission_id": "1", "objective_id": "gather-hub", "objective": goal,
                "progress": [delivered, 3],
                "player": {
                    "day": 1, "night": False, "action": "none",
                    "carrying": {"kind": "materials", "amount": 2} if delivered else None,
                },
                "available": {"chapter": 1, "hud": ["goal"], "buildings": []},
            })
            message = UserMessage(type="user_message", text=question, context=ctx)
            await agent.run_turn(session, message, send, no_tools)
            print()
        return

    question = sys.argv[1] if len(sys.argv) > 1 else "I skipped the talk. What do I need to do here?"
    message = UserMessage(
        type="user_message",
        text=question,
        # The real game sends this with every message (GAME-1), so the model needs fewer tool calls.
        context=TurnContext(
            mission_id="3",
            objective_id="variables",
            objective="Make Cart-1 count its trips out loud",
            hints=GAME["get_objective_hints"]["hints"],
            has_more_hints=True,
            in_code_lesson=True,
        ),
    )
    await agent.run_turn(Session("live"), message, send, call_tool)
    print()


if __name__ == "__main__":
    asyncio.run(main())
