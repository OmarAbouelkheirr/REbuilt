import * as THREE from 'three';

export const WORLD_SIZE = 560;
export const PLAYABLE_HALF = 188;

function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function seededRand(seed: number): number {
  const s = Math.sin(seed * 78.233 + 19.19) * 43758.5453123;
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

export function fbm(x: number, z: number): number {
  return (
    smoothNoise(x * 0.018, z * 0.018) * 0.5 +
    smoothNoise(x * 0.045 + 17, z * 0.045 - 13) * 0.3 +
    smoothNoise(x * 0.11 - 9, z * 0.11 + 23) * 0.2
  );
}

/** Asymmetric ridge-folded fault-block noise for convincing mountain spines (NO artificial contour rings!) */
function ridgeNoise(x: number, z: number): number {
  const wX = x + (smoothNoise(x * 0.014, z * 0.014) - 0.5) * 32;
  const wZ = z + (smoothNoise(x * 0.014 + 31, z * 0.014 - 19) - 0.5) * 32;
  const n1 = 1 - Math.abs(smoothNoise(wX * 0.019, wZ * 0.019) * 2 - 1);
  const n2 = 1 - Math.abs(smoothNoise(wX * 0.046 + 13, wZ * 0.046 - 7) * 2 - 1);
  const n3 = 1 - Math.abs(smoothNoise(wX * 0.095 - 5, wZ * 0.095 + 11) * 2 - 1);
  return n1 * n1 * 0.58 + n2 * n2 * 0.28 + n3 * n3 * 0.14;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function distToSegment(x: number, z: number, ax: number, az: number, bx: number, bz: number): number {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz || 1;
  const t = THREE.MathUtils.clamp(((x - ax) * vx + (z - az) * vz) / lenSq, 0, 1);
  return Math.hypot(x - (ax + vx * t), z - (az + vz * t));
}

function distToPolyline(x: number, z: number, pts: Array<[number, number]>): number {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = distToSegment(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    if (d < best) best = d;
  }
  return best;
}

// =========================================================================
// PRE-COLLAPSE 2-LANE ASPHALT HIGHWAY (560x560m edge-to-edge corridor!)
// Sweeps cleanly past the western flank of Central Settlement Valley & Old City Terrace
// =========================================================================
export const HIGHWAY_CONTROL_POINTS: Array<[number, number]> = [
  [-278, 172],
  [-222, 134],
  [-168, 96],
  [-112, 58],
  [-74, 24],
  [-56, -8],
  [-72, -56],
  [-118, -96],
  [-192, -130],
  [-278, -158],
];

const HIGHWAY_CURVE = new THREE.CatmullRomCurve3(
  HIGHWAY_CONTROL_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)),
  false,
  'catmullrom',
  0.4,
);
export const HIGHWAY_SAMPLES: Array<[number, number]> = HIGHWAY_CURVE.getSpacedPoints(160).map((p) => [
  p.x,
  p.z,
]);

export const HIGHWAY_WIDTH = 7.4;

export function sampleHighwayDistance(x: number, z: number): number {
  return distToPolyline(x, z, HIGHWAY_SAMPLES);
}

// Natural regional dirt logistics corridors branching directly off the Asphalt Highway!
export const MAIN_SETTLEMENT_ROAD: Array<[number, number]> = [
  [-62, 12], // Main highway turnoff (guarded by iconic REBOOT junction signs!)
  [-30, 18],
  [12, 18],
  [54, 10],
  [96, 12],
  [144, 18],
];

export const NORTH_PLATEAU_PASS: Array<[number, number]> = [
  [36, 14],
  [44, -14],
  [48, -46],
  [36, -78],
  [4, -98],
  [-38, -104],
];

export const SOUTH_GORGE_CROSSING: Array<[number, number]> = [
  [-12, 18],
  [-10, 48],
  [-6, 84],
  [-4, 118],
  [14, 146],
];

export const OLD_CITY_SPUR: Array<[number, number]> = [
  [-74, 22], // Branches west from the Asphalt Highway into the Old City Terrace
  [-96, 12],
  [-122, 2],
];

/** Centerline Z of the Southern Eroded Dry Riverbed Gorge */
export function gorgeCenterZ(x: number): number {
  return 84 + Math.sin(x * 0.022 + 0.4) * 14 + Math.cos(x * 0.012 - 0.3) * 6;
}

/** Distance to the nearest natural dirt access road */
export function sampleTrailDistance(x: number, z: number): number {
  const n =
    (smoothNoise(x * 0.08, z * 0.08) - 0.5) * 2.2 + (smoothNoise(x * 0.2 + 11, z * 0.2 - 7) - 0.5) * 0.9;
  const d1 = distToPolyline(x, z, MAIN_SETTLEMENT_ROAD);
  const d2 = distToPolyline(x, z, NORTH_PLATEAU_PASS);
  const d3 = distToPolyline(x, z, SOUTH_GORGE_CROSSING);
  const d4 = distToPolyline(x, z, OLD_CITY_SPUR);
  return Math.min(d1, d2, d3, d4) + n;
}

export interface RegionWeights {
  centralValley: number;
  northPlateau: number;
  industrialBasin: number;
  oldCityTerrace: number;
  southFrontier: number;
  dryGorge: number;
  buildableFlat: number;
}

export function sampleRegions(x: number, z: number): RegionWeights {
  const warp = (smoothNoise(x * 0.024, z * 0.024) - 0.5) * 16;
  const warp2 = (smoothNoise(x * 0.032 + 19, z * 0.032 - 11) - 0.5) * 12;

  // 1. Central Settlement Valley (~110x95m prime buildable meadow!)
  const centralValley = 1 - smoothstep(48, 72, Math.hypot((x - 10) * 0.88, (z - 8) * 0.96) + warp * 0.35);

  // 2. Northern Highland Plateau (+11.5m strategic elevated expansion tableland)
  const cliffLineZ = -56 + Math.sin(x * 0.026) * 9 + warp * 0.45;
  const inNorthSpan = 1 - smoothstep(82, 118, Math.abs(x + 4));
  const northPlateau = (1 - smoothstep(cliffLineZ - 12, cliffLineZ + 3, z)) * inNorthSpan;

  // 3. Eastern Industrial Basin (~105x90m flat compacted mineral-earth industrial expansion yard!)
  const industrialBasin =
    (1 - smoothstep(42, 64, Math.hypot((x - 114) * 0.88, (z - 12) * 0.86) + warp2 * 0.42)) *
    smoothstep(58, 78, x);

  // 4. Western Old City Terrace (~95x88m weathered cracked-aggregate shelf adjoining the Asphalt Highway!)
  const cityWarp = warp2 * 0.85 + (smoothNoise(x * 0.08 - 5, z * 0.08 + 13) - 0.5) * 11;
  const oldCityTerrace =
    (1 - smoothstep(38, 62, Math.hypot((x + 116) * 0.88, (z - 4) * 0.86) + cityWarp)) *
    smoothstep(-68, -86, x + warp * 0.35);

  // 5. Southern Eroded Dry Gorge
  const gDist = Math.abs(z - gorgeCenterZ(x)) + warp * 0.22;
  const dryGorge = 1 - smoothstep(9.5, 22.0, gDist);

  // 6. Southern Frontier Expansion Shelf (spacious flat plateau beyond the Dry Gorge!)
  const southFrontier =
    (1 - smoothstep(34, 54, Math.hypot((x - 16) * 0.78, (z - 134) * 1.05) + warp2 * 0.35)) *
    smoothstep(102, 116, z);

  // Clean buildable flat tablelands (generous space for full settlement + >2x expansion!)
  const northPad = (1 - smoothstep(38, 54, Math.hypot((x + 8) * 0.85, (z + 102) * 0.98))) * northPlateau;
  const buildableFlat = Math.max(
    centralValley * 0.96,
    industrialBasin * 0.95,
    oldCityTerrace * 0.94,
    northPad * 0.94,
    southFrontier * 0.92,
  );

  return {
    centralValley,
    northPlateau,
    industrialBasin,
    oldCityTerrace,
    southFrontier,
    dryGorge,
    buildableFlat,
  };
}

/** Crisp geological step shaping used ONLY on the fractured limestone cliff escarpments (NOT outer mountains!) */
function terraceElevation(h: number, stepSize = 3.4, sharpness = 0.32): number {
  const scaled = h / stepSize;
  const floorS = Math.floor(scaled);
  const frac = scaled - floorS;
  const stepped = floorS + smoothstep(0.5 - sharpness, 0.5 + sharpness, frac);
  return stepped * stepSize;
}

/**
 * Continuous 560x560m RTS World Heightfield (380x380m Playable Core):
 * - Zero artificial contour rings on outer mountains — natural asymmetric fault-block ridges & gullies!
 * - Spacious, truly flat buildable zones validated for full Phase 2/3/4 settlement + 2x expansion
 * - Crisp stepped +11.5m Northern Highland Plateau escarpment + wide graded NE mountain pass
 * - Flat +1.8m Eastern Industrial Basin backed by +13m terraced Quarry Bluffs
 * - Flat +2.2m Western Old City Terrace adjoining the pre-collapse 2-lane Asphalt Highway
 * - Eroded -5.2m Southern Dry Gorge with graded crossing ford & spacious Southern Frontier Shelf
 */
export function sampleWorldHeight(x: number, z: number): number {
  const macroNoise = fbm(x, z);
  const ridge = ridgeNoise(x, z);
  const detailNoise = (smoothNoise(x * 0.13, z * 0.13) - 0.5) * 0.36;
  const reg = sampleRegions(x, z);

  // Base gentle valley undulation (leveled cleanly in buildable regions)
  let h = (macroNoise - 0.48) * 2.2 + detailNoise * (1 - reg.buildableFlat * 0.85);

  // 1. Northern Highland Plateau (+11.5m with crisp fractured sedimentary escarpment & organic warped flanks!)
  const cliffLineZ = -56 + Math.sin(x * 0.026) * 9 + (smoothNoise(x * 0.024, z * 0.024) - 0.5) * 9;
  const northEdgeT = 1 - smoothstep(cliffLineZ - 7.5, cliffLineZ + 2.0, z);
  const flankWarp = (smoothNoise(x * 0.022 + 9, z * 0.022 - 14) - 0.5) * 26;
  const northWidth = 1 - smoothstep(88, 146, Math.abs(x + 2) + flankWarp);
  const rawNorth = northEdgeT * northWidth * 11.4;
  const terracedNorth =
    rawNorth > 0.5 && rawNorth < 10.6
      ? THREE.MathUtils.lerp(rawNorth, terraceElevation(rawNorth, 3.6, 0.28), 0.68)
      : rawNorth;

  // Wide natural graded mountain pass ramp climbing smoothly onto the Northern Plateau
  const passDist = distToPolyline(x, z, NORTH_PLATEAU_PASS);
  const passMask = 1 - smoothstep(6.5, 16.5, passDist);
  const passGradeT = THREE.MathUtils.clamp((-14 - z) / 64, 0, 1);
  const smoothPassH = passGradeT * passGradeT * (3 - 2 * passGradeT) * 11.1;

  h += THREE.MathUtils.lerp(terracedNorth, smoothPassH, passMask * 0.9);

  // Keep Northern Plateau buildable top super clean & level
  const northPad = (1 - smoothstep(38, 56, Math.hypot((x + 8) * 0.85, (z + 102) * 0.98))) * reg.northPlateau;
  h = THREE.MathUtils.lerp(h, 11.45 + detailNoise * 0.14, northPad * 0.9);

  // 2. Eastern Industrial Basin (~1.85m flat) + terraced Quarry Bluff behind it (x > 146)
  const eastQuarryT = smoothstep(144, 174, x + (macroNoise - 0.5) * 18);
  const eastQuarryH = terraceElevation(eastQuarryT * (12.8 + ridge * 3.0), 3.6, 0.34);
  h = THREE.MathUtils.lerp(h, 1.85 + detailNoise * 0.14, reg.industrialBasin * 0.9) + eastQuarryH;

  // 3. Western Old City Terrace (broad flat 2.2m shelf adjoining the Asphalt Highway)
  h = THREE.MathUtils.lerp(h, 2.2 + detailNoise * 0.14, reg.oldCityTerrace * 0.9);

  // 4. Southern Eroded Dry Gorge (-5.2m canyon with graded ford crossing around x ~ -8)
  const gCenter = gorgeCenterZ(x);
  const gDist = Math.abs(z - gCenter);
  const gorgeWall = 1 - smoothstep(7.0, 18.5, gDist);
  const fordDist = distToPolyline(x, z, SOUTH_GORGE_CROSSING);
  const fordMask = 1 - smoothstep(6.5, 15.5, fordDist);
  const gorgeDepth = -5.2 * gorgeWall * (1 - fordMask * 0.74);
  h += gorgeDepth;

  // Southern Frontier Highlands & spacious flat Expansion Shelf (z > 106)
  const southRiseT = smoothstep(102, 128, z + (macroNoise - 0.5) * 14);
  const southShelfH = southRiseT * (4.6 + ridge * 1.4) * (1 - fordMask * 0.45);
  h += southShelfH;
  h = THREE.MathUtils.lerp(h, 4.9 + detailNoise * 0.14, reg.southFrontier * 0.88);

  // 5. Central Settlement Valley leveling (broad, clean, flat 0.65m prime base ground!)
  h = THREE.MathUtils.lerp(h, 0.65 + (macroNoise - 0.5) * 0.28, reg.centralValley * 0.92);

  // 6. NATURAL ASYMMETRIC FAULT-BLOCK PERIMETER MOUNTAINS (NO uniform contour rings!)
  // Uses warped radial distance + sharp ridge-folded peaks + directional erosion valleys
  const radialX = Math.abs(x) / 206;
  const radialZ = Math.abs(z) / 206;
  const borderMetric = Math.pow(Math.pow(radialX, 4) + Math.pow(radialZ, 4), 0.25); // organic rounded-rect rim
  const rimStart = 0.82 + (macroNoise - 0.5) * 0.16;
  const rimT = smoothstep(rimStart, 1.32, borderMetric);
  // Crisp asymmetric peaks & natural sloped erosion fans instead of repeated horizontal stair rings!
  const erosionGully = 0.65 + 0.35 * smoothNoise(x * 0.042 + z * 0.025, z * 0.042 - x * 0.025);
  const rimMountains = Math.pow(rimT, 1.25) * (12.0 + ridge * 24.0) * erosionGully;
  h += rimMountains;

  // 7. Engineered Pre-Collapse Asphalt Highway Roadbed Grading (flat crown + gentle mountain saddle pass)
  const dHwy = sampleHighwayDistance(x, z);
  if (dHwy < 16.0) {
    const roadbedMask = 1 - smoothstep(HIGHWAY_WIDTH * 0.5 + 0.9, 15.5, dHwy);
    const saddleClimb = smoothstep(-140, -255, x) * 13.5 + smoothstep(108, 185, z) * 9.0;
    const targetHwyY = 1.25 + smoothstep(65, -105, z) * 1.55 + saddleClimb;
    h = THREE.MathUtils.lerp(h, targetHwyY, roadbedMask * 0.95);
  }

  // Subtle natural dirt track bed carving
  const dTrail = sampleTrailDistance(x, z);
  if (dTrail < 3.6 && dHwy > HIGHWAY_WIDTH * 0.5) {
    h -= 0.13 * Math.cos((dTrail / 3.6) * Math.PI * 0.5);
  }

  return h;
}

export function sampleWorldSlope(x: number, z: number): number {
  const eps = 1.4;
  const dx = sampleWorldHeight(x + eps, z) - sampleWorldHeight(x - eps, z);
  const dz = sampleWorldHeight(x, z + eps) - sampleWorldHeight(x, z - eps);
  return Math.hypot(dx, dz) / (eps * 2);
}

export interface WorldPlacement {
  kit: 'rocks' | 'natureRocks' | 'natureTrees' | 'geoLandmarks' | 'roadside' | 'veg';
  part: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
}

/**
 * Generates an intentional 3-level (Macro -> Medium -> Micro) environmental composition
 * across the entire 560x560m (380x380m playable) REBOOT world integrating ALL 6 asset kits:
 * - Macro: Monumental cliff monolith spires, modular cliff ridge walls, stratified outcrops & faceted boulders
 * - Medium: 34 cohesive multi-biome woodland groves (22 botanical species + fallen logs with roots!)
 * - Roadside: Near-modern post-collapse retaining walls, W-beam guardrails, twin-pipe culvert, leaning utility poles, jersey barriers & junction signs
 * - Micro: Restrained ecological accents strictly hugging groves, rocks & canyon banks
 */
let cachedPlacements: WorldPlacement[] | null = null;

/**
 * All terrain props (rocks, trees, landmarks, roadside, vegetation). Deterministic, so it is
 * computed once and shared (about 50 ms, and several systems ask for it at startup).
 * Callers must treat the result as read-only.
 */
export function generateWorldPlacements(): WorldPlacement[] {
  cachedPlacements ??= computeWorldPlacements();
  return cachedPlacements;
}

function computeWorldPlacements(): WorldPlacement[] {
  const out: WorldPlacement[] = [];
  const anchors: Array<{ x: number; z: number; r: number; kind: 'rock' | 'tree' }> = [];

  const pushPlaced = (
    kit: WorldPlacement['kit'],
    part: string,
    x: number,
    z: number,
    rotY: number,
    scale: number,
    yOffset = 0,
    footprintR = 0,
    kind: 'rock' | 'tree' = 'rock',
  ) => {
    const y = sampleWorldHeight(x, z) + yOffset;
    out.push({ kit, part, x, y, z, rotY, scale });
    if (footprintR > 0) anchors.push({ x, z, r: footprintR, kind });
  };

  const isTooClose = (x: number, z: number, minDist: number) => {
    for (const a of anchors) {
      const dx = x - a.x;
      const dz = z - a.z;
      const d = a.r + minDist;
      if (dx * dx + dz * dz < d * d) return true;
    }
    return false;
  };

  // =========================================================================
  // LEVEL 1 — MACRO GEOLOGICAL LANDMARKS (Monolith Spires + Cliff Ridge Walls + Stratified Outcrops + Faceted Boulders)
  // =========================================================================
  const macroLandmarks: Array<[number, number, number, number, WorldPlacement['kit'], string]> = [
    // Northern Highland Plateau Escarpment (dramatic mixed limestone geology!)
    [-46, -58, 0.25, 1.55, 'geoLandmarks', 'cliff_ridge_wall_segment'],
    [-34, -56, 2.74, 3.6, 'rocks', 'rock_large_stratified_outcrop'],
    [-20, -54, 0.82, 3.0, 'natureRocks', 'Rock_Medium_1'],
    [-4, -53, -0.58, 3.7, 'rocks', 'rock_large_stratified_outcrop'],
    [12, -52, 0.45, 1.65, 'geoLandmarks', 'cliff_monolith_spire'],
    [24, -53, 2.38, 3.2, 'rocks', 'rock_large_stratified_outcrop'],
    [62, -58, -0.2, 1.6, 'geoLandmarks', 'cliff_ridge_wall_segment'],
    [76, -60, 0.85, 3.5, 'rocks', 'rock_large_stratified_outcrop'],
    [92, -62, -1.25, 3.1, 'natureRocks', 'Rock_Medium_3'],
    // Northern Mountain Rim Monumental Landmarks
    [-64, -148, 0.65, 2.1, 'geoLandmarks', 'cliff_monolith_spire'],
    [32, -158, -0.85, 2.3, 'geoLandmarks', 'cliff_monolith_spire'],
    [108, -144, 1.2, 2.0, 'geoLandmarks', 'cliff_ridge_wall_segment'],
    // Eastern Industrial Quarry Bluff rocky headlands
    [152, -26, -1.45, 1.75, 'geoLandmarks', 'cliff_ridge_wall_segment'],
    [156, -4, 0.45, 3.4, 'natureRocks', 'Rock_Medium_1'],
    [158, 18, 1.48, 3.8, 'rocks', 'rock_large_stratified_outcrop'],
    [154, 42, -1.15, 1.9, 'geoLandmarks', 'cliff_monolith_spire'],
    [146, 62, -2.28, 3.4, 'rocks', 'rock_large_stratified_outcrop'],
    // Southern Dry Gorge canyon mouth buttresses
    [-66, 74, 0.62, 3.3, 'rocks', 'rock_large_stratified_outcrop'],
    [-46, 72, 1.45, 2.8, 'natureRocks', 'Rock_Medium_3'],
    [-28, 70, -2.42, 3.0, 'rocks', 'rock_large_stratified_outcrop'],
    [14, 76, 0.45, 3.4, 'rocks', 'rock_large_stratified_outcrop'],
    [34, 78, -0.3, 1.5, 'geoLandmarks', 'cliff_ridge_wall_segment'],
    [56, 80, 2.65, 3.5, 'rocks', 'rock_large_stratified_outcrop'],
    [88, 86, -0.35, 3.2, 'rocks', 'rock_large_stratified_outcrop'],
    [-44, 102, 1.9, 3.4, 'rocks', 'rock_large_stratified_outcrop'],
    [68, 104, 0.85, 1.75, 'geoLandmarks', 'cliff_monolith_spire'],
    // Western Old City ridge & mountain shoulder landmarks
    [-92, -38, 1.15, 2.9, 'rocks', 'rock_large_stratified_outcrop'],
    [-96, 46, -1.95, 3.0, 'rocks', 'rock_large_stratified_outcrop'],
    [-158, -22, 1.35, 1.85, 'geoLandmarks', 'cliff_monolith_spire'],
    [-162, 26, -2.05, 3.6, 'rocks', 'rock_large_stratified_outcrop'],
    [-154, 4, 0.72, 3.1, 'natureRocks', 'Rock_Medium_2'],
  ];

  const natureRockParts = ['Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3'];
  let seed = 200;
  for (const [x, z, rotY, sc, kit, part] of macroLandmarks) {
    seed += 19;
    if (sampleHighwayDistance(x, z) < HIGHWAY_WIDTH * 0.5 + 5.5) continue;
    const slope = sampleWorldSlope(x, z);
    const sink = kit === 'geoLandmarks' ? -0.95 - slope * 2.4 : -0.65 - slope * 2.1;
    const footprint = kit === 'geoLandmarks' ? sc * 3.2 : sc * 1.4;
    pushPlaced(kit, part, x, z, rotY, sc, sink, footprint, 'rock');

    // Add natural scree apron + 2 companion boulders around each landmark toe
    for (let k = 0; k < 3; k++) {
      seed += 11;
      const a = seededRand(seed) * Math.PI * 2;
      const r = footprint + 2.2 + seededRand(seed + 1) * 4.8;
      const bx = x + Math.cos(a) * r;
      const bz = z + Math.sin(a) * r;
      if (sampleTrailDistance(bx, bz) < 5.0 || sampleHighwayDistance(bx, bz) < HIGHWAY_WIDTH * 0.5 + 4.5)
        continue;
      const bReg = sampleRegions(bx, bz);
      if (bReg.buildableFlat > 0.78) continue;
      const bSlope = sampleWorldSlope(bx, bz);
      if (k === 0 && seed % 3 === 0) {
        pushPlaced(
          'geoLandmarks',
          'rock_talus_scree_apron',
          bx,
          bz,
          seededRand(seed + 3) * Math.PI * 2,
          0.95 + seededRand(seed + 2) * 0.45,
          -0.3 - bSlope * 0.9,
          2.6,
          'rock',
        );
      } else if (k === 0) {
        const nrPart = natureRockParts[seed % natureRockParts.length];
        pushPlaced(
          'natureRocks',
          nrPart,
          bx,
          bz,
          seededRand(seed + 3) * Math.PI * 2,
          0.95 + seededRand(seed + 2) * 0.7,
          -0.25 - bSlope * 0.8,
          1.9,
          'rock',
        );
      } else {
        const bPart = k === 1 || bSlope > 0.14 ? 'rock_small_cluster' : 'rock_medium_field_boulder';
        pushPlaced(
          'rocks',
          bPart,
          bx,
          bz,
          seededRand(seed + 3) * Math.PI * 2,
          1.05 + seededRand(seed + 2) * 0.75,
          -0.24 - bSlope * 0.85,
          1.6,
          'rock',
        );
      }
    }
  }

  // =========================================================================
  // LEVEL 1B — NEAR-MODERN POST-COLLAPSE ROADSIDE INFRASTRUCTURE (ZERO BUILDINGS!)
  // =========================================================================
  // 1. Iconic REBOOT junction warning sign + route post right at Central Valley highway turnoff!
  pushPlaced('roadside', 'road_junction_signs', -57.5, 16.2, 0.92, 1.05, -0.05, 1.5, 'rock');

  // 2. Precast Concrete Retaining Walls along the NW hillside beside the Asphalt Highway
  for (const idx of [88, 92, 96, 100]) {
    const [hx, hz] = HIGHWAY_SAMPLES[idx];
    const [nx, nz] = HIGHWAY_SAMPLES[idx + 1];
    const ang = Math.atan2(nx - hx, nz - hz);
    const rx = -(nz - hz) / (Math.hypot(nx - hx, nz - hz) || 1);
    const rz = (nx - hx) / (Math.hypot(nx - hx, nz - hz) || 1);
    // Place on the northern/eastern uphill side of the highway curve
    const wx = hx + rx * (HIGHWAY_WIDTH * 0.5 + 1.8);
    const wz = hz + rz * (HIGHWAY_WIDTH * 0.5 + 1.8);
    pushPlaced('roadside', 'road_retaining_wall', wx, wz, ang + Math.PI * 0.5, 1.0, -0.22, 2.2, 'rock');
  }

  // 3. Corrugated Steel W-Beam Highway Guardrails lining outer highway bends
  for (const idx of [46, 50, 54, 72, 76, 80, 106, 110]) {
    const [hx, hz] = HIGHWAY_SAMPLES[idx];
    const [nx, nz] = HIGHWAY_SAMPLES[idx + 1];
    const ang = Math.atan2(nx - hx, nz - hz);
    const rx = -(nz - hz) / (Math.hypot(nx - hx, nz - hz) || 1);
    const rz = (nx - hx) / (Math.hypot(nx - hx, nz - hz) || 1);
    const side = idx < 60 ? -1 : 1;
    const gx = hx + rx * side * (HIGHWAY_WIDTH * 0.5 + 0.72);
    const gz = hz + rz * side * (HIGHWAY_WIDTH * 0.5 + 0.72);
    pushPlaced('roadside', 'road_guardrail_section', gx, gz, ang + Math.PI * 0.5, 1.0, -0.05, 1.2, 'rock');
  }

  // 4. Twin-Pipe Precast Concrete Drainage Culvert where Dry Gorge meets the Highway embankment!
  {
    const idx = 36;
    const [hx, hz] = HIGHWAY_SAMPLES[idx];
    const [nx, nz] = HIGHWAY_SAMPLES[idx + 1];
    const ang = Math.atan2(nx - hx, nz - hz);
    const rx = -(nz - hz) / (Math.hypot(nx - hx, nz - hz) || 1);
    const rz = (nx - hx) / (Math.hypot(nx - hx, nz - hz) || 1);
    const cx = hx + rx * (HIGHWAY_WIDTH * 0.5 + 2.4);
    const cz = hz + rz * (HIGHWAY_WIDTH * 0.5 + 2.4);
    pushPlaced('roadside', 'road_concrete_culvert', cx, cz, ang + Math.PI * 0.5, 1.05, -0.35, 2.4, 'rock');
  }

  // 5. Chipped & Offset Concrete Jersey Barriers along the Old City highway shoulder
  for (const idx of [62, 66]) {
    const [hx, hz] = HIGHWAY_SAMPLES[idx];
    const [nx, nz] = HIGHWAY_SAMPLES[idx + 1];
    const ang = Math.atan2(nx - hx, nz - hz);
    const rx = -(nz - hz) / (Math.hypot(nx - hx, nz - hz) || 1);
    const rz = (nx - hx) / (Math.hypot(nx - hx, nz - hz) || 1);
    const bx = hx - rx * (HIGHWAY_WIDTH * 0.5 + 0.95);
    const bz = hz - rz * (HIGHWAY_WIDTH * 0.5 + 0.95);
    pushPlaced('roadside', 'road_jersey_barrier_pair', bx, bz, ang + Math.PI * 0.5, 1.0, -0.05, 1.4, 'rock');
  }

  // 6. Weathered Leaning Roadside Utility Poles running cleanly along the old Asphalt Highway corridor!
  for (let idx = 24; idx <= 126; idx += 14) {
    const [hx, hz] = HIGHWAY_SAMPLES[idx];
    const [nx, nz] = HIGHWAY_SAMPLES[idx + 1];
    const ang = Math.atan2(nx - hx, nz - hz);
    const rx = -(nz - hz) / (Math.hypot(nx - hx, nz - hz) || 1);
    const rz = (nx - hx) / (Math.hypot(nx - hx, nz - hz) || 1);
    const px = hx - rx * (HIGHWAY_WIDTH * 0.5 + 2.4);
    const pz = hz - rz * (HIGHWAY_WIDTH * 0.5 + 2.4);
    if (sampleTrailDistance(px, pz) < 4.5) continue;
    pushPlaced('roadside', 'road_utility_pole_leaning', px, pz, ang, 1.0, -0.15, 1.2, 'rock');
  }

  // =========================================================================
  // LEVEL 2 — MEDIUM COHESIVE WOODLAND BIOMES (22 Botanical Species + Fallen Logs!)
  // Carefully positioned to frame regions & hills while keeping ALL 5 buildable flats clean & spacious!
  // =========================================================================
  const forests: Array<{
    cx: number;
    cz: number;
    rx: number;
    rz: number;
    count: number;
    biome: 'highland' | 'valley' | 'arid';
  }> = [
    // Central Valley Outer Framing Groves (leaves ~110x95m clean center for Phase 2 base!)
    { cx: -42, cz: -32, rx: 14, rz: 12, count: 22, biome: 'valley' },
    { cx: 68, cz: -28, rx: 16, rz: 16, count: 32, biome: 'valley' },
    { cx: -38, cz: 54, rx: 16, rz: 12, count: 24, biome: 'valley' },
    { cx: 64, cz: 46, rx: 16, rz: 14, count: 28, biome: 'valley' },
    // Northern Highland Plateau Rim & Deep Conifer Mountain Forest
    { cx: -68, cz: -96, rx: 22, rz: 18, count: 36, biome: 'highland' },
    { cx: 12, cz: -148, rx: 34, rz: 18, count: 44, biome: 'highland' },
    { cx: 74, cz: -96, rx: 24, rz: 20, count: 38, biome: 'highland' },
    { cx: -116, cz: -84, rx: 22, rz: 18, count: 30, biome: 'highland' },
    { cx: -44, cz: -158, rx: 32, rz: 18, count: 38, biome: 'highland' },
    { cx: 78, cz: -154, rx: 32, rz: 18, count: 38, biome: 'highland' },
    { cx: 136, cz: -124, rx: 26, rz: 24, count: 36, biome: 'highland' },
    // Eastern Industrial Rim & Quarry Overlook Groves
    { cx: 132, cz: -62, rx: 22, rz: 18, count: 32, biome: 'highland' },
    { cx: 132, cz: 78, rx: 24, rz: 18, count: 32, biome: 'valley' },
    { cx: 170, cz: -18, rx: 18, rz: 34, count: 38, biome: 'highland' },
    { cx: 168, cz: 42, rx: 18, rz: 28, count: 34, biome: 'valley' },
    { cx: 170, cz: -76, rx: 18, rz: 24, count: 30, biome: 'highland' },
    // Southern Dry Gorge Banks & Southern Frontier Framing Woodlands
    { cx: -74, cz: 108, rx: 24, rz: 18, count: 30, biome: 'arid' },
    { cx: -46, cz: 146, rx: 24, rz: 18, count: 32, biome: 'highland' },
    { cx: -8, cz: 70, rx: 20, rz: 7, count: 16, biome: 'arid' },
    { cx: 78, cz: 112, rx: 24, rz: 18, count: 32, biome: 'arid' },
    { cx: -122, cz: 116, rx: 26, rz: 20, count: 32, biome: 'arid' },
    { cx: 12, cz: 174, rx: 36, rz: 16, count: 38, biome: 'highland' },
    { cx: 118, cz: 138, rx: 28, rz: 22, count: 34, biome: 'valley' },
    // Western Frontier Rim Groves (framing Old City Terrace & Highway corridor!)
    { cx: -164, cz: -52, rx: 22, rz: 24, count: 34, biome: 'arid' },
    { cx: -162, cz: 58, rx: 22, rz: 22, count: 32, biome: 'arid' },
    { cx: -174, cz: 4, rx: 16, rz: 32, count: 32, biome: 'valley' },
    { cx: -168, cz: -102, rx: 20, rz: 22, count: 28, biome: 'highland' },
  ];

  const oliveTrees = ['CommonTree_1', 'CommonTree_2', 'CommonTree_3', 'CommonTree_5'];
  const pineTrees = ['Pine_1', 'Pine_2', 'Pine_3', 'Pine_4', 'Pine_5'];
  const twistedTrees = ['TwistedTree_1', 'TwistedTree_2', 'TwistedTree_3', 'TwistedTree_4'];
  const deadTrees = ['DeadTree_1', 'DeadTree_2', 'DeadTree_3'];

  for (let fIdx = 0; fIdx < forests.length; fIdx++) {
    const f = forests[fIdx];
    // Add 1 sculpted fallen tree trunk with exposed roots inside every 3rd woodland grove!
    if (fIdx % 3 === 0) {
      const lx = f.cx + (seededRand(seed + 91) - 0.5) * f.rx * 0.7;
      const lz = f.cz + (seededRand(seed + 92) - 0.5) * f.rz * 0.7;
      if (
        sampleTrailDistance(lx, lz) > 5.5 &&
        sampleHighwayDistance(lx, lz) > HIGHWAY_WIDTH * 0.5 + 6.0 &&
        sampleRegions(lx, lz).buildableFlat < 0.62 &&
        sampleWorldSlope(lx, lz) < 0.3
      ) {
        pushPlaced(
          'geoLandmarks',
          'woodland_fallen_log_roots',
          lx,
          lz,
          seededRand(seed + 93) * Math.PI * 2,
          1.05,
          -0.14,
          2.6,
          'rock',
        );
      }
    }

    for (let i = 0; i < f.count; i++) {
      seed += 17;
      const rNorm = Math.pow(seededRand(seed), 0.78);
      const ang = seededRand(seed + 1) * Math.PI * 2;
      const x = f.cx + Math.cos(ang) * f.rx * rNorm;
      const z = f.cz + Math.sin(ang) * f.rz * rNorm;
      if (Math.abs(x) > PLAYABLE_HALF || Math.abs(z) > PLAYABLE_HALF) continue;
      if (sampleTrailDistance(x, z) < 5.2) continue;
      if (sampleHighwayDistance(x, z) < HIGHWAY_WIDTH * 0.5 + 5.2) continue;
      const reg = sampleRegions(x, z);
      if (reg.buildableFlat > 0.62) continue;
      const slope = sampleWorldSlope(x, z);
      if (slope > 0.44) continue;
      if (isTooClose(x, z, 2.6)) continue;

      const r = seededRand(seed + 2);
      let part: string;
      if (f.biome === 'highland') {
        if (r < 0.52) part = pineTrees[seed % pineTrees.length];
        else if (r < 0.74) part = oliveTrees[seed % oliveTrees.length];
        else if (r < 0.8) part = 'CommonTree_4';
        else if (r < 0.92) part = 'Bush_Common';
        else part = 'Fern_1';
      } else if (f.biome === 'arid') {
        if (r < 0.46) part = twistedTrees[seed % twistedTrees.length];
        else if (r < 0.62) part = oliveTrees[seed % oliveTrees.length];
        else if (r < 0.74) part = deadTrees[seed % deadTrees.length];
        else if (r < 0.9) part = 'Bush_Common';
        else part = 'Plant_7_Big';
      } else {
        if (r < 0.48) part = oliveTrees[seed % oliveTrees.length];
        else if (r < 0.62) part = 'CommonTree_4';
        else if (r < 0.74) part = twistedTrees[seed % twistedTrees.length];
        else if (r < 0.8) part = pineTrees[seed % pineTrees.length];
        else if (r < 0.93) part = 'Bush_Common';
        else part = 'Plant_7_Big';
      }

      const isUnderstory = part === 'Bush_Common' || part === 'Fern_1' || part.startsWith('Plant_');
      const sc = isUnderstory
        ? 1.15 + seededRand(seed + 3) * 0.65
        : part.startsWith('Pine_')
          ? 1.05 + seededRand(seed + 3) * 0.45
          : 1.18 + seededRand(seed + 3) * 0.5;
      const sink = -0.18 - slope * 0.45;
      pushPlaced(
        'natureTrees',
        part,
        x,
        z,
        seededRand(seed + 4) * Math.PI * 2,
        sc,
        sink,
        isUnderstory ? 1.5 : 2.5,
        'tree',
      );
    }
  }

  // =========================================================================
  // LEVEL 3 — MICRO ECOLOGICAL ACCENTS (Restrained — strictly hugging groves, rocks & gorge banks!)
  // =========================================================================
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    if (i % 3 !== 0) continue; // restrained finishing polish — zero decorative clutter!
    for (let k = 0; k < 2; k++) {
      seed += 13;
      const ang = seededRand(seed) * Math.PI * 2;
      const dist = a.r + 0.6 + seededRand(seed + 1) * 1.9;
      const vx = a.x + Math.cos(ang) * dist;
      const vz = a.z + Math.sin(ang) * dist;
      if (Math.abs(vx) > PLAYABLE_HALF - 4 || Math.abs(vz) > PLAYABLE_HALF - 4) continue;
      if (sampleTrailDistance(vx, vz) < 4.2 || sampleHighwayDistance(vx, vz) < HIGHWAY_WIDTH * 0.5 + 3.4)
        continue;
      const reg = sampleRegions(vx, vz);
      if (reg.buildableFlat > 0.72) continue;
      const slope = sampleWorldSlope(vx, vz);
      if (slope > 0.34) continue;

      const r = seededRand(seed + 2);
      if (a.kind === 'tree' && r < 0.42) {
        const gPart = r < 0.22 ? 'Fern_1' : 'Grass_Wispy_Tall';
        pushPlaced(
          'natureTrees',
          gPart,
          vx,
          vz,
          seededRand(seed + 3) * Math.PI * 2,
          0.85 + seededRand(seed + 4) * 0.45,
          -0.06,
        );
      } else {
        const part =
          a.kind === 'rock'
            ? r < 0.55
              ? 'veg_grass_tuft'
              : 'veg_wild_wheat'
            : r < 0.45
              ? 'veg_grass_tuft'
              : r < 0.75
                ? 'veg_broadleaf_weed'
                : 'veg_fallen_branch';
        pushPlaced(
          'veg',
          part,
          vx,
          vz,
          seededRand(seed + 3) * Math.PI * 2,
          0.9 + seededRand(seed + 4) * 0.45,
          -0.05,
        );
      }
    }
  }

  // Dry gorge riverbed reeds & wild wheat strictly hugging the canyon banks
  for (let gx = -126; gx <= 126; gx += 7.5) {
    seed += 23;
    const gz = gorgeCenterZ(gx) + (seededRand(seed) - 0.5) * 11.0;
    if (sampleTrailDistance(gx, gz) < 4.8 || sampleHighwayDistance(gx, gz) < HIGHWAY_WIDTH * 0.5 + 3.5)
      continue;
    const part = seededRand(seed + 1) < 0.55 ? 'veg_reeds_dry' : 'veg_wild_wheat';
    pushPlaced(
      'veg',
      part,
      gx,
      gz,
      seededRand(seed + 2) * Math.PI * 2,
      1.05 + seededRand(seed + 3) * 0.45,
      -0.08,
    );
  }

  return out;
}
