#!/usr/bin/env node
/**
 * Builds the game's screen-UI kit from Kenney "UI Pack (2.0)" (CC0, www.kenney.nl).
 *
 * The Kenney vectors use four flat fills per glossy button (edge, highlight, depth, body). This
 * script recolours them into ramps derived from the locked 3D palette (docs/style/tokens), so the
 * UI matches the world, and writes them to src/game/ui/kit/ with the pack's licence and font.
 *
 * Usage: node scripts/build-ui-kit.mjs <path-to-extracted-kenney-ui-pack>
 * The pack itself is not stored in the repo; only the recoloured outputs are.
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const pack = process.argv[2];
if (!pack) {
  console.error('Usage: node scripts/build-ui-kit.mjs <kenney-ui-pack-dir>');
  process.exit(1);
}
const out = resolve('src/game/ui/kit');
mkdirSync(out, { recursive: true });

/** Ramps: [edge, highlight, depth, body]. Hues from tokens.json, lifted for 2D UI. */
const RAMPS = {
  amber: ['#C98A1E', '#FFE3A3', '#8F5F12', '#E9A93A'],
  teal: ['#3A7F76', '#A6E3D8', '#25544E', '#4FA396'],
  rust: ['#A9502F', '#F6B49A', '#6E3119', '#C9663F'],
  blue: ['#355D8C', '#A9C8EA', '#22405F', '#4E7DB3'],
  green: ['#3F9A3F', '#B8EDB0', '#2A6B2A', '#5CC25C'],
  cream: ['#B5AEA0', '#FFFFFF', '#8E8477', '#EDE6D6'],
  steel: ['#2C3137', '#7C8790', '#1C2024', '#4A525B'],
};
/** Kenney's yellow fills in the same role order. */
const YELLOW = ['#DEA312', '#FFEA9C', '#B48000', '#FFCC00'];

function recolor(svg, from, to) {
  let s = svg;
  from.forEach((c, i) => {
    s = s.split(`fill="${c}"`).join(`fill="__${i}__"`);
  });
  to.forEach((c, i) => {
    s = s.split(`fill="__${i}__"`).join(`fill="${c}"`);
  });
  return s;
}

const vec = join(pack, 'Vector');
const shapes = ['button_rectangle_depth_gloss', 'button_square_depth_gloss', 'button_round_depth_gloss'];
for (const shape of shapes) {
  const src = readFileSync(join(vec, 'Yellow', `${shape}.svg`), 'utf8');
  for (const [name, ramp] of Object.entries(RAMPS)) {
    const short = shape.replace('button_', '').replace('_depth_gloss', '');
    writeFileSync(join(out, `btn-${short}-${name}.svg`), recolor(src, YELLOW, ramp));
  }
}

// Text field: white face, light inner line, grey edge -> cream face, ink-tinted edge.
writeFileSync(
  join(out, 'input.svg'),
  recolor(
    readFileSync(join(vec, 'Extra', 'input_rectangle.svg'), 'utf8'),
    ['#FFFFFF', '#DADCE7', '#989AAF'],
    ['#FBF8F1', '#E6DFCF', '#8E8477'],
  ),
);
// Checkbox (on): amber ramp; checkmark stays white.
writeFileSync(
  join(out, 'check-on.svg'),
  recolor(
    readFileSync(join(vec, 'Yellow', 'check_square_color_checkmark.svg'), 'utf8'),
    ['#DEA312', '#FFEA9C', '#FFCC00'],
    ['#3A7F76', '#A6E3D8', '#4FA396'],
  ),
);
writeFileSync(
  join(out, 'check-off.svg'),
  recolor(
    readFileSync(join(vec, 'Grey', 'check_square_grey.svg'), 'utf8'),
    ['#9696A3', '#FFFFFF', '#DADCE7'],
    ['#8E8477', '#FBF8F1', '#E6DFCF'],
  ),
);
writeFileSync(
  join(out, 'star.svg'),
  recolor(
    readFileSync(join(vec, 'Yellow', 'star.svg'), 'utf8'),
    ['#B48000', '#FFCC00'],
    ['#8F5F12', '#E9A93A'],
  ),
);

copyFileSync(join(pack, 'Font', 'Kenney Future.ttf'), join(out, 'kenney-future.ttf'));
copyFileSync(join(pack, 'License.txt'), join(out, 'KENNEY_LICENSE.txt'));
console.log(`UI kit written to ${out}`);
