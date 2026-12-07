import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { configureMeshoptLoader } from '../../render/gltfLoader';
import { STYLE_TOKENS } from '../../style/tokens';

const THUMB_CACHE = new Map<string, string>();
const IN_FLIGHT = new Map<string, Promise<string | null>>();

let sharedRenderer: THREE.WebGLRenderer | null = null;
let sharedScene: THREE.Scene | null = null;
let sharedCam: THREE.OrthographicCamera | null = null;
let renderQueue: Promise<void> = Promise.resolve();

function ensureOffscreenRig() {
  if (typeof document === 'undefined') return null;
  if (!sharedRenderer) {
    try {
      sharedRenderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: true,
      });
      sharedRenderer.setSize(200, 170);
      sharedRenderer.setPixelRatio(1);
      sharedRenderer.outputColorSpace = THREE.SRGBColorSpace;
      sharedRenderer.toneMapping = THREE.ACESFilmicToneMapping;
      sharedRenderer.toneMappingExposure = 1.08;
    } catch {
      return null;
    }
  }
  if (!sharedScene) {
    sharedScene = new THREE.Scene();
    const { lighting } = STYLE_TOKENS;
    sharedScene.add(new THREE.AmbientLight(lighting.ambient.color, lighting.ambient.intensity * 1.1));
    sharedScene.add(
      new THREE.HemisphereLight(
        lighting.hemisphere.sky,
        lighting.hemisphere.ground,
        lighting.hemisphere.intensity * 1.1,
      ),
    );
    const key = new THREE.DirectionalLight(lighting.key.color, lighting.key.intensity * 1.15);
    const [dx, dy, dz] = lighting.key.direction;
    key.position.set(dx * 25, dy * 25, dz * 25);
    sharedScene.add(key);

    const fill = new THREE.DirectionalLight(lighting.hemisphere.ground, 0.45);
    fill.position.set(-dx * 15, dy * 10, -dz * 15);
    sharedScene.add(fill);
  }
  if (!sharedCam) {
    sharedCam = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 200);
  }
  return { renderer: sharedRenderer, scene: sharedScene, cam: sharedCam };
}

function renderGlbThumbnail(url: string): Promise<string | null> {
  const cached = THUMB_CACHE.get(url);
  if (cached) return Promise.resolve(cached);
  const existing = IN_FLIGHT.get(url);
  if (existing) return existing;

  const job = new Promise<string | null>((resolve) => {
    renderQueue = renderQueue.then(async () => {
      if (THUMB_CACHE.has(url)) {
        resolve(THUMB_CACHE.get(url)!);
        return;
      }
      const rig = ensureOffscreenRig();
      if (!rig) {
        resolve(null);
        return;
      }

      const loader = new GLTFLoader();
      configureMeshoptLoader(loader);
      try {
        const gltf = await loader.loadAsync(url);
        const root = gltf.scene;
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const center = new THREE.Vector3();
        const size = new THREE.Vector3();
        box.getCenter(center);
        box.getSize(size);

        root.position.sub(center);
        rig.scene.add(root);

        const radius = Math.max(1.2, size.length() * 0.5);
        const elev = (STYLE_TOKENS.camera.elevationDeg * Math.PI) / 180;
        const azim = (45 * Math.PI) / 180;
        const dist = 42;
        rig.cam.position.set(
          dist * Math.cos(elev) * Math.cos(azim),
          dist * Math.sin(elev),
          dist * Math.cos(elev) * Math.sin(azim),
        );
        rig.cam.lookAt(0, 0, 0);

        const halfH = radius * 0.92;
        const aspect = 200 / 170;
        rig.cam.left = -halfH * aspect;
        rig.cam.right = halfH * aspect;
        rig.cam.top = halfH;
        rig.cam.bottom = -halfH;
        rig.cam.updateProjectionMatrix();

        rig.renderer.clear();
        rig.renderer.render(rig.scene, rig.cam);
        const dataUrl = rig.renderer.domElement.toDataURL('image/png');
        rig.scene.remove(root);

        root.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose();
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) m?.dispose();
          }
        });

        THUMB_CACHE.set(url, dataUrl);
        resolve(dataUrl);
      } catch {
        resolve(null);
      } finally {
        IN_FLIGHT.delete(url);
      }
    });
  });

  IN_FLIGHT.set(url, job);
  return job;
}

export function ModelThumbnail({
  modelUrl,
  alt,
  fallbackLabel,
}: {
  modelUrl: string;
  alt: string;
  fallbackLabel: string;
}) {
  const [src, setSrc] = useState<string | null>(() => THUMB_CACHE.get(modelUrl) ?? null);
  const resolvedSrc = THUMB_CACHE.get(modelUrl) ?? src;

  useEffect(() => {
    if (THUMB_CACHE.has(modelUrl)) return;
    let active = true;
    void renderGlbThumbnail(modelUrl).then((res) => {
      if (active && res) setSrc(res);
    });
    return () => {
      active = false;
    };
  }, [modelUrl]);

  if (!resolvedSrc) {
    return (
      <div className="shop-thumb-fallback" aria-label={alt}>
        <span>{fallbackLabel}</span>
      </div>
    );
  }
  return <img className="shop-thumb-img" src={resolvedSrc} alt={alt} draggable={false} />;
}
