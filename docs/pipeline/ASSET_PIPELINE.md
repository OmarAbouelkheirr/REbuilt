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

## Prototype Tier (T7): using unapproved assets in gameplay builds

The two human gates decide what is **produced and published**. They do not stop gameplay prototyping:

| Build | May load | Enforced by |
| --- | --- | --- |
| Previewer and `npm run dev:game` | Any catalog asset, including `Awaiting Model Approval` review models and gray boxes | — |
| Prototype game build (`npm run build:game`) | Same; the build prints a warning listing every UNAPPROVED asset (models under `/models/review/` or named `wip-*`) and the title screen says "prototype art" | `vite.config.ts` (`reboot-copy-game-assets`) |
| Release game build (`REBOOT_RELEASE=1 npm run build:game`) | Only `Game Ready` runtime assets | Same check; the build fails and lists the offending assets |

Using an asset in a prototype never counts as approval and never changes its catalog status. The game's asset list is `src/game/content/gameAssets.json`.

## Mandatory 8-Step Workflow

1. **Prepare Asset Brief (`Planned`)**
   - Copy [`ASSET_BRIEF_TEMPLATE.md`](ASSET_BRIEF_TEMPLATE.md) to `assets/briefs/<id>.md`.
   - Define purpose, dimensions (`L × H × W` in metres, RTS tile footprint), triangle budget, color blocking, named interaction nodes, and functional requirements.
   - Register in the catalog: `npm run catalog:add -- --id <id> --name "<Name>" --category <cat> --phase <phase>`.
2. **Generate Individual Reference Image (`Reference Generated` → `Awaiting Reference Approval`)**
   - Follow [`docs/style/REFERENCE_GENERATION.md`](../style/REFERENCE_GENERATION.md), attaching the clean master references `01-base-overview.webp` and `03-industrial-yard.webp` and the closest category crop.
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
   - Register the active revision with `catalog:status`, using `--kiln-rev` and its saved Kiln GLB or an explicit `--model <path.glb>`. Use `--artifact <path>` for the files in a texture or other non-GLB deliverable.
   - Compare renders side-by-side against the Gate 1 approved reference image and `STYLE_GUIDE.md` Section 7.
7. **Gate 2 — STOP and Wait for Human Approval**
   - Present the multi-angle renders alongside the approved reference to the user and **STOP**.
   - If changes are requested, refine via `kiln_source` + `kiln_edit`, save a new child revision (preserving the old one), and re-submit.
   - Once explicitly approved, record `npm run catalog:approve-model -- <id> <revisionId>`. Gate 2 records hashes of the candidate GLB or deliverable files, source, and registered renders. A change in these bytes requires an updated revision and approval.
8. **Optimize, Export, Register & Preview (`Optimized` → `Game Ready`)**
   - Run `npm run asset:ingest -- <id>`.
   - The pipeline verifies the active approved revision and optimizes its GLB with glTF Transform and Meshopt. It supplies missing tangents for normal-mapped meshes and preserves semantic nodes and animations.
   - The release is written under `public/models/runtime/<id>/<revisionId>.glb`, then registered in the runtime manifest and catalog. Review files stay available at their candidate URLs.
   - A texture-only deliverable completes review at `Model Approved`. Its reviewed files are recorded in the catalog and it has no GLB ingest step.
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

- Retains the original input in `assets/imports/<id>/<revisionId>/`. For a glTF with external resources it also stores a self-contained GLB source snapshot.
- Preserves animations, named nodes, materials, and hierarchies (`preserveHierarchy: true`).
- Stores third-party provenance & license in `assets/catalog/asset-catalog.json` without storing machine-specific paths.
- Stages the normalized GLB under `public/models/review/<id>/<revisionId>.glb` at `Awaiting Model Approval`. After human approval, run `npm run catalog:approve-model -- <id> <revisionId>` and then `npm run asset:ingest -- <id>` to publish. Staging a replacement preserves the current release.
- The Nature MegaKit normalizer supports `node scripts/normalize-nature-megakit.mjs --refresh-tree-kit` to regenerate the tree review candidate from the tracked original kit.
