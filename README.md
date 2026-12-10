# REBOOT — 3D Asset Production Pipeline

A complete, portable, reusable 3D asset production pipeline for **REBOOT** (post-collapse industrial rebuilding RTS), built with **Kiln** (`@instruktlabs/kiln`), **glTF Transform + Meshopt**, a centralized **2-gate human-approved Asset Catalog**, **Local Asset Pack Import**, and a standalone **Isometric 3D Asset Previewer**.

> **Current status.** All 13 Phase 2 core buildings/industrial assets are finalized (`Game Ready` in `src/assets/assetManifest.json`). Phase 1 environment assets remain in catalog review (`9` Awaiting Model Approval, `2` Awaiting Reference Approval), and all 22 Phase 3 assets (Characters & Logistics) are staged in `Awaiting Model Approval` under `public/models/review/`. The previewer includes a procedural world, non-default Phase 2 & Phase 3 settlement preview overlays, and an isolated simulation foundation.

## Quick Start

Use Node.js 24 for the TypeScript config loader and local tooling.

```sh
npm install
npm run kiln:repair       # Only needed after cloning/moving the repository to a new machine
npm run style:crops       # Regenerate category crops from the 3 locked REBOOT screenshots
npm run style:sync        # Sync src/style/tokens.json -> Kiln project "reboot" & style header
npm run pipeline:validate # Verify style sync, catalog, approvals, GLBs, and portability
npm run preview:app       # Launch the standalone Isometric 3D Asset Previewer (http://localhost:5173)
npm run dev:game          # Play the vertical slice (http://localhost:5173/game.html)
```

## Folder Structure

```text
.
├── .agents/
│   ├── mcp_config.json                 # Antigravity MCP config for kiln_workspace
│   ├── rules/                          # Antigravity rules (inline .cursor/rules/*.mdc)
│   └── skills/
│       ├── kiln-*                      # Kiln-managed skills (do not edit)
│       └── reboot-asset-workflow/      # REBOOT 2-gate approval & pipeline skill
├── .cursor/
│   ├── mcp.json                        # Cursor MCP config for kiln_workspace
│   └── rules/                          # Single source of truth for persistent project rules
├── .kiln/                              # Kiln workspace metadata & local project "reboot"
├── assets/
│   ├── briefs/                         # Per-asset briefs (from ASSET_BRIEF_TEMPLATE.md)
│   ├── catalog/asset-catalog.json      # Centralized asset catalog (statuses, approvals, provenance)
│   ├── exports/                        # Raw reproducible Kiln GLB exports (gitignored)
│   ├── imports/                        # Raw third-party local pack originals (preserved)
│   ├── kiln/                           # Saved Kiln project revisions (editable source + GLB)
│   ├── references/                     # Per-asset Gate 1 reference images (active + rejected)
│   ├── renders/                        # Multi-angle Gate 2 GPU preview renders
│   ├── source/                         # Editable .kiln.js source files organized by phase
│   └── style/                          # Generated Kiln project profile & reboot-style.header.kiln.js
├── docs/
│   ├── pipeline/                       # ASSET_PIPELINE.md, ASSET_BRIEF_TEMPLATE.md, PRODUCTION_PHASES.md
│   ├── style/                          # STYLE_GUIDE.md, KILN_STYLE_BRIEF.md, REFERENCE_GENERATION.md, references/
│   └── tech/                           # kiln.md, agents.md
├── public/
│   ├── catalog/                        # Previewer-synced catalog & reference/render media
│   └── models/                         # Optimized, Meshopt-compressed GLBs
├── scripts/
│   ├── asset-catalog.mjs               # Catalog & 2-gate approval CLI
│   ├── asset-pipeline.mjs              # Export, glTF Transform + Meshopt, ingest, local pack import
│   ├── crop-references.mjs             # Generates category crops from primary REBOOT screenshots
│   ├── kiln-mcp-launcher.mjs           # Portable MCP server launcher (zero hardcoded paths)
│   ├── kiln-style-sync.mjs             # Syncs src/style/tokens.json -> Kiln project "reboot"
│   └── validate-pipeline.mjs           # Automated end-to-end pipeline validator
└── src/
    ├── assets/assetManifest.json       # Runtime GLB manifest for Previewer & future game
    ├── previewer/                      # Standalone Isometric RTS 3D Asset Previewer
    └── style/tokens.json               # Single source of truth for REBOOT visual style
```

## Available Commands

| Command | Purpose |
| --- | --- |
| `npm run preview:app` | Start the standalone 3D Asset Previewer (`vite`) |
| `npm run build` | Typecheck and build the Asset Previewer |
| `npm run dev:game` | Play the REBOOT vertical slice (opening Chapters 1–4) in the dev server |
| `npm run build:game` | Build the standalone game into `dist-game/` with only the assets it uses. Prototype builds warn about unapproved assets; `REBOOT_RELEASE=1` makes the build accept only Game Ready assets |
| `npm run deploy:game` | Build the game against the hosted HUB assistant and publish `dist-game/` to Cloudflare Workers Static Assets (`reboot-game`). Requires `npx wrangler login` once |
| `npm run deploy:ai` | Deploy the HUB assistant Python Worker (`reboot-hub`). When `ai-server/.env` is present, its provider keys are uploaded as Worker secrets; otherwise the secrets already on Cloudflare stay as they are |
| `npm run kiln -- <args>` | Run workspace-pinned Kiln CLI |
| `npm run kiln:status` | Check Kiln capabilities and local GPU render service |
| `npm run kiln:view` | Open Kiln's local Live Review / Library dashboard |
| `npm run kiln:check` / `kiln:repair` | Check or repair Kiln workspace paths after moving machines |
| `npm run style:crops` | Regenerate category crops from `docs/style/references/` |
| `npm run style:sync` | Sync `src/style/tokens.json` into Kiln project `reboot` & header |
| `npm run catalog:list` | List all cataloged assets, statuses, and Gate 1/2 approvals |
| `npm run catalog:add -- ...` | Register a new planned asset in the catalog |
| `npm run catalog:status -- ...` | Update an asset's production status & attach ref/revision |
| `npm run catalog:approve-ref -- ...` | Record Gate 1 human approval against exact reference SHA-256 |
| `npm run catalog:reject-ref -- ...` | Record rejected reference (preserved in history) |
| `npm run catalog:approve-model -- ...` | Record Gate 2 human approval against exact model revision |
| `npm run asset:list-kiln` | List saved Kiln assets in project `reboot` |
| `npm run asset:export -- ...` | Export raw GLB from Kiln into `assets/exports/` |
| `npm run asset:optimize -- <in> <out>` | Optimize any GLB with glTF Transform + Meshopt |
| `npm run asset:ingest -- <id>` | Publish an approved revision to the runtime manifest |
| `npm run asset:import-pack -- ...` | Stage a local asset pack GLB/glTF for Gate 2 review |
| `npm run asset:list` / `asset:remove` | List or unpublish runtime manifest entries |
| `npm run asset:inspect -- <glb>` | Inspect a GLB with `gltf-transform inspect` |
| `npm run pipeline:validate` | Validate tokens, style sync, catalog, approvals, GLBs, portability |

For browser checks, run `npm run test:e2e` with Playwright Chromium installed. Set `REBOOT_PLAYWRIGHT_CHANNEL=chrome` to use an installed Google Chrome.

## Documentation Index

- **Technology Stack & Optional Systems:** [`docs/tech/TECH_STACK.md`](docs/tech/TECH_STACK.md)
- **Project Architecture:** [`docs/tech/ARCHITECTURE.md`](docs/tech/ARCHITECTURE.md)
- **Visual Style Lock (Authority & Hashes):** [`docs/style/VISUAL_STYLE_LOCK.md`](docs/style/VISUAL_STYLE_LOCK.md)
- **Visual Style Guide:** [`docs/style/STYLE_GUIDE.md`](docs/style/STYLE_GUIDE.md)
- **Kiln Style Brief:** [`docs/style/KILN_STYLE_BRIEF.md`](docs/style/KILN_STYLE_BRIEF.md)
- **Reference Generation Guide:** [`docs/style/REFERENCE_GENERATION.md`](docs/style/REFERENCE_GENERATION.md)
- **Asset Pipeline & Approval Workflow:** [`docs/pipeline/ASSET_PIPELINE.md`](docs/pipeline/ASSET_PIPELINE.md)
- **Production Phases:** [`docs/pipeline/PRODUCTION_PHASES.md`](docs/pipeline/PRODUCTION_PHASES.md)
- **Kiln Setup & Limitations:** [`docs/tech/kiln.md`](docs/tech/kiln.md)
- **Agent Harnesses & MCP Servers:** [`docs/tech/agents.md`](docs/tech/agents.md)
