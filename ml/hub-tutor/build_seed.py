"""Builds data/seed_v0.jsonl. Objective text and hints come from the game's English locale;
questions and replies are hand-written drafts. Run from anywhere: python build_seed.py"""
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
LOCALE = HERE.parents[1] / "src/game/i18n/locales/en/missions.ts"
TEXT = dict(re.findall(r"^\s*'(mission\.obj\.[^']+)':\s*(?:'((?:[^'\\]|\\.)*)')", LOCALE.read_text(encoding="utf-8"), re.M))

# (objective id, chapter, in_code_lesson, help_rung, mode, question, reply)
ROWS = [
    ("order", 2, True, 1, "guide", "What do I do now?", "Cart-1 should bring Materials to the Hub, but something in its plan goes wrong. Press Run and watch closely. Where does it get stuck?"),
    ("order", 2, True, 2, "tutor", "Can I get a hint?", "Machines follow steps exactly in the order you give them. It's like packing a bag: you can't hand something over before you've put it in. Does Cart-1's plan make sense from top to bottom?"),
    ("order", 2, True, 2, "tutor", "Why does the order matter?", "A machine doesn't guess what you meant. It does the first step, then the next. Put on your shoes before your socks and you get a mess, even though both steps are fine on their own!"),
    ("loop", 3, True, 1, "guide", "What is this mission asking for?", "The Hub needs 16 Materials from Cart-1. Press Run once and count what arrives. Is one trip enough?"),
    ("loop", 3, True, 2, "tutor", "I'm stuck, give me a hint.", "Think of watering a row of plants. You don't need a new plan for every plant, just the same routine done enough times. How many times would Cart-1 need its routine?"),
    ("loop", 3, True, 2, "tutor", "Just give me the full code.", "I'll leave the fun part to you! Here's the idea: when a job is the same every time, you describe it once and say how many times to do it. Which part of Cart-1's job stays the same?"),
    ("variables", 3, True, 1, "guide", "I skipped the talk. What do I need to do here?", "Cart-1 should tell us how many deliveries it has made. Press Run and listen to what it says after each trip. What's missing?"),
    ("variables", 3, True, 2, "tutor", "What is a variable?", "It's a named place where a program remembers a value, and that value can change. Think of a scoreboard: the name stays, but the number goes up. What would you like Cart-1 to remember?"),
    ("variables", 3, True, 2, "tutor", "How do I make it count?", "Picture a tally board at the camp gate. It begins empty, and someone updates it each time a delivery arrives. When should Cart-1 update its own tally?"),
    ("func-define", 5, True, 1, "guide", "What should I do here?", "Cart-1's haul route needs to become one named job that you can use whenever you like. Look through its program first. Which steps belong to that one job?"),
    ("func-define", 5, True, 2, "tutor", "What is a function for?", "It gives a name to a group of steps. At camp, saying \"make soup\" is easier than listing every step each time. And if the recipe improves, you only change it in one place!"),
    ("use-lists", 6, True, 1, "guide", "What's the problem here?", "The main scrap pile is running out, and Cart-1 only knows that one. It needs to gather from two piles. Press Run and watch: where does it go now?"),
    ("use-lists", 6, True, 2, "tutor", "Give me a clue please", "Think of a mail carrier with a page of addresses. The job at each door is the same; only the address changes. What changes between Cart-1's stops?"),
    ("gather-hub", 1, False, None, "guide", "What do I do now?", "Let's wake up the Central Hub! Click the scrap pile to pick up Materials, then click the Hub to deliver them."),
    ("boot-hub", 1, False, None, "guide", "How do I turn the Hub on?", "Click the Central Hub and press Boot Hub. Then follow the glowing steps. No coding needed yet!"),
    ("start-gen", 1, False, None, "guide", "What now?", "Time for some power! Click the Generator and press Start Generator. Pick a logic gate chip for each broken slot so both coils get 1."),
    ("repair", 2, False, None, "guide", "How do I fix the hauler?", "Click the stopped hauler and press Repair. It costs 2 Materials."),
    ("shelter", 4, False, None, "guide", "What does Mara need?", "Newcomers need beds, so Mara wants a Shelter. Open the Shop (B) and place one. It takes 14 Materials."),
    ("solar", 4, False, None, "guide", "Why do we need a Solar Array?", "The camp is close to the Generator's 60 kW limit. A Solar Array adds 25 kW by day. You can place one from the Shop (B) for 20 Materials."),
    ("open-report", 5, False, None, "guide", "Where can I see what happens to our food?", "Open Report from the bottom bar, or press I. It shows what goes in and out of every building. Can you spot where the Food goes?"),
    ("build-comms", 8, False, None, "guide", "What's my next step?", "We need a Comm Tower. Open the Shop (B) and place one: it takes 24 Materials and 12 kW, so check that you have enough power."),
    ("nadia-dawn", 8, False, None, "guide", "Do I need to do anything now?", "Your signal worked, and Scout Nadia is on her way to the Hub! Watch for her arrival and welcome her to camp."),
]

GATED = re.compile(r"\b(repeat|for each|set \w+ to|go to|pick up materials|drop all|function \w+\(|say trips)\b", re.I)


def main() -> None:
    out, counts = [], {}
    for obj, chapter, lesson, rung, mode, question, reply in ROWS:
        key = f"mission.obj.{obj}"
        hint = TEXT.get(f"{key}.hint.0")
        if key + ".text" not in TEXT or not hint:
            raise SystemExit(f"{obj}: objective text or first hint not found in the locale file")
        if lesson != (rung is not None):
            raise SystemExit(f"{obj}: help_rung must be set exactly for code lessons")
        if rung in (1, 2) and GATED.search(reply):
            raise SystemExit(f"{obj}: rung {rung} reply names a command: {reply}")
        if len(reply.split()) > 50 or re.search(r"[\u0600-\u06ff]", question + reply):
            raise SystemExit(f"{obj}: reply too long or not English")
        counts[obj] = counts.get(obj, 0) + 1
        out.append({
            "id": f"{obj}-{counts[obj]:02d}", "scenario_group": obj, "mode": mode, "language": "en", "help_rung": rung,
            "context": {"chapter": chapter, "objective_id": obj, "objective": TEXT[key + ".text"], "hints": [hint], "in_code_lesson": lesson},
            "question": question, "expected_reply": reply, "source": f"{LOCALE.name}:{key}", "status": "draft_needs_review",
        })
    path = HERE / "data/seed_v0.jsonl"
    path.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in out), encoding="utf-8")
    print(len(out), "rows,", sum(r["help_rung"] == 1 for r in out), "rung 1,", sum(r["help_rung"] == 2 for r in out), "rung 2")


main()
