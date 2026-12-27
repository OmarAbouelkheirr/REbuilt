// Soft sun, sky shade and smooth edges: many pictures with the sun and pixel grid moved a little, averaged, then graded.
import * as THREE from 'three';
export type Polish = { frames: number; /** Share of pictures lit from the whole sky. */ dome: number; /** Half width of the sun. */ soft: number; sun: [number, number, number]; key: number; color: string; ambient: number };
const frac = (v: number) => v - Math.floor(v);
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Runs in one go: a pause would let the hub's aerial turn between pictures. */
export async function bake(gl: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, size: { width: number; height: number }, up: number, p: Polish) {
  const w = gl.domElement.width, h = gl.domElement.height, sum = new Float32Array(w * h * 3);
  const flat = document.createElement('canvas'); flat.width = w; flat.height = h;
  const g = flat.getContext('2d', { willReadFrequently: true })!;
  let light!: THREE.DirectionalLight;
  const soft: THREE.Light[] = [];
  scene.traverse((o) => {
    const l = o as THREE.DirectionalLight;
    if (l.isDirectionalLight && l.castShadow) light = l;
    else if ((o as THREE.AmbientLight).isAmbientLight || (o as THREE.HemisphereLight).isHemisphereLight) soft.push(o as THREE.Light);
  });
  const sun = new THREE.Vector3(...p.sun).normalize();
  const side = new THREE.Vector3().crossVectors(sun, new THREE.Vector3(0, 1, 0)).normalize(), top = new THREE.Vector3().crossVectors(side, sun);
  const dir = new THREE.Vector3(), px = size.width / w;
  const domes = Math.round(p.frames * p.dome), suns = p.frames - domes;
  for (let i = 0; i < p.frames; i++) {
    const old = { pos: light.position.clone(), k: light.intensity, c: light.color.clone(), s: soft.map((l) => l.intensity) };
    const dist = old.pos.distanceTo(light.target.position);
    if (i < suns) {
      const r = Math.sqrt((i + 0.5) / suns) * p.soft, a = i * 2.39996;
      dir.copy(sun).addScaledVector(side, Math.cos(a) * r).addScaledVector(top, Math.sin(a) * r).normalize();
      light.intensity = p.key; light.color.set(p.color);
    } else {
      const j = i - suns, y = 0.22 + 0.76 * ((j + 0.5) / domes), a = j * 2.39996, r = Math.sqrt(1 - y * y);
      dir.set(Math.cos(a) * r, y, Math.sin(a) * r);
      light.intensity = p.key * 0.62; light.color.set('#dcebff');
    }
    soft.forEach((l, k) => { l.intensity = old.s[k] * p.ambient; });
    light.position.copy(light.target.position).addScaledVector(dir, dist);
    cam.setViewOffset(size.width, size.height, (frac(i * 0.7548777) - 0.5) * px, up + (frac(i * 0.5698403) - 0.5) * px, size.width, size.height);
    gl.shadowMap.needsUpdate = true;
    gl.render(scene, cam);
    g.drawImage(gl.domElement, 0, 0);
    light.position.copy(old.pos); light.intensity = old.k; light.color.copy(old.c); soft.forEach((l, k) => { l.intensity = old.s[k]; });
    const d = g.getImageData(0, 0, w, h).data;
    for (let a = 0, b = 0; a < sum.length; a += 3, b += 4) { sum[a] += d[b]; sum[a + 1] += d[b + 1]; sum[a + 2] += d[b + 2]; }
  }
  const out = g.createImageData(w, h), k = 1 / (255 * p.frames);
  for (let a = 0, b = 0; a < sum.length; a += 3, b += 4) {
    let r = sum[a] * k, e = sum[a + 1] * k, u = sum[a + 2] * k;
    // Olive grass to fresh green.
    const hi = Math.max(r, e, u), lo = Math.min(r, e, u), sat = hi ? (hi - lo) / hi : 0;
    const grass = smooth(0.005, 0.06, e - r) * smooth(0.01, 0.12, e - u) * (1 - smooth(0.12, 0.3, e - r));
    r *= 1 - 0.13 * grass; e *= 1 + 0.035 * grass; u *= 1 - 0.12 * grass;
    // Colour where it is weak, a gentle curve, cool shade and warm light.
    const y = 0.3 * r + 0.59 * e + 0.11 * u, v = 1 + 0.34 * (1 - sat) * smooth(0.04, 0.2, sat) + 0.06;
    const c = (x: number, tint: number) => { const s = clamp(y + (x - y) * v); return s + (s * s * (3 - 2 * s) - s) * 0.42 + tint; };
    const cool = (1 - smooth(0.1, 0.5, y)) * 0.014, warm = smooth(0.5, 0.9, y) * 0.012;
    out.data[b] = c(r, warm - cool) * 255; out.data[b + 1] = c(e, warm * 0.4) * 255; out.data[b + 2] = c(u, cool - warm) * 255; out.data[b + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  return flat.toDataURL('image/png');
}
