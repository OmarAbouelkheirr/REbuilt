# REBOOT — Asset Pipeline & Mandatory Approval Workflow

Every 3D asset in REBOOT moves through a strict, auditable 9-stage lifecycle enforced by persistent agent rules, skills, catalog scripts, and validation checks.

## Production Status Lifecycle

```text
Planned
  → Reference Generated
  → Awaiting Reference Approval      [GATE 1 — STOP & WAIT FOR HUMAN]
  → Reference Approved
  → Modeling
  → Awaiting Model Approval          [GATE 2 — STOP & WAIT FOR HUMAN]
  → Model Approved
  → Optimized
  → Game Ready
```

## Mandatory 8-Step Workflow

1. **Prepare Asset Brief (`Planned`)**
   - Copy [`ASSET_BRIEF_TEMPLATE.md`](ASSET_BRIEF_TEMPLATE.md) to `assets/briefs/<id>.md`.
   - Define purpose, dimensions (`L × H × W` in metres, RTS tile footprint), triangle budget, color blocking, named interaction nodes, and functional requirements.
   - Register in the catalog: `npm run catalog:add -- --id <id> --name "<Name>" --category <cat> --phase <phase>`.
2. **Generate Individual Reference Image (`Reference Generated` → `Awaiting Reference Approval`)**
   - Follow [`docs/style/REFERENCE_GENERATION.md`](../style/REFERENCE_GENERATION.md), attaching `docs/style/references/04-reboot-hub-hero.jpg` and the closest category crop.
   - Save candidate to `assets/references/<id>/ref-v1.png` and register it with `npm run catalog:status`.
3. **Gate 1 — STOP and Wait for Human Approval**
   - Present the generated image to the user and **STOP**.
   - Never invoke Kiln modeling tools before explicit human approval.
4. **Iterate Reference If Changes Requested**
   - Record rejection with `npm run catalog:reject-ref -- <id> <path> --reason "<feedback>"`.
   - Rejected reference images are **never deleted**; generate `ref-v2.png` and repeat Gate 1.
   - Once explicitly approved, record `npm run catalog:approve-ref -- <id> <path>` (binds approval to the exact file SHA-256 hash).
5. **Author 3D Model in Kiln (`Modeling`)**
   - Paste `assets/style/reboot-style.header.kiln.js` at the top of `assets/source/<phase>/<id>.kiln.js`.
   - Use `styleMaterials()`, `PALETTE`, `SEGMENTS`, `bevel()`, `BUDGETS`, and `SCALE`.
   - Declare `defineBudget({ triangles: BUDGETS['<category>'] }, root)`.
   - Pass `projectId: "reboot"` on every `kiln_workspace` tool call.
6. **Multi-Angle GPU Render & Compare (`Awaiting Model Approval`)**
   - Render with GPU (`materialFaithful: true`) at isometric 3/4, opposite 3/4, and top views.
   - Save revision to Kiln collection `project` (`projectId: "reboot"`).
   - Compare renders side-by-side against the Gate 1 approved reference image and `STYLE_GUIDE.md` Section 7.
7. **Gate 2 — STOP and Wait for Human Approval**
   - Present the multi-angle renders alongside the approved reference to the user and **STOP**.
   - If changes are requested, refine via `kiln_source` + `kiln_edit`, save a new child revision (preserving the old one), and re-submit.
   - Once explicitly approved, record `npm run catalog:approve-model -- <id> <revisionId>`.
8. **Optimize, Export, Register & Preview (`Optimized` → `Game Ready`)**
   - Run `npm run asset:ingest -- <id>`.
   - Pipeline executes:
     1. `kiln export` → raw reproducible GLB in `assets/exports/<assetId>/<revisionId>.glb`
     2. `glTF Transform`: `dedup → [instance when safe] → weld → prune(keepLeaves, keepAttributes) → meshopt(medium)` → `public/models/<id>.glb`
     3. No `flatten`/`join` — animations, named nodes, materials, interaction anchors, and hierarchies are preserved.
     4. Updates `src/assets/assetManifest.json`, `assets/catalog/asset-catalog.json`, and `public/catalog/asset-catalog.json`.
   - Verify in `npm run preview:app` (single-asset and combined-scene modes) and run `npm run pipeline:validate`.

## High-Fidelity Modeling, Texturing & Artistic Shading Standard

To ensure every 3D asset is a faithful realization of its approved Gate 1 reference (never a crude blockout or stacked-primitive proxy), all REBOOT production assets follow this proven workflow:

- **Custom Non-Indexed `THREE.BufferGeometry`:** Author sculpted silhouettes, stepped sedimentary strata, fracture clefts, curved V-creased grass blades, flared bark trunks, and scalloped multi-lobed canopy clouds directly in custom non-indexed `BufferGeometry` so flat-faceted normals read crisply at RTS camera distance.
- **Per-Facet REBOOT Vertex Shading (`vertexColors: true`):** Derive all highlights, midtones, overhang shadows, crevice AO, convex rim highlights, and grounded base dust gradients strictly from locked `PALETTE` tokens in `src/style/tokens.json`.
- **UV-Mapped Procedural Albedo, Cracks & Normal Maps:** Layer neutral-bright `proceduralTexture` maps (sedimentary grain, anisotropic Voronoi cracks, painterly noise), subtle tangent-space `normalMap` (`usage: 'normal'`), and matte `roughnessMap` (`usage: 'roughness'`) on top of vertex colors. Keep `metalness >= 0.02` on vertex-colored matte materials so Kiln's auto mode routes to GPU (`materialFaithful: true`).
- **Procedural Ground Materials & Transition Masks:** Author seamless 512×512 tileable PBR ground texture sets (`assets/textures/<phase>/ground-materials/`) and feathered terrain splat masks (`assets/textures/<phase>/ground-transitions/`) via deterministic scripts (e.g., `node scripts/generate-p1-ground-textures.mjs`) rather than forcing ground shaders into GLBs.
- **Live REBOOT Previewer Verification:** Export WIP GLBs and inspect them live in `http://localhost:5173/?previewGlb=/models/<wip>.glb` under REBOOT's locked orthographic RTS camera, directional key/fill lighting, cast shadows, `#24272B` charcoal outlines, and 1.8m human scale reference before Gate 2 submission.

## Local Asset Pack Import & Adaptation

To import and adapt a `.glb`/`.gltf` model from a local asset pack:

```sh
npm run asset:import-pack -- "<path/to/model.glb>" \
  --id <id> --name "<Name>" --category <category> --phase <phase> \
  --source-pack "<Pack Name>" --license "<CC0|MIT|Custom>" --author "<Author>" \
  [--scale 1.0] [--center-ground] [--collider hull]
```

- Preserves original raw file in `assets/imports/<id>/<revisionId>/`.
- Preserves animations, named nodes, materials, and hierarchies (`preserveHierarchy: true`).
- Stores third-party provenance & license in `assets/catalog/asset-catalog.json` without storing machine-specific paths.
- Sets status to `Awaiting Model Approval` so it can be inspected in the Asset Previewer before approving (`npm run catalog:approve-model`).
