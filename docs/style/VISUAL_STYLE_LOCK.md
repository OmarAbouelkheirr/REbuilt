# REBOOT — Visual Style Lock (v1)

> **LOCKED:** No agent may modify the master reference images, visual tokens, Kiln style header, or lock hashes without **explicit user approval**. Any unauthorized modification is automatically detected and rejected by `npm run pipeline:validate`.

## 1. Locked Master Visual Authority

The three approved REBOOT gameplay screenshots are the **permanent primary visual authority** for the entire project (updated per explicit user instruction removing `04-reboot-hub-hero.jpg` and its derived crops):

| File | SHA-256 | Authority Scope |
| --- | --- | --- |
| `docs/style/references/01-base-overview.webp` | `sha256:28a5c0caf9085c5c2d9575525448e6955a2f5f588750bed8485e60cb587b6e56` | **Primary architectural benchmark:** Clean Central Hub, power generator + solar array, storage warehouse, maintenance workshops, olive-sage meadow, dirt/asphalt roads, subtle charcoal outlines |
| `docs/style/references/02-outpost-ruins.jpg` | `sha256:3f2e37cdcb94876846c31a5cbf2e6c64c19a37592ac3e0ba949349d8a4836e6b` | Rebuilt amber/steel structures vs. rusted post-collapse ruins, cranes, scaffolding |
| `docs/style/references/03-industrial-yard.webp` | `sha256:112bf529b1333701e27b8a889e00fa26f93935027d1a0f8a1caaefcc35365d08` | **Clean industrial benchmark:** Crisp sketch-like edge outlines, clean data center & mechanical workshops, muted sage-teal utility vehicles, shipping containers, construction framing, orthographic readability |

## 2. Locked Technical Style Standards

| File | SHA-256 | Locked Standards |
| --- | --- | --- |
| `src/style/tokens.json` | `sha256:c697ca64d7af73a302b77b3239c59c6755a8d8a524a302b9d8a76af147292013` | 17 palette tokens, 12 material roles, lighting rig, orthographic isometric camera (`45°` azimuth / `35.264°` elevation), charcoal outlines (`#24272B`, `28°`, `0.55` opacity), `2%–6%` chamfers, `8/12/20` radial segments, LOD0 triangle budgets, `4 m` RTS tile & real-world scale standards |
| `assets/style/reboot-style.header.kiln.js` | `sha256:7e9555db6ae7abd8a3ebb45cf78edf2018fb0792e0a760f24840c5f681559e67` | Generated Kiln `PALETTE`, `styleMaterials()`, `bevel()`, `SEGMENTS`, `BUDGETS`, and `SCALE` |
| `assets/style/kiln-project.json` | `sha256:a3271e1783805969777599c16c94fed90555eeb84e6fbbbac9a02a8d8578dcf8` | Synced Kiln `reboot` project design profile and reference hashes |

Machine-verified source of truth: [`docs/style/style-lock.json`](style-lock.json).

## 3. Precedence & Supplement Rule

1. **Master Style References (Locked):** Always govern overall art direction, material finish, color harmony, lighting, outlines, proportion realism, and RTS readability.
2. **Individual Approved Asset References (Gate 1):** **Supplement** the master references by defining that specific object's layout, functional parts, and silhouette. They **never replace or override** the locked master visual identity.
3. **Locked Tokens (`src/style/tokens.json`):** Govern exact hex colors, roughness/metalness, dimensions, budgets, camera, and lighting.

## 4. Mandatory Compliance & Drift Prevention

- **Every Asset Brief** must cite `docs/style/VISUAL_STYLE_LOCK.md`, use locked palette/material roles, and declare locked scale & triangle budgets.
- **Every Gate 1 Reference Image** must attach the locked clean master references (`01-base-overview.webp` / `03-industrial-yard.webp` + closest category crop) and match REBOOT's clean, crisp stylized industrial look with subtle charcoal outlines.
- **Cross-Asset & Cross-Phase Consistency Checks:** Before Gate 2 approval and at the end of each production phase, inspect the asset in the **Asset Previewer (`Combined Scene` mode)** alongside previously approved assets and compare against the 3 locked master screenshots to catch color, scale, bevel, or detail-density drift early.

## 5. Unlock Policy

Changing any locked reference, token, or style convention requires:
1. Explicit user approval describing the exact change.
2. Updating `src/style/tokens.json` (and bumping `version` if breaking) → running `npm run style:sync`.
3. Updating `docs/style/style-lock.json`, `docs/style/VISUAL_STYLE_LOCK.md`, and `docs/style/STYLE_GUIDE.md`.
4. Passing `npm run pipeline:validate` and `npm run test`.
