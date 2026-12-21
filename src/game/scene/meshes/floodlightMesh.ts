import * as THREE from 'three';
import { getPaletteHex, STYLE_TOKENS } from '../../../style/tokens';

/**
 * Procedural industrial Floodlight Tower for REBOOT.
 * Compact concrete plinth, tapered steel mast with safety-amber collar,
 * solar/junction box, and a quad-head LED floodlight array that glows at night.
 */
export function buildFloodlightScene(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'floodlight_tower_root';

  const concreteMat = new THREE.MeshStandardMaterial({
    color: getPaletteHex('concrete-light'),
    roughness: 0.88,
    metalness: 0.05,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: getPaletteHex('steel-dark'),
    roughness: 0.55,
    metalness: 0.45,
  });
  const slateMat = new THREE.MeshStandardMaterial({
    color: getPaletteHex('steel-slate'),
    roughness: 0.5,
    metalness: 0.4,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: getPaletteHex('safety-amber'),
    roughness: 0.45,
    metalness: 0.15,
  });
  const lampLensMat = new THREE.MeshStandardMaterial({
    name: 'floodlight_lens',
    color: STYLE_TOKENS.lighting.key.color,
    emissive: getPaletteHex('safety-amber'),
    emissiveIntensity: 1.6,
    roughness: 0.2,
    metalness: 0.05,
  });

  // 1. Stepped octagonal-style concrete pad
  const basePad = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.28, 2.1), concreteMat);
  basePad.position.y = 0.14;
  root.add(basePad);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.36, 1.15), slateMat);
  plinth.position.y = 0.46;
  root.add(plinth);

  // Corner anchor bolts
  for (const sx of [-0.72, 0.72]) {
    for (const sz of [-0.72, 0.72]) {
      const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.16), darkSteelMat);
      bolt.position.set(sx, 0.32, sz);
      root.add(bolt);
    }
  }

  // 2. Electrical junction cabinet on lower mast
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.78, 0.42), slateMat);
  box.position.set(0.38, 1.15, 0);
  root.add(box);
  const boxStripe = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.12, 0.44), amberMat);
  boxStripe.position.set(0.38, 1.38, 0);
  root.add(boxStripe);

  // 3. Tapered main steel mast
  const lowerMast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 2.6, 8), darkSteelMat);
  lowerMast.position.y = 1.9;
  root.add(lowerMast);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.32, 8), amberMat);
  collar.position.y = 3.2;
  root.add(collar);

  const upperMast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 2.7, 8), darkSteelMat);
  upperMast.position.y = 4.55;
  root.add(upperMast);

  // Crossbar T-frame at top
  const crossbar = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 0.22), darkSteelMat);
  crossbar.position.y = 5.85;
  root.add(crossbar);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.42), amberMat);
  cap.position.y = 6.02;
  root.add(cap);

  // 4. Quad tilted industrial floodlight housings + glowing LED lenses
  const lampOffsets = [-0.72, -0.26, 0.26, 0.72];
  for (const lx of lampOffsets) {
    const head = new THREE.Group();
    head.position.set(lx, 5.78, 0.12);
    head.rotation.x = 0.48;

    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.22), slateMat);
    head.add(housing);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.18), darkSteelMat);
    visor.position.set(0, 0.14, 0.12);
    head.add(visor);

    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.04), lampLensMat);
    lens.position.set(0, -0.01, 0.11);
    head.add(lens);

    root.add(head);
  }

  // Back-side dual lamps so it illuminates 360° around the tower
  for (const lx of [-0.46, 0.46]) {
    const head = new THREE.Group();
    head.position.set(lx, 5.78, -0.12);
    head.rotation.x = -0.48;

    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.22), slateMat);
    head.add(housing);

    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.04), lampLensMat);
    lens.position.set(0, -0.01, -0.11);
    head.add(lens);

    root.add(head);
  }

  return root;
}
