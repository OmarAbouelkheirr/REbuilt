// Builds the two kit GLBs for the opening film's city set from the local CC0 packs
// (docs/production/OPENING_CUTSCENE_PLAN.md §6). Each chosen piece becomes one named root node,
// so the game picks parts with clonePart(kit, '<name>'), like the other prop kits.
//
//   node scripts/build-city-kits.mjs <Downtown "glTF (Godot)" dir> <Car Kit "GLB format" dir> <out dir>
//
// The output is then staged with `npm run asset:import-pack` (Awaiting Model Approval, Gate 2).
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, mergeDocuments, prune, textureCompress, unpartition } from '@gltf-transform/functions';
import sharp from 'sharp';

export const CITY_PIECES = {
  city_building_large: 'Building_Large_2.gltf',
  city_building_medium: 'Building_Medium_2_001.gltf',
  city_building_small: 'Building_Small_1.gltf',
  city_street_4lane: 'Street_4Lane.gltf',
  city_street_2lane: 'Street_2Lane.gltf',
  city_street_cross: 'Street_4WayIntersection.gltf',
  city_street_t: 'Street_TIntersection.gltf',
  city_asphalt_9x9: 'Street_Asphalt_9x9.gltf',
  city_sidewalk: 'Sidewalk_Straight_3m.gltf',
  city_sidewalk_corner: 'Sidewalk_Corner_Round_3m.gltf',
  city_prop_ac: 'Prop_ACUnit.gltf',
  city_prop_bollard: 'Prop_Bollard.gltf',
  city_prop_planter: 'Prop_Planter_Single.gltf',
  city_prop_manhole: 'Prop_ManholeCover.gltf',
};

export const CAR_PIECES = {
  car_sedan: 'sedan.glb',
  car_hatchback: 'hatchback-sports.glb',
  car_suv: 'suv.glb',
  car_van: 'van.glb',
  car_taxi: 'taxi.glb',
  car_delivery: 'delivery.glb',
  car_truck: 'truck.glb',
  car_garbage: 'garbage-truck.glb',
};

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

const PALETTE = JSON.parse(
  readFileSync(new URL('../src/style/tokens.json', import.meta.url), 'utf8'),
).palette;

/**
 * Restyle to the locked palette (no new colours): masonry, trim, glass and asphalt lose their
 * photo base-colour maps and take palette colours; normal/ORM maps keep the surface relief.
 * Window interiors (MI_FakeInterior_*) and street decals keep their textures: the film switches
 * windows between lit and dark per district at runtime.
 */
const RESTYLE = {
  MI_RedBrick: 'concrete-light',
  MI_RedBrick_Pale: 'concrete-light',
  MI_InteriorWall: 'concrete-mid',
  MI_Concrete: 'concrete-mid',
  MI_Trim: 'concrete-mid',
  MI_Trim_Green: 'accent-teal',
  MI_Trim_MetalConcrete: 'steel-slate',
  MI_Trim_Dark: 'steel-dark',
  MI_InteriorFloor: 'steel-slate',
  MI_Asphalt: 'ground-asphalt',
  MI_Glass: 'glass-tint',
};

function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function hexToLinear(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => srgbToLinear(v / 255));
}

function restyle(doc) {
  // The pack stores dirt/blend masks in vertex colours (red near the ground); three.js would tint by them.
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const color = prim.getAttribute('COLOR_0');
      if (color) prim.setAttribute('COLOR_0', null);
    }
  }
  for (const mat of doc.getRoot().listMaterials()) {
    const key = RESTYLE[mat.getName()];
    if (!key) continue;
    const entry = PALETTE[key];
    if (!entry) throw new Error(`palette has no ${key}`);
    const alpha = mat.getBaseColorFactor()[3];
    mat.setBaseColorTexture(null);
    mat.setBaseColorFactor([...hexToLinear(entry.hex), alpha]);
  }
}

async function buildKit(dir, pieces, outFile) {
  const target = new Document();
  const scene = target.createScene('kit');
  target.getRoot().setDefaultScene(scene);
  for (const [name, file] of Object.entries(pieces)) {
    const src = await io.read(join(dir, file));
    const srcScene = src.getRoot().getDefaultScene() ?? src.getRoot().listScenes()[0];
    const holder = src.createNode(name);
    for (const child of srcScene.listChildren()) {
      srcScene.removeChild(child);
      holder.addChild(child);
    }
    srcScene.addChild(holder);
    const map = mergeDocuments(target, src);
    const merged = map.get(srcScene);
    for (const child of merged.listChildren()) {
      merged.removeChild(child);
      scene.addChild(child);
    }
    merged.dispose();
  }
  restyle(target);
  await target.transform(
    dedup(),
    prune(),
    textureCompress({ encoder: sharp, resize: [512, 512] }),
    unpartition(),
  );
  await io.write(outFile, target);
  console.log(`wrote ${outFile} (${Object.keys(pieces).length} pieces)`);
}

const [downtownDir, carsDir, outDir] = process.argv.slice(2);
if (!downtownDir || !carsDir || !outDir) {
  console.error('usage: node scripts/build-city-kits.mjs <downtown glTF dir> <car kit GLB dir> <out dir>');
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });
await buildKit(downtownDir, CITY_PIECES, join(outDir, 'city-downtown-kit.glb'));
await buildKit(carsDir, CAR_PIECES, join(outDir, 'city-cars-kit.glb'));
