import * as THREE from 'three';
import { getPaletteHex } from '../../../style/tokens';

/**
 * Upgraded stylized 3D Hydro Farm greenhouse built strictly with REBOOT's locked palette.
 * Features a stepped concrete plinth, bright knee-wall greenhouse with visible tiered crop beds,
 * glowing overhead grow-light strips, pressurized water silo with flanged cyan manifold pipes,
 * climate-control unit, roof vents, and a front harvest crate apron.
 */
export function buildHydroFarmScene(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'HydroFarm_Root';

  const concreteMid = new THREE.MeshStandardMaterial({
    color: getPaletteHex('concrete-mid'),
    roughness: 0.88,
  });
  const concreteLight = new THREE.MeshStandardMaterial({
    color: getPaletteHex('concrete-light'),
    roughness: 0.82,
  });
  const steelDark = new THREE.MeshStandardMaterial({
    color: getPaletteHex('steel-dark'),
    roughness: 0.62,
    metalness: 0.3,
  });
  const steelSlate = new THREE.MeshStandardMaterial({
    color: getPaletteHex('steel-slate'),
    roughness: 0.68,
    metalness: 0.25,
  });
  const amber = new THREE.MeshStandardMaterial({
    color: getPaletteHex('safety-amber'),
    roughness: 0.55,
  });
  const teal = new THREE.MeshStandardMaterial({
    color: getPaletteHex('accent-teal'),
    roughness: 0.62,
  });
  const wood = new THREE.MeshStandardMaterial({
    color: getPaletteHex('wood-crate'),
    roughness: 0.85,
  });
  const soil = new THREE.MeshStandardMaterial({
    color: getPaletteHex('ground-dirt'),
    roughness: 0.95,
  });
  const cropBright = new THREE.MeshStandardMaterial({
    color: getPaletteHex('selection-green'),
    roughness: 0.72,
  });
  const cropLeaf = new THREE.MeshStandardMaterial({
    color: getPaletteHex('ground-grass'),
    roughness: 0.78,
  });
  const fruitAccent = new THREE.MeshStandardMaterial({
    color: getPaletteHex('accent-rust'),
    roughness: 0.55,
  });
  const pipeCyan = new THREE.MeshStandardMaterial({
    color: getPaletteHex('tech-cyan'),
    roughness: 0.4,
    metalness: 0.15,
  });
  const growLight = new THREE.MeshStandardMaterial({
    color: getPaletteHex('tech-cyan'),
    emissive: getPaletteHex('tech-cyan'),
    emissiveIntensity: 1.4,
    roughness: 0.25,
  });
  const glass = new THREE.MeshStandardMaterial({
    color: getPaletteHex('glass-tint'),
    roughness: 0.18,
    metalness: 0.08,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    rot?: [number, number, number],
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    root.add(m);
    return m;
  };

  const addCyl = (
    rt: number,
    rb: number,
    h: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    segs = 14,
    rot?: [number, number, number],
  ) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
    m.position.set(x, y, z);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    root.add(m);
    return m;
  };

  // ── 1. Stepped Concrete Foundation Plinth & Corner Bumpers ──
  addBox(7.8, 0.28, 5.8, 0, 0.14, 0, concreteMid);
  addBox(7.4, 0.14, 5.4, 0, 0.34, 0, concreteLight);
  // Front entry step ramp (+Z)
  addBox(2.0, 0.18, 0.55, -0.9, 0.12, 2.95, concreteLight);
  // Safety-amber corner curb bumpers
  for (const cx of [-3.65, 3.65]) {
    for (const cz of [-2.65, 2.65]) {
      addBox(0.36, 0.22, 0.36, cx, 0.38, cz, amber);
    }
  }

  // ── 2. Greenhouse Lower Knee-Walls (Bright Painted Concrete + Amber Stripe) ──
  const gx = -0.85; // greenhouse center X
  const gw = 5.2;
  const gd = 4.6;
  // Back, left, right, and front knee walls (with entry gap on front)
  addBox(gw, 0.82, 0.24, gx, 0.82, -gd / 2, concreteLight);
  addBox(0.24, 0.82, gd, gx - gw / 2, 0.82, 0, concreteLight);
  addBox(0.24, 0.82, gd, gx + gw / 2, 0.82, 0, concreteLight);
  addBox(1.8, 0.82, 0.24, gx - 1.7, 0.82, gd / 2, concreteLight);
  addBox(1.8, 0.82, 0.24, gx + 1.7, 0.82, gd / 2, concreteLight);
  // Signature REBOOT amber accent band around knee-walls
  addBox(gw + 0.08, 0.14, 0.28, gx, 1.18, -gd / 2, amber);
  addBox(0.28, 0.14, gd + 0.08, gx - gw / 2, 1.18, 0, amber);
  addBox(1.84, 0.14, 0.28, gx - 1.7, 1.18, gd / 2, amber);
  addBox(1.84, 0.14, 0.28, gx + 1.7, 1.18, gd / 2, amber);

  // Entry doorway frame + amber awning canopy
  addBox(0.18, 2.15, 0.28, gx - 0.82, 1.48, gd / 2, steelDark);
  addBox(0.18, 2.15, 0.28, gx + 0.82, 1.48, gd / 2, steelDark);
  addBox(1.86, 0.22, 0.34, gx, 2.48, gd / 2 + 0.04, steelDark);
  addBox(1.92, 0.12, 0.72, gx, 2.6, gd / 2 + 0.34, amber, [0.22, 0, 0]);

  // ── 3. Lush Tiered Hydroponic Crop Beds (Bright & Unmistakable!) ──
  const bedZ = [-1.42, 0, 1.42];
  for (let row = 0; row < bedZ.length; row++) {
    const bz = bedZ[row];
    const bedW = row === 2 ? 3.2 : 4.25;
    const bx = row === 2 ? gx - 0.45 : gx;
    // Raised steel-framed planter tray + rich soil
    addBox(bedW, 0.48, 0.96, bx, 0.65, bz, steelSlate);
    addBox(bedW - 0.18, 0.18, 0.78, bx, 0.92, bz, soil);
    // Drip irrigation rail along planter edge
    addBox(bedW - 0.12, 0.08, 0.08, bx, 0.98, bz - 0.4, pipeCyan);

    // Vibrant stylized leafy crop mounds + ripe fruit accents
    const count = row === 2 ? 4 : 5;
    for (let i = 0; i < count; i++) {
      const px = bx - (bedW - 0.9) / 2 + (i / Math.max(1, count - 1)) * (bedW - 0.9);
      const bush = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.36, 0),
        (i + row) % 2 === 0 ? cropBright : cropLeaf,
      );
      bush.position.set(px, 1.24, bz);
      bush.scale.set(1.22, 0.92, 1.05);
      bush.rotation.y = (i * 0.7 + row) % Math.PI;
      root.add(bush);

      // Small top sprout tuft for extra volume
      const top = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), cropBright);
      top.position.set(px + 0.06, 1.54, bz - 0.05);
      root.add(top);

      // Ripe red/amber produce dots on alternating plants
      if ((i + row) % 2 === 0) {
        const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), fruitAccent);
        fruit.position.set(px - 0.14, 1.32, bz + 0.18);
        root.add(fruit);
      }
    }
  }

  // ── 4. Heavy Industrial Greenhouse Rib Frame & Pitched Roof ──
  const ribXs = [gx - gw / 2, gx - 0.88, gx + 0.88, gx + gw / 2];
  for (const rx of ribXs) {
    // Vertical steel columns
    addBox(0.22, 2.35, 0.22, rx, 1.58, -gd / 2, steelDark);
    addBox(0.22, 2.35, 0.22, rx, 1.58, gd / 2, steelDark);
    // Pitched rafters meeting at ridge (y = 3.68)
    addBox(0.2, 0.2, 2.55, rx, 3.16, -1.16, steelDark, [0.42, 0, 0]);
    addBox(0.2, 0.2, 2.55, rx, 3.16, 1.16, steelDark, [-0.42, 0, 0]);
  }
  // Eave beams & heavy steel ridge beam
  addBox(gw + 0.25, 0.2, 0.22, gx, 2.68, -gd / 2, steelDark);
  addBox(gw + 0.25, 0.2, 0.22, gx, 2.68, gd / 2, steelDark);
  addBox(gw + 0.3, 0.26, 0.28, gx, 3.68, 0, steelDark);

  // Glowing overhead hydroponic LED grow-light bars inside roof
  addBox(4.3, 0.1, 0.16, gx, 2.86, -0.95, growLight);
  addBox(4.3, 0.1, 0.16, gx, 2.86, 0.95, growLight);

  // Twin industrial roof ventilator cowls along ridge
  for (const vx of [gx - 1.35, gx + 1.35]) {
    addCyl(0.28, 0.34, 0.42, vx, 3.94, 0, steelSlate, 10);
    addCyl(0.4, 0.4, 0.1, vx, 4.18, 0, amber, 10);
  }

  // Crystal-clear translucent glass panels (walls + pitched roof)
  addBox(gw - 0.15, 1.48, 0.06, gx, 1.96, -gd / 2, glass);
  addBox(0.06, 1.48, gd - 0.15, gx - gw / 2, 1.96, 0, glass);
  addBox(1.65, 1.48, 0.06, gx - 1.72, 1.96, gd / 2, glass);
  addBox(1.65, 1.48, 0.06, gx + 1.72, 1.96, gd / 2, glass);
  addBox(gw - 0.08, 0.07, 2.52, gx, 3.22, -1.16, glass, [0.42, 0, 0]);
  addBox(gw - 0.08, 0.07, 2.52, gx, 3.22, 1.16, glass, [-0.42, 0, 0]);

  // ── 5. Pressurized Irrigation Water Silo & Climate Control Bay (Right Side) ──
  const tx = 2.75;
  const tz = -1.1;
  // Concrete tank pedestal + steel support legs
  addCyl(0.96, 1.04, 0.32, tx, 0.56, tz, concreteMid, 16);
  // Main cylindrical water tank (light concrete + teal & amber industrial bands)
  addCyl(0.84, 0.84, 2.55, tx, 1.98, tz, concreteLight, 16);
  addCyl(0.87, 0.87, 0.36, tx, 2.55, tz, teal, 16);
  addCyl(0.88, 0.88, 0.18, tx, 1.42, tz, amber, 16);
  // Domed cap + top valve
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.84, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), steelSlate);
  dome.position.set(tx, 3.24, tz);
  root.add(dome);
  addCyl(0.16, 0.16, 0.28, tx, 4.08, tz, amber, 10);
  // Glowing cyan water-level sight glass on front of silo
  addBox(0.16, 1.45, 0.14, tx, 2.05, tz + 0.82, growLight);

  // Flanged cyan irrigation manifold pipes connecting Silo → Greenhouse
  addCyl(0.14, 0.14, 1.35, tx - 0.72, 1.25, tz, pipeCyan, 10, [0, 0, Math.PI / 2]);
  addCyl(0.2, 0.2, 0.1, tx - 0.85, 1.25, tz, steelDark, 10, [0, 0, Math.PI / 2]);
  addCyl(0.12, 0.12, 2.8, 1.85, 1.25, 0.1, pipeCyan, 10, [Math.PI / 2, 0, 0]);

  // Side HVAC climate-control cabinet (front-right)
  addBox(1.35, 1.35, 1.25, 2.7, 1.08, 1.05, steelSlate);
  addBox(1.42, 0.14, 1.32, 2.7, 1.78, 1.05, concreteLight);
  addBox(0.95, 0.65, 0.1, 2.7, 1.18, 1.68, steelDark); // louver grille
  addBox(0.32, 0.14, 0.12, 2.7, 1.56, 1.68, amber); // status badge

  // Harvest wooden crate stack on front-right loading apron
  addBox(0.76, 0.52, 0.64, 2.45, 0.66, 2.25, wood);
  addBox(0.62, 0.42, 0.56, 3.15, 0.61, 2.18, wood);
  addBox(0.56, 0.18, 0.48, 2.45, 0.96, 2.25, cropBright); // fresh greens in crate!

  return root;
}
