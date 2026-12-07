import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as cloneWithSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { configureMeshoptLoader } from '../../render/gltfLoader';
import gameAssets from '../content/gameAssets.json';
import type { BuildingModel } from '../sim/defs';

export interface LoadedGltf {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

export const ASSETS = gameAssets;

export function buildingUrl(model: BuildingModel): string {
  return (gameAssets.buildings as Record<string, string>)[model];
}

export function characterUrl(id: string): string {
  const chars = gameAssets.characters as Record<string, string>;
  return chars[id] ?? chars['p3-survivor-male'];
}

/** Loads one GLB through the shared meshopt-enabled loader (suspends while loading). */
export function useModel(url: string): LoadedGltf {
  return useGLTF(url, false, false, configureMeshoptLoader) as unknown as LoadedGltf;
}

export function preloadGameModels(): void {
  const urls = [
    ...Object.values(gameAssets.buildings),
    ...Object.values(gameAssets.props),
    gameAssets.characters['p3-programmer-hero'],
  ];
  for (const u of urls) useGLTF.preload(u, false, false, configureMeshoptLoader);
}

export function cloneScene(src: THREE.Object3D): THREE.Object3D {
  return cloneWithSkeleton(src);
}

/** Clones a named sub-node of a kit, re-centred at the origin. */
export function clonePart(kit: THREE.Object3D, name: string): THREE.Object3D {
  const node = kit.getObjectByName(name);
  if (!node) return new THREE.Group();
  const c = node.clone(true);
  c.position.set(0, 0, 0);
  c.rotation.set(0, 0, 0);
  return c;
}

/** Measures an object's local bounds (cached per object). */
const BOUNDS_CACHE = new WeakMap<THREE.Object3D, THREE.Box3>();
export function boundsOf(obj: THREE.Object3D): THREE.Box3 {
  let b = BOUNDS_CACHE.get(obj);
  if (!b) {
    obj.updateMatrixWorld(true);
    b = new THREE.Box3().setFromObject(obj);
    BOUNDS_CACHE.set(obj, b);
  }
  return b;
}

/** Makes every material of an object a translucent tinted ghost (for placement and rewind previews). */
export function ghostify(
  obj: THREE.Object3D,
  color: THREE.ColorRepresentation,
  opacity = 0.45,
): THREE.Material[] {
  const mats: THREE.Material[] = [];
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  mats.push(mat);
  obj.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.material = mat;
      o.castShadow = false;
      o.receiveShadow = false;
      o.raycast = () => undefined;
    }
  });
  return mats;
}
