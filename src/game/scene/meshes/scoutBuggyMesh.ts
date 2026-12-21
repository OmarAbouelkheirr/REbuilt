import * as THREE from 'three';
import { getPaletteHex, STYLE_TOKENS } from '../../../style/tokens';

/**
 * Showpiece REBOOT 4x4 Expedition Scout Buggy / Trophy Rover.
 * Crafted for crisp isometric readability with REBOOT's locked palette & ink outlines:
 * - Sculpted sloped safety-amber nose, recessed grille, steel bullbar + tow winch & recovery hooks
 * - Angled flared wheel-arch fenders, side rock-sliders, strapped expedition tool/fuel packs
 * - Tinted angled half-windshield, side mirrors, steering wheel, contoured seats & glowing cyan GPS dash
 * - Fastback diagonal tubular roll-cage, roof expedition rack + 4 individual LED light pods + whip antenna
 * - Oversized knobby 4x4 wheels with recessed rims, hub caps, and visible amber coil-over suspension shocks
 * - Rear angled spare tire, red LED taillights, and twin cyan turbo boost thrusters
 */
export function buildScoutBuggyScene(): {
  scene: THREE.Group;
  wheels: THREE.Object3D[];
  boostGlowMat: THREE.MeshStandardMaterial;
} {
  const root = new THREE.Group();
  root.name = 'scout_buggy_root';

  const bodyAmber = new THREE.MeshStandardMaterial({
    color: getPaletteHex('safety-amber'),
    roughness: 0.38,
    metalness: 0.18,
  });
  const bodyCream = new THREE.MeshStandardMaterial({
    color: getPaletteHex('concrete-light'),
    roughness: 0.48,
    metalness: 0.12,
  });
  const darkSteel = new THREE.MeshStandardMaterial({
    color: getPaletteHex('steel-dark'),
    roughness: 0.52,
    metalness: 0.48,
  });
  const slateMat = new THREE.MeshStandardMaterial({
    color: getPaletteHex('steel-slate'),
    roughness: 0.48,
    metalness: 0.38,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: getPaletteHex('ink-charcoal'),
    roughness: 0.9,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: getPaletteHex('concrete-light'),
    roughness: 0.3,
    metalness: 0.62,
  });
  const tealAccent = new THREE.MeshStandardMaterial({
    color: getPaletteHex('accent-teal'),
    roughness: 0.42,
    metalness: 0.22,
  });
  const rustAccent = new THREE.MeshStandardMaterial({
    color: getPaletteHex('accent-rust'),
    roughness: 0.46,
    metalness: 0.2,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: getPaletteHex('steel-slate'),
    emissive: getPaletteHex('tech-cyan'),
    emissiveIntensity: 0.24,
    roughness: 0.15,
    metalness: 0.55,
    transparent: true,
    opacity: 0.86,
  });
  const cyanScreen = new THREE.MeshStandardMaterial({
    color: getPaletteHex('tech-cyan'),
    emissive: getPaletteHex('tech-cyan'),
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: getPaletteHex('accent-rust'),
    emissive: getPaletteHex('accent-rust'),
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const roofLampMat = new THREE.MeshStandardMaterial({
    color: STYLE_TOKENS.lighting.key.color,
    emissive: STYLE_TOKENS.lighting.key.color,
    emissiveIntensity: 1.8,
    roughness: 0.18,
  });
  const boostGlowMat = new THREE.MeshStandardMaterial({
    color: getPaletteHex('tech-cyan'),
    emissive: getPaletteHex('tech-cyan'),
    emissiveIntensity: 0.2,
    roughness: 0.2,
  });

  // ── 1. Armored Lower Chassis, Skid Plates & Rock Sliders ──
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.26, 3.2), darkSteel);
  chassis.position.set(0, 0.54, 0);
  root.add(chassis);

  const bellyPan = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 2.5), slateMat);
  bellyPan.position.set(0, 0.39, 0);
  root.add(bellyPan);

  const frontSkid = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.12, 0.62), bodyCream);
  frontSkid.position.set(0, 0.52, 1.56);
  frontSkid.rotation.x = -0.52;
  root.add(frontSkid);

  // Side rock-slider steps
  for (const sx of [-0.82, 0.82]) {
    const slider = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 1.38), darkSteel);
    slider.position.set(sx, 0.46, 0.02);
    root.add(slider);
  }

  // ── 2. Sculpted Sloped Hood, Grille, Bullbar & Winch ──
  const hoodMain = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.34, 1.24), bodyAmber);
  hoodMain.position.set(0, 0.88, 0.94);
  hoodMain.rotation.x = 0.14;
  root.add(hoodMain);

  // Cream racing/expedition center stripe + black hood intake scoop
  const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 1.18), bodyCream);
  hoodStripe.position.set(0, 1.05, 0.96);
  hoodStripe.rotation.x = 0.14;
  root.add(hoodStripe);

  const hoodScoop = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.48), darkSteel);
  hoodScoop.position.set(0, 1.09, 0.84);
  hoodScoop.rotation.x = 0.14;
  root.add(hoodScoop);

  // Front fascia + horizontal grille slats
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.32, 0.14), darkSteel);
  fascia.position.set(0, 0.78, 1.56);
  root.add(fascia);
  for (const gy of [0.7, 0.78, 0.86]) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.035, 0.05), slateMat);
    slat.position.set(0, gy, 1.63);
    root.add(slat);
  }

  // Heavy steel bullbar + center tow winch drum + red recovery hooks
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.18, 0.24), darkSteel);
  bumper.position.set(0, 0.64, 1.74);
  root.add(bumper);

  const winch = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.36, 10), slateMat);
  winch.position.set(0, 0.75, 1.74);
  winch.rotation.z = Math.PI / 2;
  root.add(winch);

  for (const sx of [-0.5, 0.5]) {
    const upright = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.42, 0.11), darkSteel);
    upright.position.set(sx, 0.86, 1.73);
    upright.rotation.x = -0.14;
    root.add(upright);
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.12), rustAccent);
    hook.position.set(sx * 0.78, 0.54, 1.82);
    root.add(hook);
  }
  const bullTop = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.09), darkSteel);
  bullTop.position.set(0, 1.06, 1.7);
  root.add(bullTop);

  // ── 3. Flared Wheel-Arch Fenders & Side Body Panels ──
  for (const sx of [-0.7, 0.7]) {
    // Cut-down off-road side doors with teal expedition stripe
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 1.38), bodyAmber);
    door.position.set(sx, 0.82, -0.02);
    root.add(door);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 1.34), tealAccent);
    stripe.position.set(sx, 0.74, -0.02);
    root.add(stripe);

    // Flared dark-steel wheel arches over front & rear wheels
    for (const wz of [1.08, -1.04]) {
      const archTop = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.86), darkSteel);
      archTop.position.set(sx * 1.24, 1.02, wz);
      root.add(archTop);
      const archFront = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.34), darkSteel);
      archFront.position.set(sx * 1.24, 0.9, wz + 0.52);
      archFront.rotation.x = 0.65;
      root.add(archFront);
      const archBack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.34), darkSteel);
      archBack.position.set(sx * 1.24, 0.9, wz - 0.52);
      archBack.rotation.x = -0.65;
      root.add(archBack);
    }
  }

  // Side-mounted expedition gear: teal fuel jerrycan (left) + dark tool case (right)
  const jerrycan = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.34), tealAccent);
  jerrycan.position.set(-0.78, 1.04, -0.95);
  root.add(jerrycan);
  const toolCase = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.32, 0.46), slateMat);
  toolCase.position.set(0.78, 1.02, -0.95);
  root.add(toolCase);
  const toolLatch = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.12), bodyAmber);
  toolLatch.position.set(0.78, 1.12, -0.95);
  root.add(toolLatch);

  // Rear armored engine deck
  const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.48, 0.98), bodyAmber);
  rearDeck.position.set(0, 0.92, -1.08);
  root.add(rearDeck);
  const deckVent = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.44), darkSteel);
  deckVent.position.set(0, 1.18, -1.04);
  root.add(deckVent);

  // ── 4. Detailed Cockpit: Half-Windshield, Mirrors, Seats, Steering & Cyan GPS Dash ──
  const wsFrame = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.46, 0.08), darkSteel);
  wsFrame.position.set(0, 1.24, 0.42);
  wsFrame.rotation.x = -0.42;
  root.add(wsFrame);
  const wsGlass = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.36, 0.09), glassMat);
  wsGlass.position.set(0, 1.24, 0.42);
  wsGlass.rotation.x = -0.42;
  root.add(wsGlass);

  // Side mirrors
  for (const sx of [-0.76, 0.76]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.05), darkSteel);
    arm.position.set(sx * 0.92, 1.14, 0.42);
    root.add(arm);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.08), bodyAmber);
    mirror.position.set(sx * 1.05, 1.18, 0.42);
    root.add(mirror);
  }

  // Dual contoured seats with headrests
  for (const sx of [-0.31, 0.31]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.52), slateMat);
    base.position.set(sx, 0.74, -0.16);
    root.add(base);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.58, 0.14), slateMat);
    back.position.set(sx, 1.04, -0.42);
    back.rotation.x = -0.18;
    root.add(back);
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.12), bodyAmber);
    headrest.position.set(sx, 1.38, -0.47);
    root.add(headrest);
  }

  // Dashboard + glowing cyan GPS screen + steering wheel
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.24, 0.3), darkSteel);
  dash.position.set(0, 1.0, 0.32);
  root.add(dash);
  const gpsScreen = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.06), cyanScreen);
  gpsScreen.position.set(0.18, 1.08, 0.17);
  gpsScreen.rotation.x = -0.3;
  root.add(gpsScreen);
  const steeringWheel = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 8, 14), darkSteel);
  steeringWheel.position.set(-0.3, 1.08, 0.1);
  steeringWheel.rotation.x = -0.5;
  root.add(steeringWheel);

  // ── 5. Fastback Tubular Roll-Cage + Roof Rack + Quad Round LED Lightbar ──
  const tubeGeo = (len: number) => new THREE.CylinderGeometry(0.052, 0.052, len, 8);
  for (const sx of [-0.58, 0.58]) {
    // Front A-pillar
    const aPillar = new THREE.Mesh(tubeGeo(1.04), darkSteel);
    aPillar.position.set(sx, 1.48, 0.26);
    aPillar.rotation.x = -0.42;
    root.add(aPillar);
    // Mid B-pillar
    const bPillar = new THREE.Mesh(tubeGeo(0.96), darkSteel);
    bPillar.position.set(sx, 1.48, -0.62);
    bPillar.rotation.x = 0.08;
    root.add(bPillar);
    // Diagonal fastback rear strut (trophy-truck silhouette!)
    const rearStrut = new THREE.Mesh(tubeGeo(1.18), darkSteel);
    rearStrut.position.set(sx, 1.5, -1.08);
    rearStrut.rotation.x = 0.72;
    root.add(rearStrut);
    // Side roof rail
    const rail = new THREE.Mesh(tubeGeo(0.98), darkSteel);
    rail.position.set(sx, 1.92, -0.2);
    rail.rotation.x = Math.PI / 2;
    root.add(rail);
  }
  for (const cz of [0.22, -0.66]) {
    const cross = new THREE.Mesh(tubeGeo(1.24), darkSteel);
    cross.position.set(0, 1.92, cz);
    cross.rotation.z = Math.PI / 2;
    root.add(cross);
  }

  // Roof expedition canopy plate + strapped mini cargo crate
  const roofPlate = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 0.86), bodyCream);
  roofPlate.position.set(0, 1.96, -0.22);
  root.add(roofPlate);
  const roofCrate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.44), tealAccent);
  roofCrate.position.set(-0.18, 2.08, -0.22);
  root.add(roofCrate);

  // Quad individual round roof LED floodlight pods
  const podBar = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.06, 0.08), darkSteel);
  podBar.position.set(0, 2.02, 0.28);
  root.add(podBar);
  for (const px of [-0.38, -0.13, 0.13, 0.38]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.075, 0.14, 10), darkSteel);
    pod.position.set(px, 2.08, 0.3);
    pod.rotation.x = Math.PI / 2;
    root.add(pod);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.075, 10), roofLampMat);
    lens.position.set(px, 2.08, 0.375);
    root.add(lens);
  }

  // Flexible whip antenna on rear-left corner
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.024, 1.25, 6), darkSteel);
  antenna.position.set(-0.62, 1.72, -1.48);
  antenna.rotation.x = -0.18;
  root.add(antenna);
  const antTip = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), cyanScreen);
  antTip.position.set(-0.62, 2.34, -1.59);
  root.add(antTip);

  // ── 6. Rear Angled Spare Wheel, Bumper, LED Taillights & Twin Turbo Thrusters ──
  const spareGroup = new THREE.Group();
  spareGroup.position.set(0, 1.2, -1.58);
  spareGroup.rotation.x = Math.PI / 2 - 0.38;
  const spareTire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 16), tireMat);
  spareGroup.add(spareTire);
  const spareRim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.32, 10), rimMat);
  spareGroup.add(spareRim);
  const spareCap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.34, 8), bodyAmber);
  spareGroup.add(spareCap);
  root.add(spareGroup);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.18, 0.22), darkSteel);
  rearBumper.position.set(0, 0.64, -1.66);
  root.add(rearBumper);

  for (const sx of [-0.54, 0.54]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.13, 0.08), tailMat);
    tail.position.set(sx, 0.96, -1.58);
    root.add(tail);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.34, 8), darkSteel);
    pipe.position.set(sx * 0.72, 0.54, -1.68);
    pipe.rotation.x = Math.PI / 2;
    root.add(pipe);
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.09, 8), boostGlowMat);
    glow.position.set(sx * 0.72, 0.54, -1.85);
    glow.rotation.x = Math.PI / 2;
    root.add(glow);
  }

  // ── 7. Four Oversized Knobby 4x4 Wheels + Visible Amber Coil-Over Shocks ──
  const wheels: THREE.Object3D[] = [];
  const wheelCoords: Array<[number, number]> = [
    [-1.0, 1.08],
    [1.0, 1.08],
    [-1.0, -1.04],
    [1.0, -1.04],
  ];
  for (const [wx, wz] of wheelCoords) {
    const sideSign = Math.sign(wx);
    // Lower control arm
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 0.14), slateMat);
    arm.position.set(wx * 0.66, 0.46, wz);
    root.add(arm);

    // Visible bright amber coil-over shock strut angling up to the fender!
    const shock = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.52, 8), bodyAmber);
    shock.position.set(wx * 0.74, 0.72, wz);
    shock.rotation.z = sideSign * 0.42;
    root.add(shock);

    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(wx, 0.48, wz);

    // Wide off-road tire + center tread band
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.42, 18), tireMat);
    tire.rotation.z = Math.PI / 2;
    wheelGroup.add(tire);

    // Recessed rim & lugged hub cap
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.44, 10), rimMat);
    rim.rotation.z = Math.PI / 2;
    wheelGroup.add(rim);

    const innerRim = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.455, 6), darkSteel);
    innerRim.rotation.z = Math.PI / 2;
    wheelGroup.add(innerRim);

    const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.47, 8), bodyAmber);
    hubCap.rotation.z = Math.PI / 2;
    wheelGroup.add(hubCap);

    root.add(wheelGroup);
    wheels.push(wheelGroup);
  }

  return { scene: root, wheels, boostGlowMat };
}
