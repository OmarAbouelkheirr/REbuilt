import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyRebootSurfaceStyle } from '../../render/outlines';
import { cloneScene } from './models';

/**
 * Draw-call reduction for kit-bashed models (buildings, the construction site).
 *
 * A building GLB is hundreds of small meshes. Here a model is prepared once per type: outlines and
 * shadow flags are applied exactly as before, then every static mesh that shares a material,
 * shadow flags and vertex layout is baked into one mesh. Animated nodes (fans, dishes) and
 * everything under them stay untouched so their clips still play. The result looks identical
 * and draws in a few dozen calls instead of several hundred.
 */

/** Name of a merged outline shell (all of a model's static outlines in one mesh). */
export const MERGED_OUTLINE = '__reboot_outline_merged';
const OUTLINE = '__reboot_outline';

export interface SurfaceOptions {
  outlineThickness: number;
  shadowMinRadius: number;
}

const templates = new WeakMap<object, Map<string, THREE.Object3D>>();

/**
 * Returns the merged template for `key` (a loaded scene, or any stable object for procedural
 * models), building it on first use. Clone it with `cloneScene` per instance.
 */
export function mergedTemplate(
  key: object,
  build: () => THREE.Object3D,
  animations: readonly THREE.AnimationClip[],
  opts: SurfaceOptions,
  pinned?: Pinned,
): THREE.Object3D {
  let byOpts = templates.get(key);
  if (!byOpts) {
    byOpts = new Map();
    templates.set(key, byOpts);
  }
  const optKey = `${opts.outlineThickness}:${opts.shadowMinRadius}`;
  let t = byOpts.get(optKey);
  if (!t) {
    t = buildTemplate(build(), animations, opts, pinned);
    byOpts.set(optKey, t);
  }
  return t;
}

/** Shows or hides a model's outline shells (merged and per-node). */
export function setOutlinesVisible(root: THREE.Object3D, visible: boolean): void {
  root.traverse((o) => {
    if (o.name === OUTLINE || o.name === MERGED_OUTLINE) o.visible = visible;
  });
}

function animatedNodeNames(animations: readonly THREE.AnimationClip[]): Set<string> {
  const names = new Set<string>();
  for (const clip of animations) {
    for (const track of clip.tracks) {
      const { nodeName } = THREE.PropertyBinding.parseTrackName(track.name);
      if (nodeName) names.add(THREE.PropertyBinding.sanitizeNodeName(nodeName));
    }
  }
  return names;
}

/** Nodes that move on their own (animation clips, or code via `pinned`) and so are never baked. */
type Pinned = (n: THREE.Object3D) => boolean;

function pinnedBy(animated: Set<string>, extra?: Pinned): Pinned {
  return (n) =>
    animated.has(n.name) || animated.has(THREE.PropertyBinding.sanitizeNodeName(n.name)) || !!extra?.(n);
}

/**
 * The node a mesh moves with: its nearest animated ancestor, or the root. Meshes are merged per
 * anchor and the merged mesh is attached to it, so animated parts keep moving as one piece.
 */
function anchorOf(o: THREE.Object3D, root: THREE.Object3D, pinned: Pinned): THREE.Object3D {
  for (let n: THREE.Object3D | null = o.parent; n && n !== root; n = n.parent) {
    if (pinned(n)) return n;
  }
  return root;
}

/** A float, non-interleaved copy of `geo` (quantized meshopt attributes cannot be transformed). */
function floatGeometry(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(geo.attributes)) {
    const a = attr as THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
    const size = a.itemSize;
    const arr = new Float32Array(a.count * size);
    for (let i = 0; i < a.count; i++) {
      for (let c = 0; c < size; c++) arr[i * size + c] = a.getComponent(i, c);
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  if (geo.index) out.setIndex(new THREE.BufferAttribute(geo.index.array.slice(), 1));
  return out;
}

function layoutKey(geo: THREE.BufferGeometry): string {
  return (
    Object.entries(geo.attributes)
      .map(([n, a]) => `${n}${a.itemSize}`)
      .sort()
      .join(',') + (geo.index ? '|i' : '|n')
  );
}

function canMerge(o: THREE.Object3D): o is THREE.Mesh {
  if (!(o instanceof THREE.Mesh)) return false;
  if (o instanceof THREE.SkinnedMesh || o instanceof THREE.InstancedMesh) return false;
  if (Array.isArray(o.material)) return false;
  const g = o.geometry as THREE.BufferGeometry;
  if (!g?.attributes?.position) return false;
  if (Object.keys(g.morphAttributes).length > 0) return false;
  return true;
}

/** Dev-only A/B switch: `?nomerge` keeps models unmerged to compare the look. */
const SKIP_MERGE =
  import.meta.env.DEV &&
  typeof location !== 'undefined' &&
  new URLSearchParams(location.search).has('nomerge');

function buildTemplate(
  root: THREE.Object3D,
  animations: readonly THREE.AnimationClip[],
  opts: SurfaceOptions,
  extraPinned?: Pinned,
): THREE.Object3D {
  // Same outline shells and shadow flags the per-instance path used to add.
  applyRebootSurfaceStyle(root, true, opts);
  if (SKIP_MERGE) return root;
  root.updateMatrixWorld(true);
  const pinned = pinnedBy(animatedNodeNames(animations), extraPinned);
  const toAnchor = new THREE.Matrix4();
  const rel = new THREE.Matrix4();

  const groups = new Map<
    string,
    {
      anchor: THREE.Object3D;
      material: THREE.Material;
      cast: boolean;
      receive: boolean;
      outline: boolean;
      geos: THREE.BufferGeometry[];
    }
  >();
  const merged: THREE.Mesh[] = [];
  root.traverse((o) => {
    // An animated mesh keeps its own node (its clip moves it); its children merge onto it.
    if (o === root || !canMerge(o) || pinned(o)) return;
    const anchor = anchorOf(o, root, pinned);
    toAnchor.copy(anchor.matrixWorld).invert();
    rel.multiplyMatrices(toAnchor, o.matrixWorld);
    // A mirrored transform would flip triangle winding inside the merged mesh.
    if (rel.determinant() < 0) return;
    const geo = floatGeometry(o.geometry);
    geo.applyMatrix4(rel);
    const mat = o.material as THREE.Material;
    const outline = o.name === OUTLINE;
    const key = `${anchor.uuid}|${mat.uuid}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}|${layoutKey(geo)}`;
    let g = groups.get(key);
    if (!g) {
      g = { anchor, material: mat, cast: o.castShadow, receive: o.receiveShadow, outline, geos: [] };
      groups.set(key, g);
    }
    g.geos.push(geo);
    merged.push(o);
  });

  // Take the merged sources out of the tree, keeping any unmerged children (animated nodes) in place.
  for (const m of merged) {
    const parent = m.parent;
    if (!parent) continue;
    const keep = m.children.filter((c) => !merged.includes(c as THREE.Mesh));
    if (keep.length > 0) {
      const stub = new THREE.Object3D();
      stub.name = m.name;
      stub.position.copy(m.position);
      stub.quaternion.copy(m.quaternion);
      stub.scale.copy(m.scale);
      for (const c of keep) stub.add(c);
      parent.add(stub);
    }
    parent.remove(m);
  }

  for (const g of groups.values()) {
    const geo = g.geos.length === 1 ? g.geos[0] : mergeGeometries(g.geos, false);
    if (!geo) continue;
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, g.material);
    mesh.castShadow = g.cast;
    mesh.receiveShadow = g.receive;
    if (g.outline) {
      mesh.name = MERGED_OUTLINE;
      mesh.raycast = () => {};
    }
    g.anchor.add(mesh);
  }
  return root;
}

/** Convenience: a merged template for a loaded GLB scene. */
export function mergedGltf(
  scene: THREE.Object3D,
  animations: readonly THREE.AnimationClip[],
  opts: SurfaceOptions,
): THREE.Object3D {
  return mergedTemplate(scene, () => cloneScene(scene), animations, opts);
}

/**
 * Merges a one-off model in place (no template cache), e.g. the player's buggy. `pinned` marks
 * nodes the game moves from code (wheels, cargo sockets); they and their subtrees stay movable.
 */
export function mergeInPlace(root: THREE.Object3D, opts: SurfaceOptions, pinned?: Pinned): THREE.Object3D {
  return buildTemplate(root, [], opts, pinned);
}
