---
name: reboot-asset-workflow
description: End-to-end REBOOT 3D asset production workflow enforcing the 2-gate human approval process (Gate 1 reference image approval, Gate 2 rendered 3D model approval), Kiln authoring with REBOOT style tokens, local asset pack importing, glTF Transform + Meshopt optimization, and catalog/previewer integration. Use whenever creating, refining, reviewing, importing, or integrating any REBOOT 3D asset.
---

# REBOOT 3D Asset Production Workflow

Use this skill for all 3D asset work in REBOOT. **Never bypass Gate 1 or Gate 2 human approval.**

## Pre-Flight Checks

1. Verify the target production phase has been explicitly approved by the user (`docs/pipeline/PRODUCTION_PHASES.md`).
2. Read `docs/style/STYLE_GUIDE.md`, `docs/style/KILN_STYLE_BRIEF.md`, and `src/style/tokens.json`.
3. Open the relevant REBOOT primary reference (`01-base-overview.webp` and `03-industrial-yard.webp` under `docs/style/references/`) and category crop (`docs/style/references/crops/`) using `read_file`.

## Stage A — Brief & Gate 1 (Reference Image Approval)

1. Copy `docs/pipeline/ASSET_BRIEF_TEMPLATE.md` to `assets/briefs/<id>.md` and fill in purpose, dimensions, RTS tile footprint, color blocking, named nodes, and functional requirements.
2. Register the asset in the centralized catalog:
   ```sh
   npm run catalog:add -- --id <id> --name "<Name>" --category <category> --phase <phase> --brief assets/briefs/<id>.md
   ```
3. Generate ONE isolated isometric 3/4 reference image following `docs/style/REFERENCE_GENERATION.md`, attaching REBOOT primary references. Save to `assets/references/<id>/ref-v1.png`.
4. Register the reference candidate and advance status:
   ```sh
   npm run catalog:status -- <id> "Reference Generated" --ref assets/references/<id>/ref-v1.png
   npm run catalog:status -- <id> "Awaiting Reference Approval"
   ```
5. **Present the image to the user and STOP.** Wait for explicit human approval.
   - If the user requests changes:
     ```sh
     npm run catalog:reject-ref -- <id> assets/references/<id>/ref-v1.png --reason "<user feedback>"
     ```
     Generate `ref-v2.png` (preserving `ref-v1.png`), update status to `Awaiting Reference Approval`, present it, and **STOP** again.
   - When the user explicitly approves:
     ```sh
     npm run catalog:approve-ref -- <id> assets/references/<id>/ref-v<N>.png --notes "<approval note>"
     ```

## Stage B — Kiln Modeling & Gate 2 (3D Model Approval)

**Precondition:** Asset status MUST be `Reference Approved` (or `Modeling` with an approved reference hash).

1. Set status to `Modeling`:
   ```sh
   npm run catalog:status -- <id> "Modeling"
   ```
2. Author `assets/source/<phase>/<id>.kiln.js`:
   - Paste `assets/style/reboot-style.header.kiln.js` at the top.
   - Use only `styleMaterials()`, `PALETTE`, `SEGMENTS`, `bevel()`, `BUDGETS`, `SCALE`.
   - Declare `defineBudget({ triangles: BUDGETS['<category>'] }, root)`.
   - Name all interaction anchors/moving parts with protected prefixes (`anchor_*`, `door_*`, `crane_*`, `fan_*`, `radar_*`, `wheel_*`, `hologram_*`, etc.).
   - Pass `projectId: "reboot"` on every `kiln_workspace` call.
3. Render multi-angle GPU views (`materialFaithful: true`, isometric 3/4 + opposite 3/4 + top) and save preview renders to `assets/renders/<id>/<revisionId>/`.
4. Save the editable source & revision to Kiln collection `project` (`projectId: "reboot"`).
5. Record the model revision and move status to `Awaiting Model Approval`:
   ```sh
   npm run catalog:status -- <id> "Awaiting Model Approval" --kiln-asset <assetId> --kiln-rev <revisionId> --source assets/source/<phase>/<id>.kiln.js --render assets/renders/<id>/<revisionId>/views.png
   ```
6. **Present the rendered model alongside the Gate 1 approved reference image to the user and STOP.** Wait for explicit Gate 2 approval.
   - If the user requests changes: refine via `kiln_source` + `kiln_edit`, save a new child revision (preserving the old one), re-render, and repeat Step 6.
   - When the user explicitly approves:
     ```sh
     npm run catalog:approve-model -- <id> <revisionId> --notes "<approval note>"
     ```

## Stage C — Optimize, Export, Integrate & Preview

**Precondition:** Asset status MUST be `Model Approved` for the exact active `revisionId` and its registered file hashes.

1. Run ingestion (optimizes the approved GLB, publishes a revision-specific runtime GLB, and updates the manifest and catalog):
   ```sh
   npm run asset:ingest -- <id>
   ```
2. Verify the asset in the standalone Asset Previewer (`npm run preview:app`) in both single-asset and combined-scene modes, checking scale references, side-by-side reference comparison, triangle count, and lighting.
3. Run `npm run pipeline:validate` to verify catalog, manifest, and file integrity.

## Local Asset Pack Import Workflow

When adapting a model from a local third-party `.glb`/`.gltf` asset pack:
1. Run:
   ```sh
   npm run asset:import-pack -- <path/to/model.glb> --id <id> --name "<Name>" --category <category> --phase <phase> --source-pack "<Pack Name>" --license "<License e.g. CC0 / MIT>" --author "<Author>" [--scale 1.0] [--center-ground]
   ```
2. This preserves animations, named nodes, materials, and hierarchies, writes a normalized & optimized GLB, records full third-party provenance & licensing in `assets/catalog/asset-catalog.json`, and sets status to `Awaiting Model Approval` so the user can inspect it in the Asset Previewer before recording `catalog:approve-model`. Run `asset:ingest` after approval to publish the revision.

> **Prototype tier (T7):** gameplay prototypes may load assets that are still awaiting approval; this never counts as approval. Release game builds (`REBOOT_RELEASE=1 npm run build:game`) accept only `Game Ready` assets. See `docs/pipeline/ASSET_PIPELINE.md`.
