<div align="center">

# REBOOT — Home Valley

**A 3D settlement game where you rebuild a broken valley by programming its machines.**

[![Play the demo](https://img.shields.io/badge/▶_Play_the_demo-reboot--game-F2A93B?style=for-the-badge)](https://reboot-game.3mora-tech.workers.dev)
&nbsp;
[![Trailer](https://img.shields.io/badge/🎬_Watch_the_trailer-red?style=for-the-badge)](#-trailer)

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React_Three_Fiber-20232A?logo=react&logoColor=61DAFB)
![Three.js](https://img.shields.io/badge/Three.js-000000?logo=threedotjs&logoColor=white)
![Python](https://img.shields.io/badge/Python-3776AB?logo=python&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare_Workers-F38020?logo=cloudflare&logoColor=white)

<img src="docs/media/title.png" alt="REBOOT title screen over the Home Valley" width="100%">

</div>

---

## About

Three weeks ago, a faulty update to **MERIDIAN** — the network that ran the city's power, water and logistics — crashed every server. One unhandled edge case brought everything down. The machines in the valley still run their last orders, the settlers are cold and hungry, and you are the engineer who signed off on that update.

**REBOOT** teaches programming through play. You don't control units directly: you write short programs for the carts, pumps, farms and workshops, and watch them run in the world. Bugs look like real bugs: a cart that stalls when storage is full, or a loop that never ends. Fixing them is how the valley comes back to life.

- **For beginners.** Start with drag-and-drop step cards, then switch to real text code once you've written your first loop.
- **Real concepts, in order.** Sequences, loops, conditionals, functions, lists, logs, error handling, encoding and delegation, each one learned when the story needs it.
- **No reflex pressure.** Pause, step through a program line by line, and fix it at your own pace.
- **An AI tutor, HUB.** Ask "what do I do now?" or "why won't my cart move?" in Arabic or English. HUB gives step-by-step hints, never the full answer.
- **A report for parents.** An optional Arabic progress report built from what the player actually learned.

## 🎬 Trailer

<div align="center">

[![REBOOT trailer on YouTube](https://img.youtube.com/vi/527m196pvR4/maxresdefault.jpg)](https://youtu.be/527m196pvR4)

*Click to watch on YouTube*

</div>

▶ **[Play the demo in your browser](https://reboot-game.3mora-tech.workers.dev)** — no install needed. Works best in desktop Chrome or Edge.

## Gameplay

| | |
| --- | --- |
| **Program machines** | Every building and machine can be programmed. People never are. |
| **REBOOT Script** | Reads like English but works like real code: `go to scraps`, `pick up materials`, `repeat forever:`, `if hub is full:` |
| **Cards → Code** | Step cards and text are the same program, so you can switch between them anytime |
| **Living settlement** | Power, water, food, materials and settlers, with day/night solar output and water pressure |
| **Code Repository** | Save, name, pin and reuse scripts across chapters and Free Play |
| **Knowledge Library** | Every concept you learn is written down for you to look up later |

### Chapters

| # | Chapter | You learn |
| --- | --- | --- |
| 1 | Alone in the Dark | Moving around, gathering by hand |
| 2 | Power the Camp | Building and power |
| 3 | Fix the Hauler | Sequences and step cards |
| 4 | Cards to Real Code | Text code and loops |
| 5 | Solve Camp Problems | Conditionals |
| 6 | Buildings, Inputs & Functions | Functions and building programs |
| 7 | Logs & Monitoring | Debugging with logs |
| 8 | Supply Network | Lists |
| 9 | Autonomous Hauler | Error handling |
| 10 | Radio Tower | Encoding |
| 11 | Outer Valley | Delegation |
| ∞ | Free Play · Full Valley | Everything together |

```text
repeat forever:
    go to scraps
    pick up materials
    go to building site
    drop all
```

## Tech stack

| Layer | Tools |
| --- | --- |
| Game | React 19, React Three Fiber, Three.js, Zustand, CodeMirror 6, Vite |
| Language | REBOOT Script: our own lexer, parser and interpreter ([`src/script/`](src/script/)) |
| Simulation | Deterministic 20 Hz fixed tick, A* pathfinding |
| AI tutor (HUB) | Python, LangGraph agent loop, reply guard, summarizer and memory ([`ai-server/`](ai-server/)) |
| 3D assets | Kiln, glTF Transform + Meshopt, Kenney and Quaternius CC0 packs |
| Trailer | Remotion, recorded from the real game ([`trailer/`](trailer/)) |
| Hosting | Cloudflare Workers: static game + Python Worker for HUB |
| Tests | Vitest, Playwright, pytest + AI evals |

## Run locally

Requires **Node.js 24**. For the AI tutor you also need **Python** and [`uv`](https://docs.astral.sh/uv/).

```sh
npm install
npm run dev:game          # play the game at http://localhost:5173/game.html
```

To run the HUB assistant locally (in a second terminal):

```sh
cd ai-server
uv sync
copy .env.example .env    # set ASSISTANT_MODEL and a provider key, or "fake"
cd ..
npm run dev:ai            # ws://127.0.0.1:8787/ws
```

The game runs fine without it; the HUB button just shows that the assistant is offline.

### Useful commands

| Command | What it does |
| --- | --- |
| `npm run dev:game` | Start the game in the dev server |
| `npm run build:game` | Build the game into `dist-game/` |
| `npm run deploy:game` | Build and publish the game to Cloudflare (`reboot-game`) |
| `npm run deploy:ai` | Publish the HUB assistant Worker (`reboot-hub`) |
| `npm run typecheck` · `lint` · `test` | Type check, lint, and unit tests |
| `npm run test:e2e` | Browser tests with Playwright |
| `npm run preview:app` | Open the standalone 3D asset previewer |

## Project structure

```text
src/
├── game/           # The game: scene, simulation, UI, missions, HUB bridge, parent report
├── script/         # REBOOT Script language (lexer, parser, interpreter)
├── previewer/      # Standalone 3D asset previewer
└── style/          # Visual style tokens (single source of truth)
ai-server/          # HUB AI tutor (Python, deployed as a Cloudflare Python Worker)
trailer/            # Remotion trailer and demo video projects
assets/             # Asset catalog, briefs, Kiln sources, references and renders
public/models/      # Optimized Meshopt GLBs used by the game
scripts/            # Asset pipeline, catalog, style sync and deploy scripts
docs/               # Design, production, style and technical docs
tests/              # Vitest unit/simulation tests and Playwright e2e
```

## Documentation

| Topic | Doc |
| --- | --- |
| Game design | [`docs/design/GAME_DESIGN_PLAN.md`](docs/design/GAME_DESIGN_PLAN.md) |
| REBOOT Script spec | [`docs/design/REBOOT_SCRIPT_SPEC.md`](docs/design/REBOOT_SCRIPT_SPEC.md) |
| Story & missions | [`docs/production/NARRATIVE_AND_CONTENT.md`](docs/production/NARRATIVE_AND_CONTENT.md) |
| AI tutor plan | [`docs/tech/ai-assistant/README.md`](docs/tech/ai-assistant/README.md) |
| Architecture | [`docs/tech/ARCHITECTURE.md`](docs/tech/ARCHITECTURE.md) · [`TECH_STACK.md`](docs/tech/TECH_STACK.md) |
| Visual style | [`docs/style/VISUAL_STYLE_LOCK.md`](docs/style/VISUAL_STYLE_LOCK.md) · [`STYLE_GUIDE.md`](docs/style/STYLE_GUIDE.md) |
| Asset pipeline | [`docs/pipeline/ASSET_PIPELINE.md`](docs/pipeline/ASSET_PIPELINE.md) |
| Changes | [`CHANGELOG.md`](CHANGELOG.md) · [`KNOWN_ISSUES.md`](KNOWN_ISSUES.md) |

<details>
<summary><b>3D asset pipeline commands</b> (Kiln, catalog, approvals)</summary>

Assets are made with **Kiln** and go through a two-step human approval (reference, then model) before they reach the game.

| Command | Purpose |
| --- | --- |
| `npm run kiln:repair` | Repair Kiln workspace paths after cloning or moving the repo |
| `npm run kiln:status` · `kiln:view` | Check Kiln and the GPU render service · open the review dashboard |
| `npm run style:crops` · `style:sync` | Regenerate reference crops · sync style tokens to Kiln |
| `npm run catalog:list` | List all assets with their status and approvals |
| `npm run catalog:approve-ref -- ...` | Gate 1: approve a reference image |
| `npm run catalog:approve-model -- ...` | Gate 2: approve a model revision |
| `npm run asset:export -- ...` | Export a GLB from Kiln |
| `npm run asset:optimize -- <in> <out>` | Optimize a GLB with glTF Transform + Meshopt |
| `npm run asset:ingest -- <id>` | Publish an approved asset to the runtime manifest |
| `npm run asset:import-pack -- ...` | Stage a third-party GLB/glTF pack for review |
| `npm run pipeline:validate` | Check style sync, catalog, approvals, GLBs and portability |

</details>

## Team

Made by **Nour Eldeen Mahmoud**, **Omar Abo Elkheir Ramadan** and **Moamen Mohsen Mosaad**: design, engineering, AI and narrative.

### Credits

- **3D:** Kiln · Kenney City Kit Industrial, Factory & Car Kits · Quaternius Downtown City, Modular Characters, Survival, Nature & Animation Library (CC0)
- **UI, VFX & audio:** Kenney UI & Particle Packs · Stylized VFX · CC0 SFX & ambience
- **Fonts:** Fredoka & Nunito (SIL Open Font License)
