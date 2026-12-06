# Applying the REBOOT Style in Kiln

How [`STYLE_GUIDE.md`](STYLE_GUIDE.md) translates into Kiln `.kiln.js` source code.

## Generated Style Files

Run `npm run style:sync` whenever `src/style/tokens.json` changes. Never hand-edit these generated files:

| File | Purpose |
| --- | --- |
| `assets/style/reboot-style.header.kiln.js` | Paste at the top of every `.kiln.js` source file |
| `assets/style/kiln-project.json` | Design profile synced into the Kiln project `reboot` |

Always pass `projectId: "reboot"` on every `kiln_render`, `kiln_edit`, `kiln_inspect`, and `kiln_save` call (CLI: `--project reboot`).

## What the Style Header Provides

```js
const M = styleMaterials();
// M.concreteLight, M.concreteMid, M.steelSlate, M.steelDark,
// M.amber, M.rust, M.teal, M.wood, M.ruinConcrete, M.ruinRust,
// M.grass, M.dirt, M.asphalt, M.glass, M.solarCell,
// M.glowTech, M.glowAmber, M.ink

PALETTE['safety-amber']            // 0xE09F2D
SEGMENTS.small / .default / .large // 8 / 12 / 20
bevel(w, h, d)                     // industrial chamfer at 4% of min dimension (range 2%–6%)
BUDGETS['building']                // upper triangle budget for category
SCALE['grid-tile']                 // 4.0 m
```

Material names in exported GLBs equal the role name (`painted-concrete`, `industrial-steel`, `safety-paint:safety-amber`, etc.), allowing the game and previewer to inspect or tune materials consistently.

## Minimal `.kiln.js` Skeleton

```js
// <paste assets/style/reboot-style.header.kiln.js here>

const meta = { name: 'Supply Crate' };

async function build() {
  const root = createRoot('SupplyCrate');
  const M = styleMaterials();
  const W = 1.0, H = 1.0, D = 1.0;

  createPart(
    'crate_body',
    await roundedBoxGeo(W, H, D, bevel(W, H, D), { style: 'chamfer' }),
    M.wood,
    { position: [0, H / 2, 0], parent: root }
  );

  // Named interaction anchor (preserved through optimization!)
  anchor('pickup', 'top', { position: [0, H, 0], parent: root });

  defineBudget({ triangles: BUDGETS['small-prop'] }, root);
  return root;
}
```

## Named Nodes & Hierarchy Preservation

`scripts/asset-pipeline.mjs` automatically protects animated models and semantic node prefixes during glTF Transform optimization (`instance` is skipped and `prune` keeps empty leaves and attributes) when any node matches:
- `anchor_*`, `socket_*`, `mount_*`, `fx_*`, `light_*`, `interact_*`
- `door_*`, `gate_*`, `hatch_*`, `bay_*`, `roof`, `crane_*`, `arm_*`, `turret_*`, `wheel_*`, `fan_*`, `radar_*`, `dish_*`, `antenna_*`, `hologram_*`, `screen_*`, `prop_*`, `collider_*`

Always name moving parts, interaction points, and VFX/light sockets using these prefixes!

## GPU Review Settings

- Render with GPU (`--render gpu` / `renderMode: "gpu"`) and verify `viewFidelity.materialFaithful === true`.
- Capture an isometric 3/4 angle (`azimuth ~45°`, `elevation ~35°`) plus back/opposite 3/4 and top views before requesting Gate 2 human approval.
