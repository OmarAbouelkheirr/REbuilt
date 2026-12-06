#!/usr/bin/env node
// Generates category reference crops in docs/style/references/crops/ from the 3 clean primary REBOOT screenshots.
// Uses normalized [left, top, width, height] regions so it is independent of image resolution.
// Usage: node scripts/crop-references.mjs

import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const refsDir = join(root, 'docs/style/references');
const cropsDir = join(refsDir, 'crops');

// [sourceFile, outputFile, [left, top, width, height] normalized 0..1]
const CROPS = [
  ['01-base-overview.webp', 'hero-central-hub.png', [0.36, 0.20, 0.26, 0.44]],
  ['03-industrial-yard.webp', 'hero-central-hub-alt.png', [0.20, 0.06, 0.36, 0.48]],
  ['01-base-overview.webp', 'architecture-residential.png', [0.37, 0.65, 0.25, 0.24]],
  ['01-base-overview.webp', 'architecture-power-gen.png', [0.19, 0.09, 0.24, 0.32]],
  ['01-base-overview.webp', 'architecture-workshop.png', [0.62, 0.44, 0.22, 0.34]],
  ['03-industrial-yard.webp', 'architecture-workshop-alt.png', [0.58, 0.24, 0.25, 0.48]],
  ['03-industrial-yard.webp', 'architecture-construction.png', [0.42, 0.56, 0.27, 0.36]],
  ['02-outpost-ruins.jpg', 'ruins-post-collapse.png', [0.65, 0.01, 0.34, 0.36]],
  ['01-base-overview.webp', 'vehicles-and-units.png', [0.06, 0.36, 0.30, 0.38]],
  ['01-base-overview.webp', 'buildings-clean-industrial.png', [0.18, 0.1, 0.45, 0.55]],
  ['01-base-overview.webp', 'props-solar-and-storage.png', [0.56, 0.14, 0.24, 0.27]],
  ['02-outpost-ruins.jpg', 'ruins-and-cranes.png', [0.28, 0.15, 0.46, 0.56]],
  ['03-industrial-yard.webp', 'vehicles-yard-and-containers.png', [0.15, 0.5, 0.48, 0.42]],
  ['01-base-overview.webp', 'terrain-and-roads.png', [0.0, 0.62, 0.34, 0.38]],
];

mkdirSync(cropsDir, { recursive: true });

for (const [src, out, [nx, ny, nw, nh]] of CROPS) {
  const srcPath = join(refsDir, src);
  const outPath = join(cropsDir, out);
  const meta = await sharp(srcPath).metadata();
  if (!meta.width || !meta.height) throw new Error(`Could not read dimensions of ${src}`);
  const left = Math.max(0, Math.round(meta.width * nx));
  const top = Math.max(0, Math.round(meta.height * ny));
  const width = Math.min(meta.width - left, Math.round(meta.width * nw));
  const height = Math.min(meta.height - top, Math.round(meta.height * nh));
  await sharp(srcPath).extract({ left, top, width, height }).png().toFile(outPath);
  console.log(`cropped ${out} (${width}x${height}) from ${src}`);
}
