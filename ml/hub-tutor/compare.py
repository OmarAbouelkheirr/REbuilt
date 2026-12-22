"""Send the same questions to the local v2 model and to the real cloud HUB; record replies, time and cloud tokens.

Run: ..\\..\\ai-server\\.venv\\Scripts\\python compare.py [--limit N]
Writes results/compare/runs.jsonl (one row per question). Grading is a separate blind step.
"""
from __future__ import annotations

import argparse
import json
import logging
import re
import sys
import time
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from build_dataset_v2 import build_messages, load_facts  # noqa: E402
from chat import http, start_server  # noqa: E402
from cloud_hub import CloudHub  # noqa: E402

OUT = HERE / "results" / "compare"
USAGE_RE = re.compile(r"llm usage: model=(\S+) prompt=(\d+) cached=(\d+) thoughts=(\d+) output=(\d+)")


class UsageCapture(logging.Handler):
    def __init__(self) -> None:
        super().__init__(logging.INFO)
        self.calls: list[dict] = []

    def emit(self, record: logging.LogRecord) -> None:
        m = USAGE_RE.search(record.getMessage())
        if m:
            self.calls.append({"model": m[1], "prompt": int(m[2]), "cached": int(m[3]),
                               "thoughts": int(m[4]), "output": int(m[5])})


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--pause", type=float, default=1.0, help="seconds between cloud calls")
    args = ap.parse_args()

    qs = [json.loads(l) for l in (HERE / "data/v2/test_questions.jsonl").open(encoding="utf-8") if l.strip()]
    if args.limit:
        qs = qs[: args.limit]
    facts = load_facts()
    OUT.mkdir(parents=True, exist_ok=True)
    out_path = OUT / "runs.jsonl"
    done = set()
    if out_path.exists():
        done = {json.loads(l)["id"] for l in out_path.open(encoding="utf-8") if l.strip()}

    cap = UsageCapture()
    ulog = logging.getLogger("app.llm.usage")
    ulog.setLevel(logging.INFO)
    ulog.addHandler(cap)

    proc = start_server()
    cloud = CloudHub()
    try:
        with out_path.open("a", encoding="utf-8") as out:
            for i, q in enumerate(qs, 1):
                if q["id"] in done:
                    continue
                group, state = q["group"], q.get("state")
                msgs = build_messages(group, q["question"], state)
                t = time.perf_counter()
                r = http("/v1/chat/completions", {"messages": msgs, "temperature": 0, "max_tokens": 120})
                local_s = time.perf_counter() - t
                local = r["choices"][0]["message"]["content"].strip()
                lu = r.get("usage", {})

                cap.calls.clear()
                try:
                    cloud_text, cloud_s, rung = cloud.ask(q["question"], cloud.context(group, facts[group]["task"], state))
                except Exception as exc:  # record and continue
                    cloud_text, cloud_s, rung = f"[failed: {type(exc).__name__}: {exc}]", 0.0, None
                time.sleep(0.2)  # let the last usage log line arrive
                row = {
                    "id": q["id"], "group": group, "kind": facts[group]["kind"], "answerable": q["answerable"],
                    "question": q["question"], "state": state, "expect": q["expect"],
                    "local": local, "local_s": round(local_s, 3),
                    "local_tokens": {"prompt": lu.get("prompt_tokens"), "output": lu.get("completion_tokens")},
                    "cloud": cloud_text, "cloud_s": round(cloud_s, 3), "cloud_rung": rung,
                    "cloud_calls": list(cap.calls),
                }
                out.write(json.dumps(row, ensure_ascii=False) + "\n")
                out.flush()
                print(f"{i}/{len(qs)} {q['id']}: local {local_s:.1f}s, cloud {cloud_s:.1f}s, "
                      f"{len(cap.calls)} cloud calls", flush=True)
                time.sleep(args.pause)
    finally:
        if proc is not None:
            proc.terminate()
    return 0


if __name__ == "__main__":
    sys.exit(main())
