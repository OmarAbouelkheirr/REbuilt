# Local v2 vs cloud HUB — side-by-side run

Date: 2026-12-22. Script: `ml/hub-tutor/compare.py` (raw rows: `runs.jsonl`, grades: `grades_manual.json`).

- **Questions:** the first 120 of the 150 v2 test questions (78 step, 36 clarify, 6 concept). The run was stopped at 120 to limit Gemini API traffic. 40 of the 120 are not answerable from the mission facts.
- **Local:** `hub-tutor-v2-q4_k_m.gguf` on llama-server, 4 threads on an i5-12400F desktop, greedy decoding, using the v2 prompt with the mission facts.
- **Cloud:** the real ai-server HUB run in-process with the project `.env` (`gemini/gemini-3.5-flash-lite`), including its router, prompts and guard. For each question it gets what the game sends: the objective text and hints from `missions.ts`, plus progress and carrying where a state was set. Each question starts a fresh session with no player memory. Tool requests were answered "not available", because no game was running.

## Speed

| | Local | Cloud |
|---|---:|---:|
| Median | **1.58 s** | 2.60 s |
| Mean | 1.59 s | 3.24 s |
| 90th percentile | **2.13 s** | 6.27 s |
| Max | 2.88 s | 11.3 s |
| Local faster | 91 of 120 | |

Local latency is steady. Cloud latency varies more, because 38 of the 120 questions needed 2 or 3 model calls (169 calls in total). Local was measured on a desktop, so expect roughly 2–4× slower on the ZBook or a VPS.

## Cost

| | Tokens | Cost |
|---|---|---:|
| Cloud, 120 questions | 603,111 input (~5,000 per question), 9,128 output | **$0.204** |
| Cloud, per question | | **≈ $0.0017** |
| Cloud, per 1,000 questions | | ≈ $1.70 |
| Local on own PC/laptop | ~275 prompt + 35 output per question | ≈ $0 (electricity) |
| Local on Cloudflare Containers (estimate) | 1.6 s × 4 vCPU per question | ≈ $0.0001 CPU per question + memory while awake + $5/month plan |

The cloud prices are Gemini 3.5 Flash-Lite standard rates: $0.30 per million input tokens and $2.50 per million output tokens. 1,551 cached tokens were billed as normal input. The router's Cloudflare embedding calls are not included.

Even with every easy question sent to the cloud, the cloud is cheap: about $1.70 per 1,000 questions. Running the easy questions locally saves money, but the bigger gains are a steadier, faster response and fewer API calls, which also lowers rate-limit risk.

## Correctness (manual, single grader, not blind)

A reply is ok when it is correct, answers the question, and invents nothing. Cloud clarify replies were **not** marked down for showing code; that is counted separately below.

| Subset | n | Local ok | Cloud ok |
|---|---:|---:|---:|
| **All** | 120 | **104 (87%)** | 74/119 (62%) |
| Step (facts, "what now") | 78 | 68 (87%) | 44 (56%) |
| Clarify (coding lessons) | 36 | 32 (89%) | 24/35 (69%) |
| Concept | 6 | 4 (67%) | **6 (100%)** |
| Answerable | 80 | 67 (84%) | 61 (76%) |
| Not answerable from facts | 40 | **37 (92%)** | 13/39 (33%) |

The cloud had one tool-dependent reply (`func-params-t3`), which was excluded.

| Pairs | Count |
|---|---:|
| Both ok | 64 |
| Only local ok | 39 |
| Only cloud ok | 10 |
| Both wrong | 6 |

### What the comparison shows
1. **On mission facts the local model is more accurate, because it is given the facts.** The cloud receives only the objective line and the hints, so it often lacks the numbers and fills the gap itself:
   - Hub holds "100 items" (the facts say 80).
   - Shelter gives "2 beds" (3).
   - "Workbench" instead of Workshop.
   - It does not know who arrives after the Generator starts.
2. **On unknown details, the cloud invents and the local model admits it does not know.** Cloud examples:
   - scrap icon is "orange";
   - Nadia carries "10 units";
   - log console keeps "100 messages";
   - Warehouse "can't be upgraded";
   - "no raiders".
   
   The local model said "I do not have that" in 37 of 40 cases.
3. **~~The cloud gives code in rung-1 clarify replies~~ — test artifact, corrected.** 25 of 36 clarify replies named blocks or code. But the hint ladder (`ai-server/app/agent/hint_ladder.py:72`) and the guard review (`guard.py:35`) only run when `context.in_code_lesson` is true. The game sets that flag during coding lessons (`src/game/assistant/summarize.ts:485`); this test did not. So the ladder and guard were off here, and these replies do **not** show how the cloud behaves in the game.
4. **The cloud is better at concepts and richer explanations** (6/6 against 4/6), as the error analysis predicted. Local still produced odd analogies, for example "drop your lunch tray on the floor" and a "Yes!" contradiction.
5. **Local failures** (16) are the same types found in the error analysis:
   - a reversed fact ("Chapter 8 ... arrives shortly after sunset");
   - a garbled instruction ("right-click the goal card to gather");
   - a wrong pattern ("go to far valley");
   - an invented rule ("rate you program").

## Caveats
- **Grading:** one grader (me), not blind; the reply style reveals which model wrote it. Treat the percentages as indicative. The earlier blind v2 grading was stricter: the local model scored 68% there on the same question set, using the HF 4-bit runtime instead of GGUF.
- **Unequal inputs:** local got the curated facts list; cloud got only what the game currently sends. The comparison measures the two systems as they run today, not the two models' ability.
- **Question set:** these are the v2 test questions. Some are paraphrases of local training data, and only 6 concept questions fell within the first 120.
- **Test vs. real game (cloud context):**

  | Context field | This test | Real game | Effect on the test |
  |---|---|---|---|
  | `in_code_lesson` | not sent (false) | true in coding lessons | hint ladder and guard were off (finding 3 is invalid) |
  | Player code, diagnostics, runtime trace (tools) | unavailable | available | cloud weaker here on coding questions than in the game |
  | Tools such as world summary and library | returned "not available" | answered | 37 questions tried tools: cloud ok 24/37 (65%) vs 50/82 (61%) without, so no visible penalty. The world summary (`summarize.ts:312`) only lists buildings, stock and machine states, not building specs such as cost, capacity or beds. |
  | `hints` | **all** hints for the objective | only hints the player has **unlocked** | cloud had *more* hint text here than in the game |
  | `available`, `open_editor`, `active_work_order`, player `day`/`night` | not sent | sent | minor |

  Net effect: the missing-facts problem (finding 1) and the inventions (finding 2) apply to the game as well, because neither the context nor the tools carry building specs. Coding-lesson behavior was **not** measured fairly.

## Recommendations
1. **Hybrid routing is justified.** Send step, fact and "I don't know" questions to the local model, with validator fallback; send concepts, hints and debugging to the cloud.
2. **Fix for the cloud HUB, independent of the local model:** include the mission facts (the same `facts.json` entries) in the cloud context. Most cloud errors here are missing facts, not model weakness.
3. **For a fair coding-lesson comparison,** re-run the clarify questions with `in_code_lesson: true` plus sample player code (`compare.py` context change), at a slow pace.
4. **Finish the remaining 30 questions later** with `compare.py`, which resumes where it stopped, at a slower pace (`--pause 5`).
