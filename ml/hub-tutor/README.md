# HUB Tutor — REBOOT's own small model

Experimental. **Not wired into the game yet.** The live HUB still runs on the cloud (`ai-server/`).

We fine-tuned a small open model, Qwen2.5-1.5B-Instruct, with QLoRA. Its job is the **easy, repetitive** HUB questions:
- "what do I do now?"
- mission facts
- first-level help in coding lessons
- saying "I don't know" without inventing anything

It is meant to run **beside** the cloud HUB, not replace it. It answers in about 1–2 s on a CPU, the GGUF file is about 1 GB, and it needs no GPU and no internet connection.

## At a glance

| | |
|---|---|
| Base model | `Qwen/Qwen2.5-1.5B-Instruct` @ `989aa7980e4cf806f80c7fef2b1adb7bc71aa306` |
| Method | QLoRA: 4-bit NF4, FP16 compute, LoRA r16 / α32 / dropout 0.05 on q, k, v, o, gate, up and down projections |
| Data (v2) | 600 train and 100 validation rows over 50 mission and concept groups, English only |
| Training | 3 epochs, LR 1e-4, effective batch 8, seed 42, loss on the assistant reply only; best checkpoint by validation loss (epoch 2) |
| Hardware | RTX 2060 6 GB: **14.4 min**, 4.3 GB peak VRAM |
| Output | LoRA adapter, plus a merged Q4_K_M GGUF (986 MB) for llama.cpp |
| Result (blind test, 150 new questions) | Good replies **32% → 68%** (base → tuned) |
| Speed (CPU, i5-12400F, 4 threads) | Median **1.6 s** per reply |

## Role: what it answers and what it leaves to the cloud

| Local model | Cloud HUB |
|---|---|
| "What do I do now?" and next steps | Hints and solutions (hint ladder rungs 2–4) |
| Mission facts: costs, power, hotkeys, who and where | Reading and debugging player code |
| Rung-1 "what does this lesson want?" | Programming concepts and analogies |
| "I don't have that detail" without inventing | Arabic, open-ended questions, anything that needs game tools |

Design rule: **the model never calls tools or does arithmetic.** Deterministic code builds a short prompt. In v2 that prompt holds the mode, the task, the mission facts, an optional state line, and the player's question. This is `build_messages()` in `build_dataset_v2.py`, shared by training, evaluation and the chat script.

## How we got here

### v1: style only (12 lessons + 17 guides + 8 concepts, 500 rows)
- Data: 22 hand-written seeds. Gemini Neon then generated 500 rows. We rewrote 54 rung-2 replies that leaked solutions.
- Form improved a lot: commands named in rung 1–2 replies fell 14/50 → 2/50, questions in rung 1 rose 1/20 → 18/20, and code in replies fell 6 → 0.
- Content barely moved: manual grade 22 → 29 of 74. **On unseen missions the model invented facts.** That led to v2.

### v2: facts in the prompt
- `data/v2/facts.json` has 50 groups (26 step, 12 clarify, 12 concept). Each group has 4–8 facts, and every fact is traced to a source line in the game code, such as `missions.ts`.
- Each group has 14 rows (700 in total): 315 reused from v1 and 385 new. 124 replies were hand-corrected. A builder check rejects any number in a reply that does not appear in the facts.
- The test set has 150 new questions, 3 per group, one of which is unanswerable on purpose.

**Validation loss:** 2.17 → 1.35 → **1.31** (epoch 2, kept) → 1.37.

**Blind content grading** (Gemini Neon graded, randomized A/B order). A reply counts as good when it is correct, helpful, and follows the mode rule.

| Subset | Base | Tuned |
|---|---:|---:|
| **All (150)** | 48 (32%) | **102 (68%)** |
| Step / facts (78) | 30 | **62** |
| Clarify (36) | 0 | **23** |
| Concept (36) | 18 | 17 |
| Unanswerable, admitted correctly (50) | 1 | **39** |

**Automatic form checks, base → tuned:**

| Check | Base | Tuned |
|---|---:|---:|
| Replies of 8–48 words | 98/150 | **150/150** |
| Unanswerable questions admitted | 1/50 | **48/50** (0 false admits) |
| Replies with ungrounded numbers | 15 | **4** |

**Grading reliability:** a second blind reader graded 45 questions and agreed on 84 of 90 replies.

**Overlap:** 27 test questions are close paraphrases of training questions. On the other 123, the improvement still holds: **32% → 63%**.

### Error analysis
[`V2_ERROR_ANALYSIS.md`](V2_ERROR_ANALYSIS.md) covers all 48 tuned failures and the 17 regressions against the base model.

- **Concepts did not improve.** The training data used 117 different, often ironic, analogies. The small model copies the form of an analogy but gets the mapping wrong.
- **Most failures are added text, not missing knowledge:**
  - a forced analogy;
  - an extra instruction appended to a correct answer;
  - a garbled "what I do know" sentence after an "I don't know".
- **Causes:**

  | Cause | Failures |
  |---|---:|
  | Dataset | 17 |
  | Model limits | 17 |
  | Prompt design | 9 |
  | Grading | 5 |
  | Training config | 0 |

- **Planned v3 fixes:**
  - vetted analogies placed inside the facts;
  - a constrained "I don't know" reply;
  - a precomputed state line;
  - shorter single-purpose replies;
  - an independent test set built on missions the model never saw in training.

### Local model vs the real cloud HUB (same questions)
[`results/compare/REPORT.md`](results/compare/REPORT.md) covers 120 questions, sent to the local GGUF and to the real ai-server HUB (Gemini 3.5 Flash-Lite).

| | Local | Cloud |
|---|---:|---:|
| Median / 90th-percentile latency | **1.6 s / 2.1 s** | 2.6 s / 6.3 s |
| Cost per question | ≈ $0 | ≈ $0.0017 (≈ $1.70 per 1,000) |
| Correct, all questions (manual, not blind) | **87%** | 62% |
| Unknown details admitted rather than invented | **92%** | 33% |
| Concepts (6 questions) | 4/6 | **6/6** |

The cloud's errors here come mostly from **missing facts**. The game sends the objective text and the unlocked hints, but no building specs. Recommendation for the cloud HUB, independent of this model: send it the same mission facts.

Limits of this comparison:
- Coding-lesson behavior was not measured fairly, because the test did not set `in_code_lesson`, so the hint ladder and guard were off.
- Grading was done by one non-blind reader.

## Files

| Path | What |
|---|---|
| `data/v2/facts.json` | Mission and concept facts, each with its source reference |
| `data/v2/train.jsonl`, `validation.jsonl` | v2 dataset (chat format) |
| `data/v2/test_questions.jsonl` | 150 test questions with expected answers |
| `build_dataset_v2.py` | Builds and checks the dataset; `build_messages()` is the shared prompt |
| `train.py` / `evaluate.py` | QLoRA training and evaluation (`--v2`) |
| `chat.py`, `run_chat.bat` | Talk to the local model yourself; `/cloud` toggles a side-by-side with the real HUB |
| `compare.py`, `cloud_hub.py` | Batch local-vs-cloud run (resumable) |
| `results/` | v1 and v2 reports, raw outputs, grades, CPU benchmark, comparison |
| `V2_ERROR_ANALYSIS.md` | Failure analysis and v3 plan |

**Published model:** [huggingface.co/dev3mora/reboot-hub-tutor](https://huggingface.co/dev3mora/reboot-hub-tutor) has the GGUF, the LoRA adapter, and a model card with the exact prompt format. Run it with `llama-server -hf dev3mora/reboot-hub-tutor`.

Large files live outside the repo on `E:\REBOOT-ML`:
- `models/` holds the base model.
- `adapters/hub-tutor-v2` holds the v2 adapter.
- `checkpoints/` holds the training checkpoints.
- `merged/` holds the merged models.
- `gguf/hub-tutor-v2-q4_k_m.gguf` is the model file used by `chat.py`.
- `llama.cpp/` is llama.cpp build b13581.

## Run it

**Chat with the model**, on Windows with the server's Python. The chat starts llama-server and stops it when you quit.
```
ml\hub-tutor\run_chat.bat
```
Pick a mission and ask in English.

| Command | Effect |
|---|---|
| `/facts` | Show what the model sees |
| `/state 1 0` | Set delivered and carrying, for the gather missions |
| `/cloud` | Also ask the real cloud HUB. This uses your API quota. |
| `/q` | Quit |

**Other machines.** Copy the GGUF and `llama.cpp\bin`, then set `HUB_GGUF`, `LLAMA_SERVER` and `HUB_THREADS`. The model needs about 2 GB of RAM.
- **Old laptop** (4-core, such as a ZBook 15 G3): expect roughly 3–8 s per reply. This is an estimate and has not been measured.
- **VPS or Cloudflare Containers:** 4 vCPU and 4–8 GB of RAM, about 2–4 s per reply.

**Reproduce v2.** Use the venv on E: with torch 2.14.1+cu126, transformers 5.27.1, peft 0.22.0 and bitsandbytes 0.51.0; see `requirements.txt`.
```
python build_dataset_v2.py
python train.py --v2 ...
python evaluate.py --v2 ...
```

## Status and next steps
- [x] v1 and v2 trained, evaluated blind, and errors analysed
- [x] GGUF on CPU, local chat, side-by-side run against the cloud
- [ ] Give the cloud HUB the mission facts (quick win for the live game)
- [ ] v3 data: grounded analogies, constrained refusals, state across all missions, independent test set
- [ ] Integration: route easy questions to the local model, with validator fallback to the cloud (not started)
- [ ] Arabic: probe first, because Qwen 1.5B's Egyptian Arabic is the main risk
