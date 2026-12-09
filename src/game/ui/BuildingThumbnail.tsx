import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { configureMeshoptLoader } from '../../render/gltfLoader';
import { STYLE_TOKENS } from '../../style/tokens';
import { BUILDING_DEFS, type BuildingType } from '../sim/defs';
import { buildFloodlightScene } from '../scene/floodlightMesh';
import { buildHydroFarmScene } from '../scene/hydroFarmMesh';
import { ASSETS, buildingUrl, clonePart } from '../scene/models';
import { BUILDING_ICON } from './iconMaps';
import { Icon, type IconName } from './Icons';

export type ThumbKind = BuildingType | 'cart' | 'scrap' | 'supply' | 'kit';

const THUMB_CACHE = new Map<ThumbKind, string>();
let sharedRenderer: THREE.WebGLRenderer | null = null;
let sharedLoader: GLTFLoader | null = null;

function getLoader(): GLTFLoader {
  if (!sharedLoader) {
    sharedLoader = new GLTFLoader();
    configureMeshoptLoader(sharedLoader);
  }
  return sharedLoader;
}

function getRenderer(): THREE.WebGLRenderer | null {
  if (sharedRenderer) return sharedRenderer;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 220;
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setSize(320, 220, false);
    r.setPixelRatio(1);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = STYLE_TOKENS.lighting.exposure;
    sharedRenderer = r;
    return r;
  } catch {
    return null;
  }
}

async function renderModelThumb(kind: ThumbKind): Promise<string | null> {
  const cached = THUMB_CACHE.get(kind);
  if (cached) return cached;

  const renderer = getRenderer();
  if (!renderer) return null;

  let obj: THREE.Object3D;
  if (kind === 'farm') {
    obj = buildHydroFarmScene();
  } else if (kind === 'lamp') {
    obj = buildFloodlightScene();
  } else if (kind === 'cart') {
    const gltf = await getLoader().loadAsync(ASSETS.props.cart);
    obj = gltf.scene.clone(true);
  } else if (kind === 'scrap' || kind === 'supply' || kind === 'kit') {
    const gltf = await getLoader().loadAsync(ASSETS.props.resources);
    const partName =
      kind === 'scrap' ? 'res_scrap_metal' : kind === 'supply' ? 'res_supply_crate' : 'res_repair_kit';
    const g = new THREE.Group();
    const p1 = clonePart(gltf.scene, partName);
    g.add(p1);
    if (kind === 'scrap') {
      p1.rotation.set(0.18, 0.3, -0.12);
      const p2 = clonePart(gltf.scene, partName);
      p2.position.set(0.32, 0.16, -0.18);
      p2.rotation.set(-0.22, 1.35, 0.16);
      g.add(p2);
      const p3 = clonePart(gltf.scene, partName);
      p3.position.set(-0.26, 0.24, 0.2);
      p3.rotation.set(0.28, 2.5, -0.2);
      g.add(p3);
    }
    obj = g;
  } else {
    const def = BUILDING_DEFS[kind];
    const gltf = await getLoader().loadAsync(buildingUrl(def.model));
    obj = gltf.scene.clone(true);
  }

  const scene = new THREE.Scene();
  const hemi = new THREE.HemisphereLight(
    STYLE_TOKENS.lighting.hemisphere.sky,
    STYLE_TOKENS.lighting.hemisphere.ground,
    1.15,
  );
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(STYLE_TOKENS.lighting.key.color, 2.2);
  sun.position.set(16, 26, 18);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(STYLE_TOKENS.lighting.ambient.color, 0.7);
  fill.position.set(-14, 10, -12);
  scene.add(fill);
  scene.add(obj);

  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const maxSpan = Math.max(size.x, size.y, size.z, 0.25);

  const aspect = 320 / 220;
  // Proportional framing: buildings fill frame, trucks slightly smaller, props clearly readable yet smaller than buildings
  const scaleFactor =
    kind === 'scrap'
      ? 0.72
      : kind === 'supply' || kind === 'kit'
        ? 0.86
        : kind === 'cart'
          ? 0.74
          : 0.62;
  const frustum = maxSpan * scaleFactor;
  const cam = new THREE.OrthographicCamera(
    -frustum * aspect,
    frustum * aspect,
    frustum,
    -frustum,
    0.1,
    300,
  );
  const dist = maxSpan * 3.2;
  cam.position.set(center.x + dist * 0.72, center.y + dist * 0.62, center.z + dist * 0.72);
  cam.lookAt(center.x, center.y - size.y * 0.06, center.z);
  cam.updateProjectionMatrix();

  renderer.clear();
  renderer.render(scene, cam);
  const dataUrl = renderer.domElement.toDataURL('image/png');
  THUMB_CACHE.set(kind, dataUrl);
  return dataUrl;
}

const FALLBACK_ICON: Record<string, IconName> = {
  ...BUILDING_ICON,
  cart: 'hauler',
  scrap: 'materials',
  supply: 'food',
  kit: 'repairKits',
};

/** Frameless cached 3D isometric model image for diagrams & storyboards. */
export function ModelThumb({
  kind,
  label,
  className = 'vf-model-img',
}: {
  kind: ThumbKind;
  label: string;
  className?: string;
}) {
  const [loaded, setLoaded] = useState<{ kind: ThumbKind; url: string } | null>(null);
  const cached = THUMB_CACHE.get(kind) ?? null;
  const src = cached ?? (loaded?.kind === kind ? loaded.url : null);

  useEffect(() => {
    if (THUMB_CACHE.has(kind)) return;
    let alive = true;
    void renderModelThumb(kind)
      .then((url) => {
        if (alive && url) setLoaded({ kind, url });
      })
      .catch(() => {
        /* fallback stays visible */
      });
    return () => {
      alive = false;
    };
  }, [kind]);

  if (src) return <img className={className} src={src} alt={label} />;
  return (
    <span className="vf-model-fallback" aria-label={label}>
      <Icon name={FALLBACK_ICON[kind] ?? 'build'} size={36} />
    </span>
  );
}

/** Cached 3D isometric snapshot of a building for the Library / Field Manual. */
export function BuildingThumbnail({ type, label }: { type: BuildingType; label: string }) {
  return (
    <div className="lib-thumb" aria-hidden="true">
      <ModelThumb kind={type} label={label} className="" />
    </div>
  );
}
