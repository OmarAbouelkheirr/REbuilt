import * as THREE from 'three';
import { getPaletteHex } from '../../../style/tokens';

/**
 * Procedural REBOOT stylized 3D Vehicle Garage (10x8m footprint).
 * Features twin open service bays with rolled-up shutters, a 2-post hydraulic lift,
 * tool chest, spare tires, amber safety fascia, fuel drums, and rooftop exhaust vents.
 */
export function buildGarageScene(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'reboot_garage';

  const concreteLight = new THREE.MeshStandardMaterial({ color: getPaletteHex('concrete-light'), roughness: 0.9 });
  const concreteMid = new THREE.MeshStandardMaterial({ color: getPaletteHex('concrete-mid'), roughness: 0.92 });
  const steelSlate = new THREE.MeshStandardMaterial({ color: getPaletteHex('steel-slate'), roughness: 0.55, metalness: 0.25 });
  const steelDark = new THREE.MeshStandardMaterial({ color: getPaletteHex('steel-dark'), roughness: 0.5, metalness: 0.35 });
  const amber = new THREE.MeshStandardMaterial({ color: getPaletteHex('safety-amber'), roughness: 0.45 });
  const rust = new THREE.MeshStandardMaterial({ color: getPaletteHex('accent-rust'), roughness: 0.55 });
  const teal = new THREE.MeshStandardMaterial({ color: getPaletteHex('accent-teal'), roughness: 0.48 });
  const charcoal = new THREE.MeshStandardMaterial({ color: getPaletteHex('ink-charcoal'), roughness: 0.85 });
  const interiorDark = new THREE.MeshStandardMaterial({ color: getPaletteHex('steel-dark'), roughness: 0.9 });
  const lampGlow = new THREE.MeshStandardMaterial({
    color: getPaletteHex('safety-amber'),
    emissive: new THREE.Color(getPaletteHex('safety-amber')),
    emissiveIntensity: 0.75,
    roughness: 0.3,
  });

  const addBox = (
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
    return m;
  };

  const addCyl = (
    rt: number,
    rb: number,
    h: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    rz = 0,
  ) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 14), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, 0, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
    return m;
  };

  // 1. Concrete foundation pad (9.4 x 7.4m) + front driveway apron
  addBox(9.4, 0.24, 7.4, concreteMid, 0, 0.12, 0);
  addBox(8.8, 0.06, 6.8, concreteLight, 0, 0.26, 0);
  // Painted amber driveway lane markers leading into the 2 bays
  addBox(0.14, 0.03, 2.2, amber, -3.5, 0.3, 2.35);
  addBox(0.14, 0.03, 2.2, amber, -0.3, 0.3, 2.35);
  addBox(0.14, 0.03, 2.2, amber, 0.3, 0.3, 2.35);
  addBox(0.14, 0.03, 2.2, amber, 3.5, 0.3, 2.35);

  // 2. Main Garage Hangar Shell (back wall, side walls, center divider pillar, dark interior bays)
  // Back wall
  addBox(8.4, 3.3, 0.32, concreteLight, 0, 1.9, -2.8);
  // Left & Right side walls
  addBox(0.32, 3.3, 4.6, concreteLight, -4.04, 1.9, -0.65);
  addBox(0.32, 3.3, 4.6, concreteLight, 4.04, 1.9, -0.65);
  // Darkened bay interiors (creates strong depth reading from isometric view)
  addBox(7.7, 2.8, 3.9, interiorDark, 0, 1.65, -0.8);
  // Center front divider column & side jambs framing the 2 open bays
  addBox(0.42, 3.2, 0.44, steelSlate, -4.0, 1.85, 1.55);
  addBox(0.46, 3.2, 0.44, steelSlate, 0, 1.85, 1.55);
  addBox(0.42, 3.2, 0.44, steelSlate, 4.0, 1.85, 1.55);
  // Upper lintel beam & bold safety-amber stripe above the 2 bays
  addBox(8.5, 0.56, 0.52, steelDark, 0, 3.32, 1.55);
  addBox(8.54, 0.18, 0.56, amber, 0, 3.16, 1.56);

  // 3. Rolled-up ribbed steel shutter doors inside top of each bay
  for (const bx of [-2.0, 2.0]) {
    addBox(3.45, 0.42, 0.24, steelSlate, bx, 2.85, 1.45);
    addBox(3.45, 0.08, 0.28, steelDark, bx, 2.66, 1.45);
    // Warm overhead bay work light bar
    addBox(2.2, 0.1, 0.16, lampGlow, bx, 2.95, 1.72);
  }

  // 4. Slanted industrial corrugated roof + ribs + steel overhang canopy
  addBox(8.8, 0.24, 5.5, steelDark, 0, 3.72, -0.45, 0.08, 0, 0);
  for (let i = -3; i <= 3; i++) {
    addBox(0.16, 0.14, 5.4, steelSlate, i * 1.25, 3.88, -0.45, 0.08, 0, 0);
  }
  // Front canopy awning over the bay entrances
  addBox(8.6, 0.12, 1.15, steelSlate, 0, 3.45, 2.15, 0.14, 0, 0);
  addBox(8.64, 0.09, 0.14, amber, 0, 3.38, 2.72);

  // 5. Rooftop details: Exhaust turbine box, wrench/service sign board, and mini solar strip
  addBox(1.5, 0.55, 1.2, steelSlate, -2.4, 4.18, -1.6);
  addCyl(0.32, 0.36, 0.32, steelDark, -2.4, 4.55, -1.6);
  // Rooftop service sign placard (teal accent plate on steel posts)
  addBox(0.12, 0.85, 0.12, steelDark, -1.1, 4.1, 1.35);
  addBox(0.12, 0.85, 0.12, steelDark, 1.1, 4.1, 1.35);
  addBox(2.7, 0.62, 0.14, teal, 0, 4.35, 1.35);
  addBox(2.3, 0.14, 0.16, amber, 0, 4.35, 1.37);
  // Small rooftop solar auxiliary panel
  addBox(2.0, 0.08, 1.1, teal, 2.2, 4.08, -1.2, 0.28, 0, 0);

  // 6. Bay 1 Interior: 2-Post Hydraulic Car Lift (signature garage silhouette!)
  addBox(0.22, 2.35, 0.22, amber, -3.1, 1.45, 0.4);
  addBox(0.22, 2.35, 0.22, amber, -0.9, 1.45, 0.4);
  addBox(2.4, 0.16, 0.2, steelDark, -2.0, 2.58, 0.4); // top crossbeam
  addBox(0.65, 0.1, 0.9, steelDark, -2.75, 0.85, 0.4); // lift arm L
  addBox(0.65, 0.1, 0.9, steelDark, -1.25, 0.85, 0.4); // lift arm R

  // 7. Bay 2 Interior: Mechanic Tool Chest & Workbench
  addBox(1.3, 0.92, 0.65, rust, 2.2, 0.72, 0.15);
  addBox(1.24, 0.08, 0.68, steelDark, 2.2, 1.2, 0.15);
  addBox(0.9, 0.12, 0.06, concreteLight, 2.2, 0.95, 0.49);
  addBox(0.9, 0.12, 0.06, concreteLight, 2.2, 0.68, 0.49);

  // 8. Exterior Garage Props: Stacked Spare Tires, Fuel Drums & Safety Bollards
  // Spare tires stacked on front-left apron
  for (let i = 0; i < 3; i++) {
    addCyl(0.42, 0.42, 0.24, charcoal, -4.25, 0.38 + i * 0.24, 2.45);
    addCyl(0.2, 0.2, 0.26, steelSlate, -4.25, 0.38 + i * 0.24, 2.45);
  }
  // Standing spare tire leaning against right wall
  addCyl(0.44, 0.44, 0.24, charcoal, 4.35, 0.7, 0.6, 0, Math.PI / 2);
  addCyl(0.2, 0.2, 0.26, steelSlate, 4.35, 0.7, 0.6, 0, Math.PI / 2);
  // Two oil/fuel drums by right front corner
  addCyl(0.32, 0.32, 0.92, teal, 4.35, 0.72, 1.9);
  addCyl(0.32, 0.32, 0.92, rust, 4.35, 0.72, 2.65);
  // Amber safety bollards at driveway corners
  addCyl(0.11, 0.13, 0.75, amber, -4.3, 0.62, 3.35);
  addCyl(0.11, 0.13, 0.75, amber, 4.3, 0.62, 3.35);

  return root;
}
