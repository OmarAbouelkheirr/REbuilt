import { useMemo } from 'react';
import * as THREE from 'three';
import { getPaletteHex, type PaletteToken } from '../../../style/tokens';
import { seeded, type FarBlock } from '../../cinematic/city';
import { WINDOW_WARM, type DistrictLights } from './cityLooks';

const col = (t: PaletteToken) => new THREE.Color(getPaletteHex(t));

/**
 * A standard material whose walls get a procedural grid of windows in world space: dark glass by
 * day, a random share lit warm at night while the district has power. Roofs are flat and dark.
 */
function windowMaterial(lights: DistrictLights): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.86, metalness: 0.05 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uLit = lights.lit;
    shader.uniforms.uNight = lights.night;
    shader.uniforms.uWarm = { value: WINDOW_WARM };
    shader.uniforms.uGlass = { value: col('steel-dark').lerp(col('glass-tint'), 0.25) };
    shader.uniforms.uRoof = { value: col('steel-dark').lerp(col('steel-slate'), 0.3) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;\nvarying vec3 vWN;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        #ifdef USE_INSTANCING
          mat4 wm = modelMatrix * instanceMatrix;
        #else
          mat4 wm = modelMatrix;
        #endif
        vWP = (wm * vec4(transformed, 1.0)).xyz;
        vWN = normalize(mat3(wm) * objectNormal);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWP;
        varying vec3 vWN;
        uniform float uLit;
        uniform float uNight;
        uniform vec3 uWarm;
        uniform vec3 uGlass;
        uniform vec3 uRoof;
        float winHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 wn = normalize(vWN);
        float wall = 1.0 - step(0.5, abs(wn.y));
        float wu = abs(wn.x) > 0.5 ? vWP.z : vWP.x;
        vec2 wg = vec2(wu / 3.3, vWP.y / 3.5);
        vec2 wf = fract(wg);
        vec2 fw = max(fwidth(wg), vec2(1e-4));
        // Anti-aliased window box: soft edges one pixel wide, and when a window cell shrinks to a
        // few pixels it fades to its average coverage instead of shimmering.
        vec2 inX = smoothstep(vec2(0.2, 0.28) - fw, vec2(0.2, 0.28) + fw, wf) *
          (1.0 - smoothstep(vec2(0.8, 0.84) - fw, vec2(0.8, 0.84) + fw, wf));
        float box = inX.x * inX.y;
        float far = clamp(max(fw.x, fw.y) * 2.2 - 0.3, 0.0, 1.0);
        float win = wall * mix(box, 0.34, far) * step(1.0, wg.y);
        float wr = winHash(floor(wg) + floor(vWP.xz / 9.0) * 17.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, uGlass, win * 0.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, uRoof, step(0.5, wn.y));`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float litShare = mix(step(0.42, wr) * (0.5 + 0.9 * wr), 0.62, far);
        totalEmissiveRadiance += uWarm * win * litShare * uLit * uNight;`,
      );
  };
  // Every district's material compiles to the same program; only the uniforms differ.
  m.customProgramCacheKey = () => 'reboot-film-windows';
  return m;
}

const BOX = (() => {
  const g = new THREE.BoxGeometry(1, 1, 1);
  g.translate(0, 0.5, 0);
  return g;
})();

const FACADES: PaletteToken[] = ['concrete-light', 'concrete-mid', 'ruin-concrete', 'steel-slate'];

/**
 * The rest of the city as instanced blocks with lit windows, one instanced mesh per district so
 * each district's lights can go out on its own. `lights` drives them; pass all-dark lights for
 * the ruined skyline seen from the valley.
 */
export function FarCity({ blocks, lights }: { blocks: FarBlock[]; lights: DistrictLights[] }) {
  const meshes = useMemo(() => {
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const c = new THREE.Color();
    return lights.map((l, district) => {
      const mine = blocks.filter((b) => b.district === district);
      const mesh = new THREE.InstancedMesh(BOX, windowMaterial(l), Math.max(1, mine.length));
      mine.forEach((b, i) => {
        m4.compose(new THREE.Vector3(b.x, 0, b.z), q, new THREE.Vector3(b.w, b.h, b.d));
        mesh.setMatrixAt(i, m4);
        const t = FACADES[Math.floor(b.tone * FACADES.length)];
        mesh.setColorAt(i, c.copy(col(t)).multiplyScalar(0.85 + b.tone * 0.2));
      });
      mesh.count = mine.length;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      return mesh;
    });
  }, [blocks, lights]);
  return (
    <>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </>
  );
}

/**
 * Low hills ringing the plain the city stands on, higher to the north where the road climbs to the
 * valley. Flat-shaded, coloured from grass to dirt to rock by height; the fog fades them into the sky.
 */
export function Hills({
  inner = 640,
  outer = 1250,
  gap,
  scale = 1,
}: {
  inner?: number;
  outer?: number;
  /** A low pass in the ring (radians), e.g. where the plain opens toward the city. */
  gap?: { angle: number; width: number };
  scale?: number;
}) {
  const geom = useMemo(() => {
    const rnd = seeded(31);
    // Value noise on a seeded lattice, so ridges wander instead of repeating.
    const lattice = Array.from({ length: 64 * 64 }, () => rnd());
    const at = (x: number, y: number) => lattice[(((y % 64) + 64) % 64) * 64 + (((x % 64) + 64) % 64)];
    const vnoise = (x: number, y: number) => {
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      const fx = x - xi;
      const fy = y - yi;
      const ux = fx * fx * (3 - 2 * fx);
      const uy = fy * fy * (3 - 2 * fy);
      const a = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * ux;
      const b = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * ux;
      return a + (b - a) * uy;
    };
    const seg = 220;
    const rows = 18;
    const pos: number[] = [];
    const colors: number[] = [];
    const grass = col('ground-grass').lerp(col('steel-dark'), 0.15);
    const dirt = col('ground-dirt');
    const rock = col('ruin-concrete').lerp(col('steel-slate'), 0.3);
    const c = new THREE.Color();
    const height = (a: number, r: number) => {
      // Sample around the ring (64 lattice cells per turn wrap seamlessly).
      const x = (a / (Math.PI * 2)) * 64;
      const y = r / 90;
      let n = 0;
      let amp = 1;
      let fq = 1;
      for (let o = 0; o < 4; o++) {
        n += (vnoise(x * fq, y * fq) - 0.5) * amp;
        amp *= 0.5;
        fq *= 2;
      }
      const north = 0.5 + 0.5 * Math.max(0, -Math.sin(a)); // -z is north, toward the valley
      const ramp = THREE.MathUtils.smoothstep(r, inner, inner + 300);
      let pass = 1;
      if (gap) {
        const da = Math.abs(Math.atan2(Math.sin(a - gap.angle), Math.cos(a - gap.angle)));
        pass = 0.12 + 0.88 * THREE.MathUtils.smoothstep(da, gap.width * 0.5, gap.width);
      }
      return Math.max(0, (40 + n * 150) * north * ramp * pass * scale + ramp * 6);
    };
    const vert = (i: number, j: number) => {
      const a = (i / seg) * Math.PI * 2;
      const r = inner + ((outer - inner) * j) / rows;
      const h = height(a, r);
      return [Math.cos(a) * r, h, Math.sin(a) * r] as const;
    };
    for (let i = 0; i < seg; i++) {
      for (let j = 0; j < rows; j++) {
        const quad = [vert(i, j), vert(i + 1, j), vert(i + 1, j + 1), vert(i, j + 1)];
        for (const [a, b, d] of [
          [0, 1, 2],
          [0, 2, 3],
        ]) {
          const tri = [quad[a], quad[b], quad[d]];
          const hy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
          c.copy(grass)
            .lerp(dirt, THREE.MathUtils.smoothstep(hy, 10, 60))
            .lerp(rock, THREE.MathUtils.smoothstep(hy, 70, 120));
          for (const v of tri) {
            pos.push(v[0], v[1], v[2]);
            colors.push(c.r, c.g, c.b);
          }
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    // Wound so the faces point up as seen from inside the ring.
    g.index = null;
    g.computeVertexNormals();
    const nrm = g.getAttribute('normal');
    for (let i = 0; i < nrm.count; i++)
      if (nrm.getY(i) < 0) nrm.setXYZ(i, -nrm.getX(i), -nrm.getY(i), -nrm.getZ(i));
    return g;
  }, [inner, outer, gap, scale]);
  return (
    <mesh geometry={geom} receiveShadow>
      <meshStandardMaterial vertexColors flatShading roughness={1} side={THREE.DoubleSide} />
    </mesh>
  );
}
