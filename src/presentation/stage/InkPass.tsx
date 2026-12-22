import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useDeck } from '../deck';
import { FAR, stage } from './director';

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/**
 * Draws the world three ways from one render: as it is, as a pen drawing on ruled notebook paper,
 * and as HUB's blueprint view. The "real" part is a sphere that grows out of `uOrigin`.
 */
const FRAG = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform mat4 uInv;
uniform vec3 uCam;
uniform vec3 uOrigin;
uniform vec2 uRes;
uniform float uDpr;
uniform vec3 uFit;
uniform float uNear;
uniform float uFar;
uniform float uRadius;
uniform float uPen;
uniform float uTime;
uniform float uBlueprint;
varying vec2 vUv;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float lin(float d) {
  float z = d * 2.0 - 1.0;
  return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear));
}
vec3 worldAt(vec2 uv) {
  vec4 p = uInv * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
vec3 normalAt(vec2 uv, vec2 px) {
  vec3 c = worldAt(uv);
  vec3 r = worldAt(uv + vec2(px.x, 0.0));
  vec3 u = worldAt(uv + vec2(0.0, px.y));
  return normalize(cross(r - c, u - c));
}
float luma(vec3 c) { return dot(c / (1.0 + c), vec3(0.3, 0.59, 0.11)); }

void main() {
  vec4 src = texture2D(tColor, vUv);
  float dRaw = texture2D(tDepth, vUv).r;
  vec3 wp = worldAt(vUv);
  float sky = step(0.99999, dRaw);
  float dist = mix(length((wp - uOrigin) * vec3(1.0, 0.6, 1.0)), 2400.0, sky);
  // A torn, painterly front instead of a perfect circle.
  float ragged = (noise(wp.xz * 0.22) - 0.5) * 9.0 + (noise(wp.xz * 1.1) - 0.5) * 2.5;
  float front = uRadius - dist - ragged * (1.0 - sky) * min(1.0, uRadius * 0.05);
  float real = smoothstep(0.0, 2.2, front);

  vec3 col = src.rgb;
  if (real < 0.999) {
    vec2 px = 1.0 / uRes;
    vec2 top = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
    vec2 css = (top - uFit.yz) / uFit.x;
    // The hand is never perfectly still: the line "boils" a few times a second.
    float beat = floor(uTime * 5.0) * (1.0 - uBlueprint);
    vec2 wob = (vec2(noise(css * 0.045 + beat * 7.3), noise(css * 0.045 + 40.0 + beat * 3.1)) - 0.5);
    vec2 uv = vUv + wob * px * 3.4 * uDpr * (1.0 - uBlueprint);
    vec2 w = px * (1.15 * uDpr);

    float d0 = lin(texture2D(tDepth, uv).r);
    float dl = lin(texture2D(tDepth, uv - vec2(w.x, 0.0)).r);
    float dr = lin(texture2D(tDepth, uv + vec2(w.x, 0.0)).r);
    float du = lin(texture2D(tDepth, uv + vec2(0.0, w.y)).r);
    float dd = lin(texture2D(tDepth, uv - vec2(0.0, w.y)).r);
    float lap = abs(dl + dr + du + dd - 4.0 * d0) / max(d0, 1.0);
    float eDepth = smoothstep(0.006, 0.026, lap);
    vec3 n0 = normalAt(uv, w);
    vec3 n1 = normalAt(uv + vec2(w.x * 1.5, 0.0), w);
    vec3 n2 = normalAt(uv + vec2(0.0, w.y * 1.5), w);
    float near = 1.0 - smoothstep(110.0, 420.0, d0);
    float eNormal = smoothstep(0.35, 0.95, (1.0 - dot(n0, n1)) + (1.0 - dot(n0, n2))) * near;
    float l0 = luma(texture2D(tColor, uv).rgb);
    float lx = luma(texture2D(tColor, uv + vec2(w.x * 1.6, 0.0)).rgb);
    float ly = luma(texture2D(tColor, uv + vec2(0.0, w.y * 1.6)).rgb);
    float eTone = smoothstep(0.05, 0.16, abs(l0 - lx) + abs(l0 - ly)) * 0.55;
    float edge = clamp(max(max(eDepth, eNormal), eTone), 0.0, 1.0);
    edge *= 1.0 - step(0.99999, texture2D(tDepth, uv).r) * step(lap, 0.004);

    vec3 paper = vec3(0.985, 0.978, 0.955);
    float rule = 1.0 - smoothstep(0.6, 1.3, abs(mod(css.y - 62.0, 48.0) - 24.0));
    paper = mix(paper, vec3(0.70, 0.82, 0.92), rule * 0.62);
    float margin = 1.0 - smoothstep(0.8, 1.6, abs(1920.0 - css.x - 118.0));
    paper = mix(paper, vec3(0.90, 0.45, 0.43), margin * 0.7);
    paper -= (hash(floor(css * 0.8)) - 0.5) * 0.012;

    // Hatching where the world is in shade.
    vec2 hp = css + wob * 3.0;
    float h1 = 1.0 - smoothstep(0.5, 1.2, abs(mod(hp.x + hp.y, 9.0) - 4.5));
    float h2 = 1.0 - smoothstep(0.5, 1.2, abs(mod(hp.x - hp.y, 9.0) - 4.5));
    float shade = (1.0 - smoothstep(0.10, 0.30, l0)) * near;
    float deep = (1.0 - smoothstep(0.05, 0.15, l0)) * near;
    // Open ground stays clean paper; only objects and real shadows are hatched.
    float flatGround = smoothstep(0.90, 0.985, abs(n0.y)) * (1.0 - smoothstep(0.02, 0.07, 0.10 - l0));
    float hatch = max(h1 * shade * 0.42, h2 * deep * 0.45) * (1.0 - flatGround);
    // The pen reaches further out as it draws.
    float reach = uPen * 330.0;
    float drawn = 1.0 - smoothstep(reach - 26.0, reach, dist + (noise(wp.xz * 0.16) - 0.5) * 40.0);
    drawn = mix(drawn, step(0.995, uPen), sky);
    float strokeGap = 0.72 + 0.28 * noise(css * 0.35);
    float inkAmt = max(edge * strokeGap, hatch) * drawn;
    vec3 note = mix(paper, vec3(0.105, 0.19, 0.46), clamp(inkAmt, 0.0, 1.0) * 0.92);

    // HUB's view: the same lines as light.
    vec3 deepBlue = mix(vec3(0.010, 0.035, 0.060), vec3(0.016, 0.075, 0.115), 1.0 - vUv.y);
    vec2 g = abs(fract(wp.xz / 8.0) - 0.5);
    float grid = (1.0 - smoothstep(0.0, 0.035 + d0 * 0.00022, 0.5 - max(g.x, g.y))) * (1.0 - smoothstep(60.0, 260.0, d0)) * (1.0 - sky);
    float facing = pow(1.0 - abs(dot(n0, normalize(uCam - wp))), 2.0) * near * (1.0 - sky);
    float sweep = exp(-abs(dist - mod(uTime * 46.0, 420.0)) * 0.22) * (1.0 - sky);
    vec3 blue = deepBlue + vec3(0.05, 0.33, 0.42) * grid * 0.35
      + vec3(0.06, 0.40, 0.50) * facing * 0.22
      + vec3(0.22, 0.86, 0.98) * edge * (0.62 + sweep * 1.6)
      + vec3(1.0, 0.62, 0.16) * smoothstep(0.55, 0.7, l0) * near * 0.9 * (1.0 - sky)
      + vec3(0.10, 0.50, 0.62) * sweep * 0.10;

    vec3 other = mix(note, blue, uBlueprint);
    // Paper is laid under tone mapping, so undo its darkening.
    col = mix(other, src.rgb, real);
    float rim = exp(-abs(front) * 0.55) * (1.0 - sky) * step(0.5, uRadius);
    vec3 rimCol = mix(vec3(1.0, 0.72, 0.28), vec3(0.35, 0.95, 1.0), uBlueprint);
    col += rimCol * rim * 1.5 * real;
    vec4 toned = vec4(src.rgb + rimCol * rim * 1.5, 1.0);
    gl_FragColor = toned;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    vec3 realOut = gl_FragColor.rgb;
    vec3 line = other;
    line = mix(line, mix(vec3(0.93, 0.62, 0.20), vec3(0.45, 0.95, 1.0), uBlueprint), rim * 0.8);
    gl_FragColor = vec4(mix(line, realOut, real), 1.0);
    return;
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Takes over rendering. When the whole world is real it draws straight to the screen (no cost). */
export function InkPass() {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);

  const rig = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    target.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tColor: { value: target.texture },
        tDepth: { value: target.depthTexture },
        uInv: { value: new THREE.Matrix4() },
        uCam: { value: new THREE.Vector3() },
        uOrigin: { value: new THREE.Vector3() },
        uRes: { value: new THREE.Vector2() },
        uDpr: { value: 1 },
        uFit: { value: new THREE.Vector3(1, 0, 0) },
        uNear: { value: 0.8 },
        uFar: { value: 1800 },
        uRadius: { value: 0 },
        uPen: { value: 0 },
        uTime: { value: 0 },
        uBlueprint: { value: 0 },
      },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(quad);
    return { target, mat, scene, cam: new THREE.Camera() };
  }, []);

  useEffect(() => {
    rig.target.setSize(Math.round(size.width * dpr), Math.round(size.height * dpr));
  }, [rig, size, dpr]);
  useEffect(
    () => () => {
      rig.target.dispose();
      rig.mat.dispose();
    },
    [rig],
  );

  useFrame(({ scene, camera, clock }) => {
    if (stage.radius >= FAR) {
      gl.setRenderTarget(null);
      gl.render(scene, camera);
      return;
    }
    const u = rig.mat.uniforms;
    const cam = camera as THREE.PerspectiveCamera;
    gl.setRenderTarget(rig.target);
    gl.render(scene, camera);
    gl.setRenderTarget(null);
    (u.uInv.value as THREE.Matrix4).multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
    (u.uCam.value as THREE.Vector3).copy(cam.position);
    (u.uOrigin.value as THREE.Vector3).copy(stage.origin);
    (u.uRes.value as THREE.Vector2).set(rig.target.width, rig.target.height);
    u.uDpr.value = dpr;
    const fit = useDeck.getState().fit;
    (u.uFit.value as THREE.Vector3).set(fit.k, fit.x, fit.y);
    u.uNear.value = cam.near;
    u.uFar.value = cam.far;
    u.uRadius.value = stage.radius;
    u.uPen.value = stage.pen;
    u.uTime.value = clock.elapsedTime;
    u.uBlueprint.value = stage.look === 'blueprint' ? 1 : 0;
    gl.render(rig.scene, rig.cam);
  }, 1);
  return null;
}
