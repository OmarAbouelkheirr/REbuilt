import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getPaletteHex } from '../../../style/tokens';
import { farCityBlocks } from '../../cinematic/city';
import { OPENING_FILM } from '../../cinematic/opening';
import { filmElapsed, filmRuntime } from '../../cinematic/runtime';
import { sampleCutscene } from '../../cinematic/sample';
import { useGame } from '../../store';
import { FarCity, Hills } from './CityBackdrop';
import { makeDistrictLights } from './cityLooks';

/** Where the dead city stands on the plain, seen from the valley road (shot 10). */
const VALLEY_SKYLINE = { x: -1040, z: -170 };
const GAP = { angle: Math.atan2(VALLEY_SKYLINE.z, VALLEY_SKYLINE.x), width: 0.9 };

/** The plain: a disc with a square hole where the valley map's terrain is. */
const PLAIN = (() => {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, 1400, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  const h = 279;
  hole.moveTo(-h, -h);
  hole.lineTo(h, -h);
  hole.lineTo(h, h);
  hole.lineTo(-h, h);
  hole.lineTo(-h, -h);
  shape.holes.push(hole);
  return new THREE.ShapeGeometry(shape, 48).rotateX(-Math.PI / 2);
})();

/**
 * Around the valley map during the film's valley part: the plain beyond the map edge, the hills
 * that ring the valley (low to the west, where it opens onto the plain) and the dark skyline of
 * the city everyone left, far off on the plain.
 */
export function FilmValley() {
  const root = useRef<THREE.Group>(null);
  const skyline = useRef<THREE.Group>(null);
  const blocks = useMemo(
    () =>
      farCityBlocks()
        .filter((b) => Math.hypot(b.x, b.z) < 320)
        // Seen from a kilometre away, past the valley's own ridges: taller, so it reads as a skyline.
        .map((b) => ({ ...b, x: b.x * 0.8, z: b.z * 0.8, h: b.h * 1.5 + 10 })),
    [],
  );
  // All districts dark: three weeks after the Cascade nothing in the city is lit.
  const lights = useMemo(() => makeDistrictLights().map((l) => ({ lit: { value: 0 }, night: l.night })), []);
  const plain = useMemo(
    () =>
      new THREE.Color(getPaletteHex('ground-dirt')).lerp(
        new THREE.Color(getPaletteHex('ground-grass')),
        0.35,
      ),
    [],
  );

  useFrame(() => {
    const st = useGame.getState();
    const c = st.cinematic;
    const g = root.current;
    if (!g) return;
    // On the title screen, show the valley backdrop only during the valley shot of the reel.
    if (skyline.current) skyline.current.visible = !(st.screen === 'title' && !c);
    if (st.screen === 'title' && !c) {
      g.visible = filmRuntime.titleFilmTime === null;
      return;
    }
    if (!c || c.kind !== 'film' || !Number.isFinite(c.started)) {
      g.visible = false;
      return;
    }
    g.visible = !sampleCutscene(OPENING_FILM, filmElapsed(c.started)).onCity;
  });

  return (
    <group ref={root} visible={false}>
      <mesh geometry={PLAIN} position={[0, -1.2, 0]}>
        <meshStandardMaterial color={plain} roughness={1} side={THREE.DoubleSide} />
      </mesh>
      <Hills inner={430} outer={1250} gap={GAP} scale={1.15} />
      <group ref={skyline} position={[VALLEY_SKYLINE.x, -1.2, VALLEY_SKYLINE.z]}>
        <FarCity blocks={blocks} lights={lights} />
      </group>
    </group>
  );
}
