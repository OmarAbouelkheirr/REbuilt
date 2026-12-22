"""QLoRA fine-tuning of Qwen/Qwen2.5-1.5B-Instruct on HUB tutor data.

Computes cross-entropy loss ONLY on assistant reply tokens (including the assistant
end-of-turn token), verifies prompt parity with evaluate.py, logs unmasked labels for
sample rows, and selects the best checkpoint by validation loss.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import random
import shutil
import time
from pathlib import Path

os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

import numpy as np
import torch
from huggingface_hub import HfApi
from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training
from torch.utils.data import Dataset
from transformers import (
    AutoModelForCausalLM,
    AutoTokenizer,
    BitsAndBytesConfig,
    Trainer,
    TrainerCallback,
    TrainingArguments,
)

from evaluate import MODEL_ID, build_prompt

LORA_TARGET_MODULES = [
    "q_proj",
    "k_proj",
    "v_proj",
    "o_proj",
    "gate_proj",
    "up_proj",
    "down_proj",
]


def set_seed(seed: int) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed)


def resolve_model_revision(model_id: str) -> str:
    try:
        info = HfApi().model_info(model_id)
        return info.sha or "unknown"
    except Exception:
        return "unknown"


class AssistantOnlyChatDataset(Dataset):
    """Tokenizes chat rows so labels are -100 on all prompt tokens and active only on assistant reply tokens."""

    def __init__(self, jsonl_path: Path, tokenizer: AutoTokenizer, max_seq_len: int | None = None):
        self.rows = [
            json.loads(line)
            for line in jsonl_path.read_text(encoding="utf-8").splitlines()
            if line.strip()
        ]
        self.examples: list[dict] = []
        self.truncated = 0
        self.max_len_seen = 0
        self.prompt_parity_checked = 0

        for row in self.rows:
            messages = row["messages"]
            train_prompt = tokenizer.apply_chat_template(
                messages[:2], tokenize=False, add_generation_prompt=True
            )
            eval_prompt = build_prompt(tokenizer, messages)
            assert train_prompt == eval_prompt, f"Prompt mismatch on {row['meta']['id']}"
            self.prompt_parity_checked += 1

            full_text = tokenizer.apply_chat_template(
                messages, tokenize=False, add_generation_prompt=False
            )
            assert full_text.startswith(train_prompt), (
                f"Chat template full_text does not start with prompt_text on {row['meta']['id']}"
            )
            assistant_suffix = full_text[len(train_prompt):]

            prompt_ids = tokenizer.encode(train_prompt, add_special_tokens=False)
            assistant_ids = tokenizer.encode(assistant_suffix, add_special_tokens=False)

            input_ids = prompt_ids + assistant_ids
            labels = [-100] * len(prompt_ids) + assistant_ids

            self.max_len_seen = max(self.max_len_seen, len(input_ids))
            if max_seq_len is not None and len(input_ids) > max_seq_len:
                input_ids = input_ids[:max_seq_len]
                labels = labels[:max_seq_len]
                self.truncated += 1

            self.examples.append(
                {
                    "id": row["meta"]["id"],
                    "input_ids": input_ids,
                    "attention_mask": [1] * len(input_ids),
                    "labels": labels,
                    "reference": messages[2]["content"].strip(),
                }
            )

    def __len__(self) -> int:
        return len(self.examples)

    def __getitem__(self, idx: int) -> dict[str, list[int]]:
        ex = self.examples[idx]
        return {
            "input_ids": ex["input_ids"],
            "attention_mask": ex["attention_mask"],
            "labels": ex["labels"],
        }


class PadCollator:
    def __init__(self, pad_token_id: int):
        self.pad_token_id = pad_token_id

    def __call__(self, features: list[dict[str, list[int]]]) -> dict[str, torch.Tensor]:
        max_len = max(len(f["input_ids"]) for f in features)
        input_ids, attention_mask, labels = [], [], []
        for f in features:
            pad = max_len - len(f["input_ids"])
            input_ids.append(f["input_ids"] + [self.pad_token_id] * pad)
            attention_mask.append(f["attention_mask"] + [0] * pad)
            labels.append(f["labels"] + [-100] * pad)
        return {
            "input_ids": torch.tensor(input_ids, dtype=torch.long),
            "attention_mask": torch.tensor(attention_mask, dtype=torch.long),
            "labels": torch.tensor(labels, dtype=torch.long),
        }


class StepTimingCallback(TrainerCallback):
    def __init__(self):
        self.step_times: list[float] = []
        self._last_time: float | None = None

    def on_train_begin(self, args, state, control, **kwargs):
        self._last_time = time.perf_counter()

    def on_step_end(self, args, state, control, **kwargs):
        now = time.perf_counter()
        if self._last_time is not None:
            self.step_times.append(now - self._last_time)
        self._last_time = now


def main() -> int:
    parser = argparse.ArgumentParser(description="QLoRA fine-tuning for HUB tutor.")
    parser.add_argument("--train-file", default="ml/hub-tutor/data/train.jsonl")
    parser.add_argument("--val-file", default="ml/hub-tutor/data/validation.jsonl")
    parser.add_argument("--output-dir", required=True, help="Checkpoint directory (on E:\\REBOOT-ML\\checkpoints\\...)")
    parser.add_argument("--best-adapter-dir", default=None, help="Where to save best adapter (on E:\\REBOOT-ML\\adapters\\...)")
    parser.add_argument("--summary-out", required=True, help="Path to write JSON training summary")
    parser.add_argument("--model-id", default=MODEL_ID, help="Hugging Face model ID or local model directory")
    parser.add_argument("--model-revision", default=None, help="Explicit model revision SHA (used when loading local snapshot)")
    parser.add_argument("--lora-r", type=int, default=16)
    parser.add_argument("--lora-alpha", type=int, default=32)
    parser.add_argument("--lora-dropout", type=float, default=0.05)
    parser.add_argument("--lr", type=float, default=1e-4)
    parser.add_argument("--batch-size", type=int, default=1)
    parser.add_argument("--grad-accum", type=int, default=8)
    parser.add_argument("--epochs", type=float, default=3.0)
    parser.add_argument("--max-steps", type=int, default=-1, help="Set >0 for a short trial run (e.g. 30)")
    parser.add_argument("--max-seq-len", type=int, default=None)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--verify-v2-messages", action="store_true", help="Assert row messages match build_dataset_v2.build_messages")
    args = parser.parse_args()

    set_seed(args.seed)
    revision = args.model_revision or (
        "local" if Path(args.model_id).exists() else resolve_model_revision(args.model_id)
    )
    print(f"Model: {args.model_id} (revision={revision})")

    tokenizer = AutoTokenizer.from_pretrained(args.model_id, trust_remote_code=False)
    if tokenizer.pad_token_id is None:
        tokenizer.pad_token = tokenizer.eos_token

    train_ds = AssistantOnlyChatDataset(Path(args.train_file), tokenizer, max_seq_len=args.max_seq_len)
    val_ds = AssistantOnlyChatDataset(Path(args.val_file), tokenizer, max_seq_len=args.max_seq_len)

    if args.verify_v2_messages:
        import re as _re
        import sys as _sys
        here = str(Path(__file__).resolve().parent)
        if here not in _sys.path:
            _sys.path.insert(0, here)
        import build_dataset_v2 as b2
        _state_re = _re.compile(r"^State: delivered (\d+) of (\d+) Materials, carrying (\d+) Materials$", _re.M)
        for split_name, ds in (("train", train_ds), ("val", val_ds)):
            for row in ds.rows:
                group = row["meta"]["group"]
                user_content = row["messages"][1]["content"]
                question = user_content.rsplit("\nPlayer: ", 1)[-1].strip()
                m = _state_re.search(user_content)
                state = {"progress": [int(m.group(1)), int(m.group(2))], "carrying": int(m.group(3))} if m else None
                rebuilt = b2.build_messages(group, question, state)
                assert row["messages"][:2] == rebuilt, f"build_messages mismatch in {split_name} row {row['meta']['id']}"
        print(f"Verified build_dataset_v2.build_messages parity on all {len(train_ds)} train + {len(val_ds)} val rows.")

    print(
        f"Train rows: {len(train_ds)} (max_len={train_ds.max_len_seen}, truncated={train_ds.truncated}, "
        f"prompt_parity_checked={train_ds.prompt_parity_checked})"
    )
    print(
        f"Val rows:   {len(val_ds)} (max_len={val_ds.max_len_seen}, truncated={val_ds.truncated}, "
        f"prompt_parity_checked={val_ds.prompt_parity_checked})"
    )

    # Proof of assistant-only loss masking: decode unmasked labels of first 3 train examples
    label_proof = []
    print("\n--- Proof of assistant-only label masking (first 3 train examples) ---")
    for i in range(min(3, len(train_ds))):
        ex = train_ds.examples[i]
        unmasked_ids = [t for t in ex["labels"] if t != -100]
        masked_count = sum(1 for t in ex["labels"] if t == -100)
        decoded_unmasked = tokenizer.decode(unmasked_ids, skip_special_tokens=False)
        print(f"[{ex['id']}] total_tokens={len(ex['input_ids'])} masked_prompt={masked_count} unmasked_assistant={len(unmasked_ids)}")
        print(f"  decoded unmasked labels: {decoded_unmasked!r}")
        print(f"  expected reference:      {ex['reference']!r}")
        label_proof.append(
            {
                "id": ex["id"],
                "total_tokens": len(ex["input_ids"]),
                "masked_prompt_tokens": masked_count,
                "unmasked_assistant_tokens": len(unmasked_ids),
                "decoded_unmasked_labels": decoded_unmasked,
                "reference": ex["reference"],
            }
        )
    print("--- End masking proof ---\n")

    bnb_config = BitsAndBytesConfig(
        load_in_4bit=True,
        bnb_4bit_quant_type="nf4",
        bnb_4bit_use_double_quant=True,
        bnb_4bit_compute_dtype=torch.float16,
    )

    if torch.cuda.is_available():
        torch.cuda.reset_peak_memory_stats()

    model = AutoModelForCausalLM.from_pretrained(
        args.model_id,
        quantization_config=bnb_config,
        device_map={"": 0},
        dtype=torch.float16,
        use_kernels=False,
        trust_remote_code=False,
    )
    model.config.use_cache = False
    model = prepare_model_for_kbit_training(
        model,
        use_gradient_checkpointing=True,
        gradient_checkpointing_kwargs={"use_reentrant": False},
    )

    lora_config = LoraConfig(
        r=args.lora_r,
        lora_alpha=args.lora_alpha,
        lora_dropout=args.lora_dropout,
        target_modules=LORA_TARGET_MODULES,
        bias="none",
        task_type="CAUSAL_LM",
    )
    model = get_peft_model(model, lora_config)
    model.print_trainable_parameters()

    is_trial = args.max_steps > 0
    out_dir = Path(args.output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    training_args = TrainingArguments(
        output_dir=str(out_dir),
        num_train_epochs=args.epochs,
        max_steps=args.max_steps,
        per_device_train_batch_size=args.batch_size,
        per_device_eval_batch_size=1,
        gradient_accumulation_steps=args.grad_accum,
        learning_rate=args.lr,
        lr_scheduler_type="cosine",
        warmup_steps=5,
        weight_decay=0.01,
        optim="paged_adamw_8bit",
        fp16=True,
        bf16=False,
        gradient_checkpointing=True,
        gradient_checkpointing_kwargs={"use_reentrant": False},
        logging_strategy="steps",
        logging_steps=5,
        eval_strategy="no" if is_trial else "epoch",
        save_strategy="no" if is_trial else "epoch",
        load_best_model_at_end=not is_trial,
        metric_for_best_model="eval_loss",
        greater_is_better=False,
        save_total_limit=3,
        seed=args.seed,
        data_seed=args.seed,
        report_to="none",
        dataloader_pin_memory=False,
        remove_unused_columns=False,
    )

    timing_cb = StepTimingCallback()
    trainer = Trainer(
        model=model,
        args=training_args,
        train_dataset=train_ds,
        eval_dataset=val_ds,
        data_collator=PadCollator(tokenizer.pad_token_id),
        callbacks=[timing_cb],
    )

    # Measure initial (epoch 0) validation loss before any gradient steps
    init_eval = trainer.evaluate()
    print(f"Initial (epoch 0) validation loss: {init_eval['eval_loss']:.4f}")

    t0 = time.perf_counter()
    train_result = trainer.train()
    train_seconds = time.perf_counter() - t0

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

    steps_completed = trainer.state.global_step
    sec_per_step = train_seconds / steps_completed if steps_completed > 0 else 0.0
    steps_per_epoch = math.ceil(len(train_ds) / (args.batch_size * args.grad_accum))
    projected_3ep_steps = steps_per_epoch * 3
    projected_3ep_minutes = (sec_per_step * projected_3ep_steps) / 60.0

    best_adapter_saved = None
    if not is_trial and args.best_adapter_dir:
        best_dir = Path(args.best_adapter_dir)
        if best_dir.exists():
            shutil.rmtree(best_dir)
        best_dir.mkdir(parents=True, exist_ok=True)
        trainer.model.save_pretrained(str(best_dir))
        tokenizer.save_pretrained(str(best_dir))
        best_adapter_saved = str(best_dir)
        print(f"Saved best adapter (from {trainer.state.best_model_checkpoint}, eval_loss={trainer.state.best_metric:.4f}) to {best_dir}")

    summary = {
        "mode": "trial" if is_trial else "full",
        "model_id": args.model_id,
        "model_revision": revision,
        "seed": args.seed,
        "hyperparams": {
            "lora_r": args.lora_r,
            "lora_alpha": args.lora_alpha,
            "lora_dropout": args.lora_dropout,
            "target_modules": LORA_TARGET_MODULES,
            "lr": args.lr,
            "batch_size": args.batch_size,
            "grad_accum": args.grad_accum,
            "effective_batch_size": args.batch_size * args.grad_accum,
            "epochs": args.epochs,
            "max_steps": args.max_steps,
            "max_seq_len": args.max_seq_len,
            "optim": "paged_adamw_8bit",
            "fp16": True,
            "bf16": False,
            "gradient_checkpointing": True,
        },
        "dataset": {
            "train_rows": len(train_ds),
            "val_rows": len(val_ds),
            "train_max_seq_len": train_ds.max_len_seen,
            "val_max_seq_len": val_ds.max_len_seen,
            "train_truncated": train_ds.truncated,
            "val_truncated": val_ds.truncated,
            "prompt_parity_checked_train": train_ds.prompt_parity_checked,
            "prompt_parity_checked_val": val_ds.prompt_parity_checked,
        },
        "label_masking_proof": label_proof,
        "initial_eval_loss": round(float(init_eval["eval_loss"]), 4),
        "train_runtime_seconds": round(train_seconds, 2),
        "steps_completed": steps_completed,
        "seconds_per_step": round(sec_per_step, 3),
        "steps_per_epoch": steps_per_epoch,
        "projected_3_epochs_steps": projected_3ep_steps,
        "projected_3_epochs_minutes": round(projected_3ep_minutes, 2),
        "train_loss": round(float(train_result.training_loss), 4),
        "best_model_checkpoint": trainer.state.best_model_checkpoint,
        "best_eval_loss": round(float(trainer.state.best_metric), 4) if trainer.state.best_metric is not None else None,
        "best_adapter_dir": best_adapter_saved,
        "vram_mb": {
            "peak_allocated": peak_alloc_mb,
            "peak_reserved": peak_reserved_mb,
        },
        "log_history": trainer.state.log_history,
    }

    summary_path = Path(args.summary_out)
    summary_path.parent.mkdir(parents=True, exist_ok=True)
    summary_path.write_text(json.dumps(summary, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(
        f"Done ({summary['mode']}): steps={steps_completed} runtime={train_seconds:.1f}s "
        f"({sec_per_step:.2f}s/step) projected_3ep={projected_3ep_minutes:.1f}min "
        f"peak_vram_alloc={peak_alloc_mb}MB peak_vram_reserved={peak_reserved_mb}MB"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
