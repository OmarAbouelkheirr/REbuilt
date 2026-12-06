#!/usr/bin/env node
// Generates the REBOOT Kiln style artifacts from src/style/tokens.json:
//   assets/style/kiln-project.json            Kiln project draft (design profile & references)
//   assets/style/reboot-style.header.kiln.js  paste-in material/palette header for .kiln.js sources
// then creates or updates the Kiln project "reboot".
// Usage: node scripts/kiln-style-sync.mjs [--dry-run]

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PROJECT_ID = 'reboot';
const dryRun = process.argv.includes('--dry-run');

const tokens = JSON.parse(readFileSync(join(root, 'src/style/tokens.json'), 'utf8'));
const hexOf = (name) => {
  const entry = tokens.palette[name];
  if (!entry) throw new Error(`Unknown palette token: ${name}`);
  return entry.hex;
};

const REFERENCE_LIST = [
  [
    'overview-base',
    '01-base-overview.webp',
    'PRIMARY HERO BENCHMARK. Clean modular industrial base readability on olive-sage grass and sandy dirt roads, Regional Edge Data Center Central Hub, power generator + solar array, warehouse, maintenance workshops, paved highway, subtle dark ink outlines.',
  ],
  [
    'industrial-yard',
    '03-industrial-yard.webp',
    'PRIMARY CLEAN ARCHITECTURAL BENCHMARK. Crisp sketch-like edge outlines, clean modern data center & mechanical workshops, muted sage-teal utility vehicles, shipping containers, steel construction framing, orthographic isometric readability.',
  ],
  [
    'outpost-ruins',
    '02-outpost-ruins.jpg',
    'Post-collapse industrial ruins vs newly rebuilt amber/steel structures, tower cranes, scaffolding, rocky terrain.',
  ],
  [
    'crop-hero-hub',
    'crops/hero-central-hub.png',
    'Clean Central Hub hero building (01-base-overview): matte precast hull, canted tinted-glass control bay, three tall slate server cooling towers, rooftop 4-fan HVAC unit, radio mast & dishes, terracotta-amber parapet trim.',
  ],
  [
    'crop-hero-hub-alt',
    'crops/hero-central-hub-alt.png',
    'Clean Data Center Hub architecture (03-industrial-yard): off-white precast concrete shell, muted teal trim, exterior chillers, server racks, rooftop comms dishes.',
  ],
  [
    'crop-residential',
    'crops/architecture-residential.png',
    'Clean modular residential trailer/prefab pods on concrete pads with light steel siding and crisp window trim.',
  ],
  [
    'crop-power-gen',
    'crops/architecture-power-gen.png',
    'Clean Power Generator: three chimney stacks, amber-orange generator housings, steel piping, concrete foundation pad, adjacent solar array.',
  ],
  [
    'crop-workshop',
    'crops/architecture-workshop.png',
    'Clean Maintenance Workshop (01-base-overview): matte off-white concrete garage bay with wide roll-up service door, rooftop ductwork, orange awning & trim.',
  ],
  [
    'crop-workshop-alt',
    'crops/architecture-workshop-alt.png',
    'Clean Mechanical Workshop (03-industrial-yard): crisp off-white industrial service hall, wide freight bay, exterior stairs, yellow-amber header signage.',
  ],
  [
    'crop-construction',
    'crops/architecture-construction.png',
    'Active construction site: concrete pad, steel I-beam structural frame, tower crane, scaffolding, timber formwork.',
  ],
  [
    'crop-ruins',
    'crops/ruins-post-collapse.png',
    'Post-collapse concrete ruins, rusted corrugated roofs, weathered industrial silos.',
  ],
  [
    'crop-vehicles-units',
    'crops/vehicles-and-units.png',
    'Utility trucks, workers, and workshop bay at isometric RTS scale.',
  ],
  [
    'crop-solar-storage',
    'crops/props-solar-and-storage.png',
    'Warehouse storage, corrugated steel roof, stacked crates and barrels, photovoltaic solar array.',
  ],
  [
    'crop-yard-containers',
    'crops/vehicles-yard-and-containers.png',
    'Shipping containers, wooden crate stacks, steel silos, utility trucks, yellow loader.',
  ],
  [
    'crop-terrain-roads',
    'crops/terrain-and-roads.png',
    'Dry olive-sage meadow grass, sandy dirt paths, weathered asphalt road with lane markings.',
  ],
];

const references = REFERENCE_LIST.map(([id, file, description]) => {
  const path = join(root, 'docs/style/references', file);
  if (!existsSync(path)) {
    throw new Error(`Missing style reference ${path}. Run "npm run style:crops" first.`);
  }
  const sha = createHash('sha256').update(readFileSync(path)).digest('hex');
  return {
    id,
    title: file,
    uri: relative(root, path).replaceAll('\\', '/'),
    description,
    sha256: `sha256:${sha}`,
  };
});

const style = [
  'THE REBOOT GAMEPLAY SCREENSHOTS AND PER-ASSET APPROVED REFERENCE IMAGES ARE THE VISUAL AUTHORITY. Before modeling any production asset, Gate 1 (approved individual reference image) MUST be complete.',
  'Look: mature semi-realistic stylized 3D for a post-collapse industrial rebuilding RTS. Hand-painted matte and satin materials, subtle crisp charcoal sketch-like outlines/seams, believable functional industrial architecture, classic isometric RTS readability.',
  'Palette: warm precast off-white concrete (#DDD6C7 / #B5AEA0), slate corrugated steel (#69747E), heavy dark gunmetal framing (#3B4148), safety amber-ochre industrial accents (#E09F2D), muted teal (#4C827D), weathered rust (#B85D3B), warm timber (#B68952), and rare controlled cyan (#4FD1E5) tech glow only for hub emblems/holograms/screens.',
  'Shape & silhouette: crisp industrial chamfers (2-6% of smallest dimension, NOT chunky toy bevels). Buildings rest on concrete pads aligned to 4m RTS tiles, with multi-tiered massing and strong rooftop readability (HVAC fans, vents, ducts, smokestacks, radar dishes, corrugated ribs, cranes, stacked crates).',
  'Materials: hand-painted matte/satin look, roughness 0.58-0.95 (except glass 0.20 and solar cells 0.32), low metalness (0.0-0.22), never mirror chrome or glossy plastic. Name every material by its style role.',
  'Avoid: Mars red-planet palette, chunky toy-like octagonal bevels, photorealistic noisy scans, mirror metal, neon cyberpunk glow.',
  'Full guide: docs/style/STYLE_GUIDE.md. Tokens: src/style/tokens.json.',
].join('\n');

if (style.length > 4000) throw new Error(`design.style is ${style.length} chars; Kiln allows 4000`);

const materialRoles = Object.entries(tokens.materials).map(([role, m]) => {
  const values = [
    `colors ${m.colors.map((c) => `${c} ${hexOf(c)}`).join(', ')}`,
    `roughness ${m.roughness}`,
    `metalness ${m.metalness}`,
    m.emissive ? `emissive ${hexOf(m.emissive)} x${m.emissiveIntensity}` : null,
    m.opacity !== undefined ? `opacity ${m.opacity}` : null,
  ].filter(Boolean);
  return { role, description: `${m.description} (${values.join('; ')})` };
});

const budgets = Object.entries(tokens.geometry.triangleBudgets)
  .map(([k, [lo, hi]]) => `${k} ${lo}-${hi}`)
  .join(', ');
const s = tokens.scale;

const draft = {
  projectId: PROJECT_ID,
  name: 'REBOOT',
  brief:
    'Mature semi-realistic stylized 3D assets for REBOOT, a post-collapse industrial rebuilding RTS game. ' +
    'Hand-painted matte/satin materials, subtle sketch-like edge readability, believable industrial silhouettes, and strict 2-gate human approval.',
  design: {
    style,
    scale: `${tokens.geometry.units}. RTS tile ${s['grid-tile']} m. Character ${s['character-height']} m, door ${s['door-height']} m, crate ${s['crate-size']} m, vehicle ${s['vehicle-length']} m, standard building ${s['small-building-footprint']} m (2x2 tiles), hero hub ${s['hub-building-footprint']} m (3x3 tiles).`,
    palette: Object.entries(tokens.palette).map(([role, v]) => ({ role, color: v.hex })),
    materialRoles,
    conventions: [
      'Gate 1 (human-approved individual reference image) is mandatory before any production 3D modeling.',
      'Start every .kiln.js source from assets/style/reboot-style.header.kiln.js and use its styleMaterials()/PALETTE.',
      `Triangle budgets (LOD0): ${budgets}. Declare the category budget with defineBudget().`,
      `Radial segments: small ${tokens.geometry.radialSegments.small}, default ${tokens.geometry.radialSegments.default}, large ${tokens.geometry.radialSegments.large}.`,
      'Ground contact at Y=0, +X forward, metres. Align building foundations to 4m RTS tiles.',
      'Preserve named interaction anchors (anchor_*, socket_*, door_*, crane_*, fan_*, radar_*, wheel_*, hologram_*).',
      'Review with GPU rendering (materialFaithful: true) at isometric 3/4 + multi-angle views and wait for Gate 2 human approval before optimization/export.',
    ],
    exceptions: [],
  },
  deliveryProfiles: [
    {
      id: 'web-rts-three',
      target: 'three',
      description:
        'Self-contained GLB optimized with glTF Transform (dedup, weld, prune, meshopt) by scripts/asset-pipeline.mjs for Three.js / React Three Fiber.',
      performanceIntent:
        'Classic RTS readability with many buildings and units on screen; clean material roles and preserved interaction nodes.',
      constraints: [
        'Self-contained GLB',
        'Material names equal REBOOT style roles',
        'Preserve animations and named anchors',
      ],
    },
  ],
  references,
};

const paletteHexLiteral = JSON.stringify(
  Object.fromEntries(
    Object.entries(tokens.palette).map(([k, v]) => [k, Number.parseInt(v.hex.slice(1), 16)]),
  ),
  null,
  2,
).replace(
  /"([^"]+)": (\d+)/g,
  (_, k, n) => `'${k}': 0x${Number(n).toString(16).toUpperCase().padStart(6, '0')}`,
);

const header = `// ---- REBOOT style header (generated by scripts/kiln-style-sync.mjs from src/style/tokens.json, style v${tokens.version}) ----
// Paste at the top of every .kiln.js source. Do not edit tokens here; edit src/style/tokens.json and run "npm run style:sync".
const PALETTE = ${paletteHexLiteral};

const BUDGETS = ${JSON.stringify(Object.fromEntries(Object.entries(tokens.geometry.triangleBudgets).map(([k, v]) => [k, v[1]])))};
const SEGMENTS = ${JSON.stringify(tokens.geometry.radialSegments)};
const SCALE = ${JSON.stringify(tokens.scale)};

// Industrial chamfer radius for roundedBoxGeo: ratio of smallest dimension (REBOOT range ${tokens.geometry.bevelRatio.join('-')}).
function bevel(w, h, d, ratio = ${((tokens.geometry.bevelRatio[0] + tokens.geometry.bevelRatio[1]) / 2).toFixed(2)}) {
  return Math.min(w, h, d) * ratio;
}

// One shared material per REBOOT style role. Variants pass an explicit palette token.
function styleMaterials() {
  const m = ${JSON.stringify(tokens.materials)};
  const make = (role, colorToken) => {
    const spec = m[role];
    const color = PALETTE[colorToken ?? spec.colors[0]];
    const name = colorToken && colorToken !== spec.colors[0] ? role + ':' + colorToken : role;
    if (role === 'tinted-glass') {
      return glassMaterial(color, { opacity: spec.opacity, roughness: spec.roughness, metalness: spec.metalness, name });
    }
    const opts = { roughness: spec.roughness, metalness: spec.metalness, name };
    if (spec.emissive) {
      Object.assign(opts, { emissive: PALETTE[spec.emissive], emissiveIntensity: spec.emissiveIntensity });
    }
    return gameMaterial(color, opts);
  };
  return {
    concreteLight: make('painted-concrete', 'concrete-light'),
    concreteMid: make('painted-concrete', 'concrete-mid'),
    steelSlate: make('industrial-steel', 'steel-slate'),
    steelDark: make('dark-machinery', 'steel-dark'),
    amber: make('safety-paint', 'safety-amber'),
    rust: make('safety-paint', 'accent-rust'),
    teal: make('safety-paint', 'accent-teal'),
    wood: make('painted-wood', 'wood-crate'),
    ruinConcrete: make('weathered-ruin', 'ruin-concrete'),
    ruinRust: make('weathered-ruin', 'accent-rust'),
    grass: make('matte-terrain', 'ground-grass'),
    dirt: make('matte-terrain', 'ground-dirt'),
    asphalt: make('matte-terrain', 'ground-asphalt'),
    glass: make('tinted-glass', 'glass-tint'),
    solarCell: make('solar-cell', 'solar-blue'),
    glowTech: make('emissive-tech', 'tech-cyan'),
    glowAmber: make('emissive-amber', 'safety-amber'),
    ink: make('ink-outline', 'ink-charcoal'),
  };
}
// ---- end REBOOT style header ----
`;

mkdirSync(join(root, 'assets/style'), { recursive: true });
const draftPath = join(root, 'assets/style/kiln-project.json');
writeFileSync(draftPath, JSON.stringify(draft, null, 2) + '\n');
writeFileSync(join(root, 'assets/style/reboot-style.header.kiln.js'), header);
console.log('wrote assets/style/kiln-project.json and assets/style/reboot-style.header.kiln.js');

if (dryRun) process.exit(0);

const kiln = (...args) => {
  const out = execFileSync(process.execPath, [join(root, 'kiln.mjs'), ...args], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  try {
    return JSON.parse(out);
  } catch {
    return out;
  }
};

let existing;
try {
  existing = kiln('project', 'get', PROJECT_ID);
} catch {
  existing = null;
}

if (!existing) {
  const res = kiln('project', 'create', '--file', draftPath);
  console.log('created Kiln project', PROJECT_ID, res?.revisionId ?? res?.project?.revisionId ?? '');
} else {
  const expected = existing.revisionId ?? existing.project?.revisionId ?? existing.revision?.revisionId;
  if (!expected) throw new Error('Could not read current project revision from `kiln project get` output');
  const { projectId: _projectId, ...patch } = draft;
  const patchPath = join(root, 'assets/style/.kiln-project.patch.json');
  writeFileSync(patchPath, JSON.stringify(patch, null, 2));
  const res = kiln('project', 'update', PROJECT_ID, '--expected', expected, '--file', patchPath);
  console.log('updated Kiln project', PROJECT_ID, res?.revisionId ?? res?.project?.revisionId ?? '');
}
