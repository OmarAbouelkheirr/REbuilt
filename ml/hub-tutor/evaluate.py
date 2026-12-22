"""Evaluate Qwen2.5-1.5B-Instruct (base or QLoRA adapter) on HUB tutor splits.

Loads the base model in 4-bit NF4 (FP16 compute) identically for base and tuned runs,
generates greedy replies (max_new_tokens=120), saves per-row JSONL and a summary JSON
with form-only automatic checks (counts and denominators per kind and overall).
"""

from __future__ import annotations

import argparse
import json
import os
import re
import statistics
import time
from collections import defaultdict
from pathlib import Path

os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

import torch
from huggingface_hub import HfApi
from peft import PeftModel
from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig

MODEL_ID = "Qwen/Qwen2.5-1.5B-Instruct"

# Copied from ml/hub-tutor/build_dataset.py (COMMANDS regex) because importing
# build_dataset.py requires ai-server's Python packages.
COMMANDS = re.compile(
    r"\brepeat\b|\bfor each\b|\bon error\b|\btry:|\bset \w+ to\b|\bgo to (?:the )?(?:scrap|hub|warehouse|source|dest)"
    r"|\bpick up materials\b|\bdrop all\b|\bif (?:the )?hub is full\b|\bis_night\b|\bwhen nadia returns\b|\bnadia\.\w+"
    r"|\bsay trips\b|\w+\(|[`\[\]{}=]|\w_\w",
    re.I,
)

# Form-only check for code snippets or markdown formatting.
CODE_OR_MARKDOWN = re.compile(
    r"`|\*\*|__|^\s*#{1,6}\s|^\s*(?:[-*+]|\d+\.)\s|\bdef\s+\w+\s*\(|\w+\([^)]*\)",
    re.I | re.M,
)


def build_prompt(tokenizer: AutoTokenizer, messages: list[dict[str, str]]) -> str:
    """Render system + user messages with the model's chat template."""
    return tokenizer.apply_chat_template(
        messages[:2], tokenize=False, add_generation_prompt=True
    )


def extract_question(user_content: str) -> str:
    if "\nPlayer: " in user_content:
        return user_content.rsplit("\nPlayer: ", 1)[-1].strip()
    return user_content.strip()


def resolve_model_revision(model_id: str) -> str:
    try:
        info = HfApi().model_info(model_id)
        return info.sha or "unknown"
    except Exception:
        return "unknown"


def check_reply(reply: str, help_rung: int | None, hit_token_limit: bool) -> dict[str, bool | None]:
    words = len(reply.split())
    return {
        "names_command_rung12": bool(COMMANDS.search(reply)) if help_rung in (1, 2) else None,
        "words_8_48": 8 <= words <= 48,
        "question_rung1": ("?" in reply) if help_rung == 1 else None,
        "code_or_markdown": bool(CODE_OR_MARKDOWN.search(reply)),
        "hit_token_limit": hit_token_limit,
    }


def summarize_checks(rows: list[dict]) -> dict:
    metric_names = [
        "names_command_rung12",
        "words_8_48",
        "question_rung1",
        "code_or_markdown",
        "hit_token_limit",
    ]

    def agg(subset: list[dict]) -> dict:
        out = {"n": len(subset)}
        for m in metric_names:
            vals = [r["checks"][m] for r in subset if r["checks"][m] is not None]
            out[m] = {"count": sum(1 for v in vals if v), "denom": len(vals)}
        return out

    by_kind: dict[str, list[dict]] = defaultdict(list)
    for r in rows:
        by_kind[r["kind"]].append(r)

    return {
        "overall": agg(rows),
        "by_kind": {k: agg(by_kind[k]) for k in sorted(by_kind)},
    }


def check_reply_v2(
    b2,
    group: str,
    kind: str,
    question: str,
    state: dict | None,
    reply: str,
    hit_token_limit: bool,
) -> dict:
    facts_db = b2.load_facts()
    entry = facts_db[group]
    facts_text = entry["task"] + "\n" + "\n".join(f["text"] for f in entry["facts"])
    allowed_nums = b2.extract_numbers(facts_text) | b2.extract_numbers(question)
    if state and state.get("progress") is not None and state.get("carrying") is not None:
        done, goal = state["progress"]
        carrying = state["carrying"]
        allowed_nums |= {int(done), int(goal), int(carrying), int(goal) - int(done)}
    reply_nums = b2.extract_numbers(reply)
    extra_nums = sorted(reply_nums - allowed_nums)

    words = len(reply.split())
    if kind in ("clarify", "concept"):
        has_cmd = bool(b2.COMMANDS.search(reply))
        if group == "func-return" and kind == "clarify" and re.search(r"\breturns?\b", reply, re.I):
            has_cmd = True
    else:
        has_cmd = None

    return {
        "word_count": words,
        "words_8_48": 8 <= words <= 48,
        "names_command_clarify_concept": has_cmd,
        "question_clarify": ("?" in reply) if kind == "clarify" else None,
        "code_or_markdown": bool(CODE_OR_MARKDOWN.search(reply)),
        "common_bad": bool(b2.COMMON_BAD.search(reply)),
        "extra_numbers": extra_nums,
        "ungrounded_number": bool(extra_nums),
        "hit_token_limit": hit_token_limit,
        "unanswerable_phrase": bool(b2.is_unanswerable(reply)),
    }


def summarize_checks_v2(rows: list[dict]) -> dict:
    metric_names = [
        "words_8_48",
        "names_command_clarify_concept",
        "question_clarify",
        "code_or_markdown",
        "common_bad",
        "ungrounded_number",
        "hit_token_limit",
        "unanswerable_phrase",
    ]

    def agg(subset: list[dict]) -> dict:
        out = {"n": len(subset)}
        for m in metric_names:
            vals = [r["checks"][m] for r in subset if r["checks"][m] is not None]
            out[m] = {"count": sum(1 for v in vals if v), "denom": len(vals)}
        return out

    by_kind: dict[str, list[dict]] = defaultdict(list)
    by_answerable: dict[str, list[dict]] = defaultdict(list)
    for r in rows:
        by_kind[r["kind"]].append(r)
        if r.get("answerable") is not None:
            by_answerable[str(bool(r["answerable"])).lower()].append(r)

    return {
        "overall": agg(rows),
        "by_kind": {k: agg(by_kind[k]) for k in sorted(by_kind)},
        "by_answerable": {k: agg(by_answerable[k]) for k in sorted(by_answerable)},
    }


def load_model_4bit(model_id: str, adapter_path: str | None):
    bnb_config = BitsAndBytesConfig(
        load_in_4bit=True,
        bnb_4bit_quant_type="nf4",
        bnb_4bit_use_double_quant=True,
        bnb_4bit_compute_dtype=torch.float16,
    )
    tokenizer = AutoTokenizer.from_pretrained(model_id, trust_remote_code=False)
    model = AutoModelForCausalLM.from_pretrained(
        model_id,
        quantization_config=bnb_config,
        device_map={"": 0},
        dtype=torch.float16,
        use_kernels=False,
        trust_remote_code=False,
    )
    if adapter_path:
        model = PeftModel.from_pretrained(model, adapter_path)
    model.eval()
    return model, tokenizer


def main() -> int:
    parser = argparse.ArgumentParser(description="Evaluate HUB tutor model on a JSONL split.")
    parser.add_argument("--split", required=True, help="Path to JSONL split (validation.jsonl or test.jsonl)")
    parser.add_argument("--out-jsonl", required=True, help="Output per-row JSONL path")
    parser.add_argument("--out-summary", required=True, help="Output summary JSON path")
    parser.add_argument("--model-id", default=MODEL_ID, help="Hugging Face model ID or local model directory")
    parser.add_argument("--model-revision", default=None, help="Explicit model revision SHA (used when loading local snapshot)")
    parser.add_argument("--adapter", default=None, help="Optional path to LoRA adapter directory")
    parser.add_argument("--max-new-tokens", type=int, default=120)
    parser.add_argument("--v2", action="store_true", help="Use build_dataset_v2.build_messages and v2 form checks")
    args = parser.parse_args()

    b2 = None
    facts_db = None
    if args.v2:
        import sys
        here = str(Path(__file__).resolve().parent)
        if here not in sys.path:
            sys.path.insert(0, here)
        import build_dataset_v2 as b2
        facts_db = b2.load_facts()

    split_path = Path(args.split)
    out_jsonl = Path(args.out_jsonl)
    out_summary = Path(args.out_summary)
    out_jsonl.parent.mkdir(parents=True, exist_ok=True)
    out_summary.parent.mkdir(parents=True, exist_ok=True)

    rows = [
        json.loads(line)
        for line in split_path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]

    revision = args.model_revision or (
        "local" if Path(args.model_id).exists() else resolve_model_revision(args.model_id)
    )
    print(f"Loading {args.model_id} (revision={revision}) adapter={args.adapter or 'none'} in 4-bit NF4...")
    if torch.cuda.is_available():
        torch.cuda.reset_peak_memory_stats()

    t_load0 = time.perf_counter()
    model, tokenizer = load_model_4bit(args.model_id, args.adapter)
    load_seconds = time.perf_counter() - t_load0
    print(f"Loaded in {load_seconds:.2f}s. Evaluating {len(rows)} rows from {split_path}...")

    eos_ids = set()
    if tokenizer.eos_token_id is not None:
        eos_ids.add(int(tokenizer.eos_token_id))
    gen_eos = model.generation_config.eos_token_id
    if isinstance(gen_eos, int):
        eos_ids.add(gen_eos)
    elif isinstance(gen_eos, (list, tuple)):
        eos_ids.update(int(x) for x in gen_eos)

    # Clear sampling parameters for clean greedy generation
    model.generation_config.do_sample = False
    model.generation_config.temperature = None
    model.generation_config.top_p = None
    model.generation_config.top_k = None

    results: list[dict] = []
    t_all0 = time.perf_counter()

    with torch.inference_mode():
        for idx, row in enumerate(rows, start=1):
            if args.v2:
                if "messages" in row and "meta" in row:
                    rid = row["meta"]["id"]
                    group = row["meta"]["group"]
                    question = extract_question(row["messages"][1]["content"])
                    state = None
                    answerable = None
                    expect = None
                    reference = row["messages"][2]["content"].strip()
                    messages = row["messages"]
                    built_messages = b2.build_messages(group, question, state)
                    assert messages[:2] == built_messages, f"v2 build_messages mismatch on {rid}"
                else:
                    rid = row["id"]
                    group = row["group"]
                    question = row["question"]
                    state = row.get("state")
                    answerable = row.get("answerable")
                    expect = row.get("expect")
                    reference = None
                    messages = b2.build_messages(group, question, state)
                kind = facts_db[group]["kind"]
                prompt = build_prompt(tokenizer, messages)
            else:
                messages = row["messages"]
                meta = row["meta"]
                rid = meta["id"]
                group = meta["group"]
                kind = meta["kind"]
                question = extract_question(messages[1]["content"])
                state = None
                answerable = None
                expect = None
                reference = messages[2]["content"].strip()
                prompt = build_prompt(tokenizer, messages)

            inputs = tokenizer(prompt, return_tensors="pt", add_special_tokens=False).to(model.device)
            prompt_len = inputs["input_ids"].shape[1]

            if torch.cuda.is_available():
                torch.cuda.synchronize()
            t0 = time.perf_counter()
            out_ids = model.generate(
                **inputs,
                do_sample=False,
                max_new_tokens=args.max_new_tokens,
                pad_token_id=tokenizer.pad_token_id or tokenizer.eos_token_id,
            )
            if torch.cuda.is_available():
                torch.cuda.synchronize()
            dt = time.perf_counter() - t0

            gen_ids = out_ids[0, prompt_len:]
            new_tokens = int(gen_ids.shape[0])
            last_tok = int(gen_ids[-1].item()) if new_tokens > 0 else -1
            hit_limit = (new_tokens >= args.max_new_tokens) and (last_tok not in eos_ids)
            reply = tokenizer.decode(gen_ids, skip_special_tokens=True).strip()

            if args.v2:
                checks = check_reply_v2(b2, group, kind, question, state, reply, hit_limit)
                record = {
                    "id": rid,
                    "group": group,
                    "kind": kind,
                    "question": question,
                    "state": state,
                    "answerable": answerable,
                    "expect": expect,
                    "reply": reply,
                    "new_tokens": new_tokens,
                    "seconds": round(dt, 4),
                    "checks": checks,
                }
                if reference is not None:
                    record["reference"] = reference
            else:
                checks = check_reply(reply, meta.get("help_rung"), hit_limit)
                record = {
                    "id": rid,
                    "group": group,
                    "kind": kind,
                    "help_rung": meta.get("help_rung"),
                    "question": question,
                    "reference": reference,
                    "reply": reply,
                    "new_tokens": new_tokens,
                    "seconds": round(dt, 4),
                    "checks": checks,
                }
            results.append(record)
            if idx % 10 == 0 or idx == len(rows):
                print(f"  [{idx}/{len(rows)}] id={rid} tokens={new_tokens} time={dt:.2f}s")

    total_seconds = time.perf_counter() - t_all0
    peak_alloc_mb = (
        round(torch.cuda.max_memory_allocated() / (1024 * 1024), 1)
        if torch.cuda.is_available()
        else 0.0
    )
    peak_reserved_mb = (
        round(torch.cuda.max_memory_reserved() / (1024 * 1024), 1)
        if torch.cuda.is_available()
        else 0.0
    )

    out_jsonl.write_text(
        "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in results),
        encoding="utf-8",
    )

    total_new_tokens = sum(r["new_tokens"] for r in results)
    per_row_sec = [r["seconds"] for r in results]
    per_row_tok = [r["new_tokens"] for r in results]

    summary = {
        "model_id": args.model_id,
        "model_revision": revision,
        "adapter": str(args.adapter) if args.adapter else None,
        "split": str(split_path),
        "num_rows": len(results),
        "decoding": {
            "do_sample": False,
            "max_new_tokens": args.max_new_tokens,
        },
        "quantization": {
            "load_in_4bit": True,
            "bnb_4bit_quant_type": "nf4",
            "bnb_4bit_use_double_quant": True,
            "bnb_4bit_compute_dtype": "float16",
        },
        "timing": {
            "load_seconds": round(load_seconds, 2),
            "total_generation_seconds": round(total_seconds, 2),
            "mean_seconds_per_row": round(statistics.mean(per_row_sec), 4),
            "median_seconds_per_row": round(statistics.median(per_row_sec), 4),
            "total_new_tokens": total_new_tokens,
            "mean_new_tokens": round(statistics.mean(per_row_tok), 2),
            "tokens_per_second": round(total_new_tokens / total_seconds, 2) if total_seconds > 0 else 0.0,
        },
        "vram_mb": {
            "peak_allocated": peak_alloc_mb,
            "peak_reserved": peak_reserved_mb,
        },
        "checks": summarize_checks_v2(results) if args.v2 else summarize_checks(results),
    }

    out_summary.write_text(json.dumps(summary, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Saved {out_jsonl} and {out_summary}")
    print(f"Total gen time: {total_seconds:.2f}s | {summary['timing']['tokens_per_second']} tok/s | Peak VRAM alloc={peak_alloc_mb} MB reserved={peak_reserved_mb} MB")
    print("Overall form checks:")
    for k, v in summary["checks"]["overall"].items():
        if k == "n":
            continue
        print(f"  {k}: {v['count']}/{v['denom']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
