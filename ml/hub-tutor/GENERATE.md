# Writing the raw examples

Write one file per group in `ml/hub-tutor/data/raw/<group>.jsonl`, one JSON object per line. English only.

## Groups (500 rows)
- 12 code lessons, 25 rows each: order, loop, variables, conditions, func-define, func-params, func-return, use-lists,
  catch-error, order-explore, order-bring, order-when.
  Kinds: 10 `clarify`, 5 `concept`, 6 `hint`, 4 `solution`.
- 17 guide objectives, 8 rows each, kind `guide`: gather-hub, boot-hub, gather-gen, start-gen, stop, repair, water, farm,
  warehouse, shelter, solar, workshop, fix-cart2, open-report, build-comms, decode-radio, nadia-dawn.
- 8 concepts asked outside a lesson, 8 rows each, kind `concept`: concept-sequence, concept-loop, concept-variable,
  concept-condition, concept-function, concept-list, concept-errors, concept-dependency.

Row: `{"kind": "...", "question": "...", "reply": "..."}`.
gather-hub and gather-gen rows also need `"progress": [done, goal]` (goal is the real one in missions.ts) and
`"carrying": n` (Materials in the hero's hands). The reply must fit that state: remaining = goal - done; if carrying covers
the remaining amount, only tell them to deliver. Cover varied states.

## Facts
Use only facts from these files; look up each objective by its id:
- `src/game/i18n/locales/en/missions.ts` (objective text, howTo, hints)
- `src/game/i18n/locales/en/library.ts` (concepts, buildings)
- `src/game/ui/concepts/lessons.ts` (what each lesson shows and why)
For guide rows, answer from the objective's text, howTo and FIRST hint: that is all the model will see. Do not state a number,
button or place that is not in them. If the question asks for more, say what is known.

## Replies, in HUB's voice
HUB is a short, warm, curious robot teammate for learners of about 10 and up. 1-3 short sentences, 8-48 words, plain text on one line.
- `clarify` (rung 1): what the task wants, or what to try and watch. End with or include a small question. No solution steps.
- `concept`, `hint`, `solution` in a lesson (rung 2): the idea, with one everyday analogy. Do not say what to put where.
  For `solution` (player demands the answer or code) decline lightly, give the idea and invite a try.
- Rungs 1 and 2 never name a command, block, card or code, even though the objective text may.
- `guide`: the one next step, concrete.
- `concept` outside a lesson: answer the question fully with an everyday example, no code.
Never invent past events, feelings, results or progress. Never claim to see the player's code or say that something is fixed.

## Questions
Sound like real players: short, sometimes vague, sometimes frustrated, occasional typo or lowercase. A question must be answerable
from the context. No debugging questions with a specific error, no Arabic. Vary the wording, sentence openings and analogies;
do not fill a template. `hint` and `solution` questions must contain a word such as hint, clue, stuck, solution, solve, answer,
or "the code"; `clarify` and `concept` questions must not.

## Style reference
`ml/hub-tutor/data/seed_v0.jsonl` has 22 examples. Match the style, do not copy them.

## Check
`ai-server/.venv/Scripts/python ml/hub-tutor/build_dataset.py --only <group>` after each file, then without `--only` at the end.
It checks form only. Reread every reply for truth and leaks yourself.
