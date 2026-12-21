import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getPaletteHex } from '../../../style/tokens';
import { play } from '../../audio/sfx';
import { t } from '../../i18n';
import { sampleWorldHeight } from '../../../world/mapTerrain';
import { BUILDING_DEFS } from '../../sim/defs';
import type { EntityRef } from '../../sim/types';
import { GameWorld } from '../../sim/world';
import { useGame } from '../../store';
import { buildFloodlightScene } from '../meshes/floodlightMesh';
import { buildGarageScene } from '../meshes/garageMesh';
import { buildHydroFarmScene } from '../meshes/hydroFarmMesh';
import { labelView } from '../labelProjection';
import { objectiveArrowHeight } from '../objectiveMarker';
import { ASSETS, buildingUrl, cloneScene, ghostify, useModel } from '../models';

const GREEN = getPaletteHex('selection-green');
const CYAN = getPaletteHex('tech-cyan');
const AMBER = getPaletteHex('safety-amber');
/** Unexplored land: a near-black shade of the ink colour. */
const FOG_INK = new THREE.Color(getPaletteHex('ink-charcoal')).multiplyScalar(0.32);
const RUST = getPaletteHex('accent-rust');

function refPos(w: GameWorld, ref: EntityRef): { x: number; z: number; r: number } | null {
  switch (ref.kind) {
    case 'hero':
      return { x: w.hero.x, z: w.hero.z, r: 0.9 };
    case 'rover':
      return { x: w.rover.x, z: w.rover.z, r: 2.25 };
    case 'settler': {
      const s = w.settler(ref.id);
      return s ? { x: s.x, z: s.z, r: 0.8 } : null;
    }
    case 'machine': {
      const m = w.machine(ref.id);
      return m ? { x: m.x, z: m.z, r: 2.35 } : null;
    }
    case 'node': {
      const n = w.node(ref.id);
      return n ? { x: n.x, z: n.z, r: 3 } : null;
    }
    case 'building': {
      const b = w.building(ref.id);
      if (!b) return null;
      const d = BUILDING_DEFS[b.type];
      return { x: b.x, z: b.z, r: Math.max(d.padW, d.padD) * 0.52 };
    }
  }
}

/** Pulsing selection ring under the selected entity. */
export function SelectionRing({ world }: { world: GameWorld }) {
  const mesh = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const sel = useGame.getState().selection;
    const m = mesh.current;
    if (!m) return;
    const p = sel ? refPos(world, sel) : null;
    m.visible = Boolean(p);
    if (!p) return;
    const pulse = 1 + Math.sin(clock.elapsedTime * 4) * 0.04;
    m.position.set(p.x, sampleWorldHeight(p.x, p.z) + 0.08, p.z);
    m.scale.setScalar(p.r * pulse);
  });
  return (
    <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
      <ringGeometry args={[0.88, 1, 48]} />
      <meshBasicMaterial color={GREEN} transparent opacity={0.9} depthWrite={false} />
    </mesh>
  );
}

/** Pulsing amber ring + bobbing 3D arrow above the active objective target. */
export function ObjectiveMarker({ world }: { world: GameWorld }) {
  const ring = useRef<THREE.Mesh>(null);
  const arrow = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const target = useGame.getState().objectiveTarget;
    const p = target ? refPos(world, target) : null;
    if (ring.current) {
      ring.current.visible = Boolean(p);
      if (p) {
        const pulse = 1.08 + Math.sin(clock.elapsedTime * 4.5) * 0.08;
        ring.current.position.set(p.x, sampleWorldHeight(p.x, p.z) + 0.11, p.z);
        ring.current.scale.setScalar(p.r * pulse);
      }
    }
    if (arrow.current) {
      arrow.current.visible = Boolean(p);
      if (p) {
        const bob = Math.sin(clock.elapsedTime * 4.5) * 0.35;
        arrow.current.position.set(p.x, sampleWorldHeight(p.x, p.z) + objectiveArrowHeight(world, target!) + bob, p.z);
        arrow.current.rotation.y = clock.elapsedTime * 1.4;
      }
    }
  });
  return (
    <>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
        <ringGeometry args={[0.84, 1.02, 48]} />
        <meshBasicMaterial color={AMBER} transparent opacity={0.95} depthWrite={false} />
      </mesh>
      <group ref={arrow} visible={false} renderOrder={4}>
        <mesh position={[0, 0, 0]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.55, 1.1, 4]} />
          <meshBasicMaterial color={AMBER} transparent opacity={0.95} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.85, 0]}>
          <boxGeometry args={[0.26, 0.7, 0.26]} />
          <meshBasicMaterial color={AMBER} transparent opacity={0.95} depthWrite={false} />
        </mesh>
      </group>
    </>
  );
}

/** Expanding ring where the hero was ordered to go. */
export function OrderMarker() {
  const mesh = useRef<THREE.Mesh>(null);
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(() => {
    const o = useGame.getState().lastOrder;
    const m = mesh.current;
    if (!m || !mat.current) return;
    const t = o ? (performance.now() - o.at) / 600 : 1;
    m.visible = Boolean(o) && t < 1;
    if (!o || t >= 1) return;
    m.position.set(o.x, sampleWorldHeight(o.x, o.z) + 0.1, o.z);
    m.scale.setScalar(0.4 + t * 1.4);
    mat.current.opacity = 1 - t;
    mat.current.color.set(o.color);
  });
  return (
    <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
      <ringGeometry args={[0.7, 1, 32]} />
      <meshBasicMaterial ref={mat} transparent depthWrite={false} />
    </mesh>
  );
}

/** The route of the selected (or edited) machine, drawn as a dotted line. */
export function MachinePath({ world }: { world: GameWorld }) {
  const line = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(64 * 3), 3));
    const l = new THREE.Line(
      g,
      new THREE.LineDashedMaterial({
        color: CYAN,
        dashSize: 0.6,
        gapSize: 0.4,
        transparent: true,
        opacity: 0.9,
      }),
    );
    l.frustumCulled = false;
    l.raycast = () => undefined;
    return l;
  }, []);
  useFrame(() => {
    const st = useGame.getState();
    const id = st.terminalMachineId ?? (st.selection?.kind === 'machine' ? st.selection.id : null);
    const m = id ? world.machine(id) : undefined;
    const pts = m ? [{ x: m.x, z: m.z }, ...m.path].slice(0, 64) : [];
    line.visible = pts.length > 1;
    if (!line.visible) return;
    const pos = line.geometry.getAttribute('position') as THREE.BufferAttribute;
    pts.forEach((p, i) => pos.setXYZ(i, p.x, sampleWorldHeight(p.x, p.z) + 0.25, p.z));
    pos.needsUpdate = true;
    line.geometry.setDrawRange(0, pts.length);
    line.computeLineDistances();
  });
  return <primitive object={line} />;
}

/** Translucent preview of the building being placed. Green when valid, rust when not. */
export function PlacementGhost({ world }: { world: GameWorld }) {
  const placing = useGame((s) => s.placing);
  if (!placing) return null;
  return <PlacementGhostModel world={world} type={placing.type} />;
}

function PlacementGhostModel({ world, type }: { world: GameWorld; type: keyof typeof BUILDING_DEFS }) {
  const def = BUILDING_DEFS[type];
  const gltf = useModel(buildingUrl(def.model));
  const ghost = useMemo(() => {
    const s =
      type === 'farm'
        ? buildHydroFarmScene()
        : type === 'lamp'
          ? buildFloodlightScene()
          : type === 'garage'
            ? buildGarageScene()
            : cloneScene(gltf.scene);
    const mats = ghostify(s, GREEN, 0.45);
    return { scene: s, mat: mats[0] as THREE.MeshBasicMaterial };
  }, [type, gltf.scene]);
  const borderGeo = useMemo(
    () => new THREE.EdgesGeometry(new THREE.BoxGeometry(def.padW, 0.14, def.padD)),
    [def.padW, def.padD],
  );
  const group = useRef<THREE.Group>(null);
  const pad = useRef<THREE.Mesh>(null);
  const border = useRef<THREE.LineSegments>(null);
  useFrame(() => {
    const st = useGame.getState();
    const p = st.placing;
    const g = group.current;
    if (!p || !g || !st.pointer) return;
    const x = Math.round(st.pointer.x);
    const z = Math.round(st.pointer.z);
    const ok = world.canPlace(p.type, x, z, p.rot, p.moveId).ok;
    g.position.set(x, sampleWorldHeight(x, z) + 0.06, z);
    g.rotation.y = (p.rot * Math.PI) / 180;
    ghost.mat.color.set(ok ? GREEN : RUST);
    if (pad.current) (pad.current.material as THREE.MeshBasicMaterial).color.set(ok ? GREEN : RUST);
    if (border.current) (border.current.material as THREE.LineBasicMaterial).color.set(ok ? GREEN : RUST);
  });
  return (
    <group ref={group}>
      <primitive object={ghost.scene} />
      <mesh ref={pad} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]} renderOrder={2}>
        <planeGeometry args={[def.padW, def.padD]} />
        <meshBasicMaterial transparent opacity={0.22} depthWrite={false} />
      </mesh>
      <lineSegments ref={border} geometry={borderGeo} position={[0, 0.1, 0]} renderOrder={3}>
        <lineBasicMaterial color={GREEN} transparent opacity={0.9} />
      </lineSegments>
    </group>
  );
}

/** Ghost of the edited machine at the rewound point of its execution history. */
export function RewindGhost({ world }: { world: GameWorld }) {
  const gltf = useModel(ASSETS.props.cart);
  const ghost = useMemo(() => {
    const s = cloneScene(gltf.scene);
    s.scale.setScalar(0.9);
    ghostify(s, CYAN, 0.45);
    return s;
  }, [gltf.scene]);
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    const st = useGame.getState();
    const g = group.current;
    if (!g) return;
    const m = st.terminalMachineId ? world.machine(st.terminalMachineId) : undefined;
    const h = m?.runtime && st.rewindIndex !== null ? m.runtime.history[st.rewindIndex] : undefined;
    g.visible = Boolean(h);
    if (!h) return;
    g.position.set(h.object.x, sampleWorldHeight(h.object.x, h.object.z) + 0.05, h.object.z);
    g.rotation.y = m!.yaw;
  });
  return (
    <group ref={group}>
      <primitive object={ghost} />
    </group>
  );
}

/** Publishes the camera to the DOM label layer and moves its labels in step with rendering. */
export function LabelTap() {
  useFrame(({ camera, size }) => {
    labelView.camera = camera;
    labelView.width = size.width;
    labelView.height = size.height;
    for (const u of labelView.updaters) u();
  });
  return null;
}

/** Keeps the renderer's local clipping on (used by rising construction). */
export function EnableClipping() {
  const once = useRef(false);
  useFrame(({ gl }) => {
    if (once.current) return;
    once.current = true;
    gl.localClippingEnabled = true;
  });
  useEffect(() => undefined, []);
  return null;
}

/** Live diegetic ground conduits visualizing Power (Generator -> Hub) and Water (Water Pump -> Hydro Farm) dependencies. */
export function DependencyLinks({ world }: { world: GameWorld }) {
  const { waterLine, powerLine } = useMemo(() => {
    const mk = (color: string) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(32 * 3), 3));
      const l = new THREE.LineSegments(
        g,
        new THREE.LineDashedMaterial({
          color,
          dashSize: 0.75,
          gapSize: 0.55,
          transparent: true,
          opacity: 0.72,
        }),
      );
      l.frustumCulled = false;
      l.raycast = () => undefined;
      return l;
    };
    return { waterLine: mk(CYAN), powerLine: mk(AMBER) };
  }, []);

  const orbGeo = useMemo(() => new THREE.SphereGeometry(0.22, 10, 10), []);
  const waterOrbMat = useMemo(() => new THREE.MeshBasicMaterial({ color: CYAN }), []);
  const powerOrbMat = useMemo(() => new THREE.MeshBasicMaterial({ color: AMBER }), []);
  const waterOrbs = useRef<Array<THREE.Mesh | null>>([]);
  const powerOrbs = useRef<Array<THREE.Mesh | null>>([]);

  useFrame(({ clock }) => {
    const tFlow = (clock.elapsedTime * 0.45) % 1;
    // Water Pump -> Hydro Farm dependency conduits + flowing cyan droplets
    const pumps = world.buildings.filter((b) => b.type === 'water' && b.state === 'operational' && b.powered);
    const farms = world.buildings.filter((b) => b.type === 'farm' && b.state === 'operational');
    const wPos = waterLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    let wCount = 0;
    let wOrbIdx = 0;
    if (pumps.length > 0) {
      for (const f of farms) {
        if (wCount + 2 > 32) break;
        const p = pumps[0];
        wPos.setXYZ(wCount++, p.x, sampleWorldHeight(p.x, p.z) + 0.16, p.z);
        wPos.setXYZ(wCount++, f.x, sampleWorldHeight(f.x, f.z) + 0.16, f.z);
        for (const offset of [0, 0.5]) {
          const orb = waterOrbs.current[wOrbIdx++];
          if (orb) {
            const u = (tFlow + offset) % 1;
            const ox = p.x + (f.x - p.x) * u;
            const oz = p.z + (f.z - p.z) * u;
            orb.visible = true;
            orb.position.set(ox, sampleWorldHeight(ox, oz) + 0.28, oz);
          }
        }
      }
    }
    for (let i = wOrbIdx; i < 6; i++) {
      const orb = waterOrbs.current[i];
      if (orb) orb.visible = false;
    }
    waterLine.visible = wCount > 0;
    if (wCount > 0) {
      wPos.needsUpdate = true;
      waterLine.geometry.setDrawRange(0, wCount);
      waterLine.computeLineDistances();
    }

    // Power sources (Generator / Solar) -> Hub power conduit + flowing amber energy orbs
    const hub = world.buildings.find((b) => b.type === 'hub' && b.state === 'operational');
    const powerSources = world.buildings.filter(
      (b) => (b.type === 'generator' || b.type === 'solar') && b.state === 'operational' && b.powered,
    );
    const pPos = powerLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    let pCount = 0;
    let pOrbIdx = 0;
    if (hub) {
      for (const src of powerSources) {
        if (pCount + 2 > 32) break;
        pPos.setXYZ(pCount++, src.x, sampleWorldHeight(src.x, src.z) + 0.14, src.z);
        pPos.setXYZ(pCount++, hub.x, sampleWorldHeight(hub.x, hub.z) + 0.14, hub.z);
        for (const offset of [0, 0.5]) {
          const orb = powerOrbs.current[pOrbIdx++];
          if (orb) {
            const u = (tFlow + offset) % 1;
            const ox = src.x + (hub.x - src.x) * u;
            const oz = src.z + (hub.z - src.z) * u;
            orb.visible = true;
            orb.position.set(ox, sampleWorldHeight(ox, oz) + 0.26, oz);
          }
        }
      }
    }
    for (let i = pOrbIdx; i < 6; i++) {
      const orb = powerOrbs.current[i];
      if (orb) orb.visible = false;
    }
    powerLine.visible = pCount > 0;
    if (pCount > 0) {
      pPos.needsUpdate = true;
      powerLine.geometry.setDrawRange(0, pCount);
      powerLine.computeLineDistances();
    }
  });

  return (
    <group>
      <primitive object={waterLine} />
      <primitive object={powerLine} />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <mesh
          key={`w-${i}`}
          ref={(el) => {
            waterOrbs.current[i] = el;
          }}
          geometry={orbGeo}
          material={waterOrbMat}
          visible={false}
        />
      ))}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <mesh
          key={`p-${i}`}
          ref={(el) => {
            powerOrbs.current[i] = el;
          }}
          geometry={orbGeo}
          material={powerOrbMat}
          visible={false}
        />
      ))}
    </group>
  );
}

/**
 * Outer-valley exploration beacons & soft fog-of-war domes around undiscovered sites.
 * Becomes visible once the Scout is unlocked (Chapter 8/9); each dome fades out on discovery.
 */
export function ExplorationBeacons({ world }: { world: GameWorld }) {
  useGame((s) => s.version);
  const refs = useRef<Array<THREE.Group | null>>([]);
  const show = world.flags.has('scout_unlocked');

  useFrame(({ clock }) => {
    if (!show) return;
    const t = clock.elapsedTime;
    for (let i = 0; i < world.explorationSites.length; i++) {
      const g = refs.current[i];
      if (!g) continue;
      const site = world.explorationSites[i];
      g.visible = !site.discovered;
      if (!site.discovered) {
        g.rotation.y = t * 0.6;
      }
    }
  });

  if (!show) return null;
  return (
    <group>
      {world.explorationSites.map((site, i) => {
        const y = sampleWorldHeight(site.x, site.z);
        return (
          <group
            key={site.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            position={[site.x, y, site.z]}
            visible={!site.discovered}
            onClick={(e) => {
              if (e.button !== 0 || e.delta > 6) return;
              e.stopPropagation();
              const st = useGame.getState();
              if (st.ordersOpen && st.editorInsert) {
                st.editorInsert(`"${site.code}"`);
                play('click');
              } else {
                st.toast(
                  t(
                    'scene.siteOrderHint',
                    { name: site.name, code: site.code },
                    '{name}: order Nadia with nadia.explore("{code}")',
                  ),
                  'info',
                );
              }
            }}
          >
            {/* Pulsing beacon ground ring */}
            <mesh position={[0, 0.25, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
              <ringGeometry args={[2.2, 2.9, 32]} />
              <meshBasicMaterial
                color={site.reward === 'mechanic' ? AMBER : CYAN}
                transparent
                opacity={0.82}
                depthWrite={false}
              />
            </mesh>
            {/* Tall glowing signal spire visible from isometric camera */}
            <mesh position={[0, 4.5, 0]} renderOrder={3}>
              <cylinderGeometry args={[0.18, 0.45, 9, 8]} />
              <meshBasicMaterial
                color={site.reward === 'mechanic' ? AMBER : CYAN}
                transparent
                opacity={0.45}
                depthWrite={false}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/**
 * Dark fog over land nobody has seen yet. A dark sheet that follows the ground a little above it;
 * its alpha comes from world.fog, so the camp, the hero's walks and Nadia's torch-lit trips clear it.
 */
export function FogOfWar({ world }: { world: GameWorld }) {
  const N = GameWorld.FOG_N;
  const HALF = GameWorld.FOG_HALF;
  const lastVersion = useRef(-1);
  const { geometry, texture } = useMemo(() => {
    const segs = 128;
    const geo = new THREE.PlaneGeometry(HALF * 2, HALF * 2, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    // Shift vertices along the orthographic camera ray (+1, +1, +1) by 22m so the fog sheet sits
    // cleanly ABOVE every tree, rock, and cliff with zero screen-space parallax shift!
    const lift = 22;
    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i);
      const wz = pos.getZ(i);
      pos.setXYZ(i, wx + lift, sampleWorldHeight(wx, wz) + lift, wz + lift);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    // UV v runs from +z to -z after the rotation; the texture rows follow world z, so flip v.
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    uv.needsUpdate = true;
    const data = new Uint8Array(N * N * 4);
    const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return { geometry: geo, texture: tex };
  }, [N, HALF]);

  useEffect(
    () => () => {
      geometry.dispose();
      texture.dispose();
    },
    [geometry, texture],
  );

  useFrame(() => {
    if (lastVersion.current === world.fogVersion) return;
    lastVersion.current = world.fogVersion;
    const data = texture.image.data as Uint8Array;
    for (let k = 0; k < N * N; k++) {
      const v = world.fog[k];
      data[k * 4] = v;
      data[k * 4 + 1] = v;
      data[k * 4 + 2] = v;
      data[k * 4 + 3] = 255;
    }
    texture.needsUpdate = true;
  });

  return (
    <mesh geometry={geometry} renderOrder={10} raycast={() => null}>
      <meshBasicMaterial
        color={FOG_INK}
        alphaMap={texture}
        transparent
        opacity={0.72}
        depthWrite={false}
        fog={false}
      />
    </mesh>
  );
}
