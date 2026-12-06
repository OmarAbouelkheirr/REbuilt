import * as THREE from 'three';
import { STYLE_TOKENS } from '../style/tokens';

/**
 * Computes smooth averaged vertex normals by position bucket so inverted-hull silhouette
 * outlines extrude cleanly even on non-indexed flat-faceted stylized geometry (zero crack seams,
 * zero internal triangle wireframe clutter).
 */
export function buildSmoothSilhouetteGeometry(source: THREE.BufferGeometry, thickness: number): THREE.BufferGeometry {
  const pos = source.getAttribute('position');
  const accum = new Map<string, THREE.Vector3>();
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const cb = new THREE.Vector3();
  const ab = new THREE.Vector3();

  const keyOf = (x: number, y: number, z: number) =>
    `${Math.round(x * 1000)},${Math.round(y * 1000)},${Math.round(z * 1000)}`;

  const idx = source.getIndex();
  const triCount = idx ? idx.count / 3 : pos.count / 3;

  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3;
    const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;

    vA.fromBufferAttribute(pos, i0);
    vB.fromBufferAttribute(pos, i1);
    vC.fromBufferAttribute(pos, i2);
    cb.subVectors(vC, vB);
    ab.subVectors(vA, vB);
    cb.cross(ab); // area-weighted face normal

    for (const v of [vA, vB, vC]) {
      const k = keyOf(v.x, v.y, v.z);
      let n = accum.get(k);
      if (!n) {
        n = new THREE.Vector3();
        accum.set(k, n);
      }
      n.add(cb);
    }
  }

  const outPos = new Float32Array(pos.count * 3);
  const tmp = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    tmp.fromBufferAttribute(pos, i);
    const avg = accum.get(keyOf(tmp.x, tmp.y, tmp.z));
    if (avg && avg.lengthSq() > 1e-10) {
      avg.normalize();
      outPos[i * 3] = tmp.x + avg.x * thickness;
      outPos[i * 3 + 1] = tmp.y + avg.y * thickness;
      outPos[i * 3 + 2] = tmp.z + avg.z * thickness;
    } else {
      outPos[i * 3] = tmp.x;
      outPos[i * 3 + 1] = tmp.y;
      outPos[i * 3 + 2] = tmp.z;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  if (idx) geo.setIndex(idx.clone());
  return geo;
}

export const SHARED_SILHOUETTE_MAT = new THREE.MeshBasicMaterial({
  color: new THREE.Color(STYLE_TOKENS.outline.color),
  side: THREE.BackSide,
  transparent: true,
  opacity: 0.72,
  depthWrite: true,
});

/**
 * Applies REBOOT's clean comic-ink silhouette outlines (inverted-hull along averaged smooth normals)
 * and shadow flags to a loaded 3D hierarchy without exposing internal mesh triangulation.
 */
export function applyRebootSurfaceStyle(
  root: THREE.Object3D,
  showOutline: boolean,
  options?: { outlineThickness?: number; skipSilhouette?: boolean },
): void {
  const thickness = options?.outlineThickness ?? 0.022;
  const toAttach: Array<{ parent: THREE.Mesh; hull: THREE.Mesh }> = [];

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.name !== '__reboot_outline') {
      obj.castShadow = true;
      obj.receiveShadow = true;

      // Skip silhouette hull on thin double-sided foliage blades or terrain ground sheets
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      const isDoubleSided = mat && (mat as THREE.Material).side === THREE.DoubleSide;
      const isGround = obj.name.toLowerCase().includes('terrain') || obj.name.toLowerCase().includes('ground');

      if (showOutline && !options?.skipSilhouette && obj.geometry && !isDoubleSided && !isGround) {
        const hullGeo = buildSmoothSilhouetteGeometry(obj.geometry, thickness);
        const hull = new THREE.Mesh(hullGeo, SHARED_SILHOUETTE_MAT);
        hull.name = '__reboot_outline';
        hull.castShadow = false;
        hull.receiveShadow = false;
        hull.raycast = () => {};
        toAttach.push({ parent: obj, hull });
      }
    }
  });

  for (const { parent, hull } of toAttach) {
    parent.add(hull);
  }
}

/**
 * Shared GLSL snippet constants for future custom stylized shaders (toon-ramp / ink fresnel).
 */
export const REBOOT_GLSL_SNIPPETS = {
  inkColorVec3: 'vec3(0.141, 0.153, 0.169)', // #24272B
} as const;
