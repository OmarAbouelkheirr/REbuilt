import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { configureMeshoptLoader } from '../../render/gltfLoader';
import { STYLE_TOKENS } from '../../style/tokens';
import { BUILDING_DEFS, type BuildingType } from '../sim/defs';
import { buildFloodlightScene } from '../scene/floodlightMesh';
import { buildHydroFarmScene } from '../scene/hydroFarmMesh';
import { buildingUrl } from '../scene/models';
import { BUILDING_ICON } from './iconMaps';
import { Icon } from './Icons';

const THUMB_CACHE = new Map<BuildingType, string>();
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

async function renderBuildingThumb(type: BuildingType): Promise<string | null> {
  const cached = THUMB_CACHE.get(type);
  if (cached) return cached;

  const renderer = getRenderer();
  if (!renderer) return null;

  const def = BUILDING_DEFS[type];
  let obj: THREE.Object3D;
  if (type === 'farm') {
    obj = buildHydroFarmScene();
  } else if (type === 'lamp') {
    obj = buildFloodlightScene();
  } else {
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
  const maxSpan = Math.max(size.x, size.y, size.z, 2);

  const aspect = 320 / 220;
  const frustum = maxSpan * 0.78;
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
  THUMB_CACHE.set(type, dataUrl);
  return dataUrl;
}

/** Cached 3D isometric snapshot of a building for the Library / Field Manual. */
export function BuildingThumbnail({ type, label }: { type: BuildingType; label: string }) {
  const [loaded, setLoaded] = useState<{ type: BuildingType; url: string } | null>(null);
  const cached = THUMB_CACHE.get(type) ?? null;
  const src = cached ?? (loaded?.type === type ? loaded.url : null);

  useEffect(() => {
    if (THUMB_CACHE.has(type)) return;
    let alive = true;
    void renderBuildingThumb(type)
      .then((url) => {
        if (alive && url) setLoaded({ type, url });
      })
      .catch(() => {
        /* fallback icon stays visible */
      });
    return () => {
      alive = false;
    };
  }, [type]);

  return (
    <div className="lib-thumb" aria-hidden="true">
      {src ? (
        <img src={src} alt={label} />
      ) : (
        <span className="lib-thumb-fallback">
          <Icon name={BUILDING_ICON[type] ?? 'build'} size={42} />
        </span>
      )}
    </div>
  );
}
