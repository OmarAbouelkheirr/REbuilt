import { useMemo } from 'react';
import { useGLTF, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { configureMeshoptLoader } from '../render/gltfLoader';
import { applyRebootSurfaceStyle } from '../render/outlines';
import { STYLE_TOKENS } from '../style/tokens';

function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x: number, z: number): number {
  return (
    smoothNoise(x * 0.075, z * 0.075) * 0.55 +
    smoothNoise(x * 0.18 + 11, z * 0.18 - 7) * 0.3 +
    smoothNoise(x * 0.38 - 5, z * 0.38 + 19) * 0.15
  );
}

/**
 * Winding sandy dirt road & central clearing matching REBOOT's 01-base-overview.webp composition.
 */
function roadCenterZ(x: number): number {
  return 1.8 + Math.sin(x * 0.11 + 0.4) * 3.8 + Math.cos(x * 0.055) * 1.2;
}

function roadDistance(x: number, z: number): number {
  const mainRoad = Math.abs(z - roadCenterZ(x));
  // Secondary spur road climbing the NW cliff ramp around (-2.4, -2.0)
  const spurRoad = Math.hypot((x + 2.8) * 0.9, (z + 2.6) * 0.42);
  // Central open sandy clearing (future base buildable clearing)
  const clearing = Math.hypot((x - 1.0) * 0.72, (z - 2.0) * 0.84) - 2.9;
  return Math.min(mainRoad, spurRoad * 1.4, Math.max(0, clearing));
}

/**
 * Natural rolling wilderness heightfield (zero straight ruler-like lines!):
 * - Organic warped northwest elevated plateau knoll (framed by stepped cliff GLB pieces)
 * - Gentle rolling meadow hills across the east & south flanks
 * - Subtle road-bed carving along the sandy dirt trail
 */
function sampleShowcaseHeight(x: number, z: number): number {
  const n = fbm(x, z);
  const rolling = (n - 0.5) * 0.68;

  // Organic warped northwest terrace knoll centered around (-10.5, -10.5)
  const warp = (smoothNoise(x * 0.16, z * 0.16) - 0.5) * 2.4;
  const distNW = Math.hypot((x + 10.5) * 0.82, (z + 10.5) * 0.88) + warp;
  const nwT = THREE.MathUtils.clamp(1 - (distNW - 5.2) / 3.4, 0, 1);
  const nwPlateau = nwT * nwT * (3 - 2 * nwT) * 1.78;

  // Gentle eastern rolling hill & southern rise
  const eastHill = Math.exp(-((x - 14.5) * (x - 14.5) + (z + 7.5) * (z + 7.5)) / 78) * 1.35;
  const southRise = Math.exp(-((x + 11.5) * (x + 11.5) + (z - 12.5) * (z - 12.5)) / 85) * 1.05;

  // Subtle recessed sandy road bed
  const rDist = roadDistance(x, z);
  const roadCarve = rDist < 2.2 ? -0.09 * Math.cos((rDist / 2.2) * Math.PI * 0.5) : 0;

  return nwPlateau + eastHill + southRise + rolling * (1 - nwT * 0.55) + roadCarve;
}

/**
 * Extracts a named sub-asset from a loaded GLB kit, normalizes its local XZ center to (0,0)
 * and lowest Y to 0, and applies REBOOT's clean inverted-hull silhouette outline.
 */
function extractNormalizedPart(
  scene: THREE.Object3D,
  partName: string,
  showOutline: boolean,
  outlineThickness = 0.022,
): THREE.Group | null {
  const found = scene.getObjectByName(partName) ?? scene.getObjectByName(`Mesh_${partName}`);
  if (!found) return null;

  const wrapper = new THREE.Group();
  wrapper.name = `inst_${partName}`;
  const clone = found.clone(true);
  clone.position.set(0, 0, 0);
  clone.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(clone);
  if (!box.isEmpty()) {
    const center = new THREE.Vector3();
    box.getCenter(center);
    clone.position.set(-center.x, -box.min.y, -center.z);
  }

  applyRebootSurfaceStyle(clone, showOutline, { outlineThickness });
  wrapper.add(clone);
  return wrapper;
}

interface Placement {
  kit: 'rocks' | 'landforms' | 'veg' | 'trees';
  part: string;
  x: number;
  z: number;
  rotY?: number;
  scale?: number;
  yOffset?: number;
}

/**
 * Full-viewport REBOOT Phase 1 wilderness composition using ONLY actual latest Phase 1 GLB assets.
 */
const SHOWCASE_PLACEMENTS: Placement[] = [
  // ---- Stepped Cliff Landforms & Carved Dirt Ramp along the NW terrace rim ----
  {
    kit: 'landforms',
    part: 'landform_straight_cliff',
    x: -8.4,
    z: -4.2,
    rotY: 0.08,
    scale: 1.08,
    yOffset: -0.35,
  },
  {
    kit: 'landforms',
    part: 'landform_curved_cove_corner',
    x: -4.2,
    z: -4.8,
    rotY: 0.02,
    scale: 1.08,
    yOffset: -0.32,
  },
  { kit: 'landforms', part: 'landform_dirt_ramp', x: -2.2, z: -2.0, rotY: 0.12, scale: 1.1, yOffset: -0.24 },

  // ---- Hero Rocks, Outcrops, Slate Slabs, Gravel & Earth Mounds ----
  {
    kit: 'rocks',
    part: 'rock_large_stratified_outcrop',
    x: 6.4,
    z: -4.8,
    rotY: -0.35,
    scale: 1.15,
    yOffset: -0.06,
  },
  {
    kit: 'rocks',
    part: 'rock_large_stratified_outcrop',
    x: -11.2,
    z: -8.4,
    rotY: 0.72,
    scale: 1.08,
    yOffset: -0.06,
  },
  {
    kit: 'rocks',
    part: 'rock_large_stratified_outcrop',
    x: 10.6,
    z: 5.8,
    rotY: -1.15,
    scale: 0.98,
    yOffset: -0.06,
  },
  {
    kit: 'rocks',
    part: 'rock_large_stratified_outcrop',
    x: -13.2,
    z: 4.8,
    rotY: 0.42,
    scale: 1.05,
    yOffset: -0.06,
  },
  {
    kit: 'rocks',
    part: 'rock_medium_field_boulder',
    x: -5.4,
    z: 1.4,
    rotY: 0.5,
    scale: 1.02,
    yOffset: -0.05,
  },
  {
    kit: 'rocks',
    part: 'rock_medium_field_boulder',
    x: 9.0,
    z: -1.6,
    rotY: 2.1,
    scale: 0.94,
    yOffset: -0.05,
  },
  {
    kit: 'rocks',
    part: 'rock_medium_field_boulder',
    x: -7.6,
    z: -8.6,
    rotY: 1.4,
    scale: 1.1,
    yOffset: -0.05,
  },
  {
    kit: 'rocks',
    part: 'rock_medium_field_boulder',
    x: 13.8,
    z: -8.2,
    rotY: -0.7,
    scale: 1.12,
    yOffset: -0.05,
  },
  { kit: 'rocks', part: 'rock_small_cluster', x: 4.2, z: -3.6, rotY: 0.4, scale: 1.0, yOffset: -0.04 },
  { kit: 'rocks', part: 'rock_small_cluster', x: -2.0, z: 6.8, rotY: 2.4, scale: 1.05, yOffset: -0.04 },
  { kit: 'rocks', part: 'rock_small_cluster', x: 7.4, z: 4.6, rotY: -0.8, scale: 0.95, yOffset: -0.04 },
  { kit: 'rocks', part: 'rock_small_cluster', x: -10.8, z: 9.4, rotY: 1.1, scale: 1.05, yOffset: -0.04 },
  {
    kit: 'rocks',
    part: 'rock_weathered_slate_slab',
    x: -6.8,
    z: 5.0,
    rotY: 0.85,
    scale: 1.05,
    yOffset: -0.04,
  },
  {
    kit: 'rocks',
    part: 'rock_weathered_slate_slab',
    x: 3.6,
    z: 8.2,
    rotY: -0.45,
    scale: 0.95,
    yOffset: -0.04,
  },
  {
    kit: 'rocks',
    part: 'rock_weathered_slate_slab',
    x: 12.6,
    z: 0.8,
    rotY: 0.3,
    scale: 1.02,
    yOffset: -0.04,
  },
  { kit: 'rocks', part: 'rock_gravel_pebble_scatter', x: -4.2, z: 0.4, rotY: 0.2, scale: 1.0 },
  { kit: 'rocks', part: 'rock_gravel_pebble_scatter', x: 4.8, z: -4.0, rotY: 1.8, scale: 1.0 },
  { kit: 'rocks', part: 'rock_gravel_pebble_scatter', x: 0.8, z: 4.6, rotY: 0.9, scale: 0.95 },
  { kit: 'rocks', part: 'rock_gravel_pebble_scatter', x: 8.2, z: 3.2, rotY: 2.3, scale: 1.0 },
  { kit: 'rocks', part: 'rock_eroded_earth_mound', x: 10.2, z: 2.2, rotY: 0.6, scale: 1.15, yOffset: -0.06 },
  { kit: 'rocks', part: 'rock_eroded_earth_mound', x: -9.8, z: 3.4, rotY: 2.2, scale: 1.1, yOffset: -0.06 },
  { kit: 'rocks', part: 'rock_eroded_earth_mound', x: 2.4, z: -10.2, rotY: 1.1, scale: 1.15, yOffset: -0.06 },

  // ---- Organic Groves of Trees & Scrub Bushes across the Full Viewport ----
  { kit: 'trees', part: 'tree_broad_olive', x: -8.6, z: -6.8, rotY: 0.4, scale: 1.14, yOffset: -0.05 },
  { kit: 'trees', part: 'tree_broad_olive', x: 9.2, z: -6.4, rotY: 2.1, scale: 1.08, yOffset: -0.05 },
  { kit: 'trees', part: 'tree_broad_olive', x: -8.8, z: 7.6, rotY: -1.2, scale: 1.02, yOffset: -0.05 },
  { kit: 'trees', part: 'tree_broad_olive', x: 14.2, z: -4.2, rotY: 1.3, scale: 1.1, yOffset: -0.05 },
  { kit: 'trees', part: 'tree_broad_olive', x: -13.6, z: -1.8, rotY: -0.5, scale: 1.04, yOffset: -0.05 },
  { kit: 'trees', part: 'tree_broad_olive', x: 5.4, z: 12.2, rotY: 0.8, scale: 1.06, yOffset: -0.05 },
  { kit: 'trees', part: 'tree_windswept_ochre', x: 4.8, z: -7.4, rotY: 0.9, scale: 1.06, yOffset: -0.05 },
  { kit: 'trees', part: 'tree_windswept_ochre', x: 7.8, z: 7.4, rotY: -0.6, scale: 0.98, yOffset: -0.05 },
  { kit: 'trees', part: 'tree_windswept_ochre', x: -12.0, z: -4.8, rotY: 1.8, scale: 0.95, yOffset: -0.05 },
  { kit: 'trees', part: 'tree_windswept_ochre', x: 12.8, z: 8.6, rotY: 2.4, scale: 1.02, yOffset: -0.05 },
  { kit: 'trees', part: 'tree_windswept_ochre', x: -4.8, z: 12.4, rotY: -1.4, scale: 0.96, yOffset: -0.05 },
  { kit: 'trees', part: 'tree_sparse_sapling', x: -5.6, z: -7.4, rotY: 0.3, scale: 0.95 },
  { kit: 'trees', part: 'tree_sparse_sapling', x: 10.8, z: -2.6, rotY: 2.5, scale: 1.0 },
  { kit: 'trees', part: 'tree_sparse_sapling', x: -4.2, z: 8.8, rotY: -0.9, scale: 0.92 },
  { kit: 'trees', part: 'tree_sparse_sapling', x: 1.2, z: -9.8, rotY: 1.6, scale: 0.96 },
  { kit: 'trees', part: 'shrub_upright_bush', x: -6.8, z: -5.4, rotY: 0.7, scale: 1.08 },
  { kit: 'trees', part: 'shrub_upright_bush', x: 7.2, z: -4.0, rotY: 1.9, scale: 0.98 },
  { kit: 'trees', part: 'shrub_upright_bush', x: -6.6, z: 6.4, rotY: -0.4, scale: 1.02 },
  { kit: 'trees', part: 'shrub_upright_bush', x: 9.4, z: 5.2, rotY: 2.6, scale: 0.95 },
  { kit: 'trees', part: 'shrub_upright_bush', x: 12.4, z: -5.6, rotY: 0.2, scale: 1.04 },
  { kit: 'trees', part: 'shrub_upright_bush', x: -11.4, z: 6.2, rotY: 1.4, scale: 1.0 },
  { kit: 'trees', part: 'shrub_low_sprawling', x: 5.2, z: -4.8, rotY: 0.5, scale: 1.08 },
  { kit: 'trees', part: 'shrub_low_sprawling', x: -7.2, z: 1.8, rotY: 2.1, scale: 1.02 },
  { kit: 'trees', part: 'shrub_low_sprawling', x: 2.4, z: 8.6, rotY: -1.1, scale: 0.98 },
  { kit: 'trees', part: 'shrub_low_sprawling', x: -10.0, z: -7.0, rotY: 1.4, scale: 1.02 },
  { kit: 'trees', part: 'shrub_low_sprawling', x: 11.8, z: 3.4, rotY: 0.8, scale: 1.0 },

  // ---- Clustered Ground Vegetation Details (50+ natural micro-clusters) ----
  { kit: 'veg', part: 'veg_olive_grass_tuft', x: -7.2, z: -5.8, rotY: 0.3, scale: 1.05 },
  { kit: 'veg', part: 'veg_olive_grass_tuft', x: -6.2, z: -4.2, rotY: 1.4, scale: 0.95 },
  { kit: 'veg', part: 'veg_olive_grass_tuft', x: 5.4, z: -4.0, rotY: 2.2, scale: 1.1 },
  { kit: 'veg', part: 'veg_olive_grass_tuft', x: 7.8, z: -5.8, rotY: 0.8, scale: 1.0 },
  { kit: 'veg', part: 'veg_olive_grass_tuft', x: -4.8, z: 2.4, rotY: 1.9, scale: 0.95 },
  { kit: 'veg', part: 'veg_olive_grass_tuft', x: -6.2, z: 4.4, rotY: 2.8, scale: 1.05 },
  { kit: 'veg', part: 'veg_olive_grass_tuft', x: 6.4, z: 5.8, rotY: 0.4, scale: 1.0 },
  { kit: 'veg', part: 'veg_olive_grass_tuft', x: 8.4, z: 4.2, rotY: 1.6, scale: 0.92 },
  { kit: 'veg', part: 'veg_olive_grass_tuft', x: -1.6, z: 7.4, rotY: 2.5, scale: 1.05 },
  { kit: 'veg', part: 'veg_olive_grass_tuft', x: 11.4, z: -3.8, rotY: 1.1, scale: 1.08 },
  { kit: 'veg', part: 'veg_olive_grass_tuft', x: -11.6, z: 1.4, rotY: 0.5, scale: 1.0 },
  { kit: 'veg', part: 'veg_olive_grass_tuft', x: 3.4, z: 10.6, rotY: 2.1, scale: 1.05 },
  { kit: 'veg', part: 'veg_dry_wheat_clump', x: 4.8, z: -6.2, rotY: 0.6, scale: 1.08 },
  { kit: 'veg', part: 'veg_dry_wheat_clump', x: 8.2, z: -3.0, rotY: 1.8, scale: 1.02 },
  { kit: 'veg', part: 'veg_dry_wheat_clump', x: -8.6, z: -4.8, rotY: 2.4, scale: 0.98 },
  { kit: 'veg', part: 'veg_dry_wheat_clump', x: -6.0, z: 1.0, rotY: 0.2, scale: 1.02 },
  { kit: 'veg', part: 'veg_dry_wheat_clump', x: 6.8, z: 6.6, rotY: 1.1, scale: 1.1 },
  { kit: 'veg', part: 'veg_dry_wheat_clump', x: -7.8, z: 6.0, rotY: 2.9, scale: 0.98 },
  { kit: 'veg', part: 'veg_dry_wheat_clump', x: 2.8, z: 6.8, rotY: 0.9, scale: 0.95 },
  { kit: 'veg', part: 'veg_dry_wheat_clump', x: 12.2, z: 6.4, rotY: 1.5, scale: 1.05 },
  { kit: 'veg', part: 'veg_dry_wheat_clump', x: -12.4, z: -6.2, rotY: 0.4, scale: 1.0 },
  { kit: 'veg', part: 'veg_broadleaf_rosette', x: -7.8, z: -6.0, rotY: 1.2, scale: 1.0 },
  { kit: 'veg', part: 'veg_broadleaf_rosette', x: 6.6, z: -3.6, rotY: 2.3, scale: 0.95 },
  { kit: 'veg', part: 'veg_broadleaf_rosette', x: -5.4, z: 5.8, rotY: 0.5, scale: 1.05 },
  { kit: 'veg', part: 'veg_broadleaf_rosette', x: 8.8, z: 1.2, rotY: 1.7, scale: 0.92 },
  { kit: 'veg', part: 'veg_broadleaf_rosette', x: -3.2, z: 7.6, rotY: 2.7, scale: 1.0 },
  { kit: 'veg', part: 'veg_moss_clover_patch', x: -8.0, z: -5.2, rotY: 0.4, scale: 1.15 },
  { kit: 'veg', part: 'veg_moss_clover_patch', x: 7.4, z: -6.2, rotY: 1.9, scale: 1.05 },
  { kit: 'veg', part: 'veg_moss_clover_patch', x: -7.4, z: 7.0, rotY: 2.6, scale: 1.15 },
  { kit: 'veg', part: 'veg_moss_clover_patch', x: 8.2, z: 6.4, rotY: 0.8, scale: 1.08 },
  { kit: 'veg', part: 'veg_tall_reed_tuft', x: -3.4, z: 5.6, rotY: 0.9, scale: 0.98 },
  { kit: 'veg', part: 'veg_tall_reed_tuft', x: 5.8, z: -2.4, rotY: 2.1, scale: 0.95 },
  { kit: 'veg', part: 'veg_tall_reed_tuft', x: -8.4, z: 2.6, rotY: 1.4, scale: 1.02 },
  { kit: 'veg', part: 'veg_fallen_branch_leaves', x: -6.6, z: -7.0, rotY: 0.6, scale: 1.08 },
  { kit: 'veg', part: 'veg_fallen_branch_leaves', x: 6.2, z: 4.0, rotY: 2.2, scale: 1.04 },
  { kit: 'veg', part: 'veg_fallen_branch_leaves', x: -3.8, z: 3.4, rotY: -0.7, scale: 0.98 },
];

/**
 * Expansive 120x120m multi-layer splatted PBR wilderness terrain compositing our actual
 * 512x512 seamless PBR ground textures (grass-olive, dirt-sandy, gravel-earth-grey + normal).
 */
function ShowcaseTerrain() {
  const [grassMap, dirtMap, gravelMap, grassNormal] = useTexture([
    '/textures/phase-1/ground-materials/grass-olive-albedo.png',
    '/textures/phase-1/ground-materials/dirt-sandy-albedo.png',
    '/textures/phase-1/ground-materials/gravel-earth-grey-albedo.png',
    '/textures/phase-1/ground-materials/grass-olive-normal.png',
  ]);

  const { geometry, material } = useMemo(() => {
    const WORLD_SIZE = 120;
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 140, 140);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, sampleShowcaseHeight(x, z));
    }
    geo.computeVertexNormals();

    const sampleImageData = (tex: THREE.Texture, size = 256): Uint8ClampedArray | null => {
      const img = tex.image as HTMLImageElement | HTMLCanvasElement | undefined;
      if (!img) return null;
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const ctx = c.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, size, size);
      return ctx.getImageData(0, 0, size, size).data;
    };

    const S = 256;
    const gData = sampleImageData(grassMap, S);
    const dData = sampleImageData(dirtMap, S);
    const rData = sampleImageData(gravelMap, S);

    const MAP_RES = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = MAP_RES;
    canvas.height = MAP_RES;
    const ctx = canvas.getContext('2d')!;
    const out = ctx.createImageData(MAP_RES, MAP_RES);
    const dst = out.data;

    const TILE_REPEAT = 18;
    for (let py = 0; py < MAP_RES; py++) {
      const v = py / (MAP_RES - 1);
      const z = (v - 0.5) * WORLD_SIZE;
      const ty = Math.floor(((v * TILE_REPEAT) % 1) * S) % S;

      for (let px = 0; px < MAP_RES; px++) {
        const u = px / (MAP_RES - 1);
        const x = (u - 0.5) * WORLD_SIZE;
        const tx = Math.floor(((u * TILE_REPEAT) % 1) * S) % S;
        const sIdx = (ty * S + tx) * 4;

        const n = fbm(x * 1.15 + 31, z * 1.15 - 19);
        const rDist = roadDistance(x, z) + (n - 0.5) * 1.65;
        const dirtW = THREE.MathUtils.clamp(1 - (rDist - 1.35) / 2.5, 0, 1);
        const dirtSmooth = dirtW * dirtW * (3 - 2 * dirtW);

        // Subtle warm dusty earth transition on steeper slopes (no harsh grey ring!)
        const hDx = sampleShowcaseHeight(x + 0.9, z) - sampleShowcaseHeight(x - 0.9, z);
        const hDz = sampleShowcaseHeight(x, z + 0.9) - sampleShowcaseHeight(x, z - 0.9);
        const slope = Math.hypot(hDx, hDz) / 1.8;
        const slopeDust = THREE.MathUtils.clamp((slope - 0.14) * 1.8, 0, 0.55);
        const gravelW = THREE.MathUtils.clamp((slope - 0.24) * 1.1, 0, 0.22);

        const combinedDirt = Math.min(1, Math.max(dirtSmooth, slopeDust));
        const tone = 0.94 + n * 0.13;

        // Grounded painterly ambient-occlusion contact shadow beneath placed trees, rocks & cliffs
        let contactAo = 1.0;
        for (let k = 0; k < SHOWCASE_PLACEMENTS.length; k++) {
          const pl = SHOWCASE_PLACEMENTS[k];
          if (pl.kit === 'veg') continue;
          const r = pl.kit === 'landforms' ? 3.2 : pl.kit === 'trees' ? 1.8 : 1.65;
          const d2 = (x - pl.x) * (x - pl.x) + (z - pl.z) * (z - pl.z);
          if (d2 < r * r) {
            const t = 1 - Math.sqrt(d2) / r;
            contactAo = Math.min(contactAo, 1 - t * t * 0.24);
          }
        }

        const gr = gData ? gData[sIdx] : 149;
        const gg = gData ? gData[sIdx + 1] : 160;
        const gb = gData ? gData[sIdx + 2] : 104;

        const dr = dData ? dData[sIdx] : 201;
        const dg = dData ? dData[sIdx + 1] : 174;
        const db = dData ? dData[sIdx + 2] : 126;

        const rr = rData ? rData[sIdx] : 142;
        const rg = rData ? rData[sIdx + 1] : 132;
        const rb = rData ? rData[sIdx + 2] : 119;

        let R = gr + (dr - gr) * combinedDirt;
        let G = gg + (dg - gg) * combinedDirt;
        let B = gb + (db - gb) * combinedDirt;

        R = (R + (rr - R) * gravelW) * tone * contactAo;
        G = (G + (rg - G) * gravelW) * tone * contactAo;
        B = (B + (rb - B) * gravelW) * tone * contactAo;

        const dIdx = (py * MAP_RES + px) * 4;
        dst[dIdx] = Math.min(255, Math.max(0, R));
        dst[dIdx + 1] = Math.min(255, Math.max(0, G));
        dst[dIdx + 2] = Math.min(255, Math.max(0, B));
        dst[dIdx + 3] = 255;
      }
    }
    ctx.putImageData(out, 0, 0);

    const splatTex = new THREE.CanvasTexture(canvas);
    splatTex.colorSpace = THREE.SRGBColorSpace;
    splatTex.anisotropy = 8;
    splatTex.needsUpdate = true;

    grassNormal.wrapS = THREE.RepeatWrapping;
    grassNormal.wrapT = THREE.RepeatWrapping;
    grassNormal.repeat.set(20, 20);
    grassNormal.needsUpdate = true;

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: STYLE_TOKENS.materials['matte-terrain'].roughness,
      metalness: 0,
      map: splatTex,
      normalMap: grassNormal,
      normalScale: new THREE.Vector2(0.3, 0.3),
    });

    return { geometry: geo, material: mat };
  }, [grassMap, dirtMap, gravelMap, grassNormal]);

  return <mesh geometry={geometry} material={material} receiveShadow />;
}

export function Phase1EnvironmentShowcase({ showOutline }: { showOutline: boolean }) {
  const rocksGltf = useGLTF('/models/wip-p1-rocks-earth-details.glb', false, false, configureMeshoptLoader);
  const landformsGltf = useGLTF(
    '/models/wip-p1-base-terrain-landforms.glb',
    false,
    false,
    configureMeshoptLoader,
  );
  const vegGltf = useGLTF('/models/wip-p1-low-vegetation-details.glb', false, false, configureMeshoptLoader);
  const treesGltf = useGLTF('/models/wip-p1-sparse-trees-shrubs.glb', false, false, configureMeshoptLoader);

  const composedScene = useMemo(() => {
    const root = new THREE.Group();
    root.name = 'phase1_environment_showcase';

    const kitMap = {
      rocks: rocksGltf.scene,
      landforms: landformsGltf.scene,
      veg: vegGltf.scene,
      trees: treesGltf.scene,
    };

    for (const [idx, p] of SHOWCASE_PLACEMENTS.entries()) {
      const thickness = p.kit === 'veg' ? 0.012 : p.kit === 'trees' ? 0.024 : 0.022;
      const inst = extractNormalizedPart(kitMap[p.kit], p.part, showOutline, thickness);
      if (!inst) continue;

      const y = sampleShowcaseHeight(p.x, p.z) + (p.yOffset ?? 0);
      inst.position.set(p.x, y, p.z);
      inst.rotation.y = p.rotY ?? 0;
      const sc = p.scale ?? 1;
      inst.scale.setScalar(sc);
      inst.name = `${p.part}_${idx}`;
      root.add(inst);
    }

    return root;
  }, [rocksGltf.scene, landformsGltf.scene, vegGltf.scene, treesGltf.scene, showOutline]);

  return (
    <group>
      <ShowcaseTerrain />
      <primitive object={composedScene} />
    </group>
  );
}
