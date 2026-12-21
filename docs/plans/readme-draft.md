# README.md Proposed Updates (Draft for Approval)

> **Status:** Draft only — `README.md` has **not** been edited. Images, badges, layout, and all other sections stay untouched.

Sources verified against code:
- Chapters & titles: `src/game/content/missions.ts` (Ch8 uses the proposed title `Radio Tower (Encoding)`)
- Language syntax: `src/script/parser.ts` (`try:` / `on error:`)
- Adaptive editor ladder: `src/game/learningPath.ts` (`Cards` → `Blocks` → `Blocks + Preview` → `Guided` → `Code`)
- Settler requests & building grading: `src/game/content/workOrders.ts`, `src/game/content/workOrderCatalog.ts`, `src/game/sim/buildingEval.ts`

---

## Section 1 — "From cards to real code" (adaptive ladder + settler requests + "Later chapters")

### Current text

```markdown
Later chapters add **logs and monitoring**, **error handling** (`try / error`, so a cart has a plan B), **encoding** and **delegating** work to other people in the camp.
```

### Proposed text

```markdown
Every player starts on the **adaptive editor ladder** that fits their age and experience — **Cards → Blocks → Blocks with code preview → Guided → Code** — and steps up a rung once they prove they understand the current idea.

Each chapter after the intro also ends with a **settler request** tied to a real camp building, and **the simulation itself grades the program** (never the AI) against the building or machine behavior in the world.

Later chapters add **Report and Logs** (Ch 5), **error handling** (`try:` / `on error:`, so a cart has a plan B, Ch 7), **encoding** (Ch 8, a decoding puzzle with no code), and **delegating** work to other people in the camp (Ch 9).
```

---

## Section 2 — Chapters table

### Current text

```markdown
## 11 chapters

| # | Chapter | # | Chapter |
|---|---|---|---|
| 1 | Alone in the Dark | 7 | Logs & Monitoring |
| 2 | Power the Camp | 8 | Supply Network (Lists) |
| 3 | Fix the Hauler (Sequence & Cards) | 9 | Autonomous Hauler (Error Handling) |
| 4 | Cards to Real Code | 10 | Radio Tower (Encoding) |
| 5 | Solve Camp Problems | 11 | Outer Valley (Delegation) |
| 6 | Buildings, Inputs & Functions | | |
```

### Proposed text

```markdown
## 9 chapters + Free Play

| # | Chapter | Core concept |
|---|---|---|
| 1 | Wake up the Camp | Controls, hand-gathering, binary & logic gates |
| 2 | Fix the Hauler (Sequence) | Sequence (command order) + Water Pump request |
| 3 | Routes, Counters & Decisions | Loops, variables & conditionals (`repeat`, `set`, `if / else`) + Floodlight request |
| 4 | Solve Camp Problems | Building dependencies & logistics + Farm night-light request |
| 5 | Buildings, Functions & Logs | Building code, functions, parameters, `return`, Report & Logs + Two Carts request |
| 6 | Supply Network (Lists) | Lists & `for each` loops + Site list request |
| 7 | Never Stop (Error Handling) | Error handling (`try:` / `on error:`) + Warehouse full request |
| 8 | Radio Tower (Encoding) | Data encoding (decoding puzzle, no code) + Battery guard request |
| 9 | Outer Valley (Delegation) | Delegation (`nadia.explore`, `nadia.bring`, `when nadia returns:`) + Far valley request |
| — | Free Play | All buildings, machines & concepts unlocked (including Comm Tower messages) |
```

---

## Unchanged sections

Everything else in `README.md` stays identical:
- Header, hero image, badges, demo/play links
- "The story"
- "You write the code. The world runs it."
- The 4×2 visual grid and binary/logic-gates image table in "From cards to real code"
- "HUB, the AI tutor" and Mermaid diagram
- "Built with"
- "Run it locally" and asset pipeline commands
- "Project map" and "Documentation" links
- Footer
