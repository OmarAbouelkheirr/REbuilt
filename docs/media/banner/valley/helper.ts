import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
/** HUB as a small robot with a whole body: stands on the ground, waves, AI on its chest. About 9.6 units tall, faces +z. */
export function helper() {
  const r = new THREE.Group(), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const m = (color: string, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness });
  const cream = m('#efe6d2'), slate = m('#3B4148', 0.7), dark = m('#0f1d26', 0.3), orange = m('#d9722c'), lit = new THREE.MeshBasicMaterial({ color: '#79ebfa', toneMapped: false });
  const add = (g: THREE.BufferGeometry, mat: THREE.Material, p: THREE.Vector3, parent: THREE.Object3D = r) => { const o = new THREE.Mesh(g, mat); o.position.copy(p); o.castShadow = o.receiveShadow = mat !== lit; parent.add(o); return o; };
  const box = (x: number, y: number, z: number, k: number) => new RoundedBoxGeometry(x, y, z, 8, k);
  const limb = (a: THREE.Vector3, b: THREE.Vector3, k: number, mat: THREE.Material) => { const o = add(new THREE.CapsuleGeometry(k, a.distanceTo(b), 8, 20), mat, a.clone().lerp(b, 0.5)); o.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); };
  for (const s of [-1, 1]) { limb(V(s * 0.75, 0.7, 0), V(s * 0.75, 1.7, 0), 0.36, slate); add(box(1.25, 0.75, 1.75, 0.32), orange, V(s * 0.8, 0.38, 0.2)); add(new THREE.SphereGeometry(0.56, 24, 18), slate, V(s * 1.68, 3.75, 0)); }
  add(box(3.1, 2.9, 2.3, 0.8), cream, V(0, 3.05, 0)); add(box(2.7, 0.6, 2.36, 0.26), slate, V(0, 1.95, 0));
  // Arms: one relaxed, one waving.
  limb(V(-1.75, 3.7, 0), V(-2.35, 2.75, 0.15), 0.32, cream); limb(V(-2.35, 2.75, 0.15), V(-2.3, 2.0, 0.6), 0.3, cream); add(new THREE.SphereGeometry(0.5, 24, 18), orange, V(-2.3, 1.7, 0.75));
  limb(V(1.75, 3.75, 0), V(2.85, 4.05, 0.2), 0.32, cream); limb(V(2.85, 4.05, 0.2), V(3.35, 5.25, 0.35), 0.3, cream); add(new THREE.SphereGeometry(0.52, 24, 18), orange, V(3.45, 5.7, 0.4));
  for (const [x, y] of [[3.05, 6.2], [3.5, 6.4], [3.92, 6.15]]) limb(V(3.45, 5.75, 0.4), V(x, y, 0.4), 0.17, orange);
  const c = document.createElement('canvas'); c.width = 320; c.height = 220; const g = c.getContext('2d')!; g.fillStyle = '#0f1d26'; g.beginPath(); g.roundRect(0, 0, 320, 220, 54); g.fill(); g.font = '700 170px BannerLatin'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#79ebfa'; g.fillText('AI', 160, 120);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; add(new THREE.PlaneGeometry(1.75, 1.2), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false }), V(0, 3.3, 1.165)).castShadow = false;
  add(new THREE.CylinderGeometry(0.55, 0.65, 0.6, 28), slate, V(0, 4.7, 0));
  const head = new THREE.Group(); head.position.set(0, 6.6, 0); head.rotation.z = -0.06; head.rotation.x = -0.12; r.add(head);
  add(box(4.7, 3.5, 3.3, 1.15), cream, V(0, 0, 0), head); add(box(3.85, 2.45, 0.7, 0.34), dark, V(0, -0.02, 1.45), head);
  for (const s of [-1, 1]) { add(new THREE.CapsuleGeometry(0.27, 0.5, 8, 20), lit, V(s * 0.85, 0.28, 1.78), head); add(new THREE.CylinderGeometry(0.82, 0.82, 0.6, 36).rotateZ(Math.PI / 2), orange, V(s * 2.45, 0, 0), head); add(new THREE.CylinderGeometry(0.45, 0.45, 0.2, 28).rotateZ(Math.PI / 2), slate, V(s * 2.8, 0, 0), head); }
  add(new THREE.TorusGeometry(0.48, 0.11, 10, 28, Math.PI).rotateZ(Math.PI), lit, V(0, -0.36, 1.8), head);
  add(new THREE.CylinderGeometry(0.1, 0.1, 0.8, 12), slate, V(0, 2.1, 0), head); add(new THREE.SphereGeometry(0.33, 24, 18), orange, V(0, 2.6, 0), head);
  return r;
}
