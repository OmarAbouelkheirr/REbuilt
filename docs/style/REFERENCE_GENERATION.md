# REBOOT — Reference Image Generation Guide

Every production asset requires an **individual approved reference image** (Gate 1) before any 3D modeling begins.

## Mandatory Rules

1. **Always attach primary REBOOT style references** (`docs/style/references/01-base-overview.webp` and `docs/style/references/03-industrial-yard.webp`, plus the closest category crop from `docs/style/references/crops/`) when generating an asset reference image.
2. **Isolate one asset per image** on a clean neutral warm-grey/sand studio backdrop (`#D5CFC0`) with soft grounded contact shadow and **no UI, no HUD, no text labels, no extra background buildings**.
3. **Isometric 3/4 hero angle** (`~45° azimuth, ~35° elevation`) matching the REBOOT RTS camera. For complex hero buildings or vehicles, optionally include a smaller back-3/4 inset or generate a turnaround sheet.
4. **Save every attempt** under `assets/references/<asset-id>/`:
   - Active candidate: `assets/references/<asset-id>/ref-v<N>.png`
   - Rejected attempts: **never delete** — mark rejected via `npm run catalog:reject-ref` and preserve the file (e.g., `ref-v1.png` stays in history while `ref-v2.png` becomes the new candidate).
5. **STOP after presenting the generated image** to the user. Wait for explicit approval before recording `catalog:approve-ref` or starting Kiln modeling.

## Shared REBOOT Prompt Prefix

Use this prompt foundation and customize the `[ASSET DESCRIPTION]` block from the asset brief:

> Isometric 3/4 view of a single isolated 3D game asset for a post-collapse industrial rebuilding RTS game ("REBOOT"). Mature semi-realistic stylized 3D, hand-painted matte and satin materials, subtle crisp dark charcoal ink-like edge outlines, believable functional industrial design, classic RTS readability. Color palette: warm precast off-white concrete (`#DDD6C7`), slate steel (`#69747E`), dark gunmetal steel frames (`#3B4148`), safety amber-ochre industrial accents (`#E09F2D`), subtle muted teal (`#4C827D`) or weathered rust (`#B85D3B`) where appropriate, and rare controlled cyan (`#4FD1E5`) tech glow only if specified. Warm golden-afternoon directional sunlight from upper-left casting soft grounded shadows to lower-right. Clean neutral warm-grey background, centered single object, full silhouette visible, no HUD, no text, no watermarks, no photorealistic noise, no glossy plastic, no Mars/sci-fi neon aesthetic.
>
> Asset: `[ASSET NAME]` — `[DETAILED PARTS, DIMENSIONS, FUNCTIONAL CUES, ROOFTOP DETAILS, AND COLOR BLOCKING FROM BRIEF]`.

## Prompt Drift Checks (Before Presenting to User)

Before showing a generated reference image to the user, inspect it and confirm:
- Single isolated object (not a busy diorama or cluttered scene).
- Matches REBOOT's mature semi-realistic stylized hand-painted look with subtle edge outlines (not chunky toy low-poly, not photoreal PBR).
- Correct industrial color blocking (precast concrete + slate/dark steel + safety amber/teal accents).
- Clear rooftop and silhouette readability from the isometric RTS angle.
- No baked-in text, UI elements, or watermarks.
