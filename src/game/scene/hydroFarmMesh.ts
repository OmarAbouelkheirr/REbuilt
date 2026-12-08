import * as THREE from 'three';
import { getPaletteHex } from '../../style/tokens';

/** Dedicated stylized 3D procedural Hydro Farm greenhouse using REBOOT's locked palette. */
export function buildHydroFarmScene(): THREE.Group {
  const root = new THREE.Group();
  const concrete = new THREE.MeshStandardMaterial({ color: getPaletteHex('concrete-mid'), roughness: 0.9 });
  const trim = new THREE.MeshStandardMaterial({ color: getPaletteHex('concrete-light'), roughness: 0.85 });
  const steel = new THREE.MeshStandardMaterial({ color: getPaletteHex('steel-dark'), roughness: 0.72, metalness: 0.25 });
  const tankMat = new THREE.MeshStandardMaterial({ color: getPaletteHex('steel-slate'), roughness: 0.75, metalness: 0.2 });
  const wood = new THREE.MeshStandardMaterial({ color: getPaletteHex('wood-crate'), roughness: 0.88 });
  const crop = new THREE.MeshStandardMaterial({ color: getPaletteHex('ground-grass'), roughness: 0.82 });
  const leaf = new THREE.MeshStandardMaterial({ color: getPaletteHex('accent-teal'), roughness: 0.8 });
  const pipeMat = new THREE.MeshStandardMaterial({ color: getPaletteHex('tech-cyan'), roughness: 0.55 });
  const accent = new THREE.MeshStandardMaterial({ color: getPaletteHex('safety-amber'), roughness: 0.7 });
  const glass = new THREE.MeshStandardMaterial({
    color: getPaletteHex('glass-tint'),
    roughness: 0.22,
    metalness: 0.1,
    transparent: true,
    opacity: 0.38,
  });

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    rotZ = 0,
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (rotZ) m.rotation.z = rotZ;
    root.add(m);
  };

  // Concrete pad & greenhouse curb
  addBox(7.4, 0.24, 5.4, 0, 0.12, 0, concrete);
  addBox(5.6, 0.45, 4.6, -0.5, 0.44, 0, trim);

  // 3 raised wooden hydroponic planter beds + lush stylized crop rows
  for (const bz of [-1.35, 0, 1.35]) {
    addBox(4.7, 0.55, 0.95, -0.5, 0.52, bz, wood);
    addBox(4.4, 0.28, 0.72, -0.5, 0.86, bz, crop);
    for (let cx = -2.2; cx <= 1.2; cx += 0.85) {
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), cx % 1.7 === 0 ? leaf : crop);
      bush.position.set(cx, 1.12, bz);
      bush.scale.set(1.15, 0.85, 1.0);
      root.add(bush);
    }
  }

  // Industrial steel greenhouse frame ribs
  for (const fx of [-3.1, -1.35, 0.4, 2.1]) {
    addBox(0.18, 2.2, 0.18, fx, 1.35, -2.15, steel);
    addBox(0.18, 2.2, 0.18, fx, 1.35, 2.15, steel);
    addBox(0.16, 0.16, 4.4, fx, 2.55, 0, steel);
    addBox(0.16, 0.16, 2.4, fx, 2.95, -1.05, steel, 0);
  }
  // Roof ridge beam + amber sign fascia
  addBox(5.4, 0.2, 0.22, -0.5, 3.05, 0, steel);
  addBox(1.8, 0.35, 0.14, -0.5, 2.75, 2.25, accent);

  // Translucent glass greenhouse walls & pitched roof
  addBox(5.3, 1.9, 0.08, -0.5, 1.5, -2.15, glass);
  addBox(5.3, 1.9, 0.08, -0.5, 1.5, 2.15, glass);
  const roofL = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.08, 2.45), glass);
  roofL.position.set(-0.5, 2.8, -1.1);
  roofL.rotation.x = 0.24;
  root.add(roofL);
  const roofR = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.08, 2.45), glass);
  roofR.position.set(-0.5, 2.8, 1.1);
  roofR.rotation.x = -0.24;
  root.add(roofR);

  // Side irrigation water tank + cyan water feed pipe (visualizing the Water -> Farm dependency!)
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 2.1, 14), tankMat);
  tank.position.set(2.9, 1.3, -1.1);
  root.add(tank);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.22, 14), accent);
  band.position.set(2.9, 1.7, -1.1);
  root.add(band);
  // Irrigation pipe into the greenhouse
  addBox(1.1, 0.16, 0.16, 2.35, 0.95, -1.1, pipeMat);
  addBox(0.16, 0.16, 3.2, 1.9, 0.95, 0, pipeMat);

  return root;
}
