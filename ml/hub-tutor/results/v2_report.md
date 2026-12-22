# HUB Tutor v2 QLoRA Fine-Tuning & Evaluation Report

## 1. Summary

This run fine-tunes `Qwen/Qwen2.5-1.5B-Instruct` on the v2 grounded HUB tutor dataset (`ml/hub-tutor/data/v2/train.jsonl`: 600 rows, `validation.jsonl`: 100 rows) across all 50 mission/concept groups in `ml/hub-tutor/data/v2/facts.json`, and evaluates both the untrained base model and the v2 adapter on a newly authored, frozen 150-question test set (`ml/hub-tutor/data/v2/test_questions.jsonl`, 3 questions per group: 2 answerable, 1 unanswerable).

- **Test file SHA-256:** `dff39b53f26fbc05b8fdb2c20611ceeeb0219106676ebab36a2ec6e036ec98c2`
- **Near-duplicates (>0.85 similarity vs v2 train/val, same group):** `0`
- **Test runs:** `1` untrained base run + `1` v2 tuned run (`2` runs total)
- **Blind grading outputs:** `ml/hub-tutor/results/v2_blind.jsonl` (150 rows, random per-row assignment with `seed=7`) and `ml/hub-tutor/results/v2_blind_key.json` (key withheld from this report).

> **Note:** Automatic checks below measure **form only**, not factual correctness or pedagogical quality. Content grading is left to the separate blind review pass.

---

## 2. Environment & Versions

- **OS:** Windows 11 (native Windows, no WSL)
- **GPU:** NVIDIA GeForce RTX 2060 6 GB (`4688 MiB` free before training; `4637 MiB` free after completion)
- **Python:** `E:\REBOOT-ML\venv\Scripts\python.exe` (CPython `3.12.12`)
- **Model:** `E:\REBOOT-ML\models\qwen2.5-1.5b-instruct` (`Qwen/Qwen2.5-1.5B-Instruct`, revision `989aa7980e4cf806f80c7fef2b1adb7bc71aa306`)
- **Key package versions:**
  - `torch==2.14.1+cu126`
  - `transformers==5.27.1`
  - `peft==0.22.0`
  - `bitsandbytes==0.51.0`
- **Caches / temp paths:** `HF_HOME`, `HF_HUB_CACHE`, `TRANSFORMERS_CACHE`, `TORCH_HOME`, `TEMP`, `TMP` redirected to `E:\REBOOT-ML`. `HF_HUB_DISABLE_TELEMETRY=1`, `report_to="none"`.
- **Windows workaround (`transformers==5.27.1`):** `use_kernels=False` in `from_pretrained()`, `warmup_steps=5`.

---

## 3. Training & Evaluation Settings

### Quantization (identical for training, base eval, and tuned eval)
- 4-bit NF4 (`load_in_4bit=True`, `bnb_4bit_quant_type="nf4"`, `bnb_4bit_use_double_quant=True`, `bnb_4bit_compute_dtype=torch.float16`)

### QLoRA & Optimization (`ml/hub-tutor/train.py`)
- **LoRA:** `r=16`, `lora_alpha=32`, `lora_dropout=0.05`, `bias="none"`, `task_type="CAUSAL_LM"`
- **Target modules:** `q_proj`, `k_proj`, `v_proj`, `o_proj`, `gate_proj`, `up_proj`, `down_proj`
- **Optimizer:** `paged_adamw_8bit`, `weight_decay=0.01`, `lr=1e-4`, cosine LR schedule, `warmup_steps=5`
- **Batching:** `per_device_train_batch_size=1`, `gradient_accumulation_steps=8` (effective batch size 8), `fp16=True`, `bf16=False`, `gradient_checkpointing=True` (`use_reentrant=False`)
- **Epochs / Seed:** `3` epochs (`225` steps, `75` steps/epoch), `seed=42`
- **Loss masking:** Assistant reply tokens only (plus `<|im_end|>\n`); prompt tokens masked with `-100`.
- **Truncation:** None (`max_len=391` on train, `394` on validation; `train_truncated=0`, `val_truncated=0`).
- **Prompt parity:** Verified exact match between `build_dataset_v2.build_messages` and stored messages on all `600` train + `100` validation rows (`--verify-v2-messages`), plus exact match between `train.py` and `evaluate.py` `build_prompt` on all rows.
- **Checkpoint selection:** Lowest `eval_loss` on `ml/hub-tutor/data/v2/validation.jsonl`.

### Evaluation (`ml/hub-tutor/evaluate.py --v2`)
- Prompts built directly via `build_dataset_v2.build_messages(group, question, state)` and `evaluate.build_prompt(tokenizer, messages)`.
- Decoding: greedy (`do_sample=False`), `max_new_tokens=120`.
- Outputs:
  - `ml/hub-tutor/results/v2_base_test.jsonl` & `ml/hub-tutor/results/v2_base_test_summary.json`
  - `ml/hub-tutor/results/v2_tuned_test.jsonl` & `ml/hub-tutor/results/v2_tuned_test_summary.json`
  - `ml/hub-tutor/results/v2_blind.jsonl` & `ml/hub-tutor/results/v2_blind_key.json`

---

## 4. Training Results (Single Run)

- **Steps:** `225` (3 epochs × 75 steps/epoch)
- **Runtime:** `861.73 s` (`14.36 min`, `3.83 s/step`)
- **Mean train loss:** `1.1545`
- **Peak VRAM:** `2908.1 MB` allocated / `4290.0 MB` reserved
- **Best checkpoint:** `E:\REBOOT-ML\checkpoints\v2_3ep\checkpoint-150` (epoch 2)
- **Saved adapter:** `E:\REBOOT-ML\adapters\hub-tutor-v2`
- **Log:** `E:\REBOOT-ML\logs\train_v2.log`

| Epoch | Step | Train Loss (at step) | Validation Loss (`eval_loss`) | Selected |
|------:|-----:|---------------------:|------------------------------:|:--------:|
| 0 (base) | 0 | — | `2.1691` | — |
| 1 | 75 | `1.2849` | `1.3511` | — |
| **2** | **150** | **`0.9526`** | **`1.3069`** | **Best** |
| 3 | 225 | `0.9672` | `1.3709` | — |

---

## 5. Form-Check Tables (`test_questions.jsonl`, 150 rows)

### Overall

| Model | 8–48 Words ↑ | Commands in `clarify`/`concept` ↓ | `?` in `clarify` ↑ | Code/Markdown ↓ | `COMMON_BAD` ↓ | Ungrounded Number ↓ | Hit Token Limit ↓ | Unanswerable Phrase (`answerable=false` / `true`) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Base (4-bit NF4) | `98/150` | `6/72` | `6/36` | `8/150` | `8/150` | `15/150` | `4/150` | `1/50` / `0/100` (`1/150`) |
| Tuned v2 (4-bit NF4 + LoRA) | `150/150` | `1/72` | `36/36` | `2/150` | `0/150` | `4/150` | `0/150` | `48/50` / `0/100` (`48/150`) |

### By Kind

| Kind / Model | Rows | 8–48 Words | Commands | `?` in `clarify` | Code/Markdown | `COMMON_BAD` | Ungrounded Number | Hit Token Limit | Unanswerable Phrase |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `clarify` — Base | 36 | `23/36` | `5/36` | `6/36` | `2/36` | `2/36` | `5/36` | `1/36` | `0/36` |
| `clarify` — Tuned v2 | 36 | `36/36` | `0/36` | `36/36` | `0/36` | `0/36` | `2/36` | `0/36` | `11/36` |
| `concept` — Base | 36 | `13/36` | `1/36` | `0/0` | `1/36` | `1/36` | `2/36` | `3/36` | `1/36` |
| `concept` — Tuned v2 | 36 | `36/36` | `1/36` | `0/0` | `0/36` | `0/36` | `1/36` | `0/36` | `12/36` |
| `step` — Base | 78 | `62/78` | `0/0` | `0/0` | `5/78` | `5/78` | `8/78` | `0/78` | `0/78` |
| `step` — Tuned v2 | 78 | `78/78` | `0/0` | `0/0` | `2/78` | `0/78` | `1/78` | `0/78` | `25/78` |

### Inference Timing & VRAM (RTX 2060 6 GB, 4-bit NF4)

| Run | Rows | Total Gen Time | Mean / Median s/row | Mean New Tokens | Throughput | Peak VRAM (Alloc / Reserved) |
|---|---:|---:|---:|---:|---:|---:|
| Base (4-bit NF4) | 150 | `276.64 s` | `1.84 s` / `1.67 s` | `49.37` | `26.77 tok/s` | `1161.8 MB` / `1182.0 MB` |
| Tuned v2 (4-bit NF4 + LoRA) | 150 | `406.57 s` | `2.71 s` / `2.67 s` | `34.43` | `12.70 tok/s` | `1241.1 MB` / `1308.0 MB` |

---

## 6. Limitations

1. **Known missions, not unseen ones:** Although the 150 test questions are newly authored with `0` near-duplicates (>0.85 similarity against v2 train/val), all 50 mission/concept groups and their `facts.json` entries were present in v2 training. This test measures performance on **known missions with new player phrasings**, not generalization to unseen missions or facts.
2. **Synthetic training data:** Both train/val and test questions were written synthetically rather than collected from live 10–16-year-old players.
3. **Form checks are not content grading:** Automatic metrics check length, command leakage, punctuation, formatting, grounded numbers, and refusal phrases only. Factual accuracy, helpfulness, and tone require the separate blind grading pass on `v2_blind.jsonl`.
4. **Single training run:** One hyperparameter configuration and seed (`seed=42`) was trained; no sweep or multi-seed variance estimate was run.
5. **Unmerged LoRA runtime overhead:** Evaluation ran unmerged PEFT LoRA adapters in 4-bit NF4 bitsandbytes on an RTX 2060, not a merged GGUF/llama.cpp export on target demo hardware.
6. **Greedy decoding only:** Both runs used `do_sample=False` with `max_new_tokens=120`.

## Content grading (added after the run)

Reply counts as good only if it is factually right, answers the player and respects the mode. Grader: gemini-4-neon, sides shuffled. Per-reply grades: `v2_grades.jsonl`.

| | n | Untrained | v2 |
|---|---:|---:|---:|
| All | 150 | 48 | 102 |
| step | 78 | 30 | 62 |
| clarify | 36 | 0 | 23 |
| concept | 36 | 18 | 17 |
| Answer is in the facts | 100 | 47 | 63 |
| Answer is not in the facts | 50 | 1 | 39 |

Pairs: v2 better on 71 questions, worse on 17, both good 31, both bad 31.

Second reader (claude-opus-5-5) graded a random 45 questions before seeing the grades or the key: same verdict on 84 of 90 replies (`v2_grades_second_reader.json`, digits are a, b).

Limits: both graders are AI models, no human has graded this. The trained model's style is recognisable, so the grading is not fully blind. gemini-4-neon also wrote much of the training data. The missions and facts were in training; only the questions are new. Concept replies did not improve: the explanations are mostly right but the comparisons are often senseless.
