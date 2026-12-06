# Asset Brief: <Asset Name>

Copy to `assets/briefs/<id>.md` (`<id>` = lowercase-with-dashes) and complete **before** generating the Gate 1 reference image.

- **Asset ID:** `<id>`
- **Name:** `<Asset Name>`
- **Category:** `small-prop | medium-prop | vehicle | building | hero-building | character | ruin | environment`
- **Production Phase:** `Phase 1 | Phase 2 | Phase 3 | Phase 4 | Validation`
- **Triangle Budget (LOD0):** `<min>–<max>` (from `src/style/tokens.json`)
- **Overall Dimensions (m):** `<L> × <H> × <W>` (rests on `Y = 0`, faces `+X`, RTS tile footprint `<e.g. 2×2 tiles = 8×8 m>`)
- **Collider Type:** `hull | cuboid | trimesh | none`
- **Visual Style Lock:** `docs/style/VISUAL_STYLE_LOCK.md` (v1 — locked; individual reference supplements master references)
- **Primary Style Reference:** `docs/style/references/04-reboot-hub-hero.jpg` + `<closest crop in docs/style/references/crops/>`
- **Source / Licensing:** `Original (Kiln)` or `<Local Pack Name / Author / License / Original File>`

## Purpose & Gameplay Role

<What this asset does in REBOOT, where players see it, and what silhouette cues make it recognizable at RTS camera distance.>

## Appearance & Color Blocking

- **Primary massing (45–60%):** `<e.g. concrete-light precast walls and concrete-mid foundation pad>`
- **Secondary structure (20–30%):** `<e.g. steel-slate corrugated roof, HVAC units, steel-dark I-beams>`
- **Accent paint (10–20%):** `<e.g. safety-amber fascia stripe and bay trim>`
- **Glass / Emissives (<5%):** `<e.g. tinted-glass control window, small emissive-amber bay lamp>`
- **Silhouette & rooftop cues:** `<3–5 concrete traits visible from the isometric RTS camera>`

## Parts & Named Nodes

| Part / Node Name | Shape & Construction | Material Role | Animation / Anchor Notes |
| --- | --- | --- | --- |
| `base_pad` | chamfered slab | `painted-concrete:concrete-mid` | Ground contact at `Y = 0` |
| `main_hull` | layered chamfered blocks | `painted-concrete` | Primary silhouette |
| `anchor_interact` | empty group | — | Preserved interaction point |

## Functional Requirements

- <Doors, loading bays, rotating radar/fans, vehicle wheel axles, crane arms, VFX/light sockets, or "None">

---

## Gate 1 — Reference Image Approval (MANDATORY BEFORE MODELING)

- **Active Reference Image:** `assets/references/<id>/ref-v1.png`
- **Rejected Attempts (Preserved):** `<none or list of files + reason>`
- **Gate 1 Status:** `Pending | Approved | Changes Requested`
- **Approved Revision / Hash:** `<filled on approval>`
- **User Approval Notes:** `<exact user approval record>`

---

## Gate 2 — 3D Model Approval (MANDATORY BEFORE EXPORT/INTEGRATION)

- **Kiln Source:** `assets/source/<phase>/<id>.kiln.js`
- **Kiln Asset / Revision:** `<assetId>` / `<revisionId>`
- **Multi-Angle Renders:** `assets/renders/<id>/<revisionId>/`
- **Measured Dimensions / Triangles:** `<L × H × W m> / <N tris>`
- **Gate 2 Status:** `Pending | Approved | Changes Requested`
- **Side-by-Side Comparison vs Approved Reference & Master Style:** `<what matched, what was refined>`
- **Cross-Asset / Cross-Phase Consistency Check:** `<verified in Previewer Combined Scene against existing approved assets for scale, palette, bevels, and detail density>`
- **User Approval Notes:** `<exact user approval record>`

---

## Integration Record (Filled After Gate 2 Approval)

- **Raw GLB Export:** `assets/exports/<assetId>/<revisionId>.glb`
- **Optimized GLB:** `public/models/<id>.glb`
- **Final Size / Triangles / Materials:** `<bytes> / <tris> / <materials>`
- **Preserved Nodes / Animations:** `<list or none>`
- **Previewer Verification:** `<checked in single-asset & combined-scene modes>`
