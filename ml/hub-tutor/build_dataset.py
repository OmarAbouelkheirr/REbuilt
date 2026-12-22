"""Validates data/raw/*.jsonl and builds the train / validation / test chat files.

Raw rows hold only {"kind", "question", "reply"} (plus "progress" and "carrying" for the two gather
objectives). Context, help rung and split are added here, so the generator cannot invent them.
Run with the server's Python: ai-server/.venv/Scripts/python ml/hub-tutor/build_dataset.py [--only NAME]
"""
import argparse
import difflib
import json
import re
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT / "ai-server"))
from app.agent.hint_ladder import classify, next_rung  # noqa: E402
from app.protocol import TurnContext, UserMessage  # noqa: E402

LESSONS = ["order", "loop", "variables", "conditions", "func-define", "func-params", "func-return",
           "use-lists", "catch-error", "order-explore", "order-bring", "order-when"]
GUIDES = ["gather-hub", "boot-hub", "gather-gen", "start-gen", "stop", "repair", "water", "farm", "warehouse",
          "shelter", "solar", "workshop", "fix-cart2", "open-report", "build-comms", "decode-radio", "nadia-dawn"]
# Concept questions asked outside a code lesson, with the objective that is open at the time.
CONCEPTS = {"concept-sequence": "water", "concept-loop": "farm", "concept-variable": "shelter",
            "concept-condition": "warehouse", "concept-function": "open-report", "concept-list": "build-comms",
            "concept-errors": "nadia-dawn", "concept-dependency": "workshop"}
LESSON_KINDS = {"clarify": 10, "concept": 5, "hint": 6, "solution": 4}
# Whole groups are held out, so no paraphrase of a test situation is ever trained on.
TEST = {"conditions", "catch-error", "solar", "build-comms", "concept-errors"}
VALIDATION = {"func-return", "warehouse", "concept-dependency"}

SYSTEM = (
    "You are HUB, the friendly robot tutor in REBOOT. Reply in English, 1-3 short sentences. "
    "Use only facts from the context. Never write code or list the solution steps.\n"
    "Rung 1: say what the task wants or what to try and watch, then ask a small question. "
    "Rung 2: explain the idea with one everyday analogy. On rungs 1 and 2 never name a command or block, "
    "even if the context does.\n"
    "Rung none: give the next step, or explain the concept asked about."
)
# On rungs 1-2 a reply may not contain REBOOT Script, even when the objective text does.
COMMANDS = re.compile(
    r"\brepeat\b|\bfor each\b|\bon error\b|\btry:|\bset \w+ to\b|\bgo to (?:the )?(?:scrap|hub|warehouse|source|dest)"
    r"|\bpick up materials\b|\bdrop all\b|\bif (?:the )?hub is full\b|\bis_night\b|\bwhen nadia returns\b|\bnadia\.\w+"
    r"|\bsay trips\b|\w+\(|[`\[\]{}=]|\w_\w", re.I)
COMMON_BAD = re.compile(r"[\u0600-\u06ff]|\*\*|\n|^\s*[-#]|\bas an ai\b|<|>", re.I)


def ts_strings(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


def load_text() -> dict[str, str]:
    pairs = re.findall(r"^\s*'(mission\.obj\.[^']+)':\s*'((?:[^'\\]|\\.)*)'", ts_strings("src/game/i18n/locales/en/missions.ts"), re.M)
    return {k: re.sub(r"\\(.)", r"\1", v) for k, v in pairs}


def code_goals() -> dict[str, str]:
    """Objective text the game sends while a lesson's Code editor is open."""
    pilot = ts_strings("src/game/ui/editors/pilot.ts")
    block = pilot.split("const technicalGoals", 1)[1].split("};", 1)[0]
    goals = {k: v + " Editor: Code. Edit the script directly. Run or step through it."
             for k, v in re.findall(r"'?([\w-]+)'?:\s*'((?:[^'\\]|\\.)*)'", block)}
    orders = ts_strings("src/game/ui/editors/ordersProgram.ts")
    for task, body in re.findall(r"'(order-\w+)': \{(.*?)\}", orders, re.S):
        m = re.search(r"Code: '((?:[^'\\]|\\.)*)'", body)
        if m and task not in goals:
            goals[task] = m.group(1) + " Editor: Code. Edit Nadia’s script directly, then press Run orders."
    return goals


TEXT, GOALS = load_text(), code_goals()


def context_for(name: str, index: int, row: dict) -> dict:
    obj = CONCEPTS.get(name, name)
    lesson = name in LESSONS
    text, how_to = TEXT[f"mission.obj.{obj}.text"], TEXT.get(f"mission.obj.{obj}.howTo", "").strip()
    objective = f"{text} — {how_to}" if how_to and how_to != text else text
    editor = None
    # order, loop and Nadia's lessons only count as code lessons while their editor is open.
    if lesson and (index % 2 == 0 or name in ("order", "loop") or name.startswith("order-")):
        objective = GOALS[name]
        editor = "orders (Code editor)" if name.startswith("order-") else "machine:Cart-1 (Code editor)"
    ctx = {"objective": objective, "objective_id": obj, "hints": [TEXT[f"mission.obj.{obj}.hint.0"]],
           "in_code_lesson": lesson, "open_editor": editor}
    if name in ("gather-hub", "gather-gen"):
        ctx["progress"] = row["progress"]
        ctx["player"] = {"day": 1, "night": False, "action": "idle",
                         "carrying": {"kind": "materials", "amount": row["carrying"]} if row["carrying"] else None}
    return ctx


def check(name: str, rows: list[dict]) -> list[str]:
    errors = []
    lesson = name in LESSONS
    want = LESSON_KINDS if lesson else {"concept" if name in CONCEPTS else "guide": 8}
    got = Counter(r.get("kind") for r in rows)
    if dict(got) != want:
        errors.append(f"kinds {dict(got)}, expected {want}")
    for i, r in enumerate(rows):
        where = f"row {i + 1}"
        q, a = str(r.get("question", "")).strip(), str(r.get("reply", "")).strip()
        if not q or not a:
            errors.append(f"{where}: empty question or reply")
            continue
        words = len(a.split())
        if not 8 <= words <= 48:
            errors.append(f"{where}: reply has {words} words (8-48)")
        if COMMON_BAD.search(a):
            errors.append(f"{where}: reply has Arabic, markdown, a line break or a tag")
        if (lesson or name in CONCEPTS) and (m := COMMANDS.search(a)):
            errors.append(f"{where}: reply names code or a command: {m.group(0)!r}")
        if name == "func-return" and re.search(r"\breturns?\b", a, re.I):
            errors.append(f"{where}: reply names the return command")
        if lesson and r.get("kind") == "clarify" and "?" not in a:
            errors.append(f"{where}: a clarify reply must ask a small question")
        if name in ("gather-hub", "gather-gen"):
            p, c = r.get("progress"), r.get("carrying")
            if not (isinstance(p, list) and len(p) == 2 and 0 <= p[0] < p[1] and isinstance(c, int) and c >= 0):
                errors.append(f"{where}: needs progress [done, goal] and carrying")
                continue
        if lesson:
            ctx = TurnContext(**context_for(name, i, r))
            ask = classify(UserMessage(type="user_message", text=q, context=ctx), "guide" if r["kind"] == "clarify" else "tutor")
            expected = {"clarify": "clarify", "concept": "concept"}.get(r["kind"], "hint")
            if ask != expected:
                errors.append(f"{where}: the game's hint ladder reads this {r['kind']} question as '{ask}', reword it: {q!r}")
    for i in range(len(rows)):
        for j in range(i):
            for field, limit in (("question", 0.9), ("reply", 0.8)):
                a, b = str(rows[i].get(field, "")).lower(), str(rows[j].get(field, "")).lower()
                if difflib.SequenceMatcher(None, a, b, autojunk=False).ratio() > limit:
                    errors.append(f"rows {j + 1} and {i + 1}: {field} almost identical")
    return errors


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")  # Windows consoles default to a legacy code page
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", help="check one group and write nothing")
    only = parser.parse_args().only
    names = [only] if only else [*LESSONS, *GUIDES, *CONCEPTS]
    failed, splits, seen = False, {"train": [], "validation": [], "test": []}, {}
    for name in names:
        path = HERE / f"data/raw/{name}.jsonl"
        if not path.exists():
            print(f"{name}: MISSING"); failed = True
            continue
        rows = [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]
        errors = check(name, rows)
        for r in rows:
            reply = r.get("reply", "").strip().lower()
            if reply in seen:
                errors.append(f"reply already used in {seen[reply]}: {reply[:60]!r}")
            seen[reply] = name
        print(f"{name}: {len(rows)} rows, {'OK' if not errors else 'FAIL'}", *errors, sep="\n  " if errors else "")
        failed |= bool(errors)
        split = "test" if name in TEST else "validation" if name in VALIDATION else "train"
        for i, r in enumerate(rows if not errors else []):
            rung = (1 if r["kind"] == "clarify" else 2) if name in LESSONS else None
            assert rung is None or rung == next_rung(0, {"clarify": "clarify", "concept": "concept"}.get(r["kind"], "hint"))
            ctx = context_for(name, i, r)
            user = (f"Context: {json.dumps({k: v for k, v in ctx.items() if v is not None}, ensure_ascii=False)}\n"
                    f"Rung: {rung or 'none'}\nPlayer: {r['question'].strip()}")
            splits[split].append({
                "messages": [{"role": "system", "content": SYSTEM}, {"role": "user", "content": user},
                             {"role": "assistant", "content": r["reply"].strip()}],
                "meta": {"id": f"{name}-{i + 1:02d}", "group": name, "kind": r["kind"], "help_rung": rung,
                         "source": r.get("source", "synthetic:gemini-4-neon")},
            })
    if failed:
        print("Not written: fix the failures above.")
        return 1
    if not only:
        for split, items in splits.items():
            (HERE / f"data/{split}.jsonl").write_text("".join(json.dumps(x, ensure_ascii=False) + "\n" for x in items), encoding="utf-8")
            print(split, len(items))
        print("total", sum(map(len, splits.values())))
    return 0


if __name__ == "__main__":
    sys.exit(main())
