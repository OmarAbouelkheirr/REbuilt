#!/usr/bin/env node
// Builds all 6 non-character REBOOT Phase 3 assets:
//   - p3-utility-truck       (CC0 Kenney truck + REBOOT PBR + flatbed/rack/lights + steer & roll anims)
//   - p3-logistics-forklift  (REBOOT amber counterbalance forklift + Kenney factory parts + lifting mast/forks)
//   - p3-utility-cart        (Industrial flatbed cargo cart/trailer + wood deck + wheels + roll anim)
//   - p3-portable-terminal   (CC0 Quaternius Computer + armored field pedestal + #4FD1E5 telemetry screen)
//   - p3-resource-props-kit  (7 labeled resource/container modules from CC0 Survival/Cyberpunk/Factory packs)
//   - p3-tools-equipment-kit (6 labeled handheld/field engineering tools matched to 1.8m character sockets)

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import {
  dedup,
  getGLPrimitiveCount,
  prune,
  simplify,
  tangents,
  unweld,
  weld,
} from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { generateTangents } from 'mikktspace';
import { validateBytes } from 'gltf-validator';
import { generatePbrMapSet } from './lib/pbr-canvas.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'assets/imports/_p3_sources');
const OUT_DIR = join(root, 'assets/exports/phase-3/props');

function addBoxGeo(posList, normList, uvList, idxList, size, center = [0, 0, 0], rotEuler = [0, 0, 0]) {
  const geo = new THREE.BoxGeometry(size[0], size[1], size[2]);
  if (rotEuler[0] || rotEuler[1] || rotEuler[2]) {
    geo.rotateX(rotEuler[0]);
    geo.rotateY(rotEuler[1]);
    geo.rotateZ(rotEuler[2]);
  }
  geo.translate(center[0], center[1], center[2]);
  appendThreeGeometry(posList, normList, uvList, idxList, geo);
  geo.dispose();
}

function addCylGeo(
  posList,
  normList,
  uvList,
  idxList,
  rTop,
  rBot,
  height,
  segs,
  center = [0, 0, 0],
  rotEuler = [0, 0, 0],
) {
  const geo = new THREE.CylinderGeometry(rTop, rBot, height, segs);
  if (rotEuler[0] || rotEuler[1] || rotEuler[2]) {
    geo.rotateX(rotEuler[0]);
    geo.rotateY(rotEuler[1]);
    geo.rotateZ(rotEuler[2]);
  }
  geo.translate(center[0], center[1], center[2]);
  appendThreeGeometry(posList, normList, uvList, idxList, geo);
  geo.dispose();
}

function appendThreeGeometry(posList, normList, uvList, idxList, geo) {
  const baseVert = posList.length / 3;
  const p = geo.getAttribute('position');
  const n = geo.getAttribute('normal');
  const u = geo.getAttribute('uv');
  const idx = geo.getIndex();
  for (let i = 0; i < p.count; i++) {
    posList.push(p.getX(i), p.getY(i), p.getZ(i));
    normList.push(n.getX(i), n.getY(i), n.getZ(i));
    uvList.push(u.getX(i), u.getY(i));
  }
  if (idx) {
    for (let i = 0; i < idx.count; i++) idxList.push(baseVert + idx.getX(i));
  } else {
    for (let i = 0; i < p.count; i++) idxList.push(baseVert + i);
  }
}

function buildPrimitiveFromBuffers(doc, posList, normList, uvList, idxList, mat) {
  const buf = doc.getRoot().listBuffers()[0] ?? doc.createBuffer();
  const prim = doc.createPrimitive();
  prim.setAttribute(
    'POSITION',
    doc.createAccessor().setType('VEC3').setArray(new Float32Array(posList)).setBuffer(buf),
  );
  prim.setAttribute(
    'NORMAL',
    doc.createAccessor().setType('VEC3').setArray(new Float32Array(normList)).setBuffer(buf),
  );
  prim.setAttribute(
    'TEXCOORD_0',
    doc.createAccessor().setType('VEC2').setArray(new Float32Array(uvList)).setBuffer(buf),
  );
  prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(idxList)).setBuffer(buf));
  prim.setMaterial(mat);
  return prim;
}

const PROP_TEX_CACHE = new WeakMap();

function makeMaterial(doc, spec) {
  let sharedSurface = PROP_TEX_CACHE.get(doc);
  if (!sharedSurface) {
    sharedSurface = new Map();
    PROP_TEX_CACHE.set(doc, sharedSurface);
  }
  const mat = doc.createMaterial(spec.name);
  if (spec.pattern) {
    const texSize = spec.size ?? 256;
    const maps = generatePbrMapSet({
      size: texSize,
      pattern: spec.pattern,
      hex: spec.colorHex,
      accentHex: spec.accentHex ?? '#3B4148',
      baseRoughness: spec.roughness ?? 0.78,
      baseMetalness: spec.metalness ?? 0.12,
      seed: spec.seed ?? 11,
    });
    const surfKey = `${texSize}_${spec.pattern}_${spec.roughness ?? 0.78}_${spec.metalness ?? 0.12}`;
    let pair = sharedSurface.get(surfKey);
    if (!pair) {
      pair = {
        normTex: doc.createTexture(`${surfKey}_norm`).setImage(maps.normalPng).setMimeType('image/png'),
        mrTex: doc.createTexture(`${surfKey}_mr`).setImage(maps.mrPng).setMimeType('image/png'),
      };
      sharedSurface.set(surfKey, pair);
    }
    mat.setBaseColorFactor([1, 1, 1, 1]);
    mat.setBaseColorTexture(
      doc.createTexture(`${spec.name}_albedo`).setImage(maps.baseColorPng).setMimeType('image/png'),
    );
    mat.setNormalTexture(pair.normTex);
    mat.setNormalScale(spec.normalScale ?? 0.55);
    mat.setMetallicRoughnessTexture(pair.mrTex);
    mat.setRoughnessFactor(1.0);
    mat.setMetallicFactor((spec.metalness ?? 0.12) > 0.01 ? 1.0 : 0.0);
  } else {
    const c = new THREE.Color(spec.colorHex);
    mat.setBaseColorFactor([c.r, c.g, c.b, 1]);
    mat.setRoughnessFactor(spec.roughness ?? 0.75);
    mat.setMetallicFactor(spec.metalness ?? 0.1);
  }
  if (spec.emissiveHex) {
    const em = new THREE.Color(spec.emissiveHex);
    mat.setEmissiveFactor([em.r, em.g, em.b]);
  }
  return mat;
}

function makePartNode(doc, name, prims, translation = [0, 0, 0]) {
  const mesh = doc.createMesh(name);
  for (const p of prims) mesh.addPrimitive(p);
  return doc.createNode(name).setTranslation(translation).setMesh(mesh);
}

function addSpinAnim(doc, animName, wheelNodes, steerNodes = [], steerAngle = 0) {
  const buf = doc.getRoot().listBuffers()[0] ?? doc.createBuffer();
  const times = new Float32Array([0, 0.25, 0.5, 0.75, 1.0]);
  const timeAcc = doc.createAccessor().setType('SCALAR').setArray(times).setBuffer(buf);
  const anim = doc.createAnimation(animName);

  // Full 2*PI wheel rotation around X axis in linear steps
  const quats = new Float32Array(times.length * 4);
  for (let i = 0; i < times.length; i++) {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), times[i] * Math.PI * 2);
    quats[i * 4] = q.x;
    quats[i * 4 + 1] = q.y;
    quats[i * 4 + 2] = q.z;
    quats[i * 4 + 3] = q.w;
  }
  const rotAcc = doc.createAccessor().setType('VEC4').setArray(quats).setBuffer(buf);
  for (const w of wheelNodes) {
    const sampler = doc
      .createAnimationSampler()
      .setInput(timeAcc)
      .setOutput(rotAcc)
      .setInterpolation('LINEAR');
    anim.addSampler(sampler);
    anim.addChannel(
      doc.createAnimationChannel().setTargetNode(w).setTargetPath('rotation').setSampler(sampler),
    );
  }
  if (steerNodes.length && steerAngle !== 0) {
    const sQuats = new Float32Array(times.length * 4);
    for (let i = 0; i < times.length; i++) {
      const ang = Math.sin(times[i] * Math.PI * 2) * steerAngle;
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ang);
      sQuats[i * 4] = q.x;
      sQuats[i * 4 + 1] = q.y;
      sQuats[i * 4 + 2] = q.z;
      sQuats[i * 4 + 3] = q.w;
    }
    const sAcc = doc.createAccessor().setType('VEC4').setArray(sQuats).setBuffer(buf);
    for (const s of steerNodes) {
      const sampler = doc
        .createAnimationSampler()
        .setInput(timeAcc)
        .setOutput(sAcc)
        .setInterpolation('LINEAR');
      anim.addSampler(sampler);
      anim.addChannel(
        doc.createAnimationChannel().setTargetNode(s).setTargetPath('rotation').setSampler(sampler),
      );
    }
  }
}

async function importSourceMeshes(targetDoc, relGlb, targetMaxMeters, materialMapFn, simplifyRatio = 1.0) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const srcDoc = await io.read(join(SRC, relGlb));
  if (simplifyRatio < 1.0) {
    await srcDoc.transform(
      weld({ tolerance: 0.001 }),
      simplify({ simplifier: MeshoptSimplifier, ratio: simplifyRatio, error: 0.015, lockBorder: false }),
    );
  }
  const buf = targetDoc.getRoot().listBuffers()[0] ?? targetDoc.createBuffer();
  const srcRootNodes = srcDoc.getRoot().listScenes()[0].listChildren();

  // First pass: measure true world extent of all source primitives after matW
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;
  const vTmp = new THREE.Vector3();
  const meshEntries = [];
  for (const sNode of srcRootNodes) {
    sNode.traverse((srcN) => {
      const m = srcN.getMesh();
      if (!m) return;
      const matW = computeSrcWorld(srcN);
      meshEntries.push({ srcN, m, matW });
      for (const sp of m.listPrimitives()) {
        const sPos = sp.getAttribute('POSITION');
        for (let i = 0; i < sPos.getCount(); i++) {
          const p = sPos.getElement(i, []);
          vTmp.set(p[0], p[1], p[2]).applyMatrix4(matW);
          minX = Math.min(minX, vTmp.x);
          minY = Math.min(minY, vTmp.y);
          minZ = Math.min(minZ, vTmp.z);
          maxX = Math.max(maxX, vTmp.x);
          maxY = Math.max(maxY, vTmp.y);
          maxZ = Math.max(maxZ, vTmp.z);
        }
      }
    });
  }
  const extent = Math.max(1e-5, maxX - minX, maxY - minY, maxZ - minZ);
  const normScale = targetMaxMeters / extent;
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;

  const outNodes = [];
  for (const { srcN, m, matW } of meshEntries) {
    const dstMesh = targetDoc.createMesh(srcN.getName());
    for (const sp of m.listPrimitives()) {
      const dp = targetDoc.createPrimitive();
      const sPos = sp.getAttribute('POSITION');
      const sNorm = sp.getAttribute('NORMAL');
      const sUv = sp.getAttribute('TEXCOORD_0');
      const sIdx = sp.getIndices();

      const posArr = new Float32Array(sPos.getCount() * 3);
      const normArr = new Float32Array(sPos.getCount() * 3);
      const uvArr = new Float32Array(sPos.getCount() * 2);
      const nTmp = new THREE.Vector3();
      const nMat = new THREE.Matrix3().setFromMatrix4(matW);

      for (let i = 0; i < sPos.getCount(); i++) {
        const p = sPos.getElement(i, []);
        vTmp.set(p[0], p[1], p[2]).applyMatrix4(matW);
        const x = (vTmp.x - cx) * normScale;
        const y = (vTmp.y - minY) * normScale;
        const z = (vTmp.z - cz) * normScale;
        posArr[i * 3] = x;
        posArr[i * 3 + 1] = y;
        posArr[i * 3 + 2] = z;
        if (sNorm) {
          const nv = sNorm.getElement(i, []);
          nTmp.set(nv[0], nv[1], nv[2]).applyMatrix3(nMat).normalize();
          normArr[i * 3] = nTmp.x;
          normArr[i * 3 + 1] = nTmp.y;
          normArr[i * 3 + 2] = nTmp.z;
        }
        uvArr[i * 2] = (x + z) * 1.6;
        uvArr[i * 2 + 1] = y * 1.6;
      }
      dp.setAttribute('POSITION', targetDoc.createAccessor().setType('VEC3').setArray(posArr).setBuffer(buf));
      if (sNorm)
        dp.setAttribute(
          'NORMAL',
          targetDoc.createAccessor().setType('VEC3').setArray(normArr).setBuffer(buf),
        );
      dp.setAttribute(
        'TEXCOORD_0',
        targetDoc.createAccessor().setType('VEC2').setArray(uvArr).setBuffer(buf),
      );
      if (sIdx) {
        dp.setIndices(
          targetDoc
            .createAccessor()
            .setType('SCALAR')
            .setArray(new Uint32Array(sIdx.getArray()))
            .setBuffer(buf),
        );
      }
      const origMatName = sp.getMaterial()?.getName() ?? 'default';
      const origFactor = sp.getMaterial()?.getBaseColorFactor() ?? [0.7, 0.7, 0.7, 1];
      dp.setMaterial(materialMapFn(origMatName, origFactor, sUv, sp));
      dstMesh.addPrimitive(dp);
    }
    outNodes.push(targetDoc.createNode(srcN.getName()).setMesh(dstMesh));
  }
  return outNodes;
}

function computeSrcWorld(node) {
  const t = node.getTranslation();
  const r = node.getRotation();
  const s = node.getScale();
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(t[0], t[1], t[2]),
    new THREE.Quaternion(r[0], r[1], r[2], r[3]),
    new THREE.Vector3(s[0], s[1], s[2]),
  );
  const p = node.getParentNode();
  return p ? new THREE.Matrix4().multiplyMatrices(computeSrcWorld(p), m) : m;
}

async function finalizeDoc(doc, id, keepSockets = []) {
  await doc.transform(
    unweld(),
    tangents({ generateTangents }),
    weld({ tolerance: 0.0001 }),
    dedup(),
    prune({ keepLeaves: true }),
  );
  // Sanitize zero tangents
  for (const m of doc.getRoot().listMeshes()) {
    for (const p of m.listPrimitives()) {
      const tan = p.getAttribute('TANGENT');
      if (!tan) continue;
      for (let i = 0; i < tan.getCount(); i++) {
        const v = tan.getElement(i, []);
        const len = Math.hypot(v[0], v[1], v[2]);
        if (len < 1e-4) tan.setElement(i, [1, 0, 0, v[3] || 1]);
        else if (Math.abs(len - 1) > 1e-3) tan.setElement(i, [v[0] / len, v[1] / len, v[2] / len, v[3] || 1]);
      }
    }
  }
  const scene = doc.getRoot().listScenes()[0];
  for (const s of keepSockets) {
    if (!doc.getRoot().listNodes().includes(s.node)) {
      (s.parent ?? scene).addChild(s.node);
    }
  }
  let tris = 0;
  for (const m of doc.getRoot().listMeshes())
    for (const p of m.listPrimitives()) tris += getGLPrimitiveCount(p);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const bytes = await io.writeBinary(doc);
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, `${id}.glb`), bytes);
  const report = await validateBytes(bytes);
  console.log(
    `BUILT ${id}: ${tris} tris, ${(bytes.byteLength / 1024).toFixed(1)} KB, anims=${doc.getRoot().listAnimations().length}, errs=${report.issues.numErrors}, warns=${report.issues.numWarnings}`,
  );
  if (report.issues.numErrors > 0) console.error(report.issues.messages.slice(0, 6));
}

function createCleanDoc(name) {
  const doc = new Document();
  doc.createBuffer();
  doc.getRoot().setDefaultScene(doc.createScene(name));
  return doc;
}

// =========================================================================
// 1. p3-utility-truck (4.15m REBOOT Industrial Utility Truck from Kenney CC0)
// =========================================================================
async function buildUtilityTruck() {
  const doc = createCleanDoc('p3-utility-truck');
  const scene = doc.getRoot().listScenes()[0];
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const srcTruck = await io.read(join(SRC, 'kenney_vehicles/vehicle-truck-yellow.glb'));
  const S = 1.48; // 2.8m * 1.48 = 4.14m truck length (matches 4.2m roadmap spec)

  const matBody = makeMaterial(doc, {
    name: 'truck_teal_paint',
    size: 512,
    pattern: 'painted-metal',
    colorHex: '#4C827D',
    accentHex: '#355A57',
    roughness: 0.62,
    metalness: 0.25,
    seed: 21,
  });
  const matGlass = makeMaterial(doc, {
    name: 'truck_cab_glass',
    colorHex: '#24313A',
    roughness: 0.22,
    metalness: 0.35,
  });
  const matTrim = makeMaterial(doc, {
    name: 'truck_steel_chassis',
    pattern: 'painted-metal',
    colorHex: '#3B4148',
    accentHex: '#23272B',
    roughness: 0.72,
    metalness: 0.32,
    seed: 22,
  });
  const matTire = makeMaterial(doc, {
    name: 'truck_rubber_tire',
    pattern: 'rubber',
    colorHex: '#23272B',
    accentHex: '#15181B',
    roughness: 0.9,
    metalness: 0.02,
    seed: 23,
  });
  const matWood = makeMaterial(doc, {
    name: 'truck_wood_bed',
    pattern: 'wood-slat',
    colorHex: '#8E6942',
    accentHex: '#5E4429',
    roughness: 0.85,
    metalness: 0.0,
    seed: 24,
  });
  const matAmber = makeMaterial(doc, {
    name: 'truck_safety_amber',
    pattern: 'painted-metal',
    colorHex: '#E09F2D',
    accentHex: '#B67B1B',
    roughness: 0.5,
    metalness: 0.16,
    emissiveHex: '#6E4609',
    seed: 25,
  });
  const matHeadlight = makeMaterial(doc, {
    name: 'truck_headlight',
    colorHex: '#F3EAD3',
    roughness: 0.28,
    metalness: 0.1,
    emissiveHex: '#FFF0C2',
  });
  const matTaillight = makeMaterial(doc, {
    name: 'truck_taillight',
    colorHex: '#C94A38',
    roughness: 0.35,
    metalness: 0.1,
    emissiveHex: '#9E2A1B',
  });
  const matSilver = makeMaterial(doc, {
    name: 'truck_steel_rail',
    colorHex: '#9AA4AE',
    roughness: 0.48,
    metalness: 0.55,
  });

  // Split Kenney triangles cleanly by colormap UV bucket into dedicated PBR primitives
  function splitKenneyMesh(srcNode, bucketSelector) {
    const srcPrim = srcNode.getMesh().listPrimitives()[0];
    const sPos = srcPrim.getAttribute('POSITION');
    const sNorm = srcPrim.getAttribute('NORMAL');
    const sUv = srcPrim.getAttribute('TEXCOORD_0');
    const sIdx = srcPrim.getIndices();
    const buckets = new Map();

    const triCount = sIdx ? sIdx.getCount() / 3 : sPos.getCount() / 3;
    for (let t = 0; t < triCount; t++) {
      const i0 = sIdx ? sIdx.getElement(t * 3, []) : t * 3;
      const i1 = sIdx ? sIdx.getElement(t * 3 + 1, []) : t * 3 + 1;
      const i2 = sIdx ? sIdx.getElement(t * 3 + 2, []) : t * 3 + 2;
      const u0 = sUv.getElement(i0, []);
      const mat = bucketSelector(u0[0], u0[1]);
      if (!buckets.has(mat)) buckets.set(mat, { pos: [], norm: [], uv: [], idx: [] });
      const b = buckets.get(mat);
      const base = b.pos.length / 3;
      for (const vi of [i0, i1, i2]) {
        const p = sPos.getElement(vi, []);
        const x = p[0] * S;
        const y = p[1] * S;
        const z = p[2] * S;
        b.pos.push(x, y, z);
        const n = sNorm.getElement(vi, []);
        b.norm.push(n[0], n[1], n[2]);
        b.uv.push((x + z) * 0.9, y * 0.9);
      }
      b.idx.push(base, base + 1, base + 2);
    }
    return [...buckets.entries()].map(([mat, b]) =>
      buildPrimitiveFromBuffers(doc, b.pos, b.norm, b.uv, b.idx, mat),
    );
  }

  const truckRoot = doc.createNode('truck_chassis');
  scene.addChild(truckRoot);

  const srcByName = new Map(
    srcTruck
      .getRoot()
      .listNodes()
      .map((n) => [n.getName(), n]),
  );

  // Body & underside translated cleanly by scaled source translations
  const bodyNode = srcByName.get('body');
  const bodyPrims = splitKenneyMesh(bodyNode, (u, v) => {
    if (u > 0.4 && u < 0.53) return matBody; // yellow paint -> REBOOT muted teal
    if (u > 0.55 && u < 0.65) return v > 0.86 ? matTrim : matGlass; // slate trim vs cab window
    if (u > 0.68) return v > 0.74 ? matHeadlight : matTaillight;
    return matTrim;
  });
  const bodyDst = makePartNode(
    doc,
    'truck_body',
    bodyPrims,
    bodyNode.getTranslation().map((v) => v * S),
  );
  truckRoot.addChild(bodyDst);

  const underNode = srcByName.get('underside');
  if (underNode?.getMesh()) {
    const underPrims = splitKenneyMesh(underNode, () => matTrim);
    truckRoot.addChild(
      makePartNode(
        doc,
        'truck_underside',
        underPrims,
        underNode.getTranslation().map((v) => v * S),
      ),
    );
  }

  // Upgrade details attached to truck body: cargo wood bed slats, tubular cab roll-rack, amber roof beacon, bullbar, mirrors, exhaust
  const woodPos = [],
    woodNorm = [],
    woodUv = [],
    woodIdx = [];
  for (let i = -3; i <= 3; i++) {
    addBoxGeo(woodPos, woodNorm, woodUv, woodIdx, [0.22, 0.04, 1.55], [i * 0.25, 0.32 * S, -0.48 * S]);
  }
  const bedMesh = doc
    .createMesh('cargo_bed_planks')
    .addPrimitive(buildPrimitiveFromBuffers(doc, woodPos, woodNorm, woodUv, woodIdx, matWood));
  truckRoot.addChild(doc.createNode('cargo_bed_planks').setMesh(bedMesh));

  // Steel roll-rack + cab protection bar + front bullbar + side mirrors + exhaust
  const rackPos = [],
    rackNorm = [],
    rackUv = [],
    rackIdx = [];
  addBoxGeo(rackPos, rackNorm, rackUv, rackIdx, [1.86, 0.08, 0.08], [0, 1.58 * S, 0.02]); // rack top bar
  addBoxGeo(rackPos, rackNorm, rackUv, rackIdx, [0.08, 0.78 * S, 0.08], [-0.89, 1.18 * S, 0.02]);
  addBoxGeo(rackPos, rackNorm, rackUv, rackIdx, [0.08, 0.78 * S, 0.08], [0.89, 1.18 * S, 0.02]);
  addBoxGeo(rackPos, rackNorm, rackUv, rackIdx, [1.74, 0.05, 0.05], [0, 1.32 * S, 0.02]);
  // Cargo bed side rails
  addBoxGeo(rackPos, rackNorm, rackUv, rackIdx, [0.06, 0.06, 1.75], [-0.94, 0.94 * S, -0.68 * S]);
  addBoxGeo(rackPos, rackNorm, rackUv, rackIdx, [0.06, 0.06, 1.75], [0.94, 0.94 * S, -0.68 * S]);
  addBoxGeo(rackPos, rackNorm, rackUv, rackIdx, [0.06, 0.28, 0.06], [-0.94, 0.8 * S, -1.25 * S]);
  addBoxGeo(rackPos, rackNorm, rackUv, rackIdx, [0.06, 0.28, 0.06], [0.94, 0.8 * S, -1.25 * S]);
  // Front bullbar & side mirrors
  addBoxGeo(rackPos, rackNorm, rackUv, rackIdx, [1.56, 0.22, 0.14], [0, 0.46 * S, 1.44 * S]);
  addBoxGeo(rackPos, rackNorm, rackUv, rackIdx, [0.14, 0.22, 0.09], [1.14, 1.05 * S, 0.56 * S]);
  addBoxGeo(rackPos, rackNorm, rackUv, rackIdx, [0.14, 0.22, 0.09], [-1.14, 1.05 * S, 0.56 * S]);
  // Exhaust stack
  addCylGeo(rackPos, rackNorm, rackUv, rackIdx, 0.055, 0.055, 0.85, 10, [-0.94, 1.08 * S, -0.05]);
  // Rear hitch
  addBoxGeo(rackPos, rackNorm, rackUv, rackIdx, [0.22, 0.12, 0.28], [0, 0.34 * S, -1.46 * S]);
  truckRoot.addChild(
    makePartNode(doc, 'truck_roll_rack', [
      buildPrimitiveFromBuffers(doc, rackPos, rackNorm, rackUv, rackIdx, matSilver),
    ]),
  );

  // Amber safety beacon & hazard bumper trim
  const ambPos2 = [],
    ambNorm2 = [],
    ambUv2 = [],
    ambIdx2 = [];
  addBoxGeo(ambPos2, ambNorm2, ambUv2, ambIdx2, [0.72, 0.13, 0.2], [0, 1.66 * S, 0.42 * S]);
  addBoxGeo(ambPos2, ambNorm2, ambUv2, ambIdx2, [0.42, 0.1, 0.07], [0, 0.5 * S, 1.48 * S]);
  addBoxGeo(ambPos2, ambNorm2, ambUv2, ambIdx2, [1.96, 0.07, 0.09], [0, 0.46 * S, -1.39 * S]);
  truckRoot.addChild(
    makePartNode(doc, 'truck_safety_beacons', [
      buildPrimitiveFromBuffers(doc, ambPos2, ambNorm2, ambUv2, ambIdx2, matAmber),
    ]),
  );

  // 4 separate rotating wheels + front steering pivots
  const wheelDefs = [
    ['wheel-front-left', 'steer_fl', 'wheel_fl'],
    ['wheel-front-right', 'steer_fr', 'wheel_fr'],
    ['wheel-back-left', null, 'wheel_bl'],
    ['wheel-back-right', null, 'wheel_br'],
  ];
  const wheelNodes = [];
  const steerNodes = [];
  for (const [srcName, steerName, dstName] of wheelDefs) {
    const wn = srcByName.get(srcName);
    const wPrims = splitKenneyMesh(wn, (u) => (u > 0.55 ? matSilver : matTire));
    const tScaled = wn.getTranslation().map((v) => v * S);
    if (steerName) {
      const steerNode = doc.createNode(steerName).setTranslation(tScaled);
      const wNode = makePartNode(doc, dstName, wPrims, [0, 0, 0]);
      steerNode.addChild(wNode);
      truckRoot.addChild(steerNode);
      steerNodes.push(steerNode);
      wheelNodes.push(wNode);
    } else {
      const wNode = makePartNode(doc, dstName, wPrims, tScaled);
      truckRoot.addChild(wNode);
      wheelNodes.push(wNode);
    }
  }

  addSpinAnim(doc, 'drive_roll', wheelNodes, [], 0);
  addSpinAnim(doc, 'steer_turn', wheelNodes, steerNodes, 0.38);

  const sockDriver = doc.createNode('socket_driver').setTranslation([0.36, 0.62 * S, 0.35 * S]);
  const sockCargo1 = doc.createNode('socket_cargo_1').setTranslation([0, 0.38 * S, -0.42 * S]);
  const sockCargo2 = doc.createNode('socket_cargo_2').setTranslation([0, 0.38 * S, -1.02 * S]);
  truckRoot.addChild(sockDriver);
  truckRoot.addChild(sockCargo1);
  truckRoot.addChild(sockCargo2);

  await finalizeDoc(doc, 'p3-utility-truck', [
    { node: sockDriver, parent: truckRoot },
    { node: sockCargo1, parent: truckRoot },
    { node: sockCargo2, parent: truckRoot },
  ]);
}

// =========================================================================
// 2. p3-logistics-forklift (2.65m Counterbalance Industrial Forklift)
// =========================================================================
async function buildForklift() {
  const doc = createCleanDoc('p3-logistics-forklift');
  const scene = doc.getRoot().listScenes()[0];
  const rootNode = doc.createNode('forklift_root');
  scene.addChild(rootNode);

  const matAmber = makeMaterial(doc, {
    name: 'forklift_amber_body',
    size: 512,
    pattern: 'painted-metal',
    colorHex: '#E09F2D',
    accentHex: '#B67B1B',
    roughness: 0.56,
    metalness: 0.22,
    seed: 31,
  });
  const matDark = makeMaterial(doc, {
    name: 'forklift_dark_steel',
    pattern: 'painted-metal',
    colorHex: '#3B4148',
    accentHex: '#23272B',
    roughness: 0.72,
    metalness: 0.35,
    seed: 32,
  });
  const matOffWhite = makeMaterial(doc, {
    name: 'forklift_mast_paint',
    pattern: 'painted-metal',
    colorHex: '#DDD6C7',
    accentHex: '#A8A295',
    roughness: 0.68,
    metalness: 0.16,
    seed: 33,
  });
  const matTire = makeMaterial(doc, {
    name: 'forklift_rubber_tire',
    pattern: 'rubber',
    colorHex: '#22262A',
    accentHex: '#15181B',
    roughness: 0.9,
    metalness: 0.02,
    seed: 34,
  });
  const matFork = makeMaterial(doc, {
    name: 'forklift_forged_steel',
    colorHex: '#7A848E',
    roughness: 0.45,
    metalness: 0.65,
  });
  const matGlow = makeMaterial(doc, {
    name: 'forklift_beacon',
    colorHex: '#F3B43F',
    roughness: 0.25,
    metalness: 0.1,
    emissiveHex: '#E09F2D',
  });

  // Main Amber chassis + counterweight + cab deck
  const bodyP = [],
    bodyN = [],
    bodyU = [],
    bodyI = [];
  addBoxGeo(bodyP, bodyN, bodyU, bodyI, [1.18, 0.52, 1.55], [0, 0.48, -0.15]); // lower body
  addBoxGeo(bodyP, bodyN, bodyU, bodyI, [1.2, 0.62, 0.58], [0, 0.68, -0.78]); // rounded-tier counterweight
  addBoxGeo(bodyP, bodyN, bodyU, bodyI, [1.14, 0.22, 0.42], [0, 0.62, 0.48]); // front cowl
  rootNode.addChild(
    makePartNode(doc, 'forklift_chassis', [
      buildPrimitiveFromBuffers(doc, bodyP, bodyN, bodyU, bodyI, matAmber),
    ]),
  );

  // ROPS overhead roll cage, seat, steering column & axle frame
  const cageP = [],
    cageN = [],
    cageU = [],
    cageI = [];
  addBoxGeo(cageP, cageN, cageU, cageI, [0.96, 0.12, 0.92], [0, 2.08, -0.18]); // canopy frame
  addBoxGeo(cageP, cageN, cageU, cageI, [0.08, 1.38, 0.08], [-0.44, 1.38, 0.24]);
  addBoxGeo(cageP, cageN, cageU, cageI, [0.08, 1.38, 0.08], [0.44, 1.38, 0.24]);
  addBoxGeo(cageP, cageN, cageU, cageI, [0.08, 1.15, 0.08], [-0.44, 1.5, -0.6]);
  addBoxGeo(cageP, cageN, cageU, cageI, [0.08, 1.15, 0.08], [0.44, 1.5, -0.6]);
  // Seat & steering wheel
  addBoxGeo(cageP, cageN, cageU, cageI, [0.46, 0.14, 0.44], [0, 0.84, -0.22]);
  addBoxGeo(cageP, cageN, cageU, cageI, [0.44, 0.44, 0.12], [0, 1.1, -0.4]);
  addCylGeo(cageP, cageN, cageU, cageI, 0.04, 0.04, 0.58, 8, [0, 1.0, 0.22], [-0.35, 0, 0]);
  addCylGeo(cageP, cageN, cageU, cageI, 0.18, 0.18, 0.04, 14, [0, 1.24, 0.12], [-0.35, 0, 0]);
  // Rear bumper counterweight accent
  addBoxGeo(cageP, cageN, cageU, cageI, [1.14, 0.18, 0.12], [0, 0.42, -1.06]);
  rootNode.addChild(
    makePartNode(doc, 'forklift_rops_cabin', [
      buildPrimitiveFromBuffers(doc, cageP, cageN, cageU, cageI, matDark),
    ]),
  );

  // Off-white twin vertical mast channels + hydraulic cylinder (using Kenney piston-round + warning-orange beacon!)
  const mastP = [],
    mastN = [],
    mastU = [],
    mastI = [];
  addBoxGeo(mastP, mastN, mastU, mastI, [0.11, 2.02, 0.14], [-0.42, 1.14, 0.68]);
  addBoxGeo(mastP, mastN, mastU, mastI, [0.11, 2.02, 0.14], [0.42, 1.14, 0.68]);
  addBoxGeo(mastP, mastN, mastU, mastI, [0.88, 0.1, 0.12], [0, 2.12, 0.68]);
  addBoxGeo(mastP, mastN, mastU, mastI, [0.88, 0.1, 0.12], [0, 1.18, 0.68]);
  rootNode.addChild(
    makePartNode(doc, 'forklift_mast', [
      buildPrimitiveFromBuffers(doc, mastP, mastN, mastU, mastI, matOffWhite),
    ]),
  );

  // Animated lifting carriage + steel fork tines + socket_pallet
  const forkGroup = doc.createNode('arm_fork').setTranslation([0, 0, 0]);
  const forkP = [],
    forkN = [],
    forkU = [],
    forkI = [];
  addBoxGeo(forkP, forkN, forkU, forkI, [0.92, 0.62, 0.08], [0, 0.42, 0.78]); // backrest plate
  addBoxGeo(forkP, forkN, forkU, forkI, [0.14, 0.055, 1.05], [-0.28, 0.12, 1.32]); // left fork tine
  addBoxGeo(forkP, forkN, forkU, forkI, [0.14, 0.055, 1.05], [0.28, 0.12, 1.32]); // right fork tine
  addBoxGeo(forkP, forkN, forkU, forkI, [0.14, 0.28, 0.06], [-0.28, 0.24, 0.82]);
  addBoxGeo(forkP, forkN, forkU, forkI, [0.14, 0.28, 0.06], [0.28, 0.24, 0.82]);
  forkGroup.addChild(
    makePartNode(doc, 'fork_carriage_tines', [
      buildPrimitiveFromBuffers(doc, forkP, forkN, forkU, forkI, matFork),
    ]),
  );
  const sockPallet = doc.createNode('socket_pallet').setTranslation([0, 0.16, 1.32]);
  forkGroup.addChild(sockPallet);
  rootNode.addChild(forkGroup);

  // Reuse CC0 Kenney piston-round for hydraulic lift cylinder & warning-orange beacon!
  const pistonNodes = await importSourceMeshes(
    doc,
    'kenney_factory/Models/GLB format/piston-round.glb',
    0.45,
    () => matOffWhite,
  );
  for (const pn of pistonNodes) {
    pn.setTranslation([0, 0.42, 0.68]);
    rootNode.addChild(pn);
  }
  const beaconNodes = await importSourceMeshes(
    doc,
    'kenney_factory/Models/GLB format/warning-orange.glb',
    0.24,
    () => matGlow,
  );
  for (const bn of beaconNodes) {
    bn.setTranslation([0, 2.14, -0.44]);
    rootNode.addChild(bn);
  }

  // 4 industrial solid wheels (larger front drive wheels, smaller rear steer wheels)
  const wheelCoords = [
    ['wheel_fl', [-0.56, 0.28, 0.46], 0.28, 0.18, null],
    ['wheel_fr', [0.56, 0.28, 0.46], 0.28, 0.18, null],
    ['wheel_bl', [-0.5, 0.22, -0.78], 0.22, 0.15, 'steer_bl'],
    ['wheel_br', [0.5, 0.22, -0.78], 0.22, 0.15, 'steer_br'],
  ];
  const wheelNodes = [];
  for (const [wName, pos, rad, wid, steerName] of wheelCoords) {
    const tP = [],
      tN = [],
      tU = [],
      tI = [];
    addCylGeo(tP, tN, tU, tI, rad, rad, wid, 16, [0, 0, 0], [0, 0, Math.PI / 2]);
    const rP = [],
      rN = [],
      rU = [],
      rI = [];
    addCylGeo(rP, rN, rU, rI, rad * 0.52, rad * 0.52, wid + 0.02, 12, [0, 0, 0], [0, 0, Math.PI / 2]);
    const wNode = makePartNode(
      doc,
      wName,
      [
        buildPrimitiveFromBuffers(doc, tP, tN, tU, tI, matTire),
        buildPrimitiveFromBuffers(doc, rP, rN, rU, rI, matAmber),
      ],
      steerName ? [0, 0, 0] : pos,
    );
    if (steerName) {
      const sNode = doc.createNode(steerName).setTranslation(pos);
      sNode.addChild(wNode);
      rootNode.addChild(sNode);
    } else {
      rootNode.addChild(wNode);
    }
    wheelNodes.push(wNode);
  }

  // Forklift animations: fork_lift_cycle (raise/lower arm_fork smoothly) + drive_roll
  addSpinAnim(doc, 'drive_roll', wheelNodes);
  const buf = doc.getRoot().listBuffers()[0];
  const times = new Float32Array([0, 0.5, 1.0, 1.5, 2.0]);
  const posArr = new Float32Array([0, 0, 0, 0, 0.65, 0, 0, 1.25, 0, 0, 0.65, 0, 0, 0, 0]);
  const tAcc = doc.createAccessor().setType('SCALAR').setArray(times).setBuffer(buf);
  const pAcc = doc.createAccessor().setType('VEC3').setArray(posArr).setBuffer(buf);
  const liftAnim = doc.createAnimation('fork_lift_cycle');
  const samp = doc.createAnimationSampler().setInput(tAcc).setOutput(pAcc).setInterpolation('LINEAR');
  liftAnim.addSampler(samp);
  liftAnim.addChannel(
    doc.createAnimationChannel().setTargetNode(forkGroup).setTargetPath('translation').setSampler(samp),
  );

  const sockDriver = doc.createNode('socket_driver').setTranslation([0, 0.92, -0.18]);
  rootNode.addChild(sockDriver);

  await finalizeDoc(doc, 'p3-logistics-forklift', [
    { node: sockDriver, parent: rootNode },
    { node: sockPallet, parent: forkGroup },
  ]);
}

// =========================================================================
// 3. p3-utility-cart (2.2m Towed/Pushed Industrial Cargo Cart)
// =========================================================================
async function buildUtilityCart() {
  const doc = createCleanDoc('p3-utility-cart');
  const scene = doc.getRoot().listScenes()[0];
  const rootNode = doc.createNode('cart_root');
  scene.addChild(rootNode);

  const matSteel = makeMaterial(doc, {
    name: 'cart_slate_frame',
    pattern: 'painted-metal',
    colorHex: '#4E5862',
    accentHex: '#31383F',
    roughness: 0.72,
    metalness: 0.35,
    seed: 41,
  });
  const matWood = makeMaterial(doc, {
    name: 'cart_wood_deck',
    pattern: 'wood-slat',
    colorHex: '#9A744B',
    accentHex: '#63482B',
    roughness: 0.85,
    metalness: 0.0,
    seed: 42,
  });
  const matAmber = makeMaterial(doc, {
    name: 'cart_amber_bumper',
    pattern: 'painted-metal',
    colorHex: '#E09F2D',
    accentHex: '#A67119',
    roughness: 0.55,
    metalness: 0.16,
    seed: 43,
  });
  const matTire = makeMaterial(doc, {
    name: 'cart_rubber_wheel',
    pattern: 'rubber',
    colorHex: '#23272B',
    accentHex: '#15181B',
    roughness: 0.9,
    metalness: 0.02,
    seed: 44,
  });

  const frP = [],
    frN = [],
    frU = [],
    frI = [];
  addBoxGeo(frP, frN, frU, frI, [1.16, 0.08, 1.84], [0, 0.34, 0]); // perimeter steel deck frame
  // Push handle bars at back (-Z) & tow bar tongue at front (+Z)
  addCylGeo(frP, frN, frU, frI, 0.028, 0.028, 0.72, 8, [-0.52, 0.7, -0.88]);
  addCylGeo(frP, frN, frU, frI, 0.028, 0.028, 0.72, 8, [0.52, 0.7, -0.88]);
  addCylGeo(frP, frN, frU, frI, 0.03, 0.03, 1.08, 8, [0, 1.04, -0.88], [0, 0, Math.PI / 2]);
  // Low cargo guard side rails
  addBoxGeo(frP, frN, frU, frI, [0.05, 0.24, 1.72], [-0.56, 0.5, 0]);
  addBoxGeo(frP, frN, frU, frI, [0.05, 0.24, 1.72], [0.56, 0.5, 0]);
  // Front tow drawbar
  addBoxGeo(frP, frN, frU, frI, [0.1, 0.06, 0.42], [0, 0.28, 1.06]);
  rootNode.addChild(
    makePartNode(doc, 'cart_frame', [buildPrimitiveFromBuffers(doc, frP, frN, frU, frI, matSteel)]),
  );

  const dkP = [],
    dkN = [],
    dkU = [],
    dkI = [];
  for (let i = -2; i <= 2; i++) {
    addBoxGeo(dkP, dkN, dkU, dkI, [0.2, 0.05, 1.74], [i * 0.22, 0.4, 0]);
  }
  rootNode.addChild(
    makePartNode(doc, 'cart_wood_deck', [buildPrimitiveFromBuffers(doc, dkP, dkN, dkU, dkI, matWood)]),
  );

  const amP = [],
    amN = [],
    amU = [],
    amI = [];
  for (const x of [-0.57, 0.57])
    for (const z of [-0.9, 0.9]) {
      addBoxGeo(amP, amN, amU, amI, [0.1, 0.11, 0.1], [x, 0.35, z]);
    }
  rootNode.addChild(
    makePartNode(doc, 'cart_corner_bumpers', [buildPrimitiveFromBuffers(doc, amP, amN, amU, amI, matAmber)]),
  );

  const wheelNodes = [];
  for (const [name, pos] of [
    ['wheel_fl', [-0.52, 0.16, 0.68]],
    ['wheel_fr', [0.52, 0.16, 0.68]],
    ['wheel_bl', [-0.52, 0.16, -0.68]],
    ['wheel_br', [0.52, 0.16, -0.68]],
  ]) {
    const tP = [],
      tN = [],
      tU = [],
      tI = [];
    addCylGeo(tP, tN, tU, tI, 0.16, 0.16, 0.1, 14, [0, 0, 0], [0, 0, Math.PI / 2]);
    const rP = [],
      rN = [],
      rU = [],
      rI = [];
    addCylGeo(rP, rN, rU, rI, 0.08, 0.08, 0.11, 10, [0, 0, 0], [0, 0, Math.PI / 2]);
    const wNode = makePartNode(
      doc,
      name,
      [
        buildPrimitiveFromBuffers(doc, tP, tN, tU, tI, matTire),
        buildPrimitiveFromBuffers(doc, rP, rN, rU, rI, matAmber),
      ],
      pos,
    );
    rootNode.addChild(wNode);
    wheelNodes.push(wNode);
  }
  addSpinAnim(doc, 'wheel_roll', wheelNodes);

  const sPush = doc.createNode('socket_push').setTranslation([0, 0.95, -1.05]);
  const sTow = doc.createNode('socket_tow').setTranslation([0, 0.28, 1.24]);
  const sCargo1 = doc.createNode('socket_cargo_1').setTranslation([0, 0.43, 0.36]);
  const sCargo2 = doc.createNode('socket_cargo_2').setTranslation([0, 0.43, -0.36]);
  for (const s of [sPush, sTow, sCargo1, sCargo2]) rootNode.addChild(s);

  await finalizeDoc(
    doc,
    'p3-utility-cart',
    [sPush, sTow, sCargo1, sCargo2].map((node) => ({ node, parent: rootNode })),
  );
}

// =========================================================================
// 4. p3-portable-terminal (Interactive Field Programming Terminal <=1,200 tris)
// =========================================================================
async function buildPortableTerminal() {
  const doc = createCleanDoc('p3-portable-terminal');
  const scene = doc.getRoot().listScenes()[0];
  const rootNode = doc.createNode('terminal_root');
  scene.addChild(rootNode);

  const matOffWhite = makeMaterial(doc, {
    name: 'terminal_housing',
    pattern: 'painted-metal',
    colorHex: '#DDD6C7',
    accentHex: '#9EA4AA',
    roughness: 0.7,
    metalness: 0.15,
    seed: 51,
  });
  const matDark = makeMaterial(doc, {
    name: 'terminal_steel_stand',
    pattern: 'painted-metal',
    colorHex: '#3B4148',
    accentHex: '#23272B',
    roughness: 0.72,
    metalness: 0.32,
    seed: 52,
  });
  const matAmber = makeMaterial(doc, {
    name: 'terminal_safety_trim',
    pattern: 'painted-metal',
    colorHex: '#E09F2D',
    accentHex: '#B67B1B',
    roughness: 0.55,
    metalness: 0.15,
    seed: 53,
  });
  const matScreen = makeMaterial(doc, {
    name: 'terminal_code_screen',
    pattern: 'screen',
    colorHex: '#255D6B',
    accentHex: '#4FD1E5',
    roughness: 0.25,
    metalness: 0.05,
    emissiveHex: '#4FD1E5',
    seed: 54,
  });

  // Adapt CC0 Quaternius Computer.glb cleanly simplified slightly so total w/ field tripod <= 1,180 tris!
  const compNodes = await importSourceMeshes(
    doc,
    'quaternius/cyberpunk/Computer.glb',
    0.96,
    (origName) => {
      if (/Screen/i.test(origName)) return matScreen;
      if (/Orange/i.test(origName)) return matAmber;
      if (/LightGrey/i.test(origName)) return matOffWhite;
      return matDark;
    },
    0.88,
  );
  for (const cn of compNodes) {
    cn.setTranslation([0, 0.24, 0]);
    rootNode.addChild(cn);
  }

  // Ruggedized field tripod base + stabilizer footpad
  const stP = [],
    stN = [],
    stU = [],
    stI = [];
  addBoxGeo(stP, stN, stU, stI, [0.76, 0.06, 0.74], [0, 0.03, 0]);
  addBoxGeo(stP, stN, stU, stI, [0.46, 0.22, 0.54], [0, 0.16, 0]);
  rootNode.addChild(
    makePartNode(doc, 'terminal_field_base', [buildPrimitiveFromBuffers(doc, stP, stN, stU, stI, matDark)]),
  );

  const sockFront = doc.createNode('interact_front').setTranslation([0, 0, 0.75]);
  rootNode.addChild(sockFront);

  await finalizeDoc(doc, 'p3-portable-terminal', [{ node: sockFront, parent: rootNode }]);
}

// =========================================================================
// 5. p3-resource-props-kit (7 Resource & Container Modules, 150-4000 tris)
// =========================================================================
async function buildResourcePropsKit() {
  const doc = createCleanDoc('p3-resource-props-kit');
  const scene = doc.getRoot().listScenes()[0];

  const matRust = makeMaterial(doc, {
    name: 'res_rust_scrap',
    pattern: 'painted-metal',
    colorHex: '#9B5633',
    accentHex: '#4A3628',
    roughness: 0.86,
    metalness: 0.28,
    seed: 61,
  });
  const matSteel = makeMaterial(doc, {
    name: 'res_ingot_steel',
    pattern: 'painted-metal',
    colorHex: '#8E99A3',
    accentHex: '#48525B',
    roughness: 0.45,
    metalness: 0.65,
    seed: 62,
  });
  const matWood = makeMaterial(doc, {
    name: 'res_timber_wood',
    pattern: 'wood-slat',
    colorHex: '#8C623B',
    accentHex: '#5A3C22',
    roughness: 0.86,
    metalness: 0.0,
    seed: 63,
  });
  const matCrate = makeMaterial(doc, {
    name: 'res_crate_paint',
    pattern: 'painted-metal',
    colorHex: '#DDD6C7',
    accentHex: '#9C9689',
    roughness: 0.78,
    metalness: 0.12,
    seed: 64,
  });
  const matAmber = makeMaterial(doc, {
    name: 'res_safety_amber',
    pattern: 'painted-metal',
    colorHex: '#E09F2D',
    accentHex: '#A67119',
    roughness: 0.56,
    metalness: 0.16,
    seed: 65,
  });
  const matDark = makeMaterial(doc, {
    name: 'res_dark_iron',
    colorHex: '#3B4148',
    roughness: 0.72,
    metalness: 0.35,
  });
  const matFuel = makeMaterial(doc, {
    name: 'res_fuel_red',
    pattern: 'painted-metal',
    colorHex: '#BA4332',
    accentHex: '#7D281D',
    roughness: 0.52,
    metalness: 0.18,
    seed: 66,
  });
  const matPcb = makeMaterial(doc, {
    name: 'res_pcb_teal',
    pattern: 'screen',
    colorHex: '#2B6E68',
    accentHex: '#4FD1E5',
    roughness: 0.4,
    metalness: 0.2,
    emissiveHex: '#1B6673',
    seed: 67,
  });
  const matRepair = makeMaterial(doc, {
    name: 'res_repair_white',
    colorHex: '#E4E0D6',
    roughness: 0.68,
    metalness: 0.08,
  });

  async function addPropGroup(name, pos, fn) {
    const grp = doc.createNode(name).setTranslation(pos);
    const pivot = doc.createNode(`${name}_pivot_carry`).setTranslation([0, 0.25, 0]);
    await fn(grp);
    grp.addChild(pivot);
    scene.addChild(grp);
    return { node: pivot, parent: grp };
  }

  const sockets = [];
  // Grid spacing 1.5m cleanly readable in Combined/Single views
  // 1. Scrap Metal pile
  sockets.push(
    await addPropGroup('res_scrap_metal', [-4.5, 0, 0], async (g) => {
      const p = [],
        n = [],
        u = [],
        idx = [];
      addBoxGeo(p, n, u, idx, [0.75, 0.08, 0.58], [0, 0.04, 0], [0, 0.12, 0]);
      addBoxGeo(p, n, u, idx, [0.85, 0.11, 0.14], [0, 0.14, 0.05], [0.05, -0.45, 0.12]);
      addBoxGeo(p, n, u, idx, [0.55, 0.09, 0.4], [0.05, 0.15, -0.04], [-0.15, 0.35, -0.1]);
      addCylGeo(p, n, u, idx, 0.05, 0.05, 0.82, 8, [-0.08, 0.18, 0.12], [Math.PI / 2, 0.25, 0.3]);
      g.addChild(
        makePartNode(doc, 'res_scrap_mesh', [buildPrimitiveFromBuffers(doc, p, n, u, idx, matRust)]),
      );
    }),
  );

  // 2. Processed Steel Ingots on skid
  sockets.push(
    await addPropGroup('res_steel_ingots', [-3.0, 0, 0], async (g) => {
      const wp = [],
        wn = [],
        wu = [],
        wi = [];
      addBoxGeo(wp, wn, wu, wi, [0.78, 0.08, 0.56], [0, 0.04, 0]);
      g.addChild(
        makePartNode(doc, 'res_ingots_skid', [buildPrimitiveFromBuffers(doc, wp, wn, wu, wi, matWood)]),
      );
      const sp = [],
        sn = [],
        su = [],
        si = [];
      for (let row = 0; row < 2; row++) {
        for (let col = -1; col <= 1; col++) {
          addBoxGeo(sp, sn, su, si, [0.2, 0.11, 0.48], [col * 0.23, 0.135 + row * 0.12, 0]);
        }
      }
      g.addChild(
        makePartNode(doc, 'res_ingots_bars', [buildPrimitiveFromBuffers(doc, sp, sn, su, si, matSteel)]),
      );
    }),
  );

  // 3. Electronics / PCB Circuit Crate (Quaternius Collectible_Board.glb + protective case)
  sockets.push(
    await addPropGroup('res_electronics_pcb', [-1.5, 0, 0], async (g) => {
      const cp = [],
        cn = [],
        cu = [],
        ci = [];
      addBoxGeo(cp, cn, cu, ci, [0.64, 0.16, 0.52], [0, 0.08, 0]);
      g.addChild(
        makePartNode(doc, 'res_pcb_case', [buildPrimitiveFromBuffers(doc, cp, cn, cu, ci, matDark)]),
      );
      const boardNodes = await importSourceMeshes(
        doc,
        'quaternius/cyberpunk/Collectible_Board.glb',
        0.45,
        (mName) => {
          if (/Gold/i.test(mName)) return matAmber;
          if (/Green/i.test(mName)) return matPcb;
          return matSteel;
        },
      );
      for (const bn of boardNodes) {
        bn.setTranslation([0, 0.16, 0]);
        g.addChild(bn);
      }
    }),
  );

  // 4. Timber Bundle (Quaternius Survival WoodLog.glb normalized to 0.72m)
  sockets.push(
    await addPropGroup('res_timber_bundle', [0.0, 0, 0], async (g) => {
      const logs = await importSourceMeshes(
        doc,
        'quaternius/survival_pack/WoodLog.glb',
        0.72,
        () => matWood,
        0.85,
      );
      for (const ln of logs) {
        ln.setTranslation([0, 0, 0]);
        g.addChild(ln);
      }
      const bp = [],
        bn = [],
        bu = [],
        bi = [];
      addBoxGeo(bp, bn, bu, bi, [0.05, 0.34, 0.34], [-0.16, 0.17, 0]);
      addBoxGeo(bp, bn, bu, bi, [0.05, 0.34, 0.34], [0.16, 0.17, 0]);
      g.addChild(
        makePartNode(doc, 'res_timber_straps', [buildPrimitiveFromBuffers(doc, bp, bn, bu, bi, matDark)]),
      );
    }),
  );

  // 5. Fuel Canister & Propane Cylinder (Survival GasCan.glb + PropaneTank.glb normalized to ~0.48m)
  sockets.push(
    await addPropGroup('res_fuel_canister', [1.5, 0, 0], async (g) => {
      const cans = await importSourceMeshes(
        doc,
        'quaternius/survival_pack/GasCan.glb',
        0.44,
        (mName) => (/Black/i.test(mName) ? matDark : matFuel),
        0.72,
      );
      for (const cn of cans) {
        cn.setTranslation([-0.18, 0, 0]);
        g.addChild(cn);
      }
      const tanks = await importSourceMeshes(
        doc,
        'quaternius/survival_pack/PropaneTank.glb',
        0.52,
        (mName) => (/Black/i.test(mName) ? matDark : /Orange|Red/i.test(mName) ? matAmber : matCrate),
        0.75,
      );
      for (const tn of tanks) {
        tn.setTranslation([0.18, 0, 0]);
        g.addChild(tn);
      }
    }),
  );

  // 6. Mechanical Repair Kit (FirstAidKit_Hard.glb + Kenney cog-a.glb normalized to ~0.42m)
  sockets.push(
    await addPropGroup('res_repair_kit', [3.0, 0, 0], async (g) => {
      const kits = await importSourceMeshes(
        doc,
        'quaternius/survival_pack/FirstAidKit_Hard.glb',
        0.44,
        (mName) => (/Red/i.test(mName) ? matAmber : /Grey/i.test(mName) ? matDark : matRepair),
        0.9,
      );
      for (const kn of kits) {
        kn.setTranslation([0, 0, 0]);
        g.addChild(kn);
      }
      const cogs = await importSourceMeshes(
        doc,
        'kenney_factory/Models/GLB format/cog-a.glb',
        0.28,
        () => matSteel,
      );
      for (const cg of cogs) {
        cg.setTranslation([0.16, 0.2, 0.04]);
        g.addChild(cg);
      }
    }),
  );

  // 7. Carryable Industrial Supply Crate (Quaternius Lootbox.glb normalized to 0.62m)
  sockets.push(
    await addPropGroup('res_supply_crate', [4.5, 0, 0], async (g) => {
      const boxes = await importSourceMeshes(
        doc,
        'quaternius/cyberpunk/Lootbox.glb',
        0.64,
        (mName) => {
          if (/Orange/i.test(mName)) return matAmber;
          if (/Dark/i.test(mName)) return matDark;
          return matCrate;
        },
        0.78,
      );
      for (const bn of boxes) {
        bn.setTranslation([0, 0, 0]);
        g.addChild(bn);
      }
    }),
  );

  await finalizeDoc(doc, 'p3-resource-props-kit', sockets);
}

// =========================================================================
// 6. p3-tools-equipment-kit (6 Engineering & Survival Tools at 1.8m scale)
// =========================================================================
async function buildToolsEquipmentKit() {
  const doc = createCleanDoc('p3-tools-equipment-kit');
  const scene = doc.getRoot().listScenes()[0];

  const matWood = makeMaterial(doc, {
    name: 'tool_ash_handle',
    pattern: 'wood-slat',
    colorHex: '#946D46',
    accentHex: '#63462B',
    roughness: 0.82,
    metalness: 0.0,
    seed: 71,
  });
  const matSteel = makeMaterial(doc, {
    name: 'tool_forged_steel',
    pattern: 'painted-metal',
    colorHex: '#69747E',
    accentHex: '#3B4148',
    roughness: 0.48,
    metalness: 0.62,
    seed: 72,
  });
  const matDark = makeMaterial(doc, {
    name: 'tool_grip_rubber',
    colorHex: '#282C31',
    roughness: 0.85,
    metalness: 0.06,
  });
  const matAmber = makeMaterial(doc, {
    name: 'tool_safety_amber',
    pattern: 'painted-metal',
    colorHex: '#E09F2D',
    accentHex: '#B67B1B',
    roughness: 0.55,
    metalness: 0.16,
    seed: 73,
  });
  const matTeal = makeMaterial(doc, {
    name: 'tool_utility_teal',
    pattern: 'fabric',
    colorHex: '#4C827D',
    accentHex: '#345B57',
    roughness: 0.8,
    metalness: 0.04,
    seed: 74,
  });
  const matGlow = makeMaterial(doc, {
    name: 'tool_led_lamp',
    colorHex: '#F7F2DC',
    roughness: 0.2,
    metalness: 0.05,
    emissiveHex: '#FFF1BD',
  });
  const matScreen = makeMaterial(doc, {
    name: 'tool_tablet_screen',
    pattern: 'screen',
    colorHex: '#255D6B',
    accentHex: '#4FD1E5',
    roughness: 0.25,
    metalness: 0.05,
    emissiveHex: '#4FD1E5',
    seed: 75,
  });

  async function addTool(name, pos, fn) {
    const grp = doc.createNode(name).setTranslation(pos);
    const grip = doc.createNode(`${name}_grip_origin`).setTranslation([0, 0.15, 0]);
    await fn(grp);
    grp.addChild(grip);
    scene.addChild(grp);
    return { node: grip, parent: grp };
  }

  const sockets = [];
  // 1. Shovel (Survival Shovel.glb -> grounded upright with steel blade resting on y=0!)
  sockets.push(
    await addTool('tool_shovel', [-2.5, 0, 0], async (g) => {
      const items = await importSourceMeshes(doc, 'quaternius/survival_pack/Shovel.glb', 1.25, (m) =>
        /Wood/i.test(m) ? matWood : /Red/i.test(m) ? matAmber : matSteel,
      );
      for (const it of items) {
        it.setRotation([0, 0, 0, 1]).setTranslation([0, 0, 0]);
        g.addChild(it);
      }
    }),
  );

  // 2. Heavy Mechanic Wrench
  sockets.push(
    await addTool('tool_heavy_wrench', [-1.5, 0, 0], async (g) => {
      const p = [],
        n = [],
        u = [],
        i = [];
      addBoxGeo(p, n, u, i, [0.06, 0.56, 0.03], [0, 0.28, 0]);
      addBoxGeo(p, n, u, i, [0.16, 0.12, 0.04], [0, 0.54, 0]);
      addBoxGeo(p, n, u, i, [0.12, 0.09, 0.04], [0, 0.06, 0]);
      g.addChild(makePartNode(doc, 'wrench_body', [buildPrimitiveFromBuffers(doc, p, n, u, i, matSteel)]));
      const ap = [],
        an = [],
        au = [],
        ai = [];
      addBoxGeo(ap, an, au, ai, [0.075, 0.18, 0.042], [0, 0.24, 0]);
      g.addChild(
        makePartNode(doc, 'wrench_grip', [buildPrimitiveFromBuffers(doc, ap, an, au, ai, matAmber)]),
      );
    }),
  );

  // 3. Arc-Welder Torch Assembly
  sockets.push(
    await addTool('tool_welder_torch', [-0.5, 0, 0], async (g) => {
      const tp = [],
        tn = [],
        tu = [],
        ti = [];
      addCylGeo(tp, tn, tu, ti, 0.08, 0.08, 0.44, 12, [0, 0.22, 0]);
      addCylGeo(tp, tn, tu, ti, 0.03, 0.05, 0.12, 10, [0, 0.48, 0]);
      g.addChild(
        makePartNode(doc, 'welder_tank', [buildPrimitiveFromBuffers(doc, tp, tn, tu, ti, matAmber)]),
      );
      const wp = [],
        wn = [],
        wu = [],
        wi = [];
      addCylGeo(wp, wn, wu, wi, 0.02, 0.025, 0.28, 8, [0.18, 0.24, 0], [0, 0, Math.PI / 5]);
      addCylGeo(wp, wn, wu, wi, 0.012, 0.018, 0.12, 8, [0.28, 0.36, 0], [0, 0, -Math.PI / 4]);
      g.addChild(makePartNode(doc, 'welder_wand', [buildPrimitiveFromBuffers(doc, wp, wn, wu, wi, matDark)]));
    }),
  );

  // 4. Portable Tripod Work Floodlight
  sockets.push(
    await addTool('tool_floodlight', [0.5, 0, 0], async (g) => {
      const sp = [],
        sn = [],
        su = [],
        si = [];
      addCylGeo(sp, sn, su, si, 0.025, 0.035, 1.38, 10, [0, 0.72, 0]);
      for (let k = 0; k < 3; k++) {
        const ang = (k * Math.PI * 2) / 3;
        addCylGeo(
          sp,
          sn,
          su,
          si,
          0.018,
          0.018,
          0.56,
          8,
          [Math.sin(ang) * 0.16, 0.24, Math.cos(ang) * 0.16],
          [Math.cos(ang) * 0.45, 0, -Math.sin(ang) * 0.45],
        );
      }
      g.addChild(
        makePartNode(doc, 'floodlight_stand', [buildPrimitiveFromBuffers(doc, sp, sn, su, si, matDark)]),
      );
      const hp = [],
        hn = [],
        hu = [],
        hi = [];
      addBoxGeo(hp, hn, hu, hi, [0.42, 0.22, 0.14], [0, 1.48, 0]);
      g.addChild(
        makePartNode(doc, 'floodlight_housing', [buildPrimitiveFromBuffers(doc, hp, hn, hu, hi, matAmber)]),
      );
      const lp = [],
        ln = [],
        lu = [],
        li = [];
      addBoxGeo(lp, ln, lu, li, [0.34, 0.14, 0.04], [0, 1.48, 0.07]);
      g.addChild(
        makePartNode(doc, 'floodlight_lamp', [buildPrimitiveFromBuffers(doc, lp, ln, lu, li, matGlow)]),
      );
    }),
  );

  // 5. Diagnostic Rugged Tablet (Survival Phone.glb scaled as field rugged slate 0.34m)
  sockets.push(
    await addTool('tool_tablet', [1.5, 0, 0], async (g) => {
      const pads = await importSourceMeshes(doc, 'quaternius/survival_pack/Phone.glb', 0.34, (m) =>
        /White/i.test(m) ? matScreen : /Grey/i.test(m) ? matAmber : matDark,
      );
      for (const pd of pads) {
        pd.setTranslation([0, 0.14, 0]);
        g.addChild(pd);
      }
    }),
  );

  // 6. Field Engineer Utility Pack (Survival Backpack.glb normalized to 0.56m)
  sockets.push(
    await addTool('tool_field_pack', [2.5, 0, 0], async (g) => {
      const packs = await importSourceMeshes(
        doc,
        'quaternius/survival_pack/Backpack.glb',
        0.56,
        (m) => (/Gold/i.test(m) ? matAmber : /LightGreen/i.test(m) ? matTeal : matDark),
        0.35,
      );
      for (const pk of packs) {
        pk.setTranslation([0, 0, 0]);
        g.addChild(pk);
      }
    }),
  );

  await finalizeDoc(doc, 'p3-tools-equipment-kit', sockets);
}

async function main() {
  await MeshoptSimplifier.ready;
  await buildUtilityTruck();
  await buildForklift();
  await buildUtilityCart();
  await buildPortableTerminal();
  await buildResourcePropsKit();
  await buildToolsEquipmentKit();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
