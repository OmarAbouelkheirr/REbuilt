import { Component, type ComponentRef, type ReactNode, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { getPaletteHex, STYLE_TOKENS } from '../../../style/tokens';
import type { SkillRow } from '../../report/parentReport';
import { ASSETS, cloneScene, useModel } from '../../scene/models';

export interface ReportSkillMap3DProps {
  skills: SkillRow[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  tourActive: boolean;
  resetSignal: number;
  /** During time-lapse replay, only skills with index <= replayStep are revealed as constructed. */
  replayStep: number | null;
}

const C = {
  concreteLight: getPaletteHex('concrete-light'),
  concreteMid: getPaletteHex('concrete-mid'),
  steelSlate: getPaletteHex('steel-slate'),
  steelDark: getPaletteHex('steel-dark'),
  ink: getPaletteHex('ink-charcoal'),
  amber: getPaletteHex('safety-amber'),
  rust: getPaletteHex('accent-rust'),
  teal: getPaletteHex('accent-teal'),
  cyan: getPaletteHex('tech-cyan'),
  glass: getPaletteHex('glass-tint'),
  grass: getPaletteHex('ground-grass'),
  dirt: getPaletteHex('ground-dirt'),
  asphalt: getPaletteHex('ground-asphalt'),
  green: getPaletteHex('selection-green'),
};

const SKILL_BUILDING_URLS: Record<string, string> = {
  sequence: ASSETS.buildings.hub,
  loops: ASSETS.buildings.generator,
  variables: ASSETS.buildings.warehouse,
  conditionals: ASSETS.buildings.substation,
  'building-code': ASSETS.buildings.workshop,
  functions: ASSETS.buildings.solar,
  lists: ASSETS.buildings.shelter,
  errors: ASSETS.buildings.water,
  messages: ASSETS.buildings.comms,
  debugging: ASSETS.buildings.hub,
};

function accentForLevel(level: SkillRow['level']): string {
  if (level === 'independent') return C.green;
  if (level === 'learned') return C.amber;
  return C.cyan;
}

/** Curated diorama coordinates across a sculpted valley plinth (10 stations). */
function computeLandmarkPositions(count: number): THREE.Vector3[] {
  const presets: Array<[number, number, number]> = [
    [-5.4, 0.28, 2.5],
    [-3.4, 0.28, 1.0],
    [-4.6, 0.56, -1.9],
    [-2.0, 0.56, -2.5],
    [-0.9, 0.28, 0.4],
    [0.5, 0.28, 2.4],
    [2.5, 0.28, 1.0],
    [1.8, 0.56, -1.8],
    [4.4, 0.56, -2.1],
    [5.2, 0.28, 0.9],
  ];
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < count; i += 1) {
    if (i < presets.length) {
      const [x, y, z] = presets[i];
      out.push(new THREE.Vector3(x, y, z));
    } else {
      const t = i / Math.max(1, count - 1);
      out.push(new THREE.Vector3(-5.0 + t * 10.0, 0.28, Math.sin(t * Math.PI * 2) * 2.2));
    }
  }
  return out;
}

/** Measures, centers, and scales a cloned GLB so its footprint fits cleanly on a diorama pad. */
function prepareMiniatureModel(
  rawScene: THREE.Object3D,
  targetSize: number,
  blueprintMode: boolean,
): THREE.Object3D {
  const clone = cloneScene(rawScene);
  const box = new THREE.Box3().setFromObject(clone);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxSpan = Math.max(size.x, size.z, size.y * 0.85, 0.001);
  const scale = targetSize / maxSpan;
  clone.scale.setScalar(scale);
  clone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

  const blueprintMat = blueprintMode
    ? new THREE.MeshStandardMaterial({
        color: C.cyan,
        emissive: C.cyan,
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.34,
        roughness: 0.4,
        metalness: 0.1,
        wireframe: false,
      })
    : null;

  clone.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = !blueprintMode;
      obj.receiveShadow = !blueprintMode;
      if (blueprintMat) {
        obj.material = blueprintMat;
      }
    }
  });

  return clone;
}

function RealBuildingMesh({
  url,
  blueprintMode,
  targetSize = 1.28,
}: {
  url: string;
  blueprintMode: boolean;
  targetSize?: number;
}) {
  const gltf = useModel(url);
  const prepared = useMemo(
    () => prepareMiniatureModel(gltf.scene, targetSize, blueprintMode),
    [gltf.scene, targetSize, blueprintMode],
  );
  return <primitive object={prepared} />;
}

/** Real 3D Hauler Cart driving smoothly along the unlocked valley road. */
function DrivingHauler({
  curve,
  activeProgress,
}: {
  curve: THREE.CatmullRomCurve3 | null;
  activeProgress: number;
}) {
  const gltf = useModel(ASSETS.props.cart);
  const cartObj = useMemo(() => prepareMiniatureModel(gltf.scene, 0.62, false), [gltf.scene]);
  const groupRef = useRef<THREE.Group>(null);
  const pos = useMemo(() => new THREE.Vector3(), []);
  const ahead = useMemo(() => new THREE.Vector3(), []);

  useFrame((state) => {
    if (!groupRef.current || !curve || activeProgress <= 0.02) return;
    const t = state.clock.elapsedTime * 0.085;
    // Ping-pong smoothly along the unlocked portion of the valley road
    const cycle = t % 2;
    const rawU = cycle <= 1 ? cycle : 2 - cycle;
    const u = Math.max(0.01, Math.min(0.99, rawU * activeProgress));
    const dir = cycle <= 1 ? 0.012 : -0.012;
    const uAhead = Math.max(0.005, Math.min(0.995, u + dir));

    curve.getPointAt(u, pos);
    curve.getPointAt(uAhead, ahead);
    groupRef.current.position.set(pos.x, pos.y + 0.03, pos.z);
    groupRef.current.lookAt(ahead.x, pos.y + 0.03, ahead.z);
  });

  if (!curve || activeProgress <= 0.02) return null;

  return (
    <group ref={groupRef}>
      <primitive object={cartObj} />
      <pointLight position={[0, 0.4, 0.25]} intensity={0.65} distance={2.2} color={C.amber} />
    </group>
  );
}

/** Sculpted architectural diorama island with terraced plateau, water channel, and roadbed. */
function ValleyDioramaBase({ masteryRatio }: { masteryRatio: number }) {
  return (
    <group>
      {/* Architectural dark slate maquette plinth */}
      <mesh position={[0, -0.52, 0]} receiveShadow castShadow>
        <boxGeometry args={[15.0, 0.84, 9.2]} />
        <meshStandardMaterial color={C.ink} roughness={0.85} metalness={0.18} />
      </mesh>
      {/* Brushed steel bevel collar */}
      <mesh position={[0, -0.06, 0]}>
        <boxGeometry args={[15.16, 0.08, 9.36]} />
        <meshStandardMaterial color={C.steelDark} roughness={0.5} metalness={0.42} />
      </mesh>

      {/* Main olive valley earth slab */}
      <mesh position={[0, 0.14, 0]} receiveShadow>
        <boxGeometry args={[14.4, 0.28, 8.6]} />
        <meshStandardMaterial color={C.grass} roughness={0.94} />
      </mesh>

      {/* Upper northern plateau + concrete retaining wall */}
      <mesh position={[0.1, 0.42, -2.15]} receiveShadow castShadow>
        <boxGeometry args={[13.2, 0.28, 3.6]} />
        <meshStandardMaterial color={C.dirt} roughness={0.94} />
      </mesh>
      <mesh position={[0.1, 0.48, -2.2]} receiveShadow>
        <boxGeometry args={[12.8, 0.18, 3.25]} />
        <meshStandardMaterial color={C.grass} roughness={0.95} />
      </mesh>
      <mesh position={[0.1, 0.39, -0.34]} receiveShadow castShadow>
        <boxGeometry args={[13.25, 0.3, 0.16]} />
        <meshStandardMaterial color={C.concreteMid} roughness={0.82} />
      </mesh>

      {/* Water canal shimmering brighter as mastery grows */}
      <mesh position={[-0.4, 0.286, 1.45]} rotation={[0, -0.2, 0]} receiveShadow>
        <boxGeometry args={[14.0, 0.03, 0.68]} />
        <meshStandardMaterial
          color={C.teal}
          emissive={C.cyan}
          emissiveIntensity={0.08 + masteryRatio * 0.22}
          roughness={0.22}
          metalness={0.28}
        />
      </mesh>

      {/* Two precast concrete canal bridges */}
      <mesh position={[-1.0, 0.33, 1.56]} rotation={[0, -0.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.15, 0.09, 0.92]} />
        <meshStandardMaterial color={C.concreteLight} roughness={0.82} />
      </mesh>
      <mesh position={[2.5, 0.33, 0.85]} rotation={[0, -0.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.05, 0.09, 0.92]} />
        <meshStandardMaterial color={C.concreteLight} roughness={0.82} />
      </mesh>
    </group>
  );
}

/** Energy conduits + traveling light pulses between unlocked landmarks. */
function EnergyNetwork({
  positions,
  skills,
  replayStep,
}: {
  positions: THREE.Vector3[];
  skills: SkillRow[];
  replayStep: number | null;
}) {
  const pulseRefs = useRef<Array<THREE.Mesh | null>>([]);

  const segments = useMemo(() => {
    const list: Array<{
      curve: THREE.CatmullRomCurve3;
      geometry: THREE.TubeGeometry;
      powered: boolean;
      color: string;
    }> = [];
    for (let i = 0; i < positions.length - 1; i += 1) {
      const a = positions[i];
      const b = positions[i + 1];
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      mid.y = Math.max(a.y, b.y) + 0.09;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(a.x, a.y + 0.05, a.z),
        mid,
        new THREE.Vector3(b.x, b.y + 0.05, b.z),
      ]);
      const geometry = new THREE.TubeGeometry(curve, 18, 0.048, 8, false);
      const currLevel = skills[i]?.level ?? 'upcoming';
      const nextLevel = skills[i + 1]?.level ?? 'upcoming';
      const withinReplay = replayStep === null || i + 1 <= replayStep;
      const powered = withinReplay && currLevel !== 'upcoming' && nextLevel !== 'upcoming';
      const color =
        currLevel === 'independent' && nextLevel === 'independent' ? C.green : powered ? C.amber : C.asphalt;
      list.push({ curve, geometry, powered, color });
    }
    return list;
  }, [positions, skills, replayStep]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    for (let i = 0; i < segments.length; i += 1) {
      const seg = segments[i];
      const mesh = pulseRefs.current[i];
      if (!mesh || !seg.powered) continue;
      const u = (t * 0.45 + i * 0.21) % 1;
      seg.curve.getPointAt(u, mesh.position);
    }
  });

  return (
    <group>
      {segments.map((seg, idx) => (
        <group key={idx}>
          <mesh geometry={seg.geometry}>
            <meshStandardMaterial
              color={seg.color}
              emissive={seg.powered ? seg.color : C.ink}
              emissiveIntensity={seg.powered ? 0.65 : 0}
              roughness={0.45}
              metalness={0.28}
            />
          </mesh>
          {seg.powered && (
            <mesh
              ref={(el) => {
                pulseRefs.current[idx] = el;
              }}
            >
              <sphereGeometry args={[0.08, 10, 10]} />
              <meshBasicMaterial color={C.concreteLight} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

function RealLandmarkStation({
  skill,
  index,
  position,
  selected,
  revealed,
  justActivated,
  onSelect,
}: {
  skill: SkillRow;
  index: number;
  position: THREE.Vector3;
  selected: boolean;
  revealed: boolean;
  justActivated: boolean;
  onSelect: (id: string) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const ringRef = useRef<THREE.Mesh>(null);
  const modelWrapRef = useRef<THREE.Group>(null);
  const shockRef = useRef<THREE.Mesh>(null);
  const shockTimer = useRef(0);

  const isConstructed = revealed && skill.level !== 'upcoming';
  const accent = isConstructed ? accentForLevel(skill.level) : C.cyan;
  const url = SKILL_BUILDING_URLS[skill.id] ?? ASSETS.buildings.hub;

  useEffect(() => {
    if (justActivated) shockTimer.current = 1;
  }, [justActivated]);

  useFrame((state, delta) => {
    if (ringRef.current) {
      const pulse = 1 + Math.sin(state.clock.elapsedTime * 3.8) * 0.06;
      ringRef.current.scale.set(pulse, pulse, 1);
    }
    if (modelWrapRef.current) {
      const targetScale = isConstructed ? 1 : 0.88;
      const cur = modelWrapRef.current.scale.x;
      const next = THREE.MathUtils.lerp(cur, targetScale, Math.min(1, delta * 6));
      modelWrapRef.current.scale.set(next, next, next);
    }
    if (shockRef.current) {
      if (shockTimer.current > 0) {
        shockTimer.current = Math.max(0, shockTimer.current - delta * 1.35);
        const progress = 1 - shockTimer.current;
        const s = 0.7 + progress * 2.1;
        shockRef.current.scale.set(s, s, 1);
        const mat = shockRef.current.material as THREE.MeshBasicMaterial;
        mat.opacity = shockTimer.current * 0.85;
        shockRef.current.visible = true;
      } else {
        shockRef.current.visible = false;
      }
    }
  });

  const codeNumber = String(index + 1).padStart(2, '0');

  return (
    <group
      position={position}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(skill.id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Concrete foundation pad */}
      <mesh position={[0, 0.05, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[0.78, 0.86, 0.1, 8]} />
        <meshStandardMaterial color={selected ? C.concreteLight : C.concreteMid} roughness={0.84} />
      </mesh>

      {/* Powered perimeter trim ring */}
      {isConstructed && (
        <mesh position={[0, 0.11, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.74, 0.82, 24]} />
          <meshBasicMaterial color={accent} side={THREE.DoubleSide} transparent opacity={0.78} />
        </mesh>
      )}

      {/* Selection / hover reticle */}
      {(selected || hovered) && (
        <mesh ref={ringRef} position={[0, 0.125, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.9, 1.03, 32]} />
          <meshBasicMaterial
            color={selected ? C.cyan : accent}
            side={THREE.DoubleSide}
            transparent
            opacity={0.95}
          />
        </mesh>
      )}

      {/* Time-lapse activation shockwave ring */}
      <mesh ref={shockRef} position={[0, 0.16, 0]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.72, 0.88, 32]} />
        <meshBasicMaterial color={accent} side={THREE.DoubleSide} transparent opacity={0} />
      </mesh>

      {/* Real REBOOT 3D GLB Building (Blueprint Hologram if upcoming, Solid if learned/independent) */}
      <group ref={modelWrapRef} position={[0, 0.1, 0]}>
        <Suspense fallback={null}>
          <RealBuildingMesh url={url} blueprintMode={!isConstructed} targetSize={1.32} />
        </Suspense>
      </group>

      {/* Subtle warm light glow on independent mastery landmarks */}
      {isConstructed && skill.level === 'independent' && (
        <pointLight position={[0, 1.25, 0]} intensity={0.85} distance={2.8} color={C.green} />
      )}

      {/* Clean minimal drafting pin */}
      <Html
        position={[0, 1.65, 0]}
        center
        distanceFactor={13}
        zIndexRange={[10, 0]}
        style={{ pointerEvents: 'auto' }}
      >
        <button
          type="button"
          className={`atlas-pin level-${isConstructed ? skill.level : 'upcoming'}${selected ? ' is-selected' : ''}${hovered ? ' is-hovered' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(skill.id);
          }}
        >
          <span className="atlas-pin-num">{codeNumber}</span>
          {(selected || hovered) && <span className="atlas-pin-label">{skill.titleAr}</span>}
        </button>
      </Html>
    </group>
  );
}

function AtlasScene({
  skills,
  selectedId,
  onSelect,
  tourActive,
  resetSignal,
  replayStep,
}: {
  skills: SkillRow[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  tourActive: boolean;
  resetSignal: number;
  replayStep: number | null;
}) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const positions = useMemo(() => computeLandmarkPositions(skills.length), [skills.length]);
  const desiredTarget = useMemo(() => new THREE.Vector3(0, 0.45, 0), []);
  const lastResetRef = useRef(resetSignal);

  const roadCurve = useMemo(() => {
    if (positions.length < 2) return null;
    return new THREE.CatmullRomCurve3(positions.map((p) => new THREE.Vector3(p.x, p.y + 0.06, p.z)));
  }, [positions]);

  const unlockedCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < skills.length; i += 1) {
      const withinReplay = replayStep === null || i <= replayStep;
      if (withinReplay && skills[i].level !== 'upcoming') count += 1;
    }
    return count;
  }, [skills, replayStep]);

  const masteryRatio = unlockedCount / Math.max(1, skills.length);

  // Furthest unlocked station index for the driving hauler range
  const furthestUnlockedIdx = useMemo(() => {
    let maxIdx = 0;
    for (let i = 0; i < skills.length; i += 1) {
      const withinReplay = replayStep === null || i <= replayStep;
      if (withinReplay && skills[i].level !== 'upcoming') maxIdx = i;
    }
    return maxIdx;
  }, [skills, replayStep]);

  const activeRoadFraction = skills.length > 1 ? furthestUnlockedIdx / (skills.length - 1) : 0;

  useFrame((state, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    if (lastResetRef.current !== resetSignal) {
      lastResetRef.current = resetSignal;
      state.camera.position.set(0, 8.2, 12.6);
      desiredTarget.set(0, 0.45, 0);
      controls.target.copy(desiredTarget);
      controls.update();
      return;
    }

    const focusIdx =
      replayStep !== null ? Math.min(replayStep, positions.length - 1) : skills.findIndex((s) => s.id === selectedId);

    if ((!tourActive || replayStep !== null) && focusIdx >= 0 && positions[focusIdx]) {
      desiredTarget.set(positions[focusIdx].x * 0.52, 0.55, positions[focusIdx].z * 0.52);
    } else {
      desiredTarget.set(0, 0.45, 0);
    }
    controls.target.lerp(desiredTarget, Math.min(1, delta * 3.5));
    controls.update();
  });

  // Dynamic sunlight warms up as the valley comes back to life
  const sunIntensity = 1.05 + masteryRatio * 1.15;

  return (
    <>
      <ambientLight intensity={0.42 + masteryRatio * 0.28} color={STYLE_TOKENS.lighting.hemisphere.sky} />
      <hemisphereLight
        args={[STYLE_TOKENS.lighting.hemisphere.sky, STYLE_TOKENS.lighting.hemisphere.ground, 0.65 + masteryRatio * 0.35]}
      />
      <directionalLight
        position={[-7.5, 14, 8.5]}
        intensity={sunIntensity}
        color={STYLE_TOKENS.lighting.key.color}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
      <directionalLight position={[9, 6, -6]} intensity={0.45} color={C.cyan} />

      <ValleyDioramaBase masteryRatio={masteryRatio} />
      <EnergyNetwork positions={positions} skills={skills} replayStep={replayStep} />

      <Suspense fallback={null}>
        <DrivingHauler curve={roadCurve} activeProgress={activeRoadFraction} />
      </Suspense>

      {skills.map((skill, idx) => {
        const revealed = replayStep === null || idx <= replayStep;
        const justActivated = replayStep !== null && idx === replayStep && skill.level !== 'upcoming';
        return (
          <RealLandmarkStation
            key={skill.id}
            skill={skill}
            index={idx}
            position={positions[idx]}
            selected={skill.id === selectedId}
            revealed={revealed}
            justActivated={justActivated}
            onSelect={onSelect}
          />
        );
      })}

      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        enableDamping
        dampingFactor={0.07}
        autoRotate={tourActive && replayStep === null}
        autoRotateSpeed={0.5}
        minDistance={6.6}
        maxDistance={18.5}
        minPolarAngle={0.36}
        maxPolarAngle={Math.PI / 2.28}
      />
    </>
  );
}

class AtlasErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) {
      return (
        <div className="atlas-fallback">
          تعذّر تشغيل المجسم ثلاثي الأبعاد على هذا الجهاز — يمكنك استعراض التقرير من تبويب التحليل والكود.
        </div>
      );
    }
    return this.props.children;
  }
}

export function ReportSkillMap3D({
  skills,
  selectedId,
  onSelect,
  tourActive,
  resetSignal,
  replayStep,
}: ReportSkillMap3DProps) {
  return (
    <AtlasErrorBoundary>
      <div className="atlas-canvas-wrap" aria-label="أطلس وادي REBOOT ثلاثي الأبعاد التفاعلي">
        <Canvas
          shadows
          dpr={[1, 2]}
          camera={{ position: [0, 8.2, 12.6], fov: 35 }}
          gl={{ antialias: true, alpha: true, powerPreference: 'default' }}
        >
          <AtlasScene
            skills={skills}
            selectedId={selectedId}
            onSelect={onSelect}
            tourActive={tourActive}
            resetSignal={resetSignal}
            replayStep={replayStep}
          />
        </Canvas>
      </div>
    </AtlasErrorBoundary>
  );
}
