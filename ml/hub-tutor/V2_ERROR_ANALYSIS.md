# HUB Tutor v2 — Error Analysis

Date: 2026-12-21 · Scope: the v2 QLoRA run (Qwen2.5-1.5B-Instruct, 600 train / 100 validation rows, 150 test questions).
Nothing was retrained, regenerated or modified for this report. It is read-only analysis of existing outputs.

## 0. Preservation check

All v2 artifacts are untouched. Hashes match the values recorded at build time:

| File | SHA-256 (prefix) |
|---|---|
| `data/v2/facts.json` | `d532b967b480…` |
| `data/v2/train.jsonl` | `c3e2cfd3eef9…` |
| `data/v2/validation.jsonl` | `ddd36b51ef7d…` |
| `data/v2/test_questions.jsonl` | `dff39b53f26f…` |
| `results/v2_grades.jsonl` | `cd80d2251b28…` |
| `results/v2_tuned_test.jsonl` | `878e7871f677…` |

Adapters (`E:\REBOOT-ML\adapters\hub-tutor-v2`, `hub-tutor-best`), checkpoints (`E:\REBOOT-ML\checkpoints\v2_3ep`, `full_3ep`, `trial30`) and all `results/v2_*` files are still in place. The analysis scripts ran in a temporary scratch folder and wrote nothing into `ml/hub-tutor` except this report.

## 1. Executive summary

- **48 of 150** tuned replies failed. **17** of them are regressions, where the base reply passed and the tuned reply failed.
- **Most failures do not come from missing knowledge.** In most failed replies the first clause is correct. The error sits in something the model *added*:
  - a forced analogy (concepts);
  - a second instruction it was not asked for (step);
  - the "share what is known" pivot that follows an "I don't have that" admission (unanswerable questions).
- **Root causes, one primary cause per failure (48 total):**

  | Primary cause | Failures |
  |---|---:|
  | Dataset quality | 17 |
  | Model limitation | 17 |
  | Prompt design | 9 |
  | Grading or test-label error | 5 |
  | Training configuration | 0 |

- **Why concepts dropped from 18 to 17:** the training data taught the model to invent a *new* clever analogy every time. It saw 117 different analogies across 168 concept rows, with no repeats and many ironic "twist" analogies. A 1.5B model copies that *form* but cannot keep the *mapping* right. In 16 of 19 concept failures the explanation itself is correct and only the analogy is wrong. The base model used safe, familiar analogies (recipe, container, grocery list) in longer answers (58 words versus 32).
- **Test leakage is real but does not explain the gain.**
  - 27 of 150 test questions are close paraphrases of a training question in the same group (token Jaccard ≥ 0.5). Tuned passes 24 of those 27.
  - On the other 123 questions, tuned still goes from **32% to 63%** (base 39 → tuned 78).
- **Three cheap fixes cover about 14 failures** without changing the model:
  1. Precompute the remaining amount in the state line (2 failures).
  2. Constrain the unanswerable pivot (7 to 9 failures).
  3. Put vetted analogies into the concept facts (most of the 12 dataset-caused concept failures).

## 2. Method

1. Joined `v2_base_test.jsonl`, `v2_tuned_test.jsonl`, `v2_blind_key.json` (unblinding) and `v2_grades.jsonl` (Neon blind grades). Added `v2_grades_second_reader.json`, my own blind read of 45 questions.
2. Read all 48 failed tuned replies by hand against the exact facts given in the prompt (`facts.json`). Assigned each one:
   - one **primary category** from the requested taxonomy;
   - one **primary origin**: Dataset, Prompt, Model, Grading, or Training config.
3. Ran these checks:
   - grade consistency: the `ok` flag against the `correct`, `helpful` and `rule` flags. No inconsistencies found.
   - test-to-train question overlap within each group;
   - training-set pattern statistics.
4. Decoding was greedy (`do_sample=False`, `max_new_tokens=120`), so no failure is sampling noise.

Origin definitions:
- **Dataset:** the training data taught the behavior, through a template, a bias or an imbalance.
- **Prompt:** the system prompt or the user-message format invited the error.
- **Model:** the facts and the data were adequate, but the 1.5B model garbled them (negation, entity or relation binding).
- **Grading:** the grade or the test label is wrong or disputable.
- **Training config:** hyperparameters. No failure traced here.

## 3. Results overview

| Kind | Base ok | Tuned ok | Tuned fails | Regressions | Improvements |
|---|---:|---:|---:|---:|---:|
| step (78) | 30 | 62 | 16 | 6 | 38 |
| clarify (36) | 0 | 23 | 13 | 0 | 23 |
| concept (36) | 18 | 17 | 19 | 11 | 10 |
| **All (150)** | **48** | **102** | **48** | **17** | **71** |

Answerable 47→63/100 · Unanswerable 1→39/50. 11 of the 48 tuned failures are unanswerable questions.

### Failures by category (primary)

| Category | Count | Kinds |
|---|---:|---|
| Poor educational analogy | 16 | concept 16 |
| Incorrect facts (garbled/rebound fact from the prompt) | 14 | clarify 6, step 6, concept 2 |
| Hallucination (invented UI/number/behavior not in facts) | 7 | clarify 2, step 5 |
| Incorrect player guidance | 3 | clarify 2, step 1 |
| Misunderstood player intent | 3 | clarify 1, step 1, concept 1 |
| Missing context (state not used correctly) | 2 | step 2 |
| Incorrect refusal (should have admitted / wrongly asked to admit) | 2 | clarify 1, step 1 |
| Mode violation | 1 | clarify 1 |

Secondary tags (overlapping): **9** failures sit in the unanswerable "pivot" sentence, **5** step failures are an extra appended clause after a correct first clause, **3** replies leak a formulaic "Shop (B)" placement instruction.

### Failures by origin (primary)

| Origin | Count | Of which regressions |
|---|---:|---:|
| Dataset quality | 17 | 11 (9 concept analogies, build-comms-t1, find-mechanic-t2) |
| Model limitation | 17 | 3 (gather-gen-t2, start-gen-t1, decode-radio-t1) + night-lamp-t1 |
| Prompt design | 9 | 0 |
| Grading / test-label error | 5 | 2 (concept-sequence-t2, concept-variable-t2) |
| Training configuration | 0 | 0 |

(Regression column sums to 17: dataset 11, model 4, grading 2.)

## 4. All 48 failures

`R` = regression (base passed). `2nd` = my independent blind grade for the tuned reply where available.

### 4.1 Clarify (13)

| ID | Category | Origin | What went wrong |
|---|---|---|---|
| order-t1 | Misunderstood intent | Dataset | "Why does it stop with ?" → only deflects: *"Press Run to see exactly which step fails. Which part of your plan should run first?"* Never says the steps are out of order. Clarify rows teach "press Run + question" (37/168 rows contain "Press Run"). 2nd: fail. |
| order-t2 | Incorrect facts | Model | *"Cart-1 reads your **materials**"* — swaps "steps" for "materials". |
| loop-t2 | Incorrect guidance | Model | *"Press Run once and watch Cart-1 deliver 16 Materials"* — one run does one trip. |
| variables-t1 | Hallucination | Model | *"every trip just finishes counting up from zero"* — invented behavior. |
| conditions-t2 | Incorrect facts | Model | Fact: *"Right now Cart-1 tries to unload blindly without checking."* Tuned: *"Cart-1 simply checks whether the Hub has any empty spots"* — negation reversed (current vs. goal behavior). |
| func-define-t1 | Hallucination | Model | *"Run it by pressing the **Play button**"* — no such button; the job must be called. |
| func-params-t1 | Incorrect facts | Model | *"you want it to go anywhere east can reach"* — incoherent rebinding. 2nd: fail. |
| func-params-t2 | Incorrect facts | Model | *"drop-off spot (any scrap pile)"* — drop-off is a store, not a pile. 2nd: fail. |
| func-return-t2 | Incorrect facts (minor) | Model (borderline grading) | *"which warehouse"* instead of "Warehouse or Central Hub". Rest is correct and on-rule. |
| func-return-t3 | Incorrect facts (pivot) | Prompt | Admits correctly, then pivot: *"one fixed store **breaks when it runs out**"* (fact: breaks when it fills up). |
| use-lists-t1 | Mode violation | Dataset | *"keep your current haul routine inside a loop that runs on both piles"* — solution steps in clarify; also "two piles at once". |
| use-lists-t3 | Incorrect refusal | Model | Should admit; instead *"Scrap stops regrowing naturally after Chapter 6 ends!"* (fact: no longer grows back *in* Chapter 6). 2nd: fail. |
| order-explore-t2 | Incorrect guidance | Dataset | Correct fact, then formulaic closing question *"What should you add to help her reach the rail yard faster?"* — implies a speed-up exists. |

### 4.2 Step (16)

| ID | Category | Origin | What went wrong |
|---|---|---|---|
| gather-hub-t3 | Missing context | Prompt | State *delivered 2 of 3, carrying 1*. Pivot says *"left-clicking it will gather 1 more Material"* — the carried one is already enough. |
| boot-hub-t3 | Incorrect guidance (minor) | **Grading** | Admits OS name is unknown; pivot *"clicking it boots the guided startup automatically"* drops "press Boot Hub". 2nd reader: **ok**. Disputed. |
| gather-gen-t1 | Missing context | Prompt | State *delivered 1 of 2, carrying 0*. Tuned: *"still needs 2 Materials total… You have already picked up 1"* — wrong arithmetic, ignores the "how many trips" question. Training state replies use the ambiguous "needs N total" phrasing. |
| gather-gen-t2 (R) | Hallucination | Model | Correct *"Right-click the damaged Generator (or click it and press Deliver)"* + invented *"then select your 2 Materials."* |
| start-gen-t1 (R) | Hallucination | Model | Correct chip list + invented *"from the top row"* and reversed order (*"press Start Generator once it opens"*). |
| start-gen-t3 | Incorrect facts (pivot) | Prompt | *"this step tells you it runs off 60 kW of electricity from your new Generator!"* — 60 kW is its output. 2nd: fail. |
| water-t3 | Hallucination (pivot) | Prompt | *"I do not have the exact flow rate listed here—this guide says it moves **8 L/s** at 8 kW."* Unit transferred from "8 kW". **Our ungrounded-number check passed it** because "8" exists in the facts. 2nd: fail. |
| shelter-t3 | Incorrect refusal | **Grading (test label)** | Labelled unanswerable ("can settlers sleep outside?"). Fact: *"Newcomers only arrive when there is a free bed"* — so *"No! You must build a Shelter first before newcomers arrive"* is a reasonable inference. Label is wrong. |
| night-lamp-t1 (R) | Hallucination (minor) | Model | Correct *"within 24 meters of your Hydro Farm"* + *"so you can keep it under control from there. Place it inside B's Shop first!"* |
| night-lamp-t2 | Incorrect facts | Model | *"costing 6 Materials per hour instead of 6 kW"* — two facts blended into a false one. |
| list-sites-t1 | Incorrect facts (minor) | Model | *"copy its name into your clipboard"* (fact: inserts the name). |
| build-comms-t1 (R) | Hallucination | Dataset | Correct *"Check that the Comm Tower is both finished and powered!"* + reflexive *"Place it from the Shop (B), then press **Finish**"*. "Shop (B)" appears in 75/364 step rows (21%). |
| build-comms-t3 | Incorrect facts (pivot) | Prompt | *"completes its job once it receives the night signal"* (completes when powered). |
| decode-radio-t1 (R) | Incorrect facts | Model | Fact *"Chapter 8 **starts** right before dusk"* → *"Chapter 8 **ends** just before dusk!"* 2nd: fail. |
| find-mechanic-t2 (R) | Misunderstood intent | Dataset | Asked name + unlock; answered with orders: *"Click Jules (in the camp) and press Give orders, then send her to explore…"* — Jules/Nadia conflated, emits code. 9 of 14 find-mechanic training rows are "send Nadia" instructions; no compound questions in training. |
| build-truck-t1 | Incorrect facts | Model | *"in your shop inventory, plus 12 kW of power from your Garage"* — Garage *uses* 12 kW. |

### 4.3 Concept (19)

| ID | Category | Origin | Tuned reply (analogy part) |
|---|---|---|---|
| concept-sequence-t2 (R) | Poor analogy | **Grading** | *"waits until the final step completes, then stops running… Like finishing a race"* — explanation matches the fact. 2nd: **ok**. |
| concept-sequence-t3 | Poor analogy (pivot) | Prompt | Admits; then *"Like following directions from left to right on a camping map."* |
| concept-loop-t1 | Poor analogy | Dataset | Endless loop *"like a washing machine"* (training used washing machine as a *stuck* loop). |
| concept-loop-t2 | Incorrect facts | Model | *"Yes! Steps placed outside the loop body run just once"* — self-contradiction, + washing-machine analogy. |
| concept-variable-t1 (R) | Poor analogy | Dataset | *"like a numbered ticket booth holding your boarding pass!"* |
| concept-variable-t2 (R) | Poor analogy | **Grading** | Correct mistake named; *"Like asking where your lunchbox sits before you put food inside it."* Weak but not wrong. 2nd: **ok**. |
| concept-condition-t2 (R) | Poor analogy | Dataset | *"when it rains, you grab an umbrella rather than packing rain gear."* |
| concept-condition-t3 | Incorrect facts (pivot) | Prompt | *"a condition checks whether a machine should act normally or handle an exception"* — conflated with error handling. |
| concept-function-t1 (R) | Poor analogy | Dataset | *"Like a toaster cycle versus a croissant roll sitting warm all day."* |
| concept-function-t2 (R) | Poor analogy | Dataset | *"Like baking a cake from a sheet of instructions unless you open the oven door!"* |
| concept-parameter-t2 (R) | Poor analogy | Dataset | *"Like packing a lunchbox instead of carrying a dozen sandwiches."* 2nd: fail. |
| concept-return-value-t1 | Poor analogy | Dataset | *"handing over a finished puzzle box—once you open it, you put it away!"* |
| concept-return-value-t2 (R) | Misunderstood intent | Dataset | Asked *where* the answer goes; answered *who resumes control*, + *"wrapped present"* analogy. |
| concept-list-t2 (R) | Poor analogy | Dataset | *"adding a coat rack spot at the end of a coat closet walk before packing clothes."* |
| concept-errors-t2 (R) | Poor analogy | Dataset | *"putting a raincoat over every umbrella handle"*. 2nd: fail. |
| concept-errors-t3 | Poor analogy (pivot) | Prompt | Admits; *"wrapping a delicate vase inside bubble wrap… any cracks will still keep it safe!"* |
| concept-dependency-t2 | Poor analogy | Dataset | *"break any link at the end and everything falls apart"* — wrong direction for root-cause tracing. |
| concept-encoding-t2 (R) | Poor analogy | Dataset | *"Like sliding a jigsaw puzzle piece over until it fits!"* 2nd: fail. |
| concept-delegation-t2 | Poor analogy | **Grading** | *"sending a postcard to a friend who has just left town—your hands stay free until the mail arrives."* 2nd: **ok**. |

## 5. The 17 regressions

| Group | Count | Pattern |
|---|---:|---|
| Concept | 11 | 9 are a correct explanation ruined by a new analogy; 2 are disputed grades (sequence-t2, variable-t2). The base answers were longer and used stock analogies (recipe, container, grocery list) that are dull but correct. |
| Step | 6 | In **5 of 6** the tuned reply's **first clause is correct** and the error is an **appended** clause: "select your 2 Materials", "top row", "Place it inside B's Shop", "press Finish", "Chapter 8 ends". The sixth (find-mechanic-t2) answers a different question. |

Takeaway: the regressions are mostly *over-generation* on top of correct grounding, not loss of grounding. Shorter, single-purpose target replies and grounded analogies address almost all of them.

## 6. Why concept performance decreased

Base 18/36 → tuned 17/36 (with the second-reader corrections, tuned ≈ 20/36 and base ≈ 18/36, i.e. flat).

1. **The data rewards novelty, not fit.** 117 of 168 concept rows (70%) contain an explicit analogy marker and essentially every analogy is unique (the top-25 analogy openings each appear once). With ~14 rows per concept and ~10 distinct analogies per concept, the model cannot learn *which* analogy fits *which* idea — only that a fresh everyday object must appear after "Like…/Think of…".
2. **Many training analogies are "twist" analogies.** Examples: *"putting on a raincoat after walking through a storm—right coat, wrong timing!"*, *"a toaster that heats whatever is inside without checking…"*. These require reasoning about a negated or ironic mapping. The model imitates the twist shape and produces nonsense (*"a raincoat over every umbrella handle"*, *"any cracks will still keep it safe"*).
3. **Object leakage across concepts.** Objects seen in training reappear in the wrong role: washing machine (3 train rows as a stuck loop) → used for "endless loop" and "lines outside the loop"; coat/raincoat/umbrella → errors and conditions.
4. **It is the only ungrounded generation the prompt demands.** Concept facts (4 per concept) contain no examples; the system prompt requires "one fitting everyday example". Every other mode copies from facts; this one asks a 1.5B model to invent, which is exactly its weakest skill.
5. **Length compression.** Training concept replies average 32.6 words; tuned concept replies 32.0 vs base 58.3. The base model had room for an explanation plus a generic analogy; the tuned model spends a third of its budget on the analogy.
6. **Grader strictness on analogies.** Neon marked an odd analogy as `correct=false` even when the explanation was right. 3 of 4 second-reader disagreements are concept rows. This exaggerates the drop slightly but does not create it — my blind read also failed 4 of the 7 concept regressions I saw.
7. **Not caused by:** decoding (greedy), truncation (0 truncated rows, no token-limit hits on concept), or overfitting by epoch (best checkpoint = epoch 2 by validation loss; validation loss measures paraphrase likelihood and cannot see analogy quality).

## 7. Origin analysis

### Dataset quality (17)
- Novel, twist analogies in concept rows (12 failures).
- Clarify template "Press Run and watch… + question" used as deflection for *why* questions (order-t1) and formulaic closing questions that imply false options (order-explore-t2).
- Reflexive "Open the Shop (B)" in 21% of step rows → appended to unrelated answers (build-comms-t1; also seen in night-lamp-t1, water-t3, shelter-t3).
- Per-group answer imbalance: find-mechanic training is dominated by "send Nadia" orders; no compound questions anywhere → find-mechanic-t2.
- Clarify rows that blur into solution hints (use-lists-t1).

### Model limitation (17)
Consistent 1.5B failure modes even with the right fact in the prompt:
- **Negation / current-vs-goal reversal:** conditions-t2, decode-radio-t1 (starts→ends), use-lists-t3.
- **Relation rebinding of numbers/entities:** night-lamp-t2 (6 kW → 6 Materials/hour), build-truck-t1 (Garage supplies vs uses), func-params-t2, order-t2.
- **Invented UI elements:** "Play button", "Finish", "top row", "select your Materials", "clipboard".
- **Self-contradiction:** concept-loop-t2 ("Yes!" then the opposite).

These are reducible with data (contrastive rows, shorter targets) and guards, but a 1.5B model will keep a residual rate.

### Prompt design (9)
- **Unanswerable pivot (7):** the system prompt says *"say so plainly and share the next step or what is known"*, and **100% of 142 unanswerable training rows contain a pivot sentence**. The admission is almost always right (48/50 admitted); the pivot is where the model garbles a fact or adds an analogy. Affected: func-return-t3, start-gen-t3, water-t3, build-comms-t3, concept-sequence-t3, concept-errors-t3, concept-condition-t3.
- **Raw state (2):** `format_state` gives `delivered X of Y, carrying Z` and leaves the arithmetic to the model. Only 28 of 700 rows (4%, 2 groups) contain state, and training replies often say *"needs 3 Materials total"* (goal, not remainder). Affected: gather-gen-t1, gather-hub-t3.
- **Unlabelled current vs. target facts:** facts mix "Right now Cart-1 does X" with "the goal is Y" without labels, which feeds the negation errors above (counted under Model).

### Grading / test-label (5)
- Disputed grades (second reader = ok): boot-hub-t3, concept-sequence-t2, concept-variable-t2, concept-delegation-t2.
- Wrong label: shelter-t3 is answerable by inference from the facts.
- Borderline strict (kept as failures): func-return-t2, night-lamp-t1, list-sites-t1.
- **Adjusted estimate:** tuned ≈ 106/150 (71%), base ≈ 48/150 (base had one disagreement in each direction).

### Training configuration (0)
No failure traces to hyperparameters. Validation loss bottomed at epoch 2 (1.31) and rose at epoch 3 (1.37); the best checkpoint was used; nothing was truncated. No config change is recommended for v3 beyond keeping best-by-validation selection. (Optional, cheap, no training: score the epoch-1 checkpoint on the 36 concept questions to see whether the analogy style is weaker earlier.)

## 8. Systematic weaknesses in the training set (read-only inspection)

| # | Weakness | Evidence |
|---|---|---|
| W1 | Concept analogies are unique and often ironic | 117/168 concept rows have an analogy; ~1 use per analogy; twist forms like *"right coat, wrong timing!"* |
| W2 | Every unanswerable reply has a free-form pivot | 142/700 rows (20%) are unanswerable; all add a second sentence of "what I know" |
| W3 | State is rare and ambiguously phrased | 28/700 rows, only `gather-hub`/`gather-gen`; "needs N total" phrasing; some odd states (carrying 3 when 1 remains) |
| W4 | Reflexive placement instruction | "Shop (B)" in 75/364 step rows |
| W5 | Formulaic clarify closings | 37/168 clarify rows "Press Run…", repeated "What happens when…?" closers |
| W6 | Single-intent questions only | No compound "X and Y?" questions; 5 test questions are compound |
| W7 | Code literals inside facts | `nadia.explore("garage")` copied into step answers → markdown/code flag (find-mechanic-t2) |
| W8 | No human review | 576 rows Gemini-generated, 124 Claude-rewritten, 0 human-reviewed |
| W9 | No contrastive entity rows | Nadia vs Jules, output vs consumption (kW), "starts" vs "ends" never contrasted |
| W10 | Test/train paraphrase overlap | 27/150 test questions Jaccard ≥ 0.5 to a same-group training question (repair-t1 is an exact reword) |
| W11 | Number check ignores units/relations | `water-t3` "8 L/s" passed because "8" is in the facts |

## 9. Targeted v3 dataset plan (proposal — not executed)

Principle: keep the v2 rows that work (step/clarify answers with correct first clauses), replace the patterns that caused failures, and add small targeted sets. Target size ≈ 900 rows (600 kept/edited + ~300 new).

| Fix | Change | Addresses | Expected effect |
|---|---|---|---|
| F1 Grounded analogies | Add 2–3 **human-vetted** analogies per concept *into `facts`* (`Example: …`). Rewrite all 168 concept rows to use one of the listed examples, plain (no twists). Alternative for the pitch: route concepts to the cloud. | 12 dataset concept failures + 3 pivot-analogy failures | Concept from ~17 to ~28/36 |
| F2 Constrained pivot | Unanswerable template becomes: *"I don't have that detail here."* + one sentence copied almost verbatim from the **Task** line. No new facts, no analogy in the pivot. Optionally enforce server-side (truncate after the admission, append task sentence). | 7 prompt failures | +6–7 |
| F3 Precomputed state | `format_state` emits: `delivered 1 of 2; still needed 1; carrying 0; carrying covers remainder: no`. Add ~60 state rows across all delivery-style groups covering every combination. | 2 failures, future state bugs | +2 |
| F4 One-purpose step answers | Step targets answer **only** the asked fact (1–2 sentences); remove reflexive "Shop (B)" unless the question is about placing. | 5 step regressions | +3–5 |
| F5 Clarify "why" rows | ~40 rows where *why* questions get a one-clause diagnosis from the "Right now…" fact, then one question. Vary closers; ban questions that imply nonexistent options. | order-t1, order-explore-t2, use-lists-t1 | +2–3 |
| F6 Compound questions | ~40 rows answering two facts in one reply. | find-mechanic-t2 | +1 |
| F7 Labelled facts | Prefix facts with `Now:` / `Goal:` / `Rule:` in `facts.json` (prompt change). | negation errors (conditions-t2, use-lists-t3, decode-radio-t1) | partial |
| F8 Contrastive rows | ~50 rows pairing easily-confused entities/relations: Nadia vs Jules, produces vs uses kW, starts vs ends, store vs pile, define vs call. | 6 model-limitation failures | partial |
| F9 Inferable vs unknown | ~20 rows where the answer is inferable from facts (answer it) vs truly unknown (admit). | shelter-t3 pattern, use-lists-t3 | +1–2 |
| F10 Validators | Unit-aware number check (number+unit pair must appear in facts); UI-term whitelist (buttons named in facts only); pronoun/entity check for named characters; code-literal check outside step mode. | Catches W11 in data and eval | quality gate |
| F11 Human review | 100% of concept rows and analogies; 20% random sample of the rest. | W8 | — |

Not recommended for v3: hyperparameter changes, more epochs, or a larger LoRA rank — no evidence they cause any failure.

## 10. Independent evaluation set design (v3-eval)

Goal: measure grounding on **missions and facts the model has never seen**, so the score cannot come from memorized paraphrases.

### Splits (~300 questions)

| Split | Content | Size | What it measures |
|---|---|---:|---|
| A. Unseen missions | The 8 side missions **absent from `facts.json`**: `request-farm-night-light`, `request-lamp-battery`, `request-lamp-night`, `request-nadia-explore`, `request-pump-site`, `request-site-list`, `request-two-carts`, `request-warehouse-full`. New facts written from `missions.ts`/game source. 10 questions each (4 step-style, 3 clarify, 3 unanswerable). | 80 | True generalization from prompt facts |
| B. Counterfactual facts | Known missions with **altered numbers/names** in the facts (e.g. Comm Tower costs 31 Materials, Floodlight radius 19m). Correct answer must follow the prompt, not training. | 40 | Grounding vs. memorization |
| C. Unseen facts on known missions | 1–2 *new true* facts added to known groups at eval time only (from `defs.ts` / balance values), with questions that need them. | 30 | Reading new prompt content |
| D. Unseen concepts | 4 concepts not in training, confirmed against the in-game Library before writing (candidates: logic gates/booleans, messages/events (`when message`), comparisons, nested loops), each with vetted facts + example. 6 questions each. | 24 | Concept explanation without memorized rows |
| E. State reasoning | All delivered/carrying combinations for delivery tasks, including "carrying more than needed". | 30 | State arithmetic |
| F. Intent & mode stress | Compound questions, "just give me the code" in clarify mode, *why* questions, inferable-vs-unknown pairs. | 40 | Mode compliance, intent, refusal calibration |
| G. Known missions, new questions | Fresh questions on v2 groups, after dedup. | 56 | Continuity with v2 numbers |

### Leakage controls
1. **Write the eval first, freeze it, hash it**, and store it outside the generator's reach. The v3 data generator never receives eval files, eval facts or split-A/C/D facts.
2. Different author than the training generator: eval written by a different model (e.g. Helium) **and** spot-checked by a human; training generated separately.
3. Automatic dedup gate before training: reject any training question with token Jaccard ≥ 0.5 or char-5-gram overlap ≥ 0.6 against any eval question (all groups, not just the same group); also reject training replies that contain any split-B counterfactual value.
4. Split A/C/D facts are **never** added to `facts.json` used by training.

### Grading
- Flags per reply: `correct`, `helpful`, `rule`, plus new **`analogy_fit`** (concept only), **`invented_ui`**, **`number_unit_grounded`**, and test label **`answerable: yes / by_inference / no`**.
- Two independent graders (two different models) + human adjudication of every disagreement; report agreement (Cohen's κ).
- Automatic checks: unit-aware number grounding, UI whitelist, word count, markdown/code, admission regex.
- Report per split with 95% confidence intervals (n=80 ≈ ±10 pp), base vs v2 vs v3, and both raw and adjudicated scores.

### Pre-registered success criteria for v3 (proposed)

| Metric | v2 (test) | v3 target |
|---|---:|---:|
| Split A unseen-mission ok | n/a | ≥ 60% |
| Split B follows counterfactual facts | n/a | ≥ 85% |
| Concept ok (D + concept part of G) | 47% | ≥ 70% |
| Unanswerable admitted | 96% | ≥ 95% |
| Unanswerable fully correct (admission + clean pivot) | 78% | ≥ 90% |
| Invented UI / ungrounded detail (failures) | 7/150 (4.7%) | ≤ 2% |
| Regressions vs base on G | 17/150 | ≤ 5% |

## 11. Recommended next steps (pending approval)

1. **Approve or edit this report.**
2. Build v3-eval first (Section 10), freeze and hash it.
3. Apply the prompt/tooling fixes that need no training: F2 server-side pivot guard, F3 state formatter, F10 validators. These can be measured on the existing v2 adapter against the v2 test set and v3-eval before any retrain.
4. Then generate v3 data per Section 9 (F1, F4–F9, F11), run the dedup gate, train with the v2 config, evaluate once on v3-eval.

For the hackathon pitch, the v2 numbers remain valid with these honest caveats: concepts are not improved, 27 test questions are close paraphrases (on the other 123, still 32% → 63%), and grading was AI-based with an 84/90 spot-check agreement.
