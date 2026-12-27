import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { cine } from './cine';
import { light } from './CineLight';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DEPTH = /* glsl */ `
uniform sampler2D tDepth; uniform mat4 uInv; uniform vec2 uClip;
float lin(float d) { float z = d * 2.0 - 1.0; return 2.0 * uClip.x * uClip.y / (uClip.y + uClip.x - z * (uClip.y - uClip.x)); }
vec3 viewAt(vec2 uv) { vec4 p = uInv * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
`;

/** Contact shadow under and between things. */
const AO = /* glsl */ `
${DEPTH}
uniform vec2 uPx; uniform float uProj; varying vec2 vUv;
void main() {
  if (texture2D(tDepth, vUv).r > 0.99999) { gl_FragColor = vec4(1.0); return; }
  vec3 p = viewAt(vUv);
  vec3 r = viewAt(vUv + vec2(uPx.x, 0.0)) - p, l = p - viewAt(vUv - vec2(uPx.x, 0.0));
  vec3 u = viewAt(vUv + vec2(0.0, uPx.y)) - p, d = p - viewAt(vUv - vec2(0.0, uPx.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
  float occ = 0.0;
  for (int i = 0; i < 20; i++) {
    float t = (float(i) + 0.5) / 20.0, a = float(i) * 2.39996 + turn;
    float rad = 2.6 * t;
    vec2 o = vec2(cos(a), sin(a)) * clamp(rad * uProj / -p.z, 1.5 * uPx.y, 0.09);
    vec3 v = viewAt(vUv + o * vec2(uPx.x / uPx.y, 1.0)) - p;
    float len = length(v) + 1e-4;
    occ += max(0.0, dot(n, v / len) - 0.12) * smoothstep(3.4, 0.4, len);
  }
  gl_FragColor = vec4(vec3(clamp(1.0 - occ / 20.0 * 2.5, 0.0, 1.0)), 1.0);
}`;

/** Light shafts: what is bright near the sun, smeared away from it. */
const RAYS = /* glsl */ `
uniform sampler2D tColor; uniform sampler2D tDepth; uniform vec2 uSunAt; uniform float uOn; varying vec2 vUv;
void main() {
  vec3 sum = vec3(0.0);
  vec2 step1 = (uSunAt - vUv) / 48.0 * 0.85;
  vec2 uv = vUv + step1 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float w = 1.0;
  for (int i = 0; i < 48; i++) {
    float sky = step(0.99999, texture2D(tDepth, uv).r);
    vec3 s = texture2D(tColor, uv).rgb;
    if (isnan(s.r + s.g + s.b) || isinf(s.r + s.g + s.b)) s = vec3(0.0);
    sum += min(s, vec3(4.0)) * sky * w * exp(-2.6 * distance(uv, uSunAt));
    w *= 0.965; uv += step1;
  }
  gl_FragColor = vec4(sum / 48.0 * uOn, 1.0);
}`;

/** Contact shadow, shafts and the air between the camera and the hills. */
const AIR = /* glsl */ `
${DEPTH}
uniform sampler2D tColor; uniform sampler2D tAo; uniform sampler2D tRays; uniform vec2 uPx;
uniform mat4 uWorld; uniform vec3 uCam; uniform vec3 uSun; uniform vec3 uSunColor; uniform vec3 uHaze; uniform float uGold; uniform float uDay;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tColor, vUv).rgb;
  // One broken pixel would be spread over the whole picture by the glow.
  if (isnan(c.r + c.g + c.b) || isinf(c.r + c.g + c.b)) c = texture2D(tColor, vUv + uPx * 3.0).rgb;
  if (isnan(c.r + c.g + c.b) || isinf(c.r + c.g + c.b)) c = vec3(0.1);
  c = clamp(c, 0.0, 200.0);
  float raw = texture2D(tDepth, vUv).r;
  float sky = step(0.99999, raw);
  float z0 = lin(raw), ao = 0.0, ws = 0.0;
  for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) {
    vec2 uv = vUv + vec2(float(x), float(y)) * uPx * 1.6;
    float w = exp(-abs(lin(texture2D(tDepth, uv).r) - z0) * 1.4);
    ao += texture2D(tAo, uv).r * w; ws += w;
  }
  ao = mix(ao / ws, 1.0, sky);
  // Warm, not black: light still bounces into corners.
  c *= mix(vec3(0.30, 0.25, 0.27), vec3(1.0), ao);
  vec3 view = viewAt(vUv);
  vec3 wp = (uWorld * vec4(view, 1.0)).xyz;
  vec3 dir = normalize(wp - uCam);
  float dist = length(view);
  float height = exp(-max(wp.y, 0.0) * 0.035);
  float amount = (1.0 - exp(-max(dist - 45.0, 0.0) * mix(0.0009, 0.0013, uGold))) * mix(0.55, 1.0, height) * (1.0 - sky);
  float toward = pow(max(dot(dir, uSun), 0.0), 5.0);
  vec3 air = mix(uHaze, uSunColor * 1.25, toward * (0.35 + 0.5 * uGold) * max(uDay, uGold));
  c = mix(c, air, clamp(amount, 0.0, 0.82));
  c += texture2D(tRays, vUv).rgb * uSunColor;
  gl_FragColor = vec4(c, 1.0);
}`;

const LENS = /* glsl */ `
${DEPTH}
uniform sampler2D tColor; uniform float uFocus; uniform float uBlur; uniform float uAspect; varying vec2 vUv;
float coc(vec2 uv) { float z = lin(texture2D(tDepth, uv).r); return clamp(abs(z - uFocus) / max(z, 1.0) - 0.08, 0.0, 1.0) * uBlur; }
void main() {
  float mine = coc(vUv);
  vec3 sum = texture2D(tColor, vUv).rgb; float n = 1.0;
  float z0 = lin(texture2D(tDepth, vUv).r);
  for (int i = 0; i < 56; i++) {
    float t = sqrt((float(i) + 0.5) / 56.0), a = float(i) * 2.39996;
    vec2 uv = vUv + vec2(cos(a) / uAspect, sin(a)) * t * uBlur;
    float c = coc(uv), z = lin(texture2D(tDepth, uv).r);
    // A sharp background never smears over what is in front of it.
    float r = z > z0 + 1.0 ? min(c, mine) : c;
    float w = smoothstep(t * uBlur - 0.0006, t * uBlur + 0.0006, r);
    sum += min(texture2D(tColor, uv).rgb, vec3(12.0)) * w; n += w;
  }
  gl_FragColor = vec4(sum / n, 1.0);
}`;

const GRADE = /* glsl */ `
uniform sampler2D tColor; uniform float uExposure; uniform float uGold; uniform float uDay; varying vec2 vUv;
vec3 film(vec3 x) { x *= 0.62; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() {
  vec2 q = vUv - 0.5;
  float edge = dot(q, q);
  // The faintest colour split at the corners, like a real lens.
  vec2 o = q * edge * 0.0035;
  vec3 c = vec3(texture2D(tColor, vUv + o).r, texture2D(tColor, vUv).g, texture2D(tColor, vUv - o).b);
  c *= uExposure * (1.0 - 0.62 * smoothstep(0.12, 0.62, edge));
  c = film(c);
  c = pow(c, vec3(1.0 / 2.2));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // Teal in the shadows, amber in the lights: the game's own two accents.
  c += mix(vec3(-0.030, 0.004, 0.026), vec3(0.030, 0.008, -0.030), smoothstep(0.12, 0.72, l));
  // Grass a step towards the game's olive.
  float leaf = clamp((c.g - max(c.r, c.b)) * 5.0, 0.0, 1.0);
  c = mix(c, vec3(l) * vec3(1.06, 1.03, 0.66), leaf * 0.42);
  c = mix(vec3(l), c, 1.12);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.42);
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

function pass(fragmentShader: string, uniforms: Record<string, THREE.IUniform>) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  return { mat, scene, u: uniforms };
}

/** The trailer's camera body: renders the world in high range, then air, lens, glow and grade. */
export function CinePass() {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const kit = useMemo(() => {
    const hdr = { type: THREE.HalfFloatType, depthBuffer: false };
    const main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    const [ao, rays, air, lens] = [0, 1, 2, 3].map(() => new THREE.WebGLRenderTarget(4, 4, hdr));
    const depth = () => ({
      tDepth: { value: main.depthTexture },
      uInv: { value: new THREE.Matrix4() },
      uClip: { value: new THREE.Vector2(0.8, 1800) },
    });
    const px = { value: new THREE.Vector2() };
    return {
      main,
      px,
      targets: { ao, rays, air, lens },
      ao: pass(AO, { ...depth(), uPx: px, uProj: { value: 1 } }),
      rays: pass(RAYS, {
        tColor: { value: main.texture },
        tDepth: { value: main.depthTexture },
        uSunAt: { value: new THREE.Vector2() },
        uOn: { value: 0 },
      }),
      air: pass(AIR, {
        ...depth(),
        tColor: { value: main.texture },
        tAo: { value: ao.texture },
        tRays: { value: rays.texture },
        uPx: px,
        uWorld: { value: new THREE.Matrix4() },
        uCam: { value: new THREE.Vector3() },
        uSun: { value: light.sun },
        uSunColor: { value: light.sunColor },
        uHaze: { value: light.haze },
        uGold: { value: 0 },
        uDay: { value: 1 },
      }),
      lens: pass(LENS, {
        ...depth(),
        tColor: { value: air.texture },
        uFocus: { value: 60 },
        uBlur: { value: 0 },
        uAspect: { value: 16 / 9 },
      }),
      grade: pass(GRADE, {
        tColor: { value: lens.texture },
        uExposure: { value: 1 },
        uGold: { value: 0 },
        uDay: { value: 1 },
      }),
      bloom: new UnrealBloomPass(new THREE.Vector2(4, 4), 0.34, 0.62, 1.15),
      cam: new THREE.Camera(),
      at: new THREE.Vector3(),
    };
  }, []);
  useEffect(() => {
    const w = Math.round(size.width * dpr);
    const h = Math.round(size.height * dpr);
    kit.main.setSize(w, h);
    kit.targets.air.setSize(w, h);
    kit.targets.lens.setSize(w, h);
    kit.targets.ao.setSize(w, h);
    kit.targets.rays.setSize(w >> 1, h >> 1);
    kit.bloom.setSize(w, h);
    kit.px.value.set(1 / w, 1 / h);
  }, [kit, size, dpr]);

  useFrame(({ scene, camera }) => {
    const cam = camera as THREE.PerspectiveCamera;
    const draw = (p: { scene: THREE.Scene }, to: THREE.WebGLRenderTarget | null) => {
      gl.setRenderTarget(to);
      gl.render(p.scene, kit.cam);
    };
    gl.setRenderTarget(kit.main);
    gl.render(scene, camera);
    for (const p of [kit.ao, kit.air, kit.lens]) {
      (p.u.uInv.value as THREE.Matrix4).copy(cam.projectionMatrixInverse);
      (p.u.uClip.value as THREE.Vector2).set(cam.near, cam.far);
    }
    kit.ao.u.uProj.value = 0.5 / Math.tan((cam.fov * Math.PI) / 360);
    (kit.air.u.uWorld.value as THREE.Matrix4).copy(cam.matrixWorld);
    (kit.air.u.uCam.value as THREE.Vector3).copy(cam.position);
    kit.air.u.uGold.value = kit.grade.u.uGold.value = light.gold;
    kit.air.u.uDay.value = kit.grade.u.uDay.value = light.day;
    kit.at.copy(cam.position).addScaledVector(light.sun, 900).project(cam);
    (kit.rays.u.uSunAt.value as THREE.Vector2).set(kit.at.x * 0.5 + 0.5, kit.at.y * 0.5 + 0.5);
    const facing =
      kit.at.z < 1
        ? 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(kit.at.x), Math.abs(kit.at.y)), 1, 1.9)
        : 0;
    kit.rays.u.uOn.value = facing * Math.max(light.gold, 0.3 * light.day) * 0.85 * cine.glare;
    kit.lens.u.uFocus.value = cine.focus;
    kit.lens.u.uBlur.value = cine.blur;
    kit.lens.u.uAspect.value = size.width / size.height;
    kit.grade.u.uExposure.value = cine.exposure;
    draw(kit.ao, kit.targets.ao);
    draw(kit.rays, kit.targets.rays);
    draw(kit.air, kit.targets.air);
    draw(kit.lens, kit.targets.lens);
    kit.bloom.render(gl, kit.targets.air, kit.targets.lens, 0, false);
    draw(kit.grade, null);
  }, 1);
  return null;
}
