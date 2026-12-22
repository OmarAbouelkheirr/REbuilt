<div align="center">

<a href="https://youtu.be/527m196pvR4"><img src="docs/media/video-cover.jpg" alt="REBOOT — watch the 3-minute demo" width="100%"></a>

# REBOOT · ريبوت

### Code the city back to life.

**A 3D city-builder where programming is how you rebuild the world.**<br>
Start with cards, build with blocks or write code in English or Egyptian Arabic.<br>
Rebuild a settlement, solve residents’ requests and show someone how your programs keep the city running.

[![Play in your browser](https://img.shields.io/badge/▶_PLAY-in_your_browser-E09F2D?style=for-the-badge&labelColor=24272B)](https://reboot-game.3mora-tech.workers.dev/)
[![Watch the demo](https://img.shields.io/badge/▶_WATCH-3--min_demo-E09F2D?style=for-the-badge&logo=youtube&logoColor=white&labelColor=24272B)](https://youtu.be/527m196pvR4)

![AI Summit 2026 Hackathon](https://img.shields.io/badge/AI_Summit_2026-Hackathon-24272B?style=flat-square)
![React Three Fiber](https://img.shields.io/badge/React_Three_Fiber-3D-24272B?style=flat-square&logo=threedotjs)
![LangGraph](https://img.shields.io/badge/LangGraph-AI_agent-24272B?style=flat-square)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-24272B?style=flat-square&logo=cloudflare)

[Learning paths](#a-starting-point-for-every-level) · [Settler requests](#settler-requests-and-tickets) · [Campaign](#nine-chapters-and-free-play) · [My Journey](#my-journey) · [AI architecture](#how-hub-works) · [Local setup](#run-it-locally)

</div>

---

## One cart, four trips

The city of **MERIDIAN** went dark when a bad message brought down the central system that ran its trucks, power and water. In the valley outside the city, the survivors have a damaged camp, a maintenance assistant called **HUB** and machines waiting for instructions.

In Chapter 3, your cart carries **four units** of material per trip. The Central Hub needs **sixteen**. Can you give the cart one route that keeps working until all four loads arrive?

![A cart follows the highlighted program line by line, collecting scrap and delivering its cargo](docs/media/code-running.gif)

REBOOT puts three things at the center of learning:

- **Predict the result.** Before the cart moves, work out where it will go and what it will carry.
- **Watch the program run.** Step through a route, inspect the cargo and read the trace. A program can run without errors and still deliver to the wrong building.
- **Apply the idea somewhere new.** Once the Hub is supplied, a resident needs materials at a construction site. Which part of the route has to change?

## A starting point for every level

A first-time player can complete a delivery before learning to type. Someone who already programs can go straight to text, write reusable functions and handle a full warehouse. They share the same city and the same delivery goal.

| Way to play | What the learner does |
| --- | --- |
| **Cards** | Arrange actions in order and choose destinations. Start with the sequence of events. |
| **Blocks** | Snap commands together and nest actions inside a loop or a condition. |
| **Blocks with preview** | Compare the blocks with the script they produce. See where a loop starts and which steps belong inside it. |
| **Guided** | Build instructions with prompts and choices while following the structure of the program. |
| **Code** | Write REBOOT Script directly, inspect diagnostics and step through execution. |

![The Chapter 3 route built with a repeat block and four actions](docs/media/readme/visual.jpg)

### The same delivery in two languages

In **Settings**, choose **العربية (المصرية)**. A second setting, **لغة البرمجة**, lets you keep the commands in English or switch them to Arabic. The Arabic editor supports right-to-left code, Arabic identifiers and suggestions for mistyped commands. Switching the display language preserves the program.

<table>
<tr><th width="50%">English</th><th width="50%">العربية</th></tr>
<tr><td><pre dir="ltr">repeat 4 times:
    go to scrap pile
    pick up materials
    go to hub
    drop all</pre></td><td><pre dir="rtl">كرّر 4 مرات:
    روح كومة الخردة
    شيل مواد
    روح المركز
    نزّل الكل</pre></td></tr>
</table>

![Chapter 3 in Egyptian Arabic with a four-trip loop in the right-to-left editor](docs/media/readme/arabic.jpg)

### How personalization works

The [learning path](src/game/learningPath.ts) uses age band and prior coding experience to suggest a starting editor. A child new to programming might begin with cards, a learner familiar with blocks can start there, and an experienced programmer can choose text from the outset.

After a completed programming objective, the game considers **what the player ran, errors and retries, reuse of a skill, and the kind of guidance received**. Asking what a loop means keeps full independence credit. Asking for the exact command or where to put it carries different weight.

The game can offer the next editor or suggest more support after repeated difficulty. Players can defer a change. Each task also has a minimum set of tools, so a player gets an editor capable of expressing the solution.

**Reading and motion preferences** are independent of programming experience. Players can adjust text size, choose an easier-to-read font and reduce camera motion. The in-game library lets them revisit unlocked concepts while working on a problem.

<details>
<summary><strong>Explore the editor gallery · cards, functions, lists, debugging and logic puzzles</strong></summary>

<table>
  <tr>
    <td width="50%"><img src="docs/media/code-sequence.jpg" alt="Instruction cards: go to scrap pile, go to hub, pick up materials, drop all"></td>
    <td width="50%"><img src="docs/media/code-loops.jpg" alt="Cards inside a repeat 4 times block"></td>
  </tr>
  <tr>
    <td><b>1 · Sequence.</b> Put the jumbled steps in order so the cart collects scrap before returning to the Hub.<br><sub>Everyday example · a recipe, or directions to a place.</sub></td>
    <td><b>2 · Loops.</b> One trip is not enough. Wrap the cards in <code>repeat 4 times</code> and the cart keeps the camp supplied by itself.<br><sub>Everyday example · delivery routes, a factory line.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/media/code-variables.jpg" alt="The same program as text code with a trip counter"></td>
    <td><img src="docs/media/code-conditions.jpg" alt="repeat 3 times with if hub is full inside"></td>
  </tr>
  <tr>
    <td><b>3 · Cards become text.</b> The same program, now as real code, with autocomplete and live error messages, plus a variable that counts the trips.<br><sub>Everyday example · a step counter, a scoreboard.</sub></td>
    <td><b>4 · Conditions.</b> The hub is almost full. <code>if hub is full:</code> sends the cart somewhere else instead of piling cargo up.<br><sub>Everyday example · traffic lights, thermostats.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/media/code-functions.jpg" alt="function haul(source, dest) and function pick_dest() with return"></td>
    <td><img src="docs/media/code-lists.jpg" alt="set piles to a list and for each pile in piles: haul(pile, dest)"></td>
  </tr>
  <tr>
    <td><b>5 · Functions.</b> Write <code>haul(source, dest)</code> once and reuse it. Let <code>pick_dest()</code> return the next destination.<br><sub>Everyday example · a checklist you follow every time.</sub></td>
    <td><b>6 · Lists &amp; for each.</b> One loop visits each pile in a list and calls <code>haul(pile, dest)</code>.<br><sub>Everyday example · going through a to-do list.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/media/code-debugging.jpg" alt="The running line highlighted, with the step trace under the editor"></td>
    <td><img src="docs/media/concept-conditions.jpg" alt="Concept card: conditions in the game and in real life"></td>
  </tr>
  <tr>
    <td><b>7 · Debugging.</b> The cart goes to the wrong place? Step through the program, watch each line light up and read the trace.<br><sub>Everyday example · finding why something broke.</sub></td>
    <td><b>Every concept, in real life.</b> Each idea comes with a card that links the code back to the world outside the game.</td>
  </tr>
</table>

Later chapters add **logs and monitoring**, **error handling** (`try / on error`, so a cart has a plan B), **encoding** and **delegating** work to other people in the camp.

<table>
  <tr>
    <td width="50%"><img src="docs/media/binary.jpg" alt="Binary signal encoder puzzle"></td>
    <td width="50%"><img src="docs/media/logic-gates.jpg" alt="Logic gates circuit puzzle"></td>
  </tr>
  <tr>
    <td align="center"><b>Binary:</b> flip bits to send the right frequency</td>
    <td align="center"><b>Logic gates:</b> wire AND / OR / NOT chips to power the coils</td>
  </tr>
</table>

</details>

## A settlement that depends on its residents

A stalled workshop can mean a missing engineer, a power shortage or a problem in the program. Open **Report → People** to find a resident, check the resource bars, then follow the machine and building logs to see where work stopped.

| Resident | What changes in the valley |
| --- | --- |
| Worker | Gathers scrap and moves goods between buildings. |
| Engineer | Builds, repairs and crafts kits at the workshop. |
| Farmer | Operates the Water Pump and Hydro Farm. |
| Scout | Explores the valley on your orders. Nadia reports what she found when she returns. |
| Mechanic | Runs the Garage and helps upgrade the scout vehicle. |

### Settler requests and tickets

![Ruth asks for a floodlight near the Hydro Farm. The player can open the relevant program from her request.](docs/media/readme/request.jpg)

**Ruth's crops slow down at night.** She needs a floodlight within 24 metres of the Hydro Farm. It should switch on after dark and off during the day. A correct condition on a lamp across town still leaves the farm in the dark.

Chapters 2–9 each end with a required request. Optional tickets give players more chances to apply a familiar idea in a new setting. A request can ask players to predict an outcome, assemble a rule or explain how an existing system works.

The [work-order checks](src/game/content/workOrders.ts) accept alternative solutions that satisfy the task. A successful isolated preview can unlock the next chapter without waiting for nightfall. The report distinguishes **passed in preview** from **completed in the city**.

## Nine chapters and Free Play

| Chapter | What happens | What you practise |
| --- | --- | --- |
| 1 · Wake up the Camp | Boot the Hub and restart the generator. | Binary numbers and logic gates |
| 2 · Fix the Hauler | Stop a runaway cart and supply a pump site. | Sequencing and destinations |
| 3 · Routes, Counters & Decisions | Count trips and reroute cargo when storage fills up. | Loops, variables and conditions |
| 4 · Solve Camp Problems | Connect water, food, storage, housing and electricity. | Building rules and dependencies |
| 5 · Buildings, Functions & Logs | Craft a repair kit, coordinate carts and investigate missing supplies. | Parameters, return values and debugging |
| 6 · Supply Network | Visit a changing list of sites with one route. | Lists and iteration |
| 7 · Never Stop | Recover when a warehouse cannot accept a delivery. | Error handling and fallback routes |
| 8 · Radio Tower | Decode a signal and protect the battery at night. | Encoding and resource constraints |
| 9 · Outer Valley | Send Nadia to explore and act on her report when she returns. | Delegation and event-driven programming |

**Free Play** opens the valley for experimentation. Players can also jump to a chapter to practise a particular skill. Jumping ahead can unlock buildings and settle earlier requests automatically, so chapter position alone cannot establish mastery.

## My Journey

Choose **My Journey (رحلتي)** on the main menu after saving a game. A learner can show a parent exactly what they built, starting with the city itself.

![A saved city in read-only mode with Cart-1 selected, its trip count, delivered cargo and a link to the program](docs/media/readme/city.png)

- **My City** lets you explore a read-only 3D copy of the save. Select a building or cart, inspect its program and see the economy at save time. The viewer keeps unrun edits separate from applied code. A cart's lifetime totals can span several programs.
- **My Progress** connects an interactive chapter route, skill badges, a help breakdown and an error chart. Pick a chapter to inspect its objectives, open an unlocked concept in the library or revisit a resident's ticket.
- **Parent Summary** links observations to examples. A useful question to ask together is *“What would your cart do if the warehouse filled up halfway through the route?”*

![Arabic progress dashboard showing a chapter route, selected objectives, evidence links and help levels](docs/media/readme/progress.png)

**Reading the numbers.** The current save and the device's learning journal have different histories. The journal can span multiple games. The help chart groups completed programming tasks by recorded guidance level, with unclassified tasks shown separately. HUB questions and manual hints have their own counts. These measures cannot tell you what percentage of a solution came from AI.

My Journey reads local data without advancing the simulation, writing the save or calling an AI service. The separate in-game [parent report](src/game/report/parentReportAi.ts) can request an optional Arabic paragraph from a structured summary. The screenshots above use an example save.

## HUB, the AI tutor

<table>
  <tr>
    <td width="50%"><img src="docs/media/ask-hub.jpg" alt="HUB explaining why the cart stops"></td>
    <td width="50%"><img src="docs/media/hub-chat.jpg" alt="HUB answering in Arabic and English next to the player code"></td>
  </tr>
</table>

A player asks, *“Why did my cart stop?”* HUB can inspect the current objective, the program, diagnostics and recent execution trace. If the destination is full, HUB can point the player to the failing delivery and ask where else the cargo could go. The simulation decides whether the next attempt works.

### How HUB works

```mermaid
flowchart TD
    Game["Game client · objective, editor and world state"]
    Game --> Coach["Local coach · repeated errors and stalled attempts"]
    Coach --> Nudge["In-game nudge"]
    Game -->|"Question and context over WebSocket"| Server["FastAPI · session and learner profile"]
    Server --> Route{"Semantic routing enabled?"}
    Route -->|Yes| Mode["Guide · Tutor · Debugger"]
    Route -->|No| Help["Hint policy for the current objective"]
    Mode --> Help
    Help --> Agent["LangGraph agent"]
    Memory[("Session history and memory summaries")] --> Agent
    Agent <-->|"Model calls"| Provider["Configured model and fallbacks"]
    Agent <-->|"Tool calls and results"| Tools["Game tools · inspect state and point to the UI"]
    Agent --> Review{"Reply review required?"}
    Review -->|Yes| Guard["ReplyGuard"]
    Guard -->|"Revise within retry budget"| Agent
    Guard -->|"Approved reply or safe fallback"| Reply["Response in the game"]
    Review -->|"Stream directly"| Reply
```

| Layer | Responsibility |
| --- | --- |
| [Local coach](src/game/assistant/proactiveCoach.ts) | Notices repeated errors, unchanged reruns and pauses during a lesson. Cooldowns and dismissals limit interruptions. |
| [Client bridge](src/game/assistant/assistantBridge.ts) | Connects the active game to FastAPI over WebSocket. The assistant can request relevant code and game state during a live conversation. |
| [Semantic router](ai-server/app/agent/router.py) | When configured, selects a **Guide** for navigation, a **Tutor** for concepts or a **Debugger** for code problems. Each mode has a different tool set. |
| [Hint ladder](ai-server/app/agent/hint_ladder.py) | The server sets the level of help per objective. It can clarify the goal, explain the concept, name one command, then suggest where that command belongs. A concept question stays at the concept level. |
| [Agent loop](ai-server/app/agent/loop.py) | LangGraph coordinates model calls, tool results and conditional review. The [shared contract](shared/assistant-tools.json) defines 12 tools, including reading a trace, highlighting a line, focusing the camera and opening a library page. |
| [Response checks](ai-server/app/agent/guard.py) | A [code filter](ai-server/app/agent/code_guard.py) limits generated code. On reviewed turns, a rejected draft can be revised. Exhausting the review budget returns a fallback hint. |
| [Memory](ai-server/app/agent/memory.py) | The server can retain summaries across sessions using SQLite locally or D1 on Cloudflare. This is separate from the device learning journal. |

**What happens without the server?** The campaign, local programming runtime, mission checks, library and My Journey still work. Live HUB conversations require a connection. With voice enabled, players can speak to HUB or listen to its replies.

### Our own small model (experimental)

We also fine-tuned **our own tutor model** for HUB's easy, repetitive questions: "what do I do now?", mission facts, and first-level lesson help. It runs **beside** the cloud HUB, not instead of it.

- **Qwen2.5-1.5B + QLoRA**, trained in **14 minutes** on a 6 GB gaming GPU, on 600 examples written from the game's own mission data.
- **About 1 GB on disk, and it runs on a CPU** with no GPU and no internet: a median of 1.6 s per reply.
- **Good replies rose from 32% to 68%** on 150 new questions, in a blind A/B test against the base model. It now says "I don't have that detail" instead of inventing one (1 → 39 of 50 questions).
- **Faster and cheaper than the cloud on the same 120 questions:** 1.6 s against 2.6 s, and near-zero cost against about $1.70 per 1,000 questions. It still has limits: programming concepts stay with the cloud.

It is not wired into the game yet. Model: [huggingface.co/dev3mora/reboot-hub-tutor](https://huggingface.co/dev3mora/reboot-hub-tutor). Details, results and how to chat with it: [`ml/hub-tutor`](ml/hub-tutor/README.md).

### How we test the learning experience

The [chapter contract](docs/chapter-authoring.md) records each objective's actor, expected outcome, allowed tools and evidence. Tests check alternate valid programs, tempting wrong solutions and save migration. The [HUB evaluation suite](ai-server/tests/evals/README.md) pairs questions in English and Arabic with game snapshots to check language, tool choice, error-line references, locked concepts and solution leakage.

```sh
npm test -- tests/unit/chapter-contract.test.ts tests/unit/part3-work-orders.test.ts tests/unit/my-journey.test.ts
npx playwright test tests/e2e/my-journey.spec.ts tests/e2e/ui-panels-rtl.spec.ts --workers=1
```

## Built with

| Part | Tech |
|---|---|
| **Game** | React, Three.js with React Three Fiber and drei, Zustand, Blockly, CodeMirror 6 (the in-game code editor), Vite |
| **AI tutor** | Python, FastAPI, LangGraph, LiteLLM, SQLite or D1 memory, ReplyGuard and code guard |
| **Own model** | Qwen2.5-1.5B fine-tuned with QLoRA (PEFT, bitsandbytes, Transformers), served on CPU with llama.cpp (GGUF Q4_K_M) |
| **3D assets** | Authored with [Kiln](https://www.npmjs.com/package/@instruktlabs/kiln), optimized with glTF Transform + Meshopt, through a 2-gate human-approved asset catalog. Sky, terrain and the far city are procedural. |
| **Hosting** | Cloudflare Workers for static game assets and a Python Worker for HUB |
| **Testing** | Vitest, Playwright, pytest |

---

## Run it locally

Use **Node.js 24** for the game. The optional AI tutor also needs **Python 3.12+** and [uv](https://docs.astral.sh/uv/).

```sh
npm install
npm run dev:game          # play at http://localhost:5173/game.html
```

For local HUB, copy [ai-server/.env.example](ai-server/.env.example) to `ai-server/.env` if you do not already have one. Set `ASSISTANT_MODEL=fake` for a key-free test response, or configure a model and its provider key for live tutoring. Then run the following in another terminal.

```sh
cd ai-server
uv sync
uv run uvicorn app.main:app --port 8787
```

The game connects to `ws://127.0.0.1:8787/ws`. Without the server, the game is fully playable and HUB is simply offline.

| Command | What it does |
|---|---|
| `npm run dev:game` | Play the game in the dev server |
| `npm run build:game` | Build the game into `dist-game/` with only the assets it uses |
| `npm test` / `npm run test:e2e` | Unit tests (Vitest) / browser tests (Playwright) |
| `npm run deploy:game` | Publish the game to Cloudflare Workers (`npx wrangler login` once) |
| `npm run deploy:ai` | Deploy the HUB assistant Worker |

<details>
<summary><b>Asset pipeline commands</b></summary>

<br>

| Command | Purpose |
| --- | --- |
| `npm run preview:app` | Standalone isometric 3D asset previewer |
| `node kiln.mjs <args>` | Run the workspace-pinned Kiln CLI |
| `npm run kiln:status` / `kiln:view` | Kiln capabilities and GPU render service / Live Review dashboard |
| `npm run kiln:check` / `kiln:repair` | Check or repair Kiln workspace paths after moving machines |
| `npm run style:crops` / `style:sync` | Regenerate style crops / sync `src/style/tokens.json` into Kiln |
| `npm run catalog:list` | List cataloged assets, statuses and Gate 1/2 approvals |
| `npm run catalog:add -- ...` | Register a new planned asset |
| `npm run catalog:status -- ...` | Update an asset's status and attach a reference or revision |
| `npm run catalog:approve-ref -- ...` / `catalog:reject-ref -- ...` | Record a Gate 1 decision against an exact reference SHA-256 |
| `npm run catalog:approve-model -- ...` | Record Gate 2 approval against an exact model revision |
| `npm run asset:export -- ...` | Export a raw GLB from Kiln into `assets/exports/` |
| `npm run asset:optimize -- <in> <out>` | Optimize a GLB with glTF Transform + Meshopt |
| `npm run asset:ingest -- <id>` | Publish an approved revision to the runtime manifest |
| `npm run asset:import-pack -- ...` | Stage a local asset pack GLB/glTF for Gate 2 review |
| `npm run asset:list` / `asset:remove` / `asset:inspect -- <glb>` | Manage and inspect runtime manifest entries |
| `npm run pipeline:validate` | Validate tokens, style sync, catalog, approvals, GLBs and portability |

</details>

---

## Project map

```text
src/game/        the game: scene, simulation, code runtime, UI, HUB client, chapters and library
ai-server/       HUB, the AI tutor (FastAPI + LangGraph), deployed as a Python Worker
shared/          protocol and tool definitions shared by the game and HUB
ml/hub-tutor/    our own fine-tuned HUB model: data, training, evaluation, local chat
src/previewer/   standalone 3D asset previewer
assets/          asset catalog, briefs, references, Kiln sources and renders
public/models/   optimized GLBs used by the game
docs/media/trailers/  trailer projects and capture scripts
docs/            design, production, style and tech documentation
```

## Documentation

- [Chapter authoring and assessment](docs/chapter-authoring.md) · [My Journey design](docs/plans/my-journey.md) · [HUB evaluations](ai-server/tests/evals/README.md)

- **Game design:** [`docs/design/GAME_DESIGN_PLAN.md`](docs/design/GAME_DESIGN_PLAN.md)
- **Architecture:** [`docs/tech/ARCHITECTURE.md`](docs/tech/ARCHITECTURE.md), with the stack in [`docs/tech/TECH_STACK.md`](docs/tech/TECH_STACK.md)
- **AI tutor plan:** [`docs/tech/ai-assistant`](docs/tech/ai-assistant/README.md)
- **Own tutor model:** [`ml/hub-tutor`](ml/hub-tutor/README.md), with the [error analysis](ml/hub-tutor/V2_ERROR_ANALYSIS.md) and the [local vs cloud comparison](ml/hub-tutor/results/compare/REPORT.md)
- **Visual style:** [`docs/style/VISUAL_STYLE_LOCK.md`](docs/style/VISUAL_STYLE_LOCK.md) and [`docs/style/STYLE_GUIDE.md`](docs/style/STYLE_GUIDE.md)
- **Asset pipeline & approvals:** [`docs/pipeline/ASSET_PIPELINE.md`](docs/pipeline/ASSET_PIPELINE.md)
- **Kiln setup:** [`docs/tech/kiln.md`](docs/tech/kiln.md)

---

<div align="center">

**REBOOT**, built for the AI Summit 2026 Hackathon.

[Play it](https://reboot-game.3mora-tech.workers.dev/) · [Watch the demo](https://youtu.be/527m196pvR4)

</div>
