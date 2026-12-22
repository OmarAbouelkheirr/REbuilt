"""Validates data/v2/facts.json and data/v2/raw/*.jsonl, and builds data/v2/train.jsonl + validation.jsonl.

Run with the server's Python:
  ai-server/.venv/Scripts/python ml/hub-tutor/build_dataset_v2.py [--only NAME]
"""
from __future__ import annotations

import argparse
import difflib
import json
import random
import re
import sys
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

from build_dataset import COMMANDS, COMMON_BAD, ROOT  # noqa: E402

DATA_V2 = HERE / "data" / "v2"
FACTS_PATH = DATA_V2 / "facts.json"
RAW_V2 = DATA_V2 / "raw"

GATHER_GOALS = {"gather-hub": 3, "gather-gen": 2}
ROWS_PER_GROUP = 14
VAL_PER_GROUP = 2
SPLIT_SEED = 202602

SYSTEM_V2 = (
    "You are HUB, the friendly robot tutor in REBOOT. Reply in English, 1-3 short sentences, plain text on one line. "
    "Use only the given facts and state; if they do not hold the answer, say so plainly and share the next step or what is known.\n"
    "Mode step: give the concrete next step or the fact asked for.\n"
    "Mode clarify: say what the task wants or what to try and watch, and ask one small question; never give solution steps or name commands, blocks, or cards.\n"
    "Mode concept: explain the programming idea with one fitting everyday example, no code."
)

# Phrases indicating HUB plainly admits the facts do not hold the asked detail.
UNANSWERABLE_RE = re.compile(
    r"\b(?:do not have|don't have|not in my|not listed|does not say|doesn't say|"
    r"do not know|don't know|cannot tell|can't tell|no detail|no info|not given|not tracked|"
    r"is not listed|isn't listed|not shown here|not in the facts|no data on|do not see)\b",
    re.I,
)

# Number words for strict number grounding checks.
ONES = {
    "zero": 0, "one": 1, "two": 2, "three": 3, "four": 4,
    "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9,
    "ten": 10, "eleven": 11, "twelve": 12, "thirteen": 13, "fourteen": 14,
    "fifteen": 15, "sixteen": 16, "seventeen": 17, "eighteen": 18, "nineteen": 19,
}
TENS = {
    "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50,
    "sixty": 60, "seventy": 70, "eighty": 80, "ninety": 90,
}
SCALES = {"hundred": 100, "thousand": 1000}
NUM_WORD_PATTERN = re.compile(
    r"\b(?:" + "|".join(sorted([*ONES, *TENS, *SCALES], key=len, reverse=True)) + r")"
    r"(?:[\s-]+(?:" + "|".join(sorted([*ONES, *TENS, *SCALES], key=len, reverse=True)) + r"))*\b",
    re.I,
)

# Common stopwords + verbs/adjectives/game words to surface analogy/domain nouns cleanly.
STOPWORDS = {
    "a", "about", "above", "across", "act", "action", "add", "adding", "after", "again", "against", "all",
    "almost", "alone", "along", "already", "also", "always", "am", "an", "and", "another", "answer", "any",
    "anything", "are", "around", "arrive", "arrives", "as", "ask", "at", "automatically", "away",
    "back", "backup", "be", "because", "become", "becomes", "been", "before", "begin", "begins", "behind",
    "being", "below", "best", "better", "between", "big", "both", "break", "breaks", "bring", "brings",
    "broken", "build", "building", "buildings", "built", "but", "by",
    "call", "called", "calling", "calls", "camp", "can", "cannot", "carry", "carrying", "cart", "catch",
    "change", "changes", "chapter", "check", "checks", "checking", "choose", "clear", "click", "close",
    "code", "coding", "come", "comes", "coming", "complete", "completes", "condition", "conditions",
    "cost", "costs", "could", "count", "counting", "craft", "crafting", "crash", "crashes", "crashing",
    "current", "data", "day", "daytime", "decide", "decides", "decode", "decoding", "define", "defining",
    "delegation", "deliver", "delivered", "delivering", "delivers", "delivery", "depend", "dependency",
    "depends", "dest", "destination", "detail", "details", "did", "different", "do", "does", "doing",
    "done", "dont", "down", "drop", "drops", "each", "early", "east", "easy", "edit", "editor", "else",
    "empty", "end", "ends", "enough", "error", "errors", "even", "event", "every", "everything", "exact",
    "example", "existing", "explore", "extra", "fact", "facts", "fail", "fails", "failure", "far", "fast",
    "faster", "few", "fill", "fills", "find", "finding", "finish", "finished", "finishes", "first", "fix",
    "fixed", "fixing", "flat", "follow", "for", "forever", "found", "free", "from", "full", "function",
    "functions", "game", "gather", "gathering", "get", "gets", "getting", "give", "given", "gives", "go",
    "goal", "goes", "going", "good", "got", "great", "grid", "ground", "group", "grow", "grows", "guided",
    "had", "hand", "handle", "handling", "hands", "happen", "happens", "has", "haul", "hauler", "haulers",
    "hauling", "have", "having", "he", "hear", "helper", "her", "here", "him", "his", "hit", "hits", "hold",
    "holds", "how", "hub", "i", "idea", "if", "im", "in", "include", "info", "input", "inputs", "inside",
    "instead", "into", "is", "isnt", "it", "item", "items", "its", "job", "jobs", "just",
    "keep", "keeps", "key", "kind", "kit", "kits", "know", "known", "knows", "kw", "kwh",
    "last", "later", "learn", "leave", "leaves", "left", "let", "lets", "letter", "letters", "like", "line",
    "lines", "list", "listed", "lists", "listen", "little", "live", "load", "log", "logs", "long", "look",
    "looking", "looks", "loop", "loops", "lose", "low",
    "machine", "machines", "made", "main", "make", "makes", "making", "many", "map", "materials", "may",
    "me", "mean", "means", "memory", "message", "messages", "might", "mission", "mode", "more", "most",
    "move", "moves", "much", "multiple", "must", "my",
    "name", "named", "names", "near", "nearby", "need", "needed", "needs", "never", "new", "next", "night",
    "no", "none", "north", "not", "nothing", "now", "number", "numbers",
    "of", "off", "old", "on", "once", "one", "only", "open", "opening", "operational", "or", "order",
    "orders", "other", "our", "out", "output", "outputs", "outside", "over", "own",
    "pack", "page", "parameter", "parameters", "part", "parts", "pass", "passing", "pattern", "pause",
    "people", "per", "pick", "picking", "picks", "pile", "piles", "place", "placed", "places", "plan",
    "player", "point", "power", "powered", "press", "pressing", "print", "problem", "produce", "produces",
    "program", "programmed", "programming", "progress", "protect", "put", "puts", "putting",
    "question", "quick", "radio", "reach", "reaches", "read", "reads", "ready", "real", "reason", "receive",
    "recover", "recovers", "remember", "repair", "repeat", "repeats", "report", "rest", "result", "results",
    "return", "returns", "reuse", "right", "risky", "road", "room", "route", "routine", "rule", "run",
    "running", "runs",
    "safe", "same", "save", "saved", "say", "says", "scout", "scrap", "script", "second", "see", "seem",
    "seems", "select", "send", "sending", "sends", "sequence", "serves", "set", "settler", "settlers",
    "she", "shop", "short", "should", "show", "shows", "signal", "simple", "single", "site", "sites", "skip",
    "skips", "slot", "slots", "slow", "slower", "slowly", "slows", "small", "so", "solve", "some", "someone",
    "something", "soon", "source", "space", "speed", "spot", "stage", "start", "started", "starting", "starts",
    "state", "status", "stay", "stays", "step", "steps", "still", "stock", "stop", "stopped", "stops",
    "storage", "store", "stores", "stuck", "such", "supply", "sure", "system", "systems",
    "take", "takes", "talk", "target", "task", "tasks", "tell", "tells", "test", "text", "than", "that",
    "thats", "the", "their", "them", "then", "there", "these", "they", "thing", "things", "think", "this",
    "those", "though", "through", "time", "times", "timing", "to", "too", "top", "total", "tracked", "trip",
    "trips", "true", "try", "trying", "turn", "turns", "two", "type",
    "under", "unload", "unloading", "unlock", "unlocks", "until", "up", "update", "updates", "upgrade", "us",
    "use", "used", "uses", "using", "valley", "value", "values", "variable", "variables", "very", "visit",
    "visits",
    "wait", "waiting", "waits", "walk", "walks", "want", "wants", "was", "watch", "watching", "way", "we",
    "well", "were", "what", "whats", "when", "where", "whether", "which", "while", "who", "whole", "why",
    "will", "with", "without", "wont", "word", "words", "work", "worker", "workers", "working", "works",
    "world", "would", "wrap", "write", "writing", "wrong", "yet", "you", "your", "youre",
    # REBOOT proper nouns / buildings / characters
    "nadia", "ruth", "mara", "teo", "jules", "generator", "warehouse", "shelter", "solar", "array",
    "workshop", "water", "pump", "hydro", "farm", "floodlight", "comm", "tower", "garage", "truck",
    "battery", "bank", "food", "central", "roadside", "rail", "yard", "library", "console", "encoding",
}

_FACTS_CACHE: dict | None = None


def load_facts() -> dict[str, dict]:
    global _FACTS_CACHE
    if _FACTS_CACHE is None:
        _FACTS_CACHE = json.loads(FACTS_PATH.read_text(encoding="utf-8"))
    return _FACTS_CACHE


def _parse_word_number(phrase: str) -> int | None:
    tokens = [t.lower() for t in re.split(r"[\s-]+", phrase.strip()) if t]
    if not tokens:
        return None
    total = 0
    current = 0
    for tok in tokens:
        if tok in ONES:
            current += ONES[tok]
        elif tok in TENS:
            current += TENS[tok]
        elif tok == "hundred":
            current = (current or 1) * 100
        elif tok == "thousand":
            total += (current or 1) * 1000
            current = 0
        else:
            return None
    return total + current


def extract_numbers(text: str) -> set[int]:
    """Extract all integer numbers from text, including digits and English number words."""
    nums: set[int] = set()
    # Skip digits attached to identifiers like Cart-1? Actually Cart-1 -> 1 is also in facts, so extracting digits is safe.
    for m in re.finditer(r"\b\d+\b", text):
        nums.add(int(m.group(0)))
    for m in NUM_WORD_PATTERN.finditer(text):
        val = _parse_word_number(m.group(0))
        if val is not None:
            nums.add(val)
    return nums


def format_state(group: str, state: dict | None) -> str | None:
    if not state:
        return None
    progress = state.get("progress")
    carrying = state.get("carrying")
    if progress is None or carrying is None:
        return None
    done, goal = progress
    return f"delivered {done} of {goal} Materials, carrying {carrying} Materials"


def build_messages(group: str, question: str, state: dict | None = None) -> list[dict[str, str]]:
    """Build the system + user messages for v2 training, evaluation, and the game server."""
    facts_db = load_facts()
    if group not in facts_db:
        raise KeyError(f"Unknown v2 group: {group!r}")
    entry = facts_db[group]
    lines = [
        f"Mode: {entry['kind']}",
        f"Task: {entry['task']}",
        "Facts:",
        *[f"- {f['text']}" for f in entry["facts"]],
    ]
    state_line = format_state(group, state)
    if state_line is not None:
        lines.append(f"State: {state_line}")
    lines.append(f"Player: {question.strip()}")
    return [
        {"role": "system", "content": SYSTEM_V2},
        {"role": "user", "content": "\n".join(lines)},
    ]


def is_unanswerable(reply: str) -> bool:
    return bool(UNANSWERABLE_RE.search(reply))


def check_facts(facts_db: dict[str, dict], names: list[str]) -> list[str]:
    errors: list[str] = []
    line_counts: dict[str, int] = {}
    for name in names:
        entry = facts_db.get(name)
        if not entry:
            errors.append(f"{name}: missing from facts.json")
            continue
        kind = entry.get("kind")
        if kind not in ("step", "clarify", "concept"):
            errors.append(f"{name}: invalid kind {kind!r} in facts.json")
        if not str(entry.get("task", "")).strip():
            errors.append(f"{name}: empty task in facts.json")
        facts = entry.get("facts", [])
        if not (4 <= len(facts) <= 8):
            errors.append(f"{name}: has {len(facts)} facts (expected 4-8)")
        for idx, f in enumerate(facts, 1):
            text = str(f.get("text", "")).strip()
            src = str(f.get("source", "")).strip()
            if not text:
                errors.append(f"{name}: fact {idx} has empty text")
            if ":" not in src:
                errors.append(f"{name}: fact {idx} source missing path:line: {src!r}")
            else:
                rel, line_str = src.rsplit(":", 1)
                p = ROOT / rel
                if not p.exists():
                    errors.append(f"{name}: fact {idx} source file missing: {rel}")
                elif not line_str.isdigit():
                    errors.append(f"{name}: fact {idx} source line not a number: {src!r}")
                else:
                    if rel not in line_counts:
                        line_counts[rel] = len(p.read_text(encoding="utf-8").splitlines())
                    ln = int(line_str)
                    if not (1 <= ln <= line_counts[rel]):
                        errors.append(f"{name}: fact {idx} line {ln} out of range for {rel} (1-{line_counts[rel]})")
            if kind == "clarify":
                if m := COMMANDS.search(text):
                    errors.append(f"{name}: clarify fact {idx} names command/code: {m.group(0)!r}")
                if name == "func-return" and re.search(r"\breturns?\b", text, re.I):
                    errors.append(f"{name}: func-return clarify fact {idx} names return")
    return errors


def check_group(name: str, entry: dict, rows: list[dict]) -> list[str]:
    errors: list[str] = []
    kind = entry["kind"]
    if len(rows) != ROWS_PER_GROUP:
        errors.append(f"has {len(rows)} rows (expected {ROWS_PER_GROUP})")

    facts_text = entry["task"] + "\n" + "\n".join(f["text"] for f in entry["facts"])
    fact_nums = extract_numbers(facts_text)
    unanswerable_count = 0

    for i, r in enumerate(rows):
        where = f"row {i + 1}"
        if r.get("kind") != kind:
            errors.append(f"{where}: kind {r.get('kind')!r} != group kind {kind!r}")
        if r.get("origin") not in ("v1", "v2"):
            errors.append(f"{where}: origin must be 'v1' or 'v2', got {r.get('origin')!r}")
        q = str(r.get("question", "")).strip()
        a = str(r.get("reply", "")).strip()
        if not q or not a:
            errors.append(f"{where}: empty question or reply")
            continue
        words = len(a.split())
        if not (8 <= words <= 48):
            errors.append(f"{where}: reply has {words} words (expected 8-48)")
        if COMMON_BAD.search(a):
            errors.append(f"{where}: reply has Arabic, markdown, line break, or tag")
        if kind in ("clarify", "concept"):
            if m := COMMANDS.search(a):
                errors.append(f"{where}: {kind} reply names code/command: {m.group(0)!r}")
        if name == "func-return" and kind == "clarify" and re.search(r"\breturns?\b", a, re.I):
            errors.append(f"{where}: func-return reply names 'return'")
        if kind == "clarify" and "?" not in a:
            errors.append(f"{where}: clarify reply must contain a question mark")

        allowed_nums = set(fact_nums) | extract_numbers(q)
        if name in GATHER_GOALS:
            p = r.get("progress")
            c = r.get("carrying")
            goal = GATHER_GOALS[name]
            if not (isinstance(p, list) and len(p) == 2 and p[1] == goal and isinstance(p[0], int) and 0 <= p[0] < goal and isinstance(c, int) and c >= 0):
                errors.append(f"{where}: invalid progress {p!r} or carrying {c!r} (goal={goal})")
            else:
                done = p[0]
                allowed_nums |= {done, goal, c, goal - done}

        reply_nums = extract_numbers(a)
        extra_nums = sorted(reply_nums - allowed_nums)
        if extra_nums:
            errors.append(f"{where}: reply uses ungrounded number(s) {extra_nums} (allowed: {sorted(allowed_nums)})")

        if is_unanswerable(a):
            unanswerable_count += 1

    if unanswerable_count < 2:
        errors.append(f"only {unanswerable_count} unanswerable row(s) detected (need >= 2)")

    for i in range(len(rows)):
        for j in range(i):
            for field, limit in (("question", 0.9), ("reply", 0.8)):
                s1 = str(rows[i].get(field, "")).lower()
                s2 = str(rows[j].get(field, "")).lower()
                if difflib.SequenceMatcher(None, s1, s2, autojunk=False).ratio() > limit:
                    errors.append(f"rows {j + 1} and {i + 1}: {field} almost identical")
    return errors


def choose_val_indices(name: str, rows: list[dict]) -> set[int]:
    """Pick VAL_PER_GROUP indices with a fixed seed, ensuring they are not all unanswerable."""
    rng = random.Random(f"{SPLIT_SEED}:{name}")
    indices = list(range(len(rows)))
    rng.shuffle(indices)
    picked = indices[:VAL_PER_GROUP]
    if all(is_unanswerable(rows[idx]["reply"]) for idx in picked):
        for cand in indices[VAL_PER_GROUP:]:
            if not is_unanswerable(rows[cand]["reply"]):
                picked[-1] = cand
                break
    return set(picked)


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", help="check one group and write nothing")
    only = parser.parse_args().only

    facts_db = load_facts()
    names = [only] if only else list(facts_db.keys())
    fact_errors = check_facts(facts_db, names)
    if fact_errors:
        print("FACTS ERRORS:")
        for e in fact_errors:
            print(f"  {e}")
        return 1

    failed = False
    seen_replies: dict[str, str] = {}
    campfire_count = 0
    noun_counts: Counter[str] = Counter()
    origin_counts: Counter[str] = Counter()
    splits: dict[str, list[dict]] = {"train": [], "validation": []}

    for name in names:
        path = RAW_V2 / f"{name}.jsonl"
        if not path.exists():
            print(f"{name}: MISSING")
            failed = True
            continue
        rows = [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]
        entry = facts_db[name]
        errors = check_group(name, entry, rows)

        for idx, r in enumerate(rows):
            reply = r.get("reply", "").strip()
            reply_key = reply.lower()
            if reply_key in seen_replies:
                errors.append(f"row {idx + 1}: exact duplicate reply already used in {seen_replies[reply_key]}")
            seen_replies[reply_key] = f"{name}-{idx + 1:02d}"
            if re.search(r"\bcampfires?\b", reply_key):
                campfire_count += 1
            for tok in re.findall(r"[a-z]{3,}", reply_key):
                if tok not in STOPWORDS:
                    noun_counts[tok] += 1
            origin_counts[r.get("origin", "?")] += 1

        print(f"{name}: {len(rows)} rows, {'OK' if not errors else 'FAIL'}", *errors, sep="\n  " if errors else "")
        failed |= bool(errors)

        if not errors and not only:
            val_idx = choose_val_indices(name, rows)
            for idx, r in enumerate(rows):
                state = {"progress": r["progress"], "carrying": r["carrying"]} if name in GATHER_GOALS else None
                msgs = build_messages(name, r["question"], state)
                msgs.append({"role": "assistant", "content": r["reply"].strip()})
                meta = {
                    "id": f"{name}-{idx + 1:02d}",
                    "group": name,
                    "kind": r["kind"],
                    "origin": r["origin"],
                    "source": r.get("source", "synthetic:gemini-4-neon"),
                }
                split = "validation" if idx in val_idx else "train"
                splits[split].append({"messages": msgs, "meta": meta})

    if campfire_count > 3:
        print(f"GLOBAL FAIL: 'campfire' appears in {campfire_count} replies (max 3)")
        failed = True

    if failed:
        print("Not written: fix the failures above.")
        return 1

    if not only:
        for split, items in splits.items():
            out_path = DATA_V2 / f"{split}.jsonl"
            out_path.write_text(
                "".join(json.dumps(x, ensure_ascii=False) + "\n" for x in items),
                encoding="utf-8",
            )
            print(f"{split}: {len(items)}")
        print(f"total: {sum(map(len, splits.values()))}")
        print(f"origins: {dict(origin_counts)}")
        print(f"campfire_replies: {campfire_count}")
        top15 = ", ".join(f"{w}={c}" for w, c in noun_counts.most_common(15))
        print(f"top_15_nouns: {top15}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
