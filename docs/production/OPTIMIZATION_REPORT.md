# REBOOT — Performance & Stability Report

Date: 2026-12-10 · Build: v0.1.0 (uncommitted working tree) · Measured on: Chrome (desktop app pane), NVIDIA GTX 1650 SUPER, 1600×820 window, quality "high".

The first round of fixes is done; see **Results** below. The diagnosis follows as it was written.

## Results (round 1, 2026-12-10)

Same machine and window. "Before" figures are from the diagnosis below, or from the dev-only `?nomerge` switch at the same camera.

| Measure | Before | After |
|---|---|---|
| Freeze when placing a building | 2.6 → 5.7 s (grows) | **none** (no task over 50 ms) |
| Freeze on New Game | 1.7 s + 0.65 s, grey screen | **94 ms max**, same canvas, no grey |
| Draw calls, Free Play camp | 4,957 | **1,226** |
| Meshes, Free Play camp | 6,330 | **1,315** |
| Point lights | 1 per building, machine and lantern, mounted and unmounted | **8, fixed** |
| Title load, main-thread blocking | 6.2 s | 0.5–1.0 s (the title scene was also changed by another edit since, so this is not a strict A/B) |

What changed:
- **Fixed light pool** (`src/game/scene/lightPool.tsx`): lamps, lanterns and headlights are anchors. Eight real lights go to the strongest sources near the focus, so no shader recompiles during play.
- **One canvas for the whole session** (`GameCanvas.tsx`): a new world remounts only its own objects. Terrain, sky, film set, lights and compiled shaders stay. `GameCameraGuard` hands the view back to the game camera after the title and film cameras.
- **Merged models** (`src/game/scene/mergedModel.ts`):
  - Buildings, the construction site, the vehicles, the buggy and resource piles get the same outline and shadow styling as before, then their static parts are merged per material.
  - Animated parts, wheels, cargo sockets and pile chunks stay separate.
  - The look was compared side by side with `?nomerge` (dev only) and is identical.
- **Stable shadows** (`src/render/lighting.tsx`): the shadow area is snapped in the light's own space, and sun height changes in 40 coarse steps.
- **Hover scale** on buildings is eased instead of snapping. Correction to item 4 below: the hover does not oscillate (pointer events only fire on mouse moves), it only jumped by 2% in one frame.
- **Fewer React re-renders**: the 3D entity list re-renders only when entities or their props change, not 5 times a second.
- **`generateWorldPlacements()`** is computed once and cached.
- **NaN at film start (a bug found on the way):**
  - While the film waits to start, its start time is `+Infinity`. The film camera and the hero were sampled at `-Infinity` for a few frames, giving NaN positions.
  - That threw `firstElem.toArray is not a function` from the clipping uniforms, and could freeze the page.
  - Film time is now clamped to 0 until the clock starts, and `RtsCamera` only drives an orthographic camera it reads live.

Still open: characters (skinned, about 48 calls each), splitting or deferring the 8.3 MB city kit (the title now uses it), the bundle size, the automatic quality fallback, and the P2 items.

## How it was measured

- Main-thread freezes: `PerformanceObserver('longtask')` around each action (title load, New Game, placing buildings).
- Scene cost: the live three.js renderer and scene read through React Three Fiber (`renderer.info`, scene traversal).
- Code reading of the scene, lighting, camera and loading paths.
- The browser pane throttles frames when it is not in front, so frame-rate (FPS) figures from it are not reliable. The numbers below are freeze durations and object counts, which are.

## Headline numbers (Chapter 1 camp, 7 buildings)

| Measure | Value | Healthy target |
|---|---|---|
| Draw calls per frame (incl. shadow pass) | **2,321** | < 400 |
| Meshes in the scene | **3,844** | < 800 |
| Shadow-casting meshes | **1,994** | < 400 |
| Unique materials | **898** | < 80 |
| Compiled shader programs | **226** | < 40 |
| Geometries / textures on GPU | 1,268 / 327 | — |
| Triangles per frame | 469 k | fine |
| Point lights in the scene | 11 (3 lit) | fixed count |
| Freeze when placing one building | **2.6 s → 4.3 s → 5.5 s → 5.7 s** (grows) | < 50 ms |
| Freeze on New Game | **1.7 s** + 0.25 s + 0.41 s | < 200 ms |
| Main-thread blocking while the title loads | **6.2 s** (two freezes of 1.4 s and 1.6 s) | < 1 s |

---

## P0 — Critical (cause the freezes and flicker the player sees)

### 1. Placing a building freezes the game for 2.6–5.7 s, worse each time
**Cause:** every building mounts its own `<pointLight>` (`src/game/scene/Buildings.tsx:380`), even while it is off (`intensity 0`). In three.js the number of lights is baked into every lit shader, so adding one light forces **all 226 shader programs to recompile** on the next frame. The more materials exist, the longer it takes, which is why the freeze grows.

The same happens whenever any light appears or disappears:
- Machines: one light each (`Machines.tsx:189`), so a new machine freezes the game too.
- Hero lantern (`Characters.tsx:200`): unmounted when the hero boards the rover and remounted when they leave, so getting in or out freezes the game.
- Scout torch (`Characters.tsx:211`) and the rover light (`Rover.tsx:246`).
- City spark light (`CitySet.tsx:445`), mounted with the film set.

**Fix:** keep the light count fixed. Use a small pool of about 4–6 real point lights that are reassigned each frame to the closest lit sources around the camera. Every other building glow uses the emissive ground-pool sprite the code already has (`glowMat`), which costs no light. Never mount or unmount lights during play.
**Expected gain:** placement freeze drops from seconds to about 0, and rendering becomes cheaper everywhere because each pixel loops over fewer lights.

### 2. Each building is 330–550 separate meshes with 80–160 private materials
**Cause:** the building GLBs are kit-bashed from hundreds of small parts, and `BuildingView` clones every material per building (`Buildings.tsx:126–135`) to add the construction clip plane and the damage tint. Seven buildings give about 2,800 meshes and about 2,300 draw calls, roughly half of them in the shadow pass.
**Fix:**
- At load time, merge each building's static parts by material (`BufferGeometryUtils.mergeGeometries`), keeping animated nodes such as fans and dishes separate. This brings a building to about 10–25 draw calls.
- Share materials per building type and state. The damage tint and the construction clip become uniforms or a per-type shared variant instead of per-instance clones.
- Better long-term: do the merge once in the asset pipeline (gltf-transform `join` / `flatten`) so the runtime GLBs ship already merged. This needs a re-ingest of the building assets.
- Don't clone the 1 MB construction-site kit into every building forever (`siteModel`). Mount it only while the building is under construction.

**Expected gain:** draw calls fall from about 2,300 to about 300, which is the largest frame-time win available.

### 3. "Loads twice" and the long grey screen at the start of the film
**Cause:** the title screen runs on a backdrop world. New Game creates a new world, and `GameCanvas` is keyed by the world (`GameApp.tsx:64`, `key={worldKey(world)}`). The whole WebGL canvas is therefore destroyed and rebuilt: a new GPU context, every shader recompiled, every model, texture and the terrain uploaded again. Measured: **1.7 s freeze**, then two more of 0.25 s and 0.41 s. The screen shows only the clear colour (grey) meanwhile.
**Fix:**
- Keep one canvas for the whole session: remove the `key`, and make the scene components react to a world change instead of remounting.
- Call `renderer.compileAsync(scene, camera)` (precompile) behind the loading veil, so no shader compiles during the film.
- Keep the loading veil up until the first real film frame is drawn, so the player never sees grey.

### 4. Flicker in the film and buildings that "shiver"
Three causes stack up:
- **Shadow area snapping is done in world X/Z, not in the light's own space** (`src/render/lighting.tsx:138–152`). The sun comes in at an angle, so the snapped grid does not line up with shadow-map texels. Whenever the focus moves (the hero walking in the film, or the camera panning in the game), every shadow edge crawls and shimmers. In the valley shots the focus follows the hero continuously (`FilmCamera.tsx:106`).
- **Sun height is stepped every frame at dawn and dusk.** `elevScale` lowers the light's Y position with the hour and is re-applied whenever it moves 5 cm (`lighting.tsx:146`). The film changes the hour constantly, and so does the game clock at dawn and dusk, so the whole shadow map shifts in small jumps.
- **Hover scale on buildings** (`Buildings.tsx:294`): hovering scales the building to 1.022. With the mouse near an edge, the bigger building catches the pointer, the smaller one loses it, and so on, so the building vibrates.

**Fix:**
- Snap the shadow camera in light-view space (transform the focus into the light's view, round it to the texel size, transform back).
- Change sun height only in coarse steps, or update the shadow map only when it changed.
- Drive hover from a fixed hit-box, or tint/outline instead of scaling.

### 5. The title screen blocks the main thread for 6.2 s while loading
**Cause:** at startup the game downloads and parses all 46 GLBs (about 20 MB), including the **8.3 MB film city kit**. It also builds the full camp world, terrain and props, and compiles all shaders, all on the main thread before the menu is usable. The largest freezes are 1.4 s and 1.6 s.
**Fix:**
- Load in priority order: the title camp first, the film city in the background after the menu is visible.
- Split the 8.3 MB city kit (only part of it is used) or compress it further (meshopt is already on; add KTX2 textures).
- Precompile shaders behind the loading veil.
- `generateWorldPlacements()` (about 50 ms) is recomputed by at least 4 callers (`terrain.ts`, `mapGrid.ts`, `RebootWorldMap.tsx`, `walkabilityBuilder.ts`, plus `TitleCamera`). Cache its result once.

---

## P1 — Important (steady slowness that grows with the camp)

### 6. Shadows cost as much as the main render
1,994 meshes cast shadows, and the shadow map redraws every frame (`shadowMap.autoUpdate = true`).
**Fix:**
- Small details (bolts, pipes, props under 1 m) should not cast shadows.
- Redraw the shadow map only when the sun, the shadow focus or a building changes, or every 2nd–3rd frame on medium and low quality.

### 7. React re-renders the whole camp 5 times per second
`SimDriver` bumps `version` every 0.2 s (`GameCanvas.tsx:103`). `GameEntities`, `GameHud`, `BuildingCard`, `BuildingTerminal`, `CardEditor` and `Overlays` all subscribe to it. Every building, machine and settler view re-renders, with new inline callbacks each time (`onClick={select(...)}`, `getHour={() => ...}`), so nothing can be memoized.
**Fix:**
- Re-render the entity list only when the entity count changes. Per-frame visuals already read the world in `useFrame`.
- Wrap the views in `React.memo` with stable callbacks.
- Give the HUD narrow selectors instead of `version`.

### 8. Point-light cost per pixel
Besides the recompiles in item 1, every lit pixel loops over all 11 point lights, including those at intensity 0. This scales with the camp. The light pool from item 1 fixes it.

### 9. Film city set kept mounted behind the title
`CitySet` (the 8.3 MB kit, instanced streets and lamps) is mounted when `filmOn || titleBackdrop` (`GameCanvas.tsx:337`). It should be checked whether it is drawn on the title where it cannot be seen; if it is, hide or cull it there.

---

## P2 — Polish and hygiene

10. **Bundle size:** `game.js` 1.2 MB (378 KB gzip) plus `vendor-r3f` 1.0 MB (269 KB gzip). Lazy-load the Assistant panel, the mini-games and the Library content so the first paint is lighter.
11. **Device pixel ratio:** high quality allows up to 1.5× resolution. On 4K or laptop screens with a 2× display, that is 2.25× the pixels. Add an automatic quality fallback when the frame time stays above about 20 ms.
12. **Antialias plus outlines on high:** the outline pass doubles the draw of outlined meshes. Keep `outlineScope: 'all'` only on ultra, or after the merge in item 2.
13. **Fog-of-war sheet:** a 128×128-segment plane with a full-screen transparent layer. It is fine, but should be off on the title and during the film (it already is during the film).
14. **`THREE.Clock` deprecation warnings** and a missing animation track (`CC0_Quaternius_RoofFan`) appear in the console. They are harmless but noisy.

---

## Recommended order of work

1. **Fixed light pool** (item 1). Removes every placement, machine and rover freeze. Small, contained change.
2. **Light-space shadow snapping, coarse sun steps, no hover scaling** (item 4). Removes the flicker and the shivering.
3. **One persistent canvas plus shader precompile behind the veil** (item 3). Removes the second load and the grey screen.
4. **Merge building meshes and share materials** (item 2), then cut shadow casters (item 6). Biggest frame-rate gain.
5. **Throttle React re-renders** (item 7).
6. **Loading order and city kit size** (item 5), then the P2 items.

Steps 1–3 are code-only. Step 4 can be done at runtime first; moving the merge into the asset pipeline later would need a re-ingest of the building GLBs, and therefore a new approval pass for those assets.
