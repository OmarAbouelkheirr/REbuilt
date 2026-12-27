import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { cine } from './cine';

const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;

/** What the light is doing now; the lens reads it too. */
export const light = {
  sun: new THREE.Vector3(0, 1, 0),
  sunColor: new THREE.Color(),
  haze: new THREE.Color(),
  /** 1 in daylight, 0 after sunset. */
  day: 1,
  /** 1 when the sun is near the horizon. */
  gold: 0,
};

const FRAG = /* glsl */ `
uniform vec3 uSun; uniform float uDay; uniform float uGold; uniform float uTime; uniform float uGlare;
varying vec3 vDir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y); }
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { v += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; } return v; }
void main() {
  vec3 d = normalize(vDir);
  float up = max(d.y, 0.0);
  float s = max(dot(d, uSun), 0.0);
  float beside = pow(max(dot(normalize(d.xz + 1e-4), normalize(uSun.xz)), 0.0), 2.0);
  vec3 top = mix(vec3(0.014, 0.030, 0.082), vec3(0.10, 0.26, 0.56), uDay);
  vec3 mid = mix(vec3(0.052, 0.095, 0.19), vec3(0.42, 0.60, 0.80), uDay);
  vec3 low = mix(vec3(0.10, 0.13, 0.21), vec3(0.78, 0.82, 0.82), uDay);
  low = mix(low, mix(vec3(0.62, 0.30, 0.26), vec3(1.55, 0.66, 0.22), beside), uGold * (0.55 + 0.45 * beside));
  mid = mix(mid, mix(vec3(0.27, 0.25, 0.38), vec3(0.78, 0.42, 0.30), beside), uGold * 0.75);
  vec3 col = mix(low, mid, smoothstep(0.0, 0.20, up));
  col = mix(col, top, smoothstep(0.12, 0.62, up));
  vec3 sunCol = mix(vec3(1.0, 0.90, 0.72), vec3(1.0, 0.46, 0.16), uGold);
  float seen = smoothstep(-0.07, 0.02, uSun.y);
  col += sunCol * (pow(s, 2200.0) * 30.0 + pow(s, 120.0) * 0.7 + pow(s, 9.0) * 0.30) * seen * uGlare;
  if (d.y > 0.0) {
    vec2 uv = d.xz / (d.y + 0.16);
    // Long streaks high up, soft heaps lower down.
    float high = fbm(uv * vec2(0.9, 2.6) + vec2(uTime * 0.02, 0.0));
    float heap = fbm(uv * 1.5 + 9.0 + vec2(uTime * 0.03, uTime * 0.01));
    float c = smoothstep(0.50, 0.80, high) * 0.55 + smoothstep(0.53, 0.74, heap) * 0.7;
    c *= smoothstep(0.015, 0.16, d.y);
    vec3 litc = mix(mix(vec3(0.07, 0.10, 0.18), vec3(1.05, 1.0, 0.95), uDay), mix(vec3(0.62, 0.32, 0.34), vec3(1.9, 0.78, 0.30), beside), uGold);
    vec3 shade = mix(vec3(0.03, 0.05, 0.10), vec3(0.50, 0.57, 0.68), uDay) * mix(1.0, 0.72, uGold);
    col = mix(col, mix(shade, litc, smoothstep(0.35, 0.85, fbm(uv * 1.5 + 9.0 - uSun.xz * 0.35))), clamp(c, 0.0, 0.85));
    vec2 sp = vec2(atan(d.z, d.x) * 260.0, d.y * 420.0);
    float star = step(0.9945, hash(floor(sp))) * smoothstep(0.24, 0.0, length(fract(sp) - 0.5));
    col += vec3(0.8, 0.9, 1.0) * star * (1.0 - clamp(c * 2.0, 0.0, 1.0)) * smoothstep(0.1, 0.4, d.y) * (1.0 - uDay) * (1.0 - uGold * 0.8);
  }
  gl_FragColor = vec4(col, 1.0);
}`;

/** Sun, sky and bounce for the trailer: a low sun that really travels, long shadows, and a cool sky against it. */
export function CineLight({ focusRef }: { focusRef: React.MutableRefObject<THREE.Vector3> }) {
  const scene = useThree((s) => s.scene);
  const key = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const dome = useRef<THREE.Mesh>(null);
  const target = useMemo(() => new THREE.Object3D(), []);
  const sky = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader:
          'varying vec3 vDir; void main() { vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
        fragmentShader: FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uSun: { value: light.sun },
          uDay: { value: 1 },
          uGold: { value: 0 },
          uTime: { value: 0 },
          uGlare: { value: 1 },
        },
      }),
    [],
  );
  useEffect(() => {
    scene.fog = null;
    scene.background = null;
  }, [scene]);
  useFrame(({ camera, clock }) => {
    const a = cine.sunAzimuth * (Math.PI / 180);
    const e = cine.sunHeight * (Math.PI / 180);
    light.sun.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
    light.day = smooth(cine.sunHeight, -5, 9);
    light.gold = smooth(cine.sunHeight, -9, 0) * (1 - smooth(cine.sunHeight, 9, 30));
    sky.uniforms.uDay.value = light.day;
    sky.uniforms.uGold.value = light.gold;
    sky.uniforms.uGlare.value = cine.glare;
    sky.uniforms.uTime.value = clock.elapsedTime;
    dome.current?.position.copy(camera.position);
    const up = smooth(cine.sunHeight, -0.5, 6);
    light.sunColor.setRGB(
      1,
      mix(0.52, 0.92, smooth(cine.sunHeight, 2, 34)),
      mix(0.24, 0.8, smooth(cine.sunHeight, 2, 40)),
    );
    light.haze
      .setRGB(0.05, 0.085, 0.17)
      .lerp(new THREE.Color(0.62, 0.7, 0.76), light.day)
      .lerp(new THREE.Color(0.62, 0.4, 0.34), light.gold * 0.5);
    const l = key.current;
    if (l) {
      const f = focusRef.current;
      target.position.copy(f);
      target.updateMatrixWorld();
      if (up > 0) {
        l.color.copy(light.sunColor);
        l.intensity = up * mix(4.4, 3.5, light.day);
        // The shadow light never lies flatter than this, or the whole valley would be in shade.
        const h = Math.max(light.sun.y, 0.16);
        l.position.set(f.x + light.sun.x * 260, f.y + h * 260, f.z + light.sun.z * 260);
      } else {
        // Moon, high and from the other side.
        l.color.setRGB(0.5, 0.68, 1);
        l.intensity = 0.75 * smooth(-cine.sunHeight, 0.5, 6);
        l.position.set(f.x + 120, f.y + 190, f.z + 110);
      }
    }
    if (hemi.current) {
      hemi.current.color.setRGB(0.32, 0.46, 0.85).lerp(new THREE.Color(0.62, 0.76, 1), light.day);
      hemi.current.groundColor.setRGB(0.1, 0.1, 0.14).lerp(new THREE.Color(0.5, 0.4, 0.26), light.day);
      hemi.current.intensity = mix(0.75, 1.15, light.day);
    }
  }, -1);
  return (
    <>
      <mesh ref={dome} material={sky} renderOrder={-1000} frustumCulled={false}>
        <sphereGeometry args={[1000, 48, 32]} />
      </mesh>
      <hemisphereLight ref={hemi} />
      <primitive object={target} />
      <directionalLight
        ref={key}
        target={target}
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-camera-left={-150}
        shadow-camera-right={150}
        shadow-camera-top={150}
        shadow-camera-bottom={-150}
        shadow-camera-near={10}
        shadow-camera-far={620}
        shadow-bias={-0.0004}
        shadow-normalBias={0.09}
        shadow-radius={2}
      />
    </>
  );
}
