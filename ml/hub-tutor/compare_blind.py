"""Make a blind A/B grading file from results/compare/runs.jsonl (local vs cloud in random order).

Writes results/compare/blind.jsonl (what the grader sees) and blind_key.json (kept away from the grader).
"""
from __future__ import annotations

import json
import random
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from build_dataset_v2 import load_facts  # noqa: E402

OUT = HERE / "results" / "compare"


def main() -> int:
    facts = load_facts()
    rows = [json.loads(l) for l in (OUT / "runs.jsonl").open(encoding="utf-8") if l.strip()]
    rng = random.Random(20261222)
    key, blind = {}, []
    for r in rows:
        local_first = rng.random() < 0.5
        a, b = (r["local"], r["cloud"]) if local_first else (r["cloud"], r["local"])
        key[r["id"]] = {"a": "local" if local_first else "cloud", "b": "cloud" if local_first else "local"}
        f = facts[r["group"]]
        blind.append({
            "id": r["id"], "mode": f["kind"], "task": f["task"], "facts": [x["text"] for x in f["facts"]],
            "state": r["state"], "question": r["question"], "answerable_from_facts": r["answerable"],
            "expect": r["expect"], "a": a, "b": b,
        })
    with (OUT / "blind.jsonl").open("w", encoding="utf-8") as fh:
        for x in blind:
            fh.write(json.dumps(x, ensure_ascii=False) + "\n")
    (OUT / "blind_key.json").write_text(json.dumps(key, indent=1), encoding="utf-8")
    print(f"{len(blind)} blind rows written")
    return 0


if __name__ == "__main__":
    sys.exit(main())
