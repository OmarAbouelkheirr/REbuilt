---
trigger: glob
globs: assets/**,scripts/asset-*.mjs,**/*.kiln.js,public/models/**
description: Mandatory 2-gate human approval workflow for creating, refining, importing, or integrating 3D assets in REBOOT
---

# REBOOT Asset Creation & Mandatory Human Approval Workflow

Edit .cursor/rules/asset-creation.mdc only (single source of truth).

# REBOOT Asset Creation & Mandatory Human Approval Workflow

**NEVER bypass either human approval gate. NEVER generate a production 3D model from an unapproved reference image. NEVER assume approval.**

Follow `docs/pipeline/ASSET_PIPELINE.md` and `.agents/skills/reboot-asset-workflow/SKILL.md` strictly:

## Mandatory 8-Step Workflow

1. **Brief:** Create `assets/briefs/<id>.md` from `docs/pipeline/ASSET_BRIEF_TEMPLATE.md` following the locked visual standards in `docs/style/VISUAL_STYLE_LOCK.md`, and register the asset in `assets/catalog/asset-catalog.json` (`Planned`).
2. **Generate Reference Image (Gate 1):** Attach the locked master REBOOT references (`docs/style/references/04-reboot-hub-hero.jpg` + closest category crop) and generate ONE isolated asset reference image following `docs/style/REFERENCE_GENERATION.md`. Approved individual references **supplement** the master style references and never replace them. Save to `assets/references/<id>/ref-v<N>.png` and set status to `Awaiting Reference Approval`.
3. **STOP & Wait for Gate 1 Approval:** Present the generated reference image to the user and **STOP**. Do NOT call Kiln modeling tools.
4. **Iterate if Needed:** If the user requests changes, record rejection (`npm run catalog:reject-ref`) while preserving the old image file, regenerate `ref-v<N+1>.png`, present it, and **STOP** again.
5. **Model in Kiln (Only After Explicit Gate 1 Approval):** Record approval (`npm run catalog:approve-ref`), set status to `Modeling`. Start `.kiln.js` from the locked `assets/style/reboot-style.header.kiln.js`, use only `styleMaterials()`, declare `defineBudget()`, preserve named interaction nodes, and pass `projectId: "reboot"`.
6. **Multi-Angle GPU Render & Visual Fidelity Review:** Render GPU views (`materialFaithful: true`) including Iso 3/4 RTS, Iso Left, Iso Back, Top, and close-up detail views as needed. Gate 2 enforces **faithful visual translation of the approved Gate 1 reference** — matching silhouette, proportions, major/minor shape language, layered/stepped forms, bevels/cuts/erosion, material breakup, and secondary details (never crude blockouts or primitive proxies). Compare side-by-side against BOTH the Gate 1 approved reference image and the locked master REBOOT screenshots, and check scale/color/detail consistency against existing approved assets in the Asset Previewer (`Combined Scene` mode). Any model that does not clearly match its reference remains in rework (`Modeling`) and must NOT be marked approved, optimized, or `Game Ready`. Save passing revisions to Kiln collection `project` (`projectId: "reboot"`) and set status to `Awaiting Model Approval`.
7. **STOP & Wait for Gate 2 Approval:** Present the rendered model views alongside the approved reference to the user and **STOP**.
8. **Optimize, Export & Integrate (Only After Explicit Gate 2 Approval):** Record approval (`npm run catalog:approve-model`), run `npm run asset:ingest -- "<name>"` (exports raw GLB, runs glTF Transform + Meshopt while preserving animations/named nodes/anchors, updates manifest & catalog to `Game Ready`), and verify in the Asset Previewer (`npm run preview:app`).

## High-Fidelity Modeling, Procedural Texturing & Artistic Shading Standard

Every REBOOT 3D asset and terrain material must follow these proven technical practices (never crude stacked `extrudeProfile` / `roundedBoxGeo` primitive approximations):

1. **Custom Non-Indexed `THREE.BufferGeometry` Mesh Construction:** Build organic landforms, rocks, foliage, trees, and sculpted detail directly with custom non-indexed `THREE.BufferGeometry` (`computeVertexNormals()` after non-indexed assembly) so every chiseled plane, bevel, strata ledge, and vertical fracture cleft catches razor-sharp directional light.
2. **Per-Face / Per-Vertex Artistic Shading (`vertexColors: true`):** Clone base REBOOT role materials (`color.setRGB(1, 1, 1); vertexColors = true`) and shade per-facet strictly from locked `PALETTE` tokens:
   - Directional plane separation aligned with REBOOT's sun (`[26, 38, 18]`) — sunlit top/bevel highlights (`concrete-mid` / `concrete-light`) vs. warm shadowed flanks (`ruin-concrete` → `ink-charcoal`).
   - **Convex ridge/bevel edge highlights** and **concave crevice/fissure AO** tracked per-vertex.
   - **Grounded base transitions** (dusty `ground-dirt` gradient near `y = 0`) instead of flat cardboard pancakes.
   - Ensure `metalness >= 0.02` on textured/vertex-colored matte roles where needed so Kiln's auto renderer delivers **GPU `dawn-d3d12` (`materialFaithful: true`)** rather than CPU `geometry-flat`.
3. **UV-Mapped Procedural Textures & Subtle Normal Maps:** Pair vertex colors with Kiln `proceduralTexture` (`schemaVersion: 2` / `3`) neutral-bright albedo grain, irregular cellular cracks (`feature: 'border'`), subtle tangent-space normal maps (`usage: 'normal'`), and matte roughness variation maps (`usage: 'roughness'`).
4. **Terrain & Material Packs:** Use seamless tileable procedural PBR texture sets (`albedo`, `normal`, `roughness`) and feathered splat blend masks (`scripts/generate-p1-ground-textures.mjs`) rather than forcing flat ground materials into GLB meshes.
5. **Iterative Compare → Improve → Render → Previewer Loop:** Perform multiple refinement passes against the approved Gate 1 reference (multi-angle + close-up GPU renders), and verify live inside the real REBOOT Asset Previewer (`?previewGlb=...`, orthographic RTS camera, directional shadows, `#24272B` outlines, 1.8m scale ref) before submitting for Gate 2 approval.

## Revision & Change Rules

- Approvals are bound to exact reference hashes and Kiln revision IDs. Any significant design change resets approval and requires renewed human approval.
- Previous revisions and rejected reference images must ALWAYS be preserved, never deleted.
- Third-party local asset packs imported via `npm run asset:import-pack` must record source/license metadata and still pass visual review & Gate 2 approval before becoming `Game Ready`.
