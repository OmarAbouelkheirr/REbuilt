import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { getPaletteHex, STYLE_TOKENS } from '../../../style/tokens';
import { filmRuntime } from '../../cinematic/runtime';

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize((modelMatrix * vec4(position, 0.0)).xyz);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww; // always on the far plane
}
`;

const FRAG = /* glsl */ `
uniform vec3 uHorizon;
uniform vec3 uZenith;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
uniform float uNight;
uniform float uTime;
varying vec3 vDir;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
  return v;
}

void main() {
  vec3 d = normalize(vDir);
  float up = clamp(d.y, -1.0, 1.0);
  // Gradient: the fog colour at and below the horizon (so the ground fades into it), sky above.
  float k = smoothstep(-0.02, 0.26, up);
  vec3 col = mix(uHorizon, uZenith, pow(k, 0.55));

  // Sun: a soft disc and a wide glow, warmer and larger when low.
  float sd = max(dot(d, normalize(uSunDir)), 0.0);
  col += uSunColor * (pow(sd, 900.0) * 1.6 + pow(sd, 12.0) * 0.22 + pow(sd, 3.0) * 0.08) * (1.0 - uNight * 0.85);

  // Clouds: a flat layer projected from the horizon up, drifting slowly.
  if (up > 0.0) {
    vec2 uv = d.xz / (up + 0.12) * 1.6 + vec2(uTime * 0.012, uTime * 0.004);
    float c = smoothstep(0.5, 0.78, fbm(uv));
    float fade = smoothstep(0.02, 0.25, up);
    vec3 cloud = mix(uCloudShade, uCloudLit, smoothstep(0.4, 1.0, fbm(uv * 1.7 + 3.1)) * 0.6 + sd * 0.4);
    col = mix(col, cloud, c * fade * 0.72);

    // Stars at night, above the haze.
    vec2 sp = vec2(atan(d.z, d.x) * 260.0, up * 420.0);
    vec2 cell = floor(sp);
    // Point-like stars: only the middle of a few lattice cells lights up.
    float dotStar = smoothstep(0.22, 0.0, length(fract(sp) - 0.5));
    float star = step(0.9955, hash(cell)) * dotStar * smoothstep(0.12, 0.4, up) * (1.0 - c);
    float tw = 0.6 + 0.4 * sin(uTime * 3.0 + hash(cell + 7.0) * 30.0);
    col += vec3(star * tw * uNight * 0.9);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * The opening film's sky: a dome that always sits behind everything, following the camera. Its
 * horizon is the scene's fog colour (which the light rig already moves through the day), so
 * distant ground and buildings fade into it; above, a gradient to the zenith, a sun, drifting
 * clouds and, at night, stars. Colours come from the lighting tokens and the palette.
 */
export function FilmSky() {
  const mesh = useRef<THREE.Mesh>(null);
  const scene = useThree((s) => s.scene);

  // Thinner haze during the film, so the hills on the horizon read; restored afterwards.
  useEffect(() => {
    const fog = scene.fog as THREE.Fog | null;
    if (!fog || !('near' in fog)) return;
    const { near, far } = fog;
    fog.near = 360;
    fog.far = 1500;
    return () => {
      fog.near = near;
      fog.far = far;
    };
  }, [scene]);
  const mat = useMemo(() => {
    const { lighting } = STYLE_TOKENS;
    return new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: true,
      fog: false,
      toneMapped: true,
      uniforms: {
        uHorizon: { value: new THREE.Color(lighting.background) },
        uZenith: { value: new THREE.Color(lighting.hemisphere.sky) },
        uSunDir: { value: new THREE.Vector3(...lighting.key.direction).normalize() },
        uSunColor: { value: new THREE.Color(lighting.key.color) },
        uCloudLit: { value: new THREE.Color(getPaletteHex('concrete-light')) },
        uCloudShade: { value: new THREE.Color(getPaletteHex('steel-slate')) },
        uNight: { value: 0 },
        uTime: { value: 0 },
      },
    });
  }, []);

  const colors = useMemo(() => {
    const { lighting } = STYLE_TOKENS;
    const blue = new THREE.Color(getPaletteHex('solar-blue'));
    const daySky = new THREE.Color(lighting.hemisphere.sky);
    const amber = new THREE.Color(getPaletteHex('safety-amber'));
    const rust = new THREE.Color(getPaletteHex('accent-rust'));
    const slate = new THREE.Color(getPaletteHex('steel-slate'));
    const dark = new THREE.Color(getPaletteHex('steel-dark'));
    const ink = new THREE.Color(getPaletteHex('ink-charcoal'));
    return {
      // A clear sky blue: panel blue warmed toward cyan, lifted by the hemisphere sky.
      dayZenith: blue
        .clone()
        .lerp(new THREE.Color(getPaletteHex('tech-cyan')), 0.25)
        .lerp(daySky, 0.3),
      duskZenith: slate.clone().lerp(blue, 0.25).lerp(daySky, 0.2),
      nightZenith: ink.clone().lerp(dark, 0.4),
      daySun: new THREE.Color(lighting.key.color),
      duskSun: amber.clone().lerp(rust, 0.35),
      nightSun: slate.clone(),
      cloudDay: new THREE.Color(getPaletteHex('concrete-light')),
      cloudDusk: amber.clone().lerp(new THREE.Color(getPaletteHex('concrete-light')), 0.45),
      cloudNight: dark.clone().lerp(slate, 0.5),
      shadeDay: slate.clone().lerp(daySky, 0.55),
      shadeNight: ink.clone(),
      keyDir: new THREE.Vector3(...lighting.key.direction).normalize(),
      tmp: new THREE.Color(),
    };
  }, []);

  useFrame(({ camera, scene, clock }) => {
    const m = mesh.current;
    if (!m) return;
    m.position.copy(camera.position);
    const u = mat.uniforms;
    const h = (((filmRuntime.hour ?? 12) % 24) + 24) % 24;
    const day = smoothstep(5, 8, h) * (1 - smoothstep(16.5, 19.8, h));
    const warm = Math.max(
      Math.sin(smoothstep(5, 8, h) * Math.PI),
      Math.sin(smoothstep(16.5, 19.8, h) * Math.PI),
    );
    const night = 1 - day;
    u.uNight.value = Math.max(0, night - warm * 0.6);
    u.uTime.value = clock.elapsedTime;
    if (scene.fog) (u.uHorizon.value as THREE.Color).copy(scene.fog.color);
    const c = colors;
    (u.uZenith.value as THREE.Color)
      .copy(c.nightZenith)
      .lerp(c.dayZenith, day)
      .lerp(c.duskZenith, warm * 0.6);
    (u.uSunColor.value as THREE.Color).copy(c.nightSun).lerp(c.daySun, day).lerp(c.duskSun, warm);
    (u.uCloudLit.value as THREE.Color)
      .copy(c.cloudNight)
      .lerp(c.cloudDay, day)
      .lerp(c.cloudDusk, warm * 0.8);
    (u.uCloudShade.value as THREE.Color).copy(c.shadeNight).lerp(c.shadeDay, day);
    // The sun keeps the key light's bearing and sinks toward the horizon at dawn and dusk.
    const elev = 0.06 + 0.94 * day;
    (u.uSunDir.value as THREE.Vector3).set(c.keyDir.x, c.keyDir.y * elev + 0.02, c.keyDir.z).normalize();
  });

  return (
    <mesh ref={mesh} material={mat} renderOrder={-1000} frustumCulled={false}>
      <sphereGeometry args={[1000, 48, 24]} />
    </mesh>
  );
}
