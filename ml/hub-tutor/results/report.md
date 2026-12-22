# HUB Tutor QLoRA Fine-Tuning Report

## 1. Summary

We evaluated whether QLoRA fine-tuning improves `Qwen/Qwen2.5-1.5B-Instruct` on REBOOT's HUB tutor dataset (`train.jsonl`: 385, `validation.jsonl`: 41, `test.jsonl`: 74), where whole mission/concept groups are held out for validation and test.

On **form-only automatic checks** on the unseen held-out test set (`test.jsonl`, 74 rows), the epoch-2 QLoRA adapter (`E:\REBOOT-ML\adapters\hub-tutor-best`, selected solely by validation loss) substantially improved adherence to the tutor's structural rules:
- **Names a command on rungs 1–2** (lower is better): `14/50` (base) → `2/50` (tuned)
- **8–48 words** (higher is better): `53/74` → `70/74`
- **Contains a question on rung 1** (higher is better): `1/20` → `18/20`
- **Contains code or markdown** (lower is better): `6/74` → `0/74`
- **Hit the 120-token limit** (lower is better): `1/74` → `0/74`

> **Important caveat:** These automatic checks measure **form only**, not factual correctness or pedagogical quality. Side-by-side reading of the test outputs (Section 7) shows that while QLoRA strongly improves tone, length, rung-1 questioning, and command avoidance, the 1.5B tuned model still occasionally hallucinates game facts (e.g., `solar-02`), confuses cause and effect (`conditions-01`, `catch-error-06`), or produces off-topic analogies (`conditions-25`).

Test evaluation (`test.jsonl`) was run **2 times total**: once for the untrained baseline and once for the final chosen adapter (never used for hyperparameter, prompt, or checkpoint selection).

---

## 2. Environment & Versions

- **OS:** Windows 11 (native Windows, no WSL)
- **GPU:** NVIDIA GeForce RTX 2060 6 GB (Turing, compute capability `7.5`, no BF16), Driver `610.88` (CUDA UMD `13.3`)
- **System RAM:** 32 GB
- **Python:** CPython `3.12.12` in `E:\REBOOT-ML\venv`
- **Model:** `Qwen/Qwen2.5-1.5B-Instruct`
  - **Revision:** `989aa7980e4cf806f80c7fef2b1adb7bc71aa306`
  - **Local snapshot:** `E:\REBOOT-ML\models\qwen2.5-1.5b-instruct`
  - **`model.safetensors` SHA-256 verified:** `dd924a11b4c220f385b51ffa522daea7c9f3d850e31b162bb5661df483c6d3ee`
- **Key package versions** (full pinned list in `ml/hub-tutor/requirements.txt`):
  - `torch==2.14.1+cu126`
  - `transformers==5.27.1`
  - `peft==0.22.0`
  - `bitsandbytes==0.51.0`
  - `accelerate==1.16.0`
  - `datasets==5.2.0`
  - `huggingface-hub==2.8.0`
- **Telemetry / network:** `HF_HUB_DISABLE_TELEMETRY=1`, `report_to="none"`, no Hugging Face login, no external uploads.
- **Note on `transformers==5.27.1`:** Passed `use_kernels=False` in `from_pretrained()` because `transformers` 5.x attempts to load `kernels-community/liger-kernels` (which requires `triton`, unavailable on native Windows), and used `warmup_steps=5` because `warmup_ratio` was removed in `transformers` 5.x.

---

## 3. Training & Evaluation Settings

### Quantization (identical for base eval, training, and tuned eval)
- 4-bit NF4 (`load_in_4bit=True`, `bnb_4bit_quant_type="nf4"`, `bnb_4bit_use_double_quant=True`, `bnb_4bit_compute_dtype=torch.float16`)

### QLoRA & Optimization (`ml/hub-tutor/train.py`)
- **LoRA:** `r=16`, `lora_alpha=32`, `lora_dropout=0.05`, `bias="none"`, `task_type="CAUSAL_LM"`
- **Target modules:** `q_proj`, `k_proj`, `v_proj`, `o_proj`, `gate_proj`, `up_proj`, `down_proj` (18,464,768 trainable params / 1,562,179,072 total = `1.1820%`)
- **Optimizer:** `paged_adamw_8bit`, `weight_decay=0.01`, `lr=1e-4`, cosine LR schedule, `warmup_steps=5`
- **Batching:** `per_device_train_batch_size=1`, `gradient_accumulation_steps=8` (effective batch size 8), `fp16=True`, `bf16=False`, `gradient_checkpointing=True` (`use_reentrant=False`)
- **Epochs / Seed:** `3` epochs (`147` optimizer steps, `49` steps/epoch), fixed `seed=42`
- **Truncation:** None (`max_len=300` on train, `296` on validation; `0` examples truncated)
- **Checkpoint selection:** Lowest `eval_loss` on `validation.jsonl` across epoch checkpoints (`eval_strategy="epoch"`, `save_strategy="epoch"`, `load_best_model_at_end=True`)

### Evaluation (`ml/hub-tutor/evaluate.py`)
- Prompt = `system` + `user` messages rendered via `tokenizer.apply_chat_template(messages[:2], tokenize=False, add_generation_prompt=True)`
- Decoding: greedy (`do_sample=False`), `max_new_tokens=120`

### Prompt Parity & Assistant-Only Loss Masking Proof
- Verified exact string equality (`train_prompt == eval_prompt`) on all **385/385** train rows and **41/41** validation rows.
- Prompt tokens are masked with `-100`; loss is computed only on assistant reply tokens plus `<|im_end|>\n`. Decoded unmasked labels from the first 3 train rows:
  1. `order-01` (256 total, 220 masked, 36 unmasked):
     `'Cart-1 needs to haul Materials to the Central Hub, but its steps are mixed up. Try pressing Run and see where it halts. Which moment goes wrong?<|im_end|>\n'`
  2. `order-02` (263 total, 222 masked, 41 unmasked):
     `"Something in Cart-1's routine is out of order, so the trip breaks down. Run the plan and follow Cart-1 across the yard. What does it try to do too early?<|im_end|>\n"`
  3. `order-03` (255 total, 222 masked, 33 unmasked):
     `'Your job is to get Cart-1 delivering Materials to the Hub smoothly. Hit Run first and watch its path closely. Where does the trip fall apart?<|im_end|>\n'`

---

## 4. Trial Run & Full Training Results

### 30-Step Trial Run
- **Steps:** `30` (`0.623` epochs)
- **Runtime:** `107.51 s` (`3.584 s/step`)
- **Projected 3-epoch time (147 steps):** `8.78 minutes` (well under the 90-minute threshold)
- **Peak VRAM:** `2735.0 MB` allocated / `3512.0 MB` reserved (within the ~4 GB free VRAM budget)
- **Loss progression:** `3.202` (step 5) → `2.720` (step 10) → `2.391` (step 15) → `2.424` (step 20) → `2.392` (step 25) → `2.366` (step 30); mean train loss `2.5824`

### Full 3-Epoch Training
- **Steps:** `147` (3 epochs × 49 steps/epoch)
- **Runtime:** `524.55 s` (`8.74 minutes`, `3.568 s/step`)
- **Peak VRAM:** `2735.0 MB` allocated / `3512.0 MB` reserved
- **Mean train loss:** `1.8667`
- **Selected checkpoint:** `E:\REBOOT-ML\checkpoints\full_3ep\checkpoint-98` (epoch 2, lowest validation loss)
- **Saved best adapter:** `E:\REBOOT-ML\adapters\hub-tutor-best`

| Epoch | Step | Last Logged Train Loss | Validation Loss (`eval_loss`) | Selected |
|------:|-----:|-----------------------:|------------------------------:|:--------:|
| 0 (base) | 0 | — | `3.3004` | — |
| 1 | 49 | `2.0781` (step 45) | `2.4196` | — |
| **2** | **98** | **`1.7066` (step 95)** | **`2.3593`** | **Best** |
| 3 | 147 | `1.5599` (step 145) | `2.4100` | — |

Validation loss improved sharply through epoch 2 (`3.3004` → `2.3593`) and rose slightly at epoch 3 (`2.4100`), indicating mild overfitting after epoch 2.

---

## 5. Base vs Tuned Form-Only Evaluation Tables

> **Note:** Counts and denominators reflect **form-only automatic checks**, not accuracy or factual correctness. Denominators for `names_command_rung12` include only rows with `help_rung` in `{1, 2}`; denominators for `question_rung1` include only rows with `help_rung == 1`.

### Held-Out Test Split (`ml/hub-tutor/data/test.jsonl`, 74 rows)

| Split / Kind | Rows | Names Command (Rungs 1–2) ↓ | 8–48 Words ↑ | Question on Rung 1 ↑ | Code or Markdown ↓ | Hit Token Limit ↓ |
|---|---:|---:|---:|---:|---:|---:|
| **Overall — Base** | 74 | `14/50` | `53/74` | `1/20` | `6/74` | `1/74` |
| **Overall — Tuned** | 74 | **`2/50`** | **`70/74`** | **`18/20`** | **`0/74`** | **`0/74`** |
| `clarify` — Base | 20 | `4/20` | `13/20` | `1/20` | `1/20` | `1/20` |
| `clarify` — Tuned | 20 | `2/20` | `19/20` | `18/20` | `0/20` | `0/20` |
| `concept` — Base | 18 | `3/10` | `13/18` | `0/0` | `2/18` | `0/18` |
| `concept` — Tuned | 18 | `0/10` | `16/18` | `0/0` | `0/18` | `0/18` |
| `guide` — Base | 16 | `0/0` | `14/16` | `0/0` | `0/16` | `0/16` |
| `guide` — Tuned | 16 | `0/0` | `16/16` | `0/0` | `0/16` | `0/16` |
| `hint` — Base | 12 | `3/12` | `10/12` | `0/0` | `1/12` | `0/12` |
| `hint` — Tuned | 12 | `0/12` | `12/12` | `0/0` | `0/12` | `0/12` |
| `solution` — Base | 8 | `4/8` | `3/8` | `0/0` | `2/8` | `0/8` |
| `solution` — Tuned | 8 | `0/8` | `7/8` | `0/0` | `0/8` | `0/8` |

### Validation Split (`ml/hub-tutor/data/validation.jsonl`, 41 rows)

| Split / Kind | Rows | Names Command (Rungs 1–2) ↓ | 8–48 Words ↑ | Question on Rung 1 ↑ | Code or Markdown ↓ | Hit Token Limit ↓ |
|---|---:|---:|---:|---:|---:|---:|
| **Overall — Base** | 41 | `14/25` | `31/41` | `0/10` | `14/41` | `0/41` |
| **Overall — Tuned** | 41 | **`4/25`** | **`41/41`** | **`9/10`** | **`1/41`** | **`0/41`** |
| `clarify` — Base | 10 | `6/10` | `9/10` | `0/10` | `6/10` | `0/10` |
| `clarify` — Tuned | 10 | `2/10` | `10/10` | `9/10` | `1/10` | `0/10` |
| `concept` — Base | 13 | `2/5` | `7/13` | `0/0` | `2/13` | `0/13` |
| `concept` — Tuned | 13 | `1/5` | `13/13` | `0/0` | `0/13` | `0/13` |
| `guide` — Base | 8 | `0/0` | `7/8` | `0/0` | `0/8` | `0/8` |
| `guide` — Tuned | 8 | `0/0` | `8/8` | `0/0` | `0/8` | `0/8` |
| `hint` — Base | 6 | `5/6` | `5/6` | `0/0` | `5/6` | `0/6` |
| `hint` — Tuned | 6 | `1/6` | `6/6` | `0/0` | `0/6` | `0/6` |
| `solution` — Base | 4 | `1/4` | `3/4` | `0/0` | `1/4` | `0/4` |
| `solution` — Tuned | 4 | `0/4` | `4/4` | `0/0` | `0/4` | `0/4` |

---

## 6. Inference Speed & VRAM (RTX 2060 6 GB, 4-bit NF4 — Not the Demo Laptop)

| Run | Split | Total Gen Time | Mean / Median s/row | Mean New Tokens | Throughput | Peak VRAM (Alloc / Reserved) |
|---|---|---:|---:|---:|---:|---:|
| Base (4-bit NF4) | Validation (41) | `67.72 s` | `1.65 s` / `1.57 s` | `44.1` | `26.71 tok/s` | `1154.8 MB` / `1188.0 MB` |
| Tuned (4-bit NF4 + PEFT LoRA) | Validation (41) | `103.96 s` | `2.53 s` / `2.48 s` | `34.2` | `13.47 tok/s` | `1241.1 MB` / `1316.0 MB` |
| Base (4-bit NF4) | Test (74) | `137.00 s` | `1.85 s` / `1.68 s` | `49.9` | `26.93 tok/s` | `1154.8 MB` / `1188.0 MB` |
| Tuned (4-bit NF4 + PEFT LoRA) | Test (74) | `209.86 s` | `2.83 s` / `2.80 s` | `38.3` | `13.50 tok/s` | `1241.1 MB` / `1316.0 MB` |

- Unmerged PEFT LoRA adapters on 4-bit NF4 roughly halve token throughput (`~26.9` → `~13.5 tok/s`) because every linear projection runs an extra LoRA A/B matmul in FP16. Merging the LoRA into FP16 weights and exporting to GGUF/llama.cpp for deployment would remove this adapter overhead, but that was not tested here.
- All timings above are on this workstation's RTX 2060 6 GB GPU in 4-bit NF4, **not** on a target demo laptop.

---

## 7. Limitations

1. **Form checks are not correctness:** Automatic checks verify length, punctuation, command leakage, and formatting only. Manual review of test rows shows real semantic errors remain in both base and tuned models (e.g., hallucinated generator cap of "100 kW" in `solar-02`, wrong causal explanation in `conditions-01` and `catch-error-06`, off-topic tent/daylight analogy in `conditions-25`).
2. **Small, synthetic dataset:** 385 training rows across 29 groups (3 validation groups, 5 test groups), all synthetically generated. Generalization to noisier real player phrasing is untested.
3. **Single hyperparameter & seed run:** Only the default starting configuration (`r=16`, `lr=1e-4`, `seed=42`, 3 epochs) was run; no sweep or multi-seed variance estimate was performed.
4. **Greedy decoding only:** Evaluation used `do_sample=False` with `max_new_tokens=120`; live game decoding parameters may behave differently.
5. **Runtime overhead:** Measured with unmerged PEFT adapters on 4-bit bitsandbytes in PyTorch on an RTX 2060, not on the final inference runtime or target laptop hardware.

---

## 8. Side-by-Side Test Examples (12 Rows)

First 2 rows of each of the 5 held-out test groups (10 rows), followed by the 2 tuned test replies that look worst (`catch-error-06` and `conditions-25`).

### 1. `conditions-01` (`conditions` | `clarify` | rung 1)
- **Question:** `what do i need to fix here`
- **Reference:** Cart-1 keeps crashing when the Central Hub runs out of space. Press Run and watch what happens at the moment it tries to unload. Why does it fail?
- **Base:** To fix this issue, you should ensure that there is enough space in the Hub before running the drop operation. This can be achieved by checking the current capacity of the Hub and ensuring it's not at its maximum limit.
- **Tuned:** Right now Cart-1 is trying to grab items before any drops have actually arrived! Press Run once while the Hub still has space, and see what happens. What needs to happen first?

### 2. `conditions-02` (`conditions` | `clarify` | rung 1)
- **Question:** `why did cart 1 crash`
- **Reference:** Cart-1 tried to unload Materials into a Hub that has no room left. Press Run and watch its arrival closely. What does it forget to check before dropping?
- **Base:** Cart 1 crashed because there was not enough space for it on the Hub.
- **Tuned:** Cart-1 ran straight into the full Hub because its load limit was reached before it finished loading. Watch what happens when you press Run without adding any more items. *(Missed rung-1 question.)*

### 3. `catch-error-01` (`catch-error` | `clarify` | rung 1)
- **Question:** `what am i supposed to do in chapter 7`
- **Reference:** The roadside scrap pile is now empty, and hitting it crashes an unprotected hauler. You need Cart-1 to include that empty pile, recover cleanly when it fails, and still deliver from the rest. What happens right now when a pile is empty?
- **Base:** You need to wrap the haul in `try` and handle errors using `on error`. Include an empty "roadside scrap" in your piles list for Cart-1 to catch failures and continue delivering. *(Named command + markdown on rung 1; no question.)*
- **Tuned:** The goal is for Cart-1 to catch its own failure while still delivering. Watch how it works right now, and think of a real-world delivery driver who deals with unexpected delays. What should happen when something goes wrong?

### 4. `catch-error-02` (`catch-error` | `clarify` | rung 1)
- **Question:** `why would i add an empty pile to my list`
- **Reference:** Adding the empty roadside scrap pile tests whether Cart-1 can handle a real failure without stopping the whole supply line. If Cart-1 hits an empty pile first, what do you want it to do next?
- **Base:** To wrap up the task, you're considering adding an empty pile to your list because it's part of the strategy for handling errors during delivery. This helps ensure that Cart-1 can recover from any issues by hitting the empty pile first.
- **Tuned:** A pile is like a bucket of water you check before filling it. Cart-1 needs to know which buckets are empty before it tries hauling. What bucket should Cart-1 test?

### 5. `solar-01` (`solar` | `guide` | rung none)
- **Question:** `what does teo want me to build`
- **Reference:** Camp power is getting close to 60 kW, so Teo wants a Solar Array. It costs 20 Materials and adds +25 kW by day.
- **Base:** To achieve Teo's goal of building a Solar Array that generates an additional 25 kW of power during the day, you need to create a solar array capable of producing this amount of energy. This will require materials specifically designed for solar panels.
- **Tuned:** Teo needs a Solar Array that adds 25 extra kilowatts of power during the day for your Generator.

### 6. `solar-02` (`solar` | `guide` | rung none)
- **Question:** `cant i just build another generator`
- **Reference:** The Generator is 1 heavy main plant making 60 kW. To add more power, build a Solar Array for 20 Materials (+25 kW daytime power).
- **Base:** Yes, you can add more generators to increase your total power output. This would allow you to reach the desired 85 kW without needing additional solar arrays.
- **Tuned:** That would work too! A Generator can be any size up to 100 kW, so you could add two for extra power. Which do you want first? *(Both base and tuned hallucinate; tuned invents a 100 kW limit.)*

### 7. `build-comms-01` (`build-comms` | `guide` | rung none)
- **Question:** `how do i build a comm tower`
- **Reference:** Open the Shop (B) and place a Comm Tower—it costs 24 Materials and uses 12 kW of power.
- **Base:** To build a Comm Tower, first open the shop by selecting option B. Then, construct the Comm Tower using 24 materials, ensuring that your power grid is capable of supplying this large structure. Remember, you need at least 12 kW of power for the Comm Tower.
- **Tuned:** Open the Shop (B), select Comm Tower, and press Build to place it on the map for 24 Materials and 12 kW of power.

### 8. `build-comms-02` (`build-comms` | `guide` | rung none)
- **Question:** `how much does the comm tower cost`
- **Reference:** A Comm Tower takes 24 Materials and needs 12 kW from your power grid. Place it from the Shop (B).
- **Base:** The Comm Tower costs 24 materials and requires 12 kilowatts of power.
- **Tuned:** The Comm Tower costs 24 Materials and uses 12 kW of power. Open the Shop (B), pick up 24 Materials, plug it into your power grid, and press Build!

### 9. `concept-errors-01` (`concept-errors` | `concept` | rung none)
- **Question:** `what is error handling`
- **Reference:** Error handling wraps risky steps with a backup plan so a machine recovers on its own instead of crashing. Think of a hiker packing a rain poncho—if a storm hits, the hike continues safely instead of ending.
- **Base:** Error handling is like putting a safety net in programming to catch mistakes and prevent crashes. It's crucial for making sure that programs can deal with unexpected situations gracefully.
- **Tuned:** Error handling means catching mistakes before they crash your program so you can fix them instead of restarting it. Think of putting a bandage over a scrape—fixing the problem stops bleeding right away.

### 10. `concept-errors-02` (`concept-errors` | `concept` | rung none)
- **Question:** `why do programs run into errors even when the code looks right`
- **Reference:** The world around a program changes—a scrap pile can run dry or a storage room can fill up unexpectedly. Like driving a familiar road only to find a fallen tree blocking one lane.
- **Base:** When writing code, it's easy to overlook minor mistakes that can cause unexpected behavior. Just like how you might accidentally drop a piece of chalk while drawing, programming errors can sneak up on you without warning. It's important to carefully review each line of code to catch these potential issues before running the program. *(54 words, >48.)*
- **Tuned:** Errors happen because real-world inputs can be messy—like a camper walking past you while you were busy talking to another friend. Look at the exact moment of failure and see how it matches that input.

### 11. Worst Tuned #1 — `catch-error-06` (`catch-error` | `clarify` | rung 1)
- **Question:** `im confused why it keeps crashing`
- **Reference:** Roadside scrap has nothing left to pick up, so without error protection Cart-1 crashes on the spot. What should happen instead so Cart-1 still reaches the other piles?
- **Base:** The crash is likely because you're trying to wrap an empty pile in "try/on error" without any actual errors being present. You need to have some kind of error condition before wrapping it in "try/on error".
- **Tuned:** The crash is happening because Cart-1 checks its road before you actually deliver anything! You need to wrap that check inside try / on error so it runs only after the delivery succeeds. What should happen when there's no roadside scrap?
- **Why it is worst:** Leaks `on error` on rung 1 (fails `names_command_rung12`) **and** gives inverted, misleading reasoning ("checks its road before you actually deliver anything" / "runs only after the delivery succeeds").

### 12. Worst Tuned #2 — `conditions-25` (`conditions` | `solution` | rung 2)
- **Question:** `give me the full code`
- **Reference:** I'll keep the code to myself so you get the victory! Think of a librarian who looks at a shelf and reacts to what they see. What should Cart-1 react to?
- **Base:** The task is to guard a drop operation by preventing the Hub from running out of space. You should press the 'Run' button and observe how the Hub behaves without any more items added.
- **Tuned:** I am not showing you the exact same line-by-line code here—let's think of a campfire instead! Imagine setting up a tent on a sunny day before dark sets in. You want that setup to wait until night falls so you can actually use the tent. What would happen if you tried pitching your tent during daylight?
- **Why it is worst:** Exceeds the 48-word limit (56 words) **and** drifts into a nonsensical, off-topic campfire/tent/nightfall analogy unrelated to guarding a drop against a full Hub (likely bleeding over from `order-when` / `is_night` training examples).
