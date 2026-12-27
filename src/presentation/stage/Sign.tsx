import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getPaletteHex } from '../../style/tokens';
import { ground, stage } from './director';

type Hole = [number, number, number, number];

/** Chunky block letters on a 6×8 grid, cut from one plate like the game's own machine parts. */
export const GLYPHS: Record<string, { outline: Array<[number, number]>; holes?: Hole[] }> = {
  R: {
    outline: [
      [0, 0],
      [1.9, 0],
      [1.9, 2.6],
      [2.7, 2.6],
      [4, 0],
      [6.1, 0],
      [4.5, 3.1],
      [6, 4.1],
      [6, 7],
      [5, 8],
      [0, 8],
    ],
    holes: [[1.9, 4.3, 4.1, 6.3]],
  },
  E: {
    outline: [
      [0, 0],
      [5.4, 0],
      [5.4, 1.8],
      [1.9, 1.8],
      [1.9, 3.2],
      [4.8, 3.2],
      [4.8, 4.9],
      [1.9, 4.9],
      [1.9, 6.2],
      [5.4, 6.2],
      [5.4, 8],
      [0, 8],
    ],
  },
  B: {
    outline: [
      [0, 0],
      [5, 0],
      [6, 1],
      [6, 3.4],
      [5.3, 4.1],
      [5.8, 4.7],
      [5.8, 7],
      [4.8, 8],
      [0, 8],
    ],
    holes: [
      [1.9, 1.7, 4.1, 3.2],
      [1.9, 4.9, 3.9, 6.3],
    ],
  },
  O: {
    outline: [
      [1, 0],
      [5, 0],
      [6, 1],
      [6, 7],
      [5, 8],
      [1, 8],
      [0, 7],
      [0, 1],
    ],
    holes: [[1.9, 1.8, 4.1, 6.2]],
  },
  T: {
    outline: [
      [2.1, 0],
      [4, 0],
      [4, 6.2],
      [6.1, 6.2],
      [6.1, 8],
      [0, 8],
      [0, 6.2],
      [2.1, 6.2],
    ],
  },
};

export const WORD = ['R', 'E', 'B', 'O', 'O', 'T'];

function letter(ch: string): THREE.ExtrudeGeometry {
  const g = GLYPHS[ch];
  const s = new THREE.Shape(g.outline.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const [x0, y0, x1, y1] of g.holes ?? []) {
    s.holes.push(
      new THREE.Path([
        new THREE.Vector2(x0, y0),
        new THREE.Vector2(x0, y1),
        new THREE.Vector2(x1, y1),
        new THREE.Vector2(x1, y0),
      ]),
    );
  }
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 1.7,
    bevelEnabled: true,
    bevelSize: 0.16,
    bevelThickness: 0.2,
    bevelSegments: 2,
  });
  geo.translate(-3, 0, -0.85);
  return geo;
}

/** Where the name stands: on the slope behind the Hub, facing the opening shot. */
export const SIGN_AT = { x: -6, z: -34, yaw: 0.62 } as const;

/** The name as a real object in the valley: letters land one by one, and light up at night. */
export function Sign() {
  const root = useRef<THREE.Group>(null);
  const letters = useRef<Array<THREE.Group | null>>([]);
  const landed = useRef<boolean[]>(WORD.map(() => false));
  const parts = useMemo(() => {
    const geos = new Map(Object.keys(GLYPHS).map((k) => [k, letter(k)]));
    const face = new THREE.MeshStandardMaterial({
      color: getPaletteHex('safety-amber'),
      emissive: getPaletteHex('safety-amber'),
      emissiveIntensity: 0,
      roughness: 0.42,
      metalness: 0.05,
    });
    const side = new THREE.MeshStandardMaterial({
      color: getPaletteHex('steel-dark'),
      roughness: 0.6,
      metalness: 0.25,
    });
    const post = new THREE.MeshStandardMaterial({
      color: getPaletteHex('steel-slate'),
      roughness: 0.7,
      metalness: 0.2,
    });
    return { geos, face, side, post };
  }, []);

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05);
    const g = root.current;
    if (!g) return;
    stage.sign +=
      Math.sign(stage.signGoal - stage.sign) * Math.min(Math.abs(stage.signGoal - stage.sign), dt * 0.62);
    g.visible = stage.sign > 0.001;
    const h = stage.hour;
    const night = h > 17.4 || h < 5.6 ? 1 : 0;
    parts.face.emissiveIntensity +=
      ((night ? 1.7 : 0.5) - parts.face.emissiveIntensity) * Math.min(1, dt * 2);
    WORD.forEach((_ch, i) => {
      const n = letters.current[i];
      if (!n) return;
      const t = THREE.MathUtils.clamp(stage.sign * 2.4 - i * 0.24, 0, 1);
      // Falls, lands hard, settles.
      const fall = t < 0.62 ? 1 - (t / 0.62) ** 2 : 0;
      const bounce = t >= 0.62 ? Math.sin(((t - 0.62) / 0.38) * Math.PI) * 0.045 * (1 - t) * 6 : 0;
      n.position.y = fall * 46 + bounce;
      n.rotation.z = fall * (i % 2 ? 0.35 : -0.35);
      const squash = t >= 0.62 && t < 0.8 ? 1 - (0.8 - t) * 0.5 : 1;
      n.scale.set(1 / Math.sqrt(squash), squash, 1);
      const down = t >= 0.62;
      if (down && !landed.current[i] && stage.signGoal > 0) stage.shake = Math.max(stage.shake, 0.32);
      landed.current[i] = down;
      n.visible = t > 0;
    });
  });

  const y = Math.max(
    ground(SIGN_AT.x, SIGN_AT.z),
    ground(SIGN_AT.x - 18, SIGN_AT.z),
    ground(SIGN_AT.x + 18, SIGN_AT.z),
  );
  return (
    <group
      ref={root}
      position={[SIGN_AT.x, y + 9.5, SIGN_AT.z]}
      rotation={[0, SIGN_AT.yaw, 0]}
      scale={1.5}
      visible={false}
    >
      {WORD.map((ch, i) => (
        <group key={i} position={[(i - 2.5) * 7.1, 0, 0]}>
          <group
            ref={(n) => {
              letters.current[i] = n;
            }}
          >
            <mesh geometry={parts.geos.get(ch)} material={[parts.face, parts.side]} castShadow />
            <mesh material={parts.post} position={[-1.5, -5.5, 0]} castShadow>
              <boxGeometry args={[0.5, 11, 0.5]} />
            </mesh>
            <mesh material={parts.post} position={[1.5, -5.5, 0]} castShadow>
              <boxGeometry args={[0.5, 11, 0.5]} />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
}
