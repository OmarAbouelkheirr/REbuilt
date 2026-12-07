#!/usr/bin/env node
// Builds, visually harmonizes, and retargets all 5 REBOOT Phase 3 rigged humanoid characters
// from CC0 1.0 sources (Quaternius Ultimate Modular Men/Women + Survival Pack + UAL 1 & 2).
// Includes Global Visual Consistency Pass (swaps Farmer hat / Casual shorts for modular
// industrial trousers, boots, field jacket & Hero AR visor) + single-SkinnedMesh merge
// and <= 6,000 triangle optimization.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core';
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
import { generateAtlasPbrMapSet, generatePbrMapSet } from './lib/pbr-canvas.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'assets/imports/_p3_sources');
const OUT_DIR = join(root, 'assets/exports/phase-3/characters');

const CLIPS_SPEC = [
  { source: 'ual1', name: 'Idle_Loop' },
  { source: 'ual1', name: 'Walk_Loop' },
  { source: 'ual1', name: 'Jog_Fwd_Loop' },
  { source: 'ual1', name: 'PickUp_Table' },
  { source: 'ual2', name: 'Walk_Carry_Loop' },
  { source: 'ual1', name: 'Fixing_Kneeling' },
  { source: 'ual1', name: 'Interact' },
  { source: 'ual1', name: 'Driving_Loop' },
  { source: 'ual1', name: 'Sitting_Idle_Loop' },
  { source: 'ual2', name: 'TreeChopping_Loop' },
  { source: 'ual1', name: 'Idle_Talking_Loop' },
  { source: 'ual2', name: 'Idle_FoldArms_Loop' },
];

const CORE_BONE_MAP = [
  ['pelvis', 'Hips'],
  ['spine_01', 'Abdomen'],
  ['spine_02', 'Torso'],
  ['spine_03', 'Chest'],
  ['neck_01', 'Neck'],
  ['Head', 'Head'],
  ['clavicle_l', 'Shoulder.L'],
  ['upperarm_l', 'UpperArm.L'],
  ['lowerarm_l', 'LowerArm.L'],
  ['hand_l', 'Hand.L'],
  ['clavicle_r', 'Shoulder.R'],
  ['upperarm_r', 'UpperArm.R'],
  ['lowerarm_r', 'LowerArm.R'],
  ['hand_r', 'Hand.R'],
  ['thigh_l', 'UpperLeg.L'],
  ['calf_l', 'LowerLeg.L'],
  ['foot_l', 'Foot.L'],
  ['thigh_r', 'UpperLeg.R'],
  ['calf_r', 'LowerLeg.R'],
  ['foot_r', 'Foot.R'],
];

function fingerBonePairs(isWomen) {
  const idxBase = isWomen ? 1 : 2;
  const pairs = [];
  for (const side of ['l', 'r']) {
    const sUp = side.toUpperCase();
    for (const [srcFinger, dstFinger] of [
      ['index', 'Index'],
      ['middle', 'Middle'],
      ['ring', 'Ring'],
      ['pinky', 'Pinky'],
    ]) {
      for (let k = 0; k < 3; k++) {
        pairs.push([`${srcFinger}_0${k + 1}_${side}`, `${dstFinger}${idxBase + k}.${sUp}`]);
      }
    }
    pairs.push([`thumb_01_${side}`, `Thumb${idxBase}.${sUp}`]);
    pairs.push([`thumb_02_${side}`, `Thumb${idxBase + 1}.${sUp}`]);
    if (isWomen) pairs.push([`thumb_03_${side}`, `Thumb3.${sUp}`]);
  }
  return pairs;
}

function nodeLocalMat(t, r, s) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(t[0], t[1], t[2]),
    new THREE.Quaternion(r[0], r[1], r[2], r[3]),
    new THREE.Vector3(s[0], s[1], s[2]),
  );
}

function buildHierarchyMaps(doc) {
  const nodes = doc.getRoot().listNodes();
  const byName = new Map();
  const parentOf = new Map();
  for (const n of nodes) {
    byName.set(n.getName(), n);
    for (const c of n.listChildren()) parentOf.set(c, n);
  }
  return { byName, parentOf };
}

function computeWorldMatrices(nodes, parentOf, overrideTRS = null) {
  const cache = new Map();
  function getW(n) {
    if (cache.has(n)) return cache.get(n);
    const ov = overrideTRS?.get(n);
    const local = nodeLocalMat(ov?.t ?? n.getTranslation(), ov?.r ?? n.getRotation(), ov?.s ?? n.getScale());
    const p = parentOf.get(n);
    const w = p ? new THREE.Matrix4().multiplyMatrices(getW(p), local) : local;
    cache.set(n, w);
    return w;
  }
  for (const n of nodes) getW(n);
  return cache;
}

function evalTrack(sampler, time) {
  const input = sampler.getInput().getArray();
  const output = sampler.getOutput().getArray();
  const itemSize = sampler.getOutput().getElementSize();
  const interp = sampler.getInterpolation();
  const count = input.length;

  if (count === 0) return [];
  if (time <= input[0] || count === 1) return Array.from(output.slice(0, itemSize));
  if (time >= input[count - 1]) {
    const start = (count - 1) * itemSize;
    return Array.from(output.slice(start, start + itemSize));
  }

  let lo = 0;
  let hi = count - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (input[mid] <= time) lo = mid;
    else hi = mid;
  }
  const dt = input[hi] - input[lo] || 1;
  const alpha = (time - input[lo]) / dt;
  const isCubic = interp === 'CUBICSPLINE';
  const stride = isCubic ? itemSize * 3 : itemSize;
  const idxA = isCubic ? lo * stride + itemSize : lo * itemSize;
  const idxB = isCubic ? hi * stride + itemSize : hi * itemSize;

  if (interp === 'STEP') return Array.from(output.slice(idxA, idxA + itemSize));

  if (itemSize === 4) {
    const qa = new THREE.Quaternion(
      output[idxA],
      output[idxA + 1],
      output[idxA + 2],
      output[idxA + 3],
    ).normalize();
    const qb = new THREE.Quaternion(
      output[idxB],
      output[idxB + 1],
      output[idxB + 2],
      output[idxB + 3],
    ).normalize();
    qa.slerp(qb, alpha);
    return [qa.x, qa.y, qa.z, qa.w];
  }

  const out = new Array(itemSize);
  for (let k = 0; k < itemSize; k++) {
    out[k] = output[idxA + k] * (1 - alpha) + output[idxB + k] * alpha;
  }
  return out;
}

function retargetClip(doc, dstInfo, srcDoc, clipName, isWomen) {
  const srcAnim = srcDoc
    .getRoot()
    .listAnimations()
    .find((a) => a.getName() === clipName);
  if (!srcAnim) throw new Error(`Missing animation clip "${clipName}" in UAL source`);

  const srcNodes = srcDoc.getRoot().listNodes();
  const { byName: srcByName, parentOf: srcParentOf } = buildHierarchyMaps(srcDoc);
  const srcRestWorld = computeWorldMatrices(srcNodes, srcParentOf);

  const channelsByNode = new Map();
  let duration = 0;
  for (const ch of srcAnim.listChannels()) {
    const target = ch.getTargetNode();
    if (!target) continue;
    const inp = ch.getSampler().getInput().getArray();
    if (inp.length) duration = Math.max(duration, inp[inp.length - 1]);
    if (!channelsByNode.has(target)) channelsByNode.set(target, {});
    channelsByNode.get(target)[ch.getTargetPath()] = ch.getSampler();
  }

  const fps = 24;
  const numFrames = Math.max(2, Math.round(duration * fps) + 1);
  const times = new Float32Array(numFrames);
  for (let f = 0; f < numFrames; f++) {
    times[f] = f === numFrames - 1 ? duration : (f / (numFrames - 1)) * duration;
  }

  const pairs = [...CORE_BONE_MAP, ...fingerBonePairs(isWomen)].filter(
    ([s, d]) => srcByName.has(s) && dstInfo.byName.has(d),
  );

  const srcRestQuat = new Map();
  const dstRestQuat = new Map();
  const srcPosTmp = new THREE.Vector3();
  const srcQuatTmp = new THREE.Quaternion();
  const srcScaleTmp = new THREE.Vector3();

  for (const [sName, dName] of pairs) {
    const sNode = srcByName.get(sName);
    const dNode = dstInfo.byName.get(dName);
    srcRestWorld.get(sNode).decompose(srcPosTmp, srcQuatTmp, srcScaleTmp);
    srcRestQuat.set(sNode, srcQuatTmp.clone().normalize());
    dstInfo.restWorld.get(dNode).decompose(srcPosTmp, srcQuatTmp, srcScaleTmp);
    dstRestQuat.set(dNode, srcQuatTmp.clone().normalize());
  }

  const srcPelvis = srcByName.get('pelvis');
  const dstHips = dstInfo.byName.get('Hips');
  const srcPelvisRestPos = new THREE.Vector3().setFromMatrixPosition(srcRestWorld.get(srcPelvis));
  const dstHipsRestPos = new THREE.Vector3().setFromMatrixPosition(dstInfo.restWorld.get(dstHips));
  const legScale = dstHipsRestPos.y / (srcPelvisRestPos.y || 1);

  const rootDst = dstInfo.byName.get('Root');
  const rootDstWorldQ = new THREE.Quaternion();
  const rootDstWorldP = new THREE.Vector3();
  const rootDstWorldS = new THREE.Vector3();
  dstInfo.restWorld.get(rootDst).decompose(rootDstWorldP, rootDstWorldQ, rootDstWorldS);
  const rootDstWorldInv = dstInfo.restWorld.get(rootDst).clone().invert();

  const quatBuffers = new Map(pairs.map(([, dName]) => [dName, new Float32Array(numFrames * 4)]));
  const hipsTransBuf = new Float32Array(numFrames * 3);
  const dstAnimParentMap = dstInfo.parentOf;

  for (let f = 0; f < numFrames; f++) {
    const t = times[f];
    const srcOv = new Map();
    for (const n of srcNodes) {
      const ch = channelsByNode.get(n);
      if (!ch) continue;
      srcOv.set(n, {
        t: ch.translation ? evalTrack(ch.translation, t) : n.getTranslation(),
        r: ch.rotation ? evalTrack(ch.rotation, t) : n.getRotation(),
        s: ch.scale ? evalTrack(ch.scale, t) : n.getScale(),
      });
    }
    const srcAnimW = computeWorldMatrices(srcNodes, srcParentOf, srcOv);

    const dstWorldQ = new Map();
    dstWorldQ.set(rootDst, rootDstWorldQ.clone());

    const srcPelvisPos = new THREE.Vector3().setFromMatrixPosition(srcAnimW.get(srcPelvis));
    const pelvisDelta = srcPelvisPos.clone().sub(srcPelvisRestPos).multiplyScalar(legScale);
    const dstHipsTargetWorldPos = dstHipsRestPos.clone().add(pelvisDelta);
    const dstHipsLocalPos = dstHipsTargetWorldPos.applyMatrix4(rootDstWorldInv);
    hipsTransBuf[f * 3] = dstHipsLocalPos.x;
    hipsTransBuf[f * 3 + 1] = dstHipsLocalPos.y;
    hipsTransBuf[f * 3 + 2] = dstHipsLocalPos.z;

    for (const [sName, dName] of pairs) {
      const sNode = srcByName.get(sName);
      const dNode = dstInfo.byName.get(dName);
      srcAnimW.get(sNode).decompose(srcPosTmp, srcQuatTmp, srcScaleTmp);
      srcQuatTmp.normalize();
      const sRest = srcRestQuat.get(sNode);
      const dRest = dstRestQuat.get(dNode);

      const deltaWorld = srcQuatTmp.clone().multiply(sRest.clone().invert());
      const targetWorld = deltaWorld.multiply(dRest).normalize();
      dstWorldQ.set(dNode, targetWorld);

      const pNode = dstAnimParentMap.get(dNode);
      const parentWorldQ = dstWorldQ.get(pNode) ?? rootDstWorldQ;
      const localQ = parentWorldQ.clone().invert().multiply(targetWorld).normalize();

      const buf = quatBuffers.get(dName);
      if (f > 0) {
        const dot =
          buf[(f - 1) * 4] * localQ.x +
          buf[(f - 1) * 4 + 1] * localQ.y +
          buf[(f - 1) * 4 + 2] * localQ.z +
          buf[(f - 1) * 4 + 3] * localQ.w;
        if (dot < 0) {
          localQ.x = -localQ.x;
          localQ.y = -localQ.y;
          localQ.z = -localQ.z;
          localQ.w = -localQ.w;
        }
      }
      buf[f * 4] = localQ.x;
      buf[f * 4 + 1] = localQ.y;
      buf[f * 4 + 2] = localQ.z;
      buf[f * 4 + 3] = localQ.w;
    }
  }

  const binBuf = doc.getRoot().listBuffers()[0] ?? doc.createBuffer();
  const timeAcc = doc.createAccessor(`${clipName}_time`).setType('SCALAR').setArray(times).setBuffer(binBuf);
  const anim = doc.createAnimation(clipName);

  const hipsTransAcc = doc
    .createAccessor(`${clipName}_Hips_t`)
    .setType('VEC3')
    .setArray(hipsTransBuf)
    .setBuffer(binBuf);
  const hipsTransSampler = doc
    .createAnimationSampler()
    .setInput(timeAcc)
    .setOutput(hipsTransAcc)
    .setInterpolation('LINEAR');
  anim.addSampler(hipsTransSampler);
  anim.addChannel(
    doc
      .createAnimationChannel()
      .setTargetNode(dstHips)
      .setTargetPath('translation')
      .setSampler(hipsTransSampler),
  );

  for (const [, dName] of pairs) {
    const dNode = dstInfo.byName.get(dName);
    const acc = doc
      .createAccessor(`${clipName}_${dName}_r`)
      .setType('VEC4')
      .setArray(quatBuffers.get(dName))
      .setBuffer(binBuf);
    const sampler = doc.createAnimationSampler().setInput(timeAcc).setOutput(acc).setInterpolation('LINEAR');
    anim.addSampler(sampler);
    anim.addChannel(
      doc.createAnimationChannel().setTargetNode(dNode).setTargetPath('rotation').setSampler(sampler),
    );
  }
}

/**
 * Replaces or augments base character meshes from modular Quaternius packs sharing the same 49-joint rig.
 * Transforms each imported modular part into base skeleton space cleanly and maps bone indices by joint name!
 */
async function composeModularParts(io, doc, partSpecs) {
  if (!partSpecs?.length) return;
  const scene = doc.getRoot().listScenes()[0];
  const { byName: dstByName } = buildHierarchyMaps(doc);
  const dstSkin = doc.getRoot().listSkins()[0];
  const dstJoints = dstSkin.listJoints();
  const dstJointIndexByName = new Map(dstJoints.map((j, i) => [j.getName(), i]));
  const buf = doc.getRoot().listBuffers()[0];

  // Clear existing mesh nodes so only chosen modular pieces remain
  for (const n of [...doc.getRoot().listNodes()]) {
    if (n.getMesh()) {
      const m = n.getMesh();
      n.setMesh(null);
      n.setSkin(null);
      const p = n.getParentNode();
      if (p) p.removeChild(n);
      scene.removeChild(n);
      n.dispose();
      m.dispose();
    }
  }

  for (const part of partSpecs) {
    const srcDoc = await io.read(join(SRC, part.sourceRel));
    const srcNodes = srcDoc.getRoot().listNodes();
    const { parentOf: srcParentOf } = buildHierarchyMaps(srcDoc);
    const srcWorld = computeWorldMatrices(srcNodes, srcParentOf);

    const srcMatchNode = srcNodes.find((n) => n.getMesh() && n.getMesh().getName() === part.meshName);
    if (!srcMatchNode) throw new Error(`Missing modular mesh ${part.meshName} in ${part.sourceRel}`);

    const srcSkin = srcMatchNode.getSkin();
    const srcMesh = srcMatchNode.getMesh();
    const srcJoints = srcSkin ? srcSkin.listJoints() : [];
    const srcIbmArr = srcSkin ? srcSkin.getInverseBindMatrices().getArray() : null;
    const srcJointSkins = srcSkin
      ? srcJoints.map((j, idx) =>
          new THREE.Matrix4().multiplyMatrices(
            srcWorld.get(j),
            new THREE.Matrix4().fromArray(srcIbmArr, idx * 16),
          ),
        )
      : null;

    // Remap skin joint indices by exact joint name onto dstJoints (same T-pose skeleton!)
    const jointRemap = srcJoints.map((j) => dstJointIndexByName.get(j.getName()) ?? 0);

    const newMesh = doc.createMesh(part.targetName ?? part.meshName);
    const srcNodeW = srcWorld.get(srcMatchNode);
    const vTmp = new THREE.Vector3();
    const vAcc = new THREE.Vector3();
    const outV = new THREE.Vector3();
    const nTmp = new THREE.Vector3();
    const nMat = new THREE.Matrix3();

    for (const sp of srcMesh.listPrimitives()) {
      const dp = doc.createPrimitive();
      const sPos = sp.getAttribute('POSITION');
      const sNorm = sp.getAttribute('NORMAL');
      const sJ = sp.getAttribute('JOINTS_0');
      const sW = sp.getAttribute('WEIGHTS_0');
      const sIdx = sp.getIndices();

      const count = sPos.getCount();
      const posArr = new Float32Array(count * 3);
      const normArr = new Float32Array(count * 3);
      const uvArr = new Float32Array(count * 2);
      const jArr = new Uint16Array(count * 4);
      const wArr = new Float32Array(count * 4);

      for (let i = 0; i < count; i++) {
        const p = sPos.getElement(i, []);
        if (srcJointSkins && sJ && sW) {
          const js = sJ.getElement(i, []);
          const ws = sW.getElement(i, []);
          outV.set(0, 0, 0);
          let wSum = 0;
          for (let k = 0; k < 4; k++) {
            const jIdx = js[k];
            const wVal = Number.isFinite(ws[k]) && ws[k] > 0 ? ws[k] : 0;
            jArr[i * 4 + k] = jointRemap[jIdx] ?? 0;
            wArr[i * 4 + k] = wVal;
            wSum += wVal;
            if (wVal > 0) {
              vTmp.set(p[0], p[1], p[2]).applyMatrix4(srcJointSkins[jIdx]);
              vAcc.copy(vTmp).multiplyScalar(wVal);
              outV.add(vAcc);
            }
          }
          if (wSum <= 0) {
            jArr[i * 4] = dstJointIndexByName.get('Chest') ?? 0;
            wArr[i * 4] = 1;
            outV.set(p[0], p[1], p[2]).applyMatrix4(srcNodeW);
          }
          if (sNorm) {
            const nv = sNorm.getElement(i, []);
            nMat.setFromMatrix4(srcJointSkins[js[0]]);
            nTmp.set(nv[0], nv[1], nv[2]).applyMatrix3(nMat).normalize();
          }
        } else {
          outV.set(p[0], p[1], p[2]).applyMatrix4(srcNodeW);
          jArr[i * 4] = dstJointIndexByName.get('Chest') ?? 0;
          wArr[i * 4] = 1;
          if (sNorm) {
            const nv = sNorm.getElement(i, []);
            nMat.setFromMatrix4(srcNodeW);
            nTmp.set(nv[0], nv[1], nv[2]).applyMatrix3(nMat).normalize();
          }
        }
        // Save baked world coords with identity mesh node (already in 1.8m Y-up srcWorld!)
        posArr[i * 3] = outV.x;
        posArr[i * 3 + 1] = outV.y;
        posArr[i * 3 + 2] = outV.z;
        normArr[i * 3] = nTmp.x;
        normArr[i * 3 + 1] = nTmp.y;
        normArr[i * 3 + 2] = nTmp.z;
        uvArr[i * 2] = (outV.x * 0.85 + outV.z * 0.52) * 2.2;
        uvArr[i * 2 + 1] = outV.y * 2.2;
      }

      dp.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(posArr).setBuffer(buf));
      dp.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(normArr).setBuffer(buf));
      dp.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(uvArr).setBuffer(buf));
      dp.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(jArr).setBuffer(buf));
      dp.setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(wArr).setBuffer(buf));
      if (sIdx) {
        dp.setIndices(
          doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(sIdx.getArray())).setBuffer(buf),
        );
      }

      const oldMat = sp.getMaterial();
      const mName = oldMat?.getName() ?? 'default';
      let dstMat = doc
        .getRoot()
        .listMaterials()
        .find((m) => m.getName() === mName);
      if (!dstMat) {
        dstMat = doc.createMaterial(mName);
        if (oldMat) dstMat.setBaseColorFactor(oldMat.getBaseColorFactor());
      }
      dp.setMaterial(dstMat);
      newMesh.addPrimitive(dp);
    }

    const newNode = doc
      .createNode(part.targetName ?? part.meshName)
      .setMesh(newMesh)
      .setSkin(dstSkin);
    scene.addChild(newNode);
  }
  void dstByName;
}

/**
 * Normalizes rig + bakes all skinned vertices cleanly to Y-up 1.80m meters, then
 * merges all body primitives into ONE single SkinnedMesh so rendering and outline
 * extraction take 1 draw call group instead of 4-5 separate SkinnedMeshes.
 */
function normalizeAndUnifyCharacterRig(doc, targetHeight = 1.8, isModularComposed = false, widthScale = 1.0) {
  const { byName, parentOf } = buildHierarchyMaps(doc);
  const armature = byName.get('CharacterArmature');
  if (!armature) throw new Error('Expected CharacterArmature node');

  const rootNodes = doc.getRoot().listNodes();
  const preWorld = computeWorldMatrices(rootNodes, parentOf);

  const skinJointMats = new Map();
  for (const s of doc.getRoot().listSkins()) {
    const sJoints = s.listJoints();
    const sIbm = s.getInverseBindMatrices().getArray();
    skinJointMats.set(
      s,
      sJoints.map((j, idx) =>
        new THREE.Matrix4().multiplyMatrices(preWorld.get(j), new THREE.Matrix4().fromArray(sIbm, idx * 16)),
      ),
    );
  }

  let minY = Infinity,
    maxY = -Infinity,
    minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  const vTmp = new THREE.Vector3(),
    outV = new THREE.Vector3(),
    vAcc = new THREE.Vector3();

  for (const n of rootNodes) {
    const mesh = n.getMesh();
    const skin = n.getSkin();
    if (!mesh) continue;
    const jMats = skin ? skinJointMats.get(skin) : null;
    const nodeW = preWorld.get(n);
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const jAttr = prim.getAttribute('JOINTS_0');
      const wAttr = prim.getAttribute('WEIGHTS_0');
      if (!pos) continue;
      for (let i = 0; i < pos.getCount(); i++) {
        const p = pos.getElement(i, []);
        if (isModularComposed) {
          outV.set(p[0], p[1], p[2]);
        } else if (jMats && jAttr && wAttr) {
          const js = jAttr.getElement(i, []);
          const ws = wAttr.getElement(i, []);
          outV.set(0, 0, 0);
          for (let k = 0; k < 4; k++) {
            const wk = Number.isFinite(ws[k]) ? ws[k] : 0;
            if (wk <= 0) continue;
            vTmp.set(p[0], p[1], p[2]).applyMatrix4(jMats[js[k]]);
            vAcc.copy(vTmp).multiplyScalar(wk);
            outV.add(vAcc);
          }
        } else {
          outV.set(p[0], p[1], p[2]).applyMatrix4(nodeW);
        }
        minY = Math.min(minY, outV.y);
        maxY = Math.max(maxY, outV.y);
        minX = Math.min(minX, outV.x);
        maxX = Math.max(maxX, outV.x);
        minZ = Math.min(minZ, outV.z);
        maxZ = Math.max(maxZ, outV.z);
      }
    }
  }

  const currentHeight = maxY - minY || 1.8;
  const armScale = armature.getScale()[0] || 1;
  const heightMult = targetHeight / currentHeight;
  const vertScale = armScale * heightMult;
  const cx = (minX + maxX) * 0.5 * heightMult;
  const cz = (minZ + maxZ) * 0.5 * heightMult;
  const yShift = -minY * heightMult;

  const rigRoot = byName.get('Root');
  const oldRootWorldPos = new THREE.Vector3();
  const oldRootWorldQuat = new THREE.Quaternion();
  const oldRootWorldScale = new THREE.Vector3();
  if (rigRoot) preWorld.get(rigRoot).decompose(oldRootWorldPos, oldRootWorldQuat, oldRootWorldScale);

  const scene = doc.getRoot().listScenes()[0];
  const rootNode = byName.get('RootNode');
  if (rootNode) {
    for (const child of [...rootNode.listChildren()]) scene.addChild(child);
    scene.removeChild(rootNode);
    rootNode.dispose();
    byName.delete('RootNode');
    parentOf.clear();
    for (const n of doc.getRoot().listNodes()) for (const c of n.listChildren()) parentOf.set(c, n);
  }
  armature.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);

  for (const n of doc.getRoot().listNodes()) {
    if (n === armature) continue;
    if (n.getMesh() || n.getSkin()) {
      n.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
      continue;
    }
    const t = n.getTranslation();
    n.setTranslation([t[0] * vertScale * widthScale, t[1] * vertScale, t[2] * vertScale * widthScale]);
    n.setScale([1, 1, 1]);
  }
  if (rigRoot) {
    rigRoot
      .setTranslation([
        (oldRootWorldPos.x * heightMult - cx) * widthScale,
        oldRootWorldPos.y * heightMult + yShift,
        (oldRootWorldPos.z * heightMult - cz) * widthScale,
      ])
      .setRotation([oldRootWorldQuat.x, oldRootWorldQuat.y, oldRootWorldQuat.z, oldRootWorldQuat.w])
      .setScale([1, 1, 1]);
  }

  // Recompute vertices to 1.80m Y-up AND unify all character body meshes into ONE SkinnedMesh node!
  const primarySkin = doc.getRoot().listSkins()[0];
  const primaryJointMap = new Map(primarySkin.listJoints().map((j, i) => [j, i]));
  const unifiedMesh = doc.createMesh('character_mesh');
  const meshNodesToRemove = [];
  const nTmp = new THREE.Vector3();
  const nMat = new THREE.Matrix3();

  for (const n of [...doc.getRoot().listNodes()]) {
    const mesh = n.getMesh();
    const skin = n.getSkin();
    if (!mesh) continue;
    meshNodesToRemove.push({ n, mesh });
    const jMats = skin ? skinJointMats.get(skin) : null;
    const skinJoints = skin ? skin.listJoints() : [];
    const nodeW = preWorld.get(n);

    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const norm = prim.getAttribute('NORMAL');
      const jAttr = prim.getAttribute('JOINTS_0');
      const wAttr = prim.getAttribute('WEIGHTS_0');
      if (!pos) continue;

      const uvArr = new Float32Array(pos.getCount() * 2);

      for (let i = 0; i < pos.getCount(); i++) {
        const p = pos.getElement(i, []);
        if (isModularComposed) {
          outV.set(p[0], p[1], p[2]);
        } else if (jMats && jAttr && wAttr) {
          const js = jAttr.getElement(i, []);
          const ws = wAttr.getElement(i, []);
          outV.set(0, 0, 0);
          for (let k = 0; k < 4; k++) {
            const wk = Number.isFinite(ws[k]) ? ws[k] : 0;
            if (wk <= 0) continue;
            vTmp.set(p[0], p[1], p[2]).applyMatrix4(jMats[js[k]]);
            vAcc.copy(vTmp).multiplyScalar(wk);
            outV.add(vAcc);
          }
          const cleanWSum = ws.reduce((s, w) => s + (Number.isFinite(w) && w > 0 ? w : 0), 0);
          if (cleanWSum <= 0) {
            outV.set(p[0], p[1], p[2]);
          }
          if (norm) {
            const nv = norm.getElement(i, []);
            nMat.setFromMatrix4(jMats[js[0]]);
            nTmp.set(nv[0], nv[1], nv[2]).applyMatrix3(nMat);
            if (!Number.isFinite(nTmp.x) || nTmp.lengthSq() < 1e-8) nTmp.set(0, 1, 0);
            else nTmp.normalize();
            norm.setElement(i, [nTmp.x, nTmp.y, nTmp.z]);
          }
        } else {
          outV.set(p[0], p[1], p[2]).applyMatrix4(nodeW);
          if (norm) {
            const nv = norm.getElement(i, []);
            nMat.setFromMatrix4(nodeW);
            nTmp.set(nv[0], nv[1], nv[2]).applyMatrix3(nMat);
            if (!Number.isFinite(nTmp.x) || nTmp.lengthSq() < 1e-8) nTmp.set(0, 1, 0);
            else nTmp.normalize();
            norm.setElement(i, [nTmp.x, nTmp.y, nTmp.z]);
          }
        }
        const x = (outV.x * heightMult - cx) * widthScale;
        const y = outV.y * heightMult + yShift;
        const z = (outV.z * heightMult - cz) * widthScale;
        pos.setElement(i, [x, y, z]);
        uvArr[i * 2] = (x * 0.85 + z * 0.52) * 2.2;
        uvArr[i * 2 + 1] = y * 2.2;

        // Remap joints to primarySkin if primitive used a secondary Skin
        if (jAttr && skin && skin !== primarySkin) {
          const js = jAttr.getElement(i, []);
          jAttr.setElement(
            i,
            js.map((idx) => primaryJointMap.get(skinJoints[idx]) ?? 0),
          );
        }
      }

      const existingUv = prim.getAttribute('TEXCOORD_0');
      if (existingUv) existingUv.setArray(uvArr);
      else
        prim.setAttribute(
          'TEXCOORD_0',
          doc.createAccessor().setType('VEC2').setArray(uvArr).setBuffer(doc.getRoot().listBuffers()[0]),
        );

      mesh.removePrimitive(prim);
      unifiedMesh.addPrimitive(prim);
    }
  }

  for (const { n, mesh } of meshNodesToRemove) {
    n.setMesh(null);
    n.setSkin(null);
    scene.removeChild(n);
    n.dispose();
    mesh.dispose();
  }
  const unifiedNode = doc.createNode('character_body').setMesh(unifiedMesh).setSkin(primarySkin);
  scene.addChild(unifiedNode);

  // Update inverseBindMatrices cleanly for primarySkin
  const currentNodes = doc.getRoot().listNodes();
  const newWorld = computeWorldMatrices(currentNodes, parentOf);
  const joints = primarySkin.listJoints();
  const newIbm = new Float32Array(joints.length * 16);
  for (let j = 0; j < joints.length; j++) {
    newWorld
      .get(joints[j])
      .clone()
      .invert()
      .toArray(newIbm, j * 16);
  }
  primarySkin.getInverseBindMatrices().setArray(newIbm);

  return { byName, parentOf, restWorld: newWorld };
}

const TEX_CACHE = new WeakMap();

function createMaterialFromSpec(doc, mat, spec) {
  let sharedSurface = TEX_CACHE.get(doc);
  if (!sharedSurface) {
    sharedSurface = new Map();
    TEX_CACHE.set(doc, sharedSurface);
  }
  const factor = mat.getBaseColorFactor();
  mat.setName(spec.name ?? mat.getName());
  if (spec.colorHex) {
    const col = new THREE.Color(spec.colorHex);
    mat.setBaseColorFactor([col.r, col.g, col.b, 1]);
  } else {
    mat.setBaseColorFactor([factor[0], factor[1], factor[2], 1]);
  }
  mat.setRoughnessFactor(spec.roughness ?? 0.82);
  mat.setMetallicFactor(spec.metalness ?? 0.04);
  if (spec.emissiveHex) {
    const em = new THREE.Color(spec.emissiveHex);
    mat.setEmissiveFactor([em.r, em.g, em.b]);
  }
  if (spec.pattern) {
    const maps = generatePbrMapSet({
      size: 256,
      pattern: spec.pattern,
      hex: spec.colorHex ?? '#888888',
      accentHex: spec.accentHex ?? '#48525B',
      baseRoughness: spec.roughness ?? 0.82,
      baseMetalness: spec.metalness ?? 0.04,
      seed: spec.seed ?? 11,
    });
    const baseTex = doc
      .createTexture(`${mat.getName()}_albedo`)
      .setImage(maps.baseColorPng)
      .setMimeType('image/png');
    const surfKey = `${spec.pattern}_${spec.roughness ?? 0.82}_${spec.metalness ?? 0.04}`;
    let pair = sharedSurface.get(surfKey);
    if (!pair) {
      pair = {
        normTex: doc.createTexture(`${surfKey}_normal`).setImage(maps.normalPng).setMimeType('image/png'),
        mrTex: doc.createTexture(`${surfKey}_mr`).setImage(maps.mrPng).setMimeType('image/png'),
      };
      sharedSurface.set(surfKey, pair);
    }
    mat.setBaseColorFactor([1, 1, 1, 1]);
    mat.setBaseColorTexture(baseTex);
    mat.setNormalTexture(pair.normTex);
    mat.setNormalScale(0.55);
    mat.setMetallicRoughnessTexture(pair.mrTex);
    mat.setRoughnessFactor(1.0);
    mat.setMetallicFactor((spec.metalness ?? 0.04) > 0.01 ? 1.0 : 0.0);
  }
}

function createSimpleBoxMeshNode(doc, name, size, offsetPos, matSpec) {
  const buf = doc.getRoot().listBuffers()[0];
  const geo = new THREE.BoxGeometry(size[0], size[1], size[2]);
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');
  const idx = geo.getIndex();
  const prim = doc.createPrimitive();
  prim.setAttribute(
    'POSITION',
    doc.createAccessor().setType('VEC3').setArray(new Float32Array(pos.array)).setBuffer(buf),
  );
  prim.setAttribute(
    'NORMAL',
    doc.createAccessor().setType('VEC3').setArray(new Float32Array(norm.array)).setBuffer(buf),
  );
  prim.setAttribute(
    'TEXCOORD_0',
    doc.createAccessor().setType('VEC2').setArray(new Float32Array(uv.array)).setBuffer(buf),
  );
  prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(idx.array)).setBuffer(buf));
  const mat = doc.createMaterial(matSpec.name);
  createMaterialFromSpec(doc, mat, matSpec);
  prim.setMaterial(mat);
  geo.dispose();
  const mesh = doc.createMesh(name).addPrimitive(prim);
  return doc.createNode(name).setTranslation(offsetPos).setMesh(mesh);
}

async function importStaticAttachment(
  targetDoc,
  relGlbPath,
  nodeName,
  scaleMult,
  offsetPos,
  offsetRotEuler,
  materialRemap,
  simplifyRatio = 1.0,
) {
  const io = new NodeIO();
  const srcDoc = await io.read(join(SRC, relGlbPath));
  if (simplifyRatio < 1.0) {
    await srcDoc.transform(
      weld({ tolerance: 0.001 }),
      simplify({ simplifier: MeshoptSimplifier, ratio: simplifyRatio, error: 0.025, lockBorder: false }),
    );
  }
  const group = targetDoc.createNode(nodeName).setTranslation(offsetPos);
  if (offsetRotEuler) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...offsetRotEuler));
    group.setRotation([q.x, q.y, q.z, q.w]);
  }
  const matCache = new Map();
  const buf = targetDoc.getRoot().listBuffers()[0];

  for (const m of srcDoc.getRoot().listMeshes()) {
    const dstMesh = targetDoc.createMesh(nodeName + '_' + m.getName());
    for (const sp of m.listPrimitives()) {
      const dp = targetDoc.createPrimitive();
      const sPos = sp.getAttribute('POSITION');
      const sNorm = sp.getAttribute('NORMAL');
      const sIdx = sp.getIndices();
      const posArr = new Float32Array(sPos.getCount() * 3);
      const uvArr = new Float32Array(sPos.getCount() * 2);
      for (let i = 0; i < sPos.getCount(); i++) {
        const p = sPos.getElement(i, []);
        const x = p[0] * scaleMult;
        const y = p[1] * scaleMult;
        const z = p[2] * scaleMult;
        posArr[i * 3] = x;
        posArr[i * 3 + 1] = y;
        posArr[i * 3 + 2] = z;
        uvArr[i * 2] = (x + z) * 3.5;
        uvArr[i * 2 + 1] = y * 3.5;
      }
      dp.setAttribute('POSITION', targetDoc.createAccessor().setType('VEC3').setArray(posArr).setBuffer(buf));
      if (sNorm)
        dp.setAttribute(
          'NORMAL',
          targetDoc
            .createAccessor()
            .setType('VEC3')
            .setArray(new Float32Array(sNorm.getArray()))
            .setBuffer(buf),
        );
      dp.setAttribute(
        'TEXCOORD_0',
        targetDoc.createAccessor().setType('VEC2').setArray(uvArr).setBuffer(buf),
      );
      if (sIdx)
        dp.setIndices(
          targetDoc
            .createAccessor()
            .setType('SCALAR')
            .setArray(new Uint16Array(sIdx.getArray()))
            .setBuffer(buf),
        );

      const oldMat = sp.getMaterial();
      const oldName = oldMat?.getName() ?? 'default';
      if (!matCache.has(oldName)) {
        const newMat = targetDoc.createMaterial(nodeName + '_' + oldName);
        const remap = materialRemap?.[oldName];
        if (remap) createMaterialFromSpec(targetDoc, newMat, remap);
        else if (oldMat) {
          newMat.setBaseColorFactor(oldMat.getBaseColorFactor());
          newMat.setRoughnessFactor(0.76);
          newMat.setMetallicFactor(0.1);
        }
        matCache.set(oldName, newMat);
      }
      dp.setMaterial(matCache.get(oldName));
      dstMesh.addPrimitive(dp);
    }
    group.addChild(targetDoc.createNode(nodeName + '_mesh').setMesh(dstMesh));
  }
  return group;
}

function attachSockets(doc, byName) {
  const defs = [
    { name: 'socket_hand_r', parent: 'Hand.R', t: [0.0, 0.085, 0.025] },
    { name: 'socket_hand_l', parent: 'Hand.L', t: [0.0, 0.085, 0.025] },
    { name: 'socket_carry', parent: 'Torso', t: [0.0, 0.05, 0.42] },
    { name: 'socket_backpack', parent: 'Chest', t: [0.0, 0.02, -0.17] },
    { name: 'socket_head', parent: 'Head', t: [0.0, 0.24, 0.0] },
  ];
  const created = new Map();
  for (const def of defs) {
    const pNode = byName.get(def.parent);
    if (!pNode) continue;
    const sock = doc.createNode(def.name).setTranslation(def.t);
    pNode.addChild(sock);
    created.set(def.name, sock);
  }
  return created;
}

const CHARACTER_CONFIGS = [
  {
    id: 'p3-programmer-hero',
    // Clean modular Commander Protagonist: Casual jacket/head + Adventurer cargo pants + Worker boots + sleek rigged Backpack + glowing AR visor + wrist tablet!
    sourceRel: 'quaternius/modular_men/Casual.glb',
    modularParts: [
      { sourceRel: 'quaternius/modular_men/Casual.glb', meshName: 'Casual_Body', targetName: 'Hero_Body' },
      { sourceRel: 'quaternius/modular_men/Casual.glb', meshName: 'Casual_Head', targetName: 'Hero_Head' },
      {
        sourceRel: 'quaternius/modular_men/Adventurer.glb',
        meshName: 'Adventurer_Legs',
        targetName: 'Hero_Legs',
      },
      { sourceRel: 'quaternius/modular_men/Worker.glb', meshName: 'Worker_Feet', targetName: 'Hero_Feet' },
    ],
    isWomen: false,
    seed: 101,
    hasBackpack: true,
    hasTablet: true,
    hasArVisor: true,
    maxTrisTarget: 5850,
    materials: {
      Purple: {
        name: 'hero_utility_jacket',
        colorHex: '#4C827D',
        roughness: 0.76,
        metalness: 0.04,
        pattern: 'fabric',
        accentHex: '#355E5A',
        seed: 102,
      },
      Brown: {
        name: 'hero_cargo_trousers',
        colorHex: '#3E474F',
        roughness: 0.84,
        metalness: 0.03,
        pattern: 'twill',
        accentHex: '#2B3238',
        seed: 103,
      },
      Brown2: {
        name: 'hero_utility_belt',
        colorHex: '#E09F2D',
        roughness: 0.62,
        metalness: 0.12,
        pattern: 'twill',
        accentHex: '#A67119',
        seed: 104,
      },
      Black: {
        name: 'hero_industrial_boots',
        colorHex: '#2D3136',
        roughness: 0.76,
        metalness: 0.08,
        pattern: 'leather',
        accentHex: '#1C1E22',
        seed: 105,
      },
      Grey: { name: 'hero_boot_trim', colorHex: '#7A838C', roughness: 0.65, metalness: 0.18 },
      Hair: { name: 'hero_hair', colorHex: '#3D2F27', roughness: 0.88, metalness: 0.0 },
      Skin: { name: 'hero_skin', colorHex: '#C99874', roughness: 0.72, metalness: 0.0 },
    },
  },
  {
    id: 'p3-worker-builder',
    sourceRel: 'quaternius/modular_men/Worker.glb',
    isWomen: false,
    seed: 201,
    maxTrisTarget: 5240,
    materials: {
      Worker_Yellow: {
        name: 'worker_hardhat_safety',
        colorHex: '#E09F2D',
        roughness: 0.52,
        metalness: 0.08,
        pattern: 'painted-metal',
        accentHex: '#B67B1B',
        seed: 202,
      },
      Worker_Vest: {
        name: 'worker_safety_vest',
        colorHex: '#D1782B',
        roughness: 0.82,
        metalness: 0.02,
        pattern: 'knit',
        accentHex: '#9C5519',
        seed: 203,
      },
      LightBrown: {
        name: 'worker_canvas_trousers',
        colorHex: '#687178',
        roughness: 0.86,
        metalness: 0.02,
        pattern: 'twill',
        accentHex: '#4F575D',
        seed: 204,
      },
      Brown: {
        name: 'worker_cargo_pants',
        colorHex: '#4C535A',
        roughness: 0.86,
        metalness: 0.02,
        pattern: 'twill',
        accentHex: '#363C42',
        seed: 205,
      },
      Brown2: { name: 'worker_pocket_trim', colorHex: '#5E666E', roughness: 0.84, metalness: 0.04 },
      Black: {
        name: 'worker_steeltoe_boots',
        colorHex: '#2E3237',
        roughness: 0.76,
        metalness: 0.08,
        pattern: 'leather',
        accentHex: '#1F2226',
        seed: 206,
      },
      Skin: { name: 'worker_skin', colorHex: '#C6926E', roughness: 0.72, metalness: 0.0 },
    },
  },
  {
    id: 'p3-worker-technician',
    // Replaced Casual shorts with full Farmer_Pants work trousers + Worker_Feet steel-toe boots!
    sourceRel: 'quaternius/modular_men/Casual2.glb',
    modularParts: [
      { sourceRel: 'quaternius/modular_men/Casual2.glb', meshName: 'Casual2_Body', targetName: 'Tech_Body' },
      { sourceRel: 'quaternius/modular_men/Casual2.glb', meshName: 'Casual2_Head', targetName: 'Tech_Head' },
      { sourceRel: 'quaternius/modular_men/Farmer.glb', meshName: 'Farmer_Pants', targetName: 'Tech_Legs' },
      { sourceRel: 'quaternius/modular_men/Worker.glb', meshName: 'Worker_Feet', targetName: 'Tech_Feet' },
    ],
    isWomen: false,
    seed: 301,
    maxTrisTarget: 5800,
    materials: {
      LightBrown: {
        name: 'tech_slate_jacket',
        colorHex: '#556572',
        roughness: 0.8,
        metalness: 0.04,
        pattern: 'fabric',
        accentHex: '#3E4B56',
        seed: 302,
      },
      LightBlue: {
        name: 'tech_work_trousers',
        colorHex: '#3D5252',
        roughness: 0.85,
        metalness: 0.02,
        pattern: 'twill',
        accentHex: '#2B3A3A',
        seed: 303,
      },
      Black: {
        name: 'tech_boots',
        colorHex: '#2D3136',
        roughness: 0.78,
        metalness: 0.06,
        pattern: 'leather',
        accentHex: '#1E2125',
        seed: 304,
      },
      Grey: { name: 'tech_boot_trim', colorHex: '#E09F2D', roughness: 0.65, metalness: 0.12 },
      Hair: { name: 'tech_hair', colorHex: '#352A23', roughness: 0.88, metalness: 0.0 },
      Skin: { name: 'tech_skin', colorHex: '#BA8560', roughness: 0.72, metalness: 0.0 },
      Skin_Darker: { name: 'tech_skin_shadow', colorHex: '#9E6D4B', roughness: 0.74, metalness: 0.0 },
    },
  },
  {
    id: 'p3-survivor-male',
    sourceRel: 'quaternius/modular_men/Casual2.glb',
    isWomen: false,
    seed: 401,
    maxTrisTarget: 5776,
    materials: {
      Red_Dark: {
        name: 'survivor_field_flannel',
        colorHex: '#9B5633',
        roughness: 0.86,
        metalness: 0.02,
        pattern: 'fabric',
        accentHex: '#7A4024',
        seed: 402,
      },
      LightBrown: {
        name: 'survivor_cargo_pants',
        colorHex: '#6F6A5E',
        roughness: 0.86,
        metalness: 0.02,
        pattern: 'twill',
        accentHex: '#565248',
        seed: 403,
      },
      White: {
        name: 'survivor_henley',
        colorHex: '#DDD6C7',
        roughness: 0.85,
        metalness: 0.02,
        pattern: 'knit',
        accentHex: '#BFB8A8',
        seed: 404,
      },
      Brown: {
        name: 'survivor_boots',
        colorHex: '#3A2E25',
        roughness: 0.8,
        metalness: 0.04,
        pattern: 'leather',
        accentHex: '#271F19',
        seed: 405,
      },
      Skin: { name: 'survivor_skin', colorHex: '#C99B78', roughness: 0.72, metalness: 0.0 },
      Skin_Darker: { name: 'survivor_skin_shadow', colorHex: '#AD805E', roughness: 0.74, metalness: 0.0 },
    },
  },
  {
    id: 'p3-survivor-female',
    sourceRel: 'quaternius/modular_women/Casual.glb',
    isWomen: true,
    seed: 501,
    maxTrisTarget: 5850,
    materials: {
      White: {
        name: 'fem_field_top',
        colorHex: '#7D938B',
        roughness: 0.82,
        metalness: 0.02,
        pattern: 'fabric',
        accentHex: '#5D716A',
        seed: 502,
      },
      Grey: {
        name: 'fem_utility_trousers',
        colorHex: '#464D54',
        roughness: 0.84,
        metalness: 0.02,
        pattern: 'twill',
        accentHex: '#33393F',
        seed: 503,
      },
      Jeans: {
        name: 'fem_trousers',
        colorHex: '#464D54',
        roughness: 0.84,
        metalness: 0.02,
        pattern: 'twill',
        accentHex: '#33393F',
        seed: 504,
      },
      Black: {
        name: 'fem_boots',
        colorHex: '#2F3338',
        roughness: 0.76,
        metalness: 0.06,
        pattern: 'leather',
        accentHex: '#1E2125',
        seed: 505,
      },
      Hair_Blond: { name: 'fem_hair', colorHex: '#8E6D43', roughness: 0.86, metalness: 0.0 },
      Hair_Brown: { name: 'fem_hair_shadow', colorHex: '#543D2B', roughness: 0.88, metalness: 0.0 },
      Skin: { name: 'fem_skin', colorHex: '#C89874', roughness: 0.72, metalness: 0.0 },
    },
  },
  // === 11 ADDITIONAL DISTINCT CHARACTER VARIANTS (PROPORTIONS, HAIRSTYLES, AGES, GEAR) ===
  {
    id: 'p3-worker-builder-female',
    sourceRel: 'quaternius/modular_women/Worker.glb',
    isWomen: true,
    targetHeight: 1.73,
    bodyWidthScale: 1.03,
    seed: 601,
    hasRadioPack: true,
    maxTrisTarget: 5850,
    materials: {
      Worker_Yellow: {
        name: 'fbuilder_hardhat',
        colorHex: '#E09F2D',
        roughness: 0.5,
        metalness: 0.08,
        pattern: 'painted-metal',
        accentHex: '#B67B1B',
        seed: 602,
      },
      Worker_Vest: {
        name: 'fbuilder_vest',
        colorHex: '#C96D28',
        roughness: 0.82,
        metalness: 0.02,
        pattern: 'knit',
        accentHex: '#944C18',
        seed: 603,
      },
      White: {
        name: 'fbuilder_shirt',
        colorHex: '#DDD6C7',
        roughness: 0.84,
        metalness: 0.02,
        pattern: 'fabric',
        accentHex: '#B8B0A0',
        seed: 604,
      },
      Brown: {
        name: 'fbuilder_trousers',
        colorHex: '#4E565E',
        roughness: 0.85,
        metalness: 0.02,
        pattern: 'twill',
        accentHex: '#373D43',
        seed: 605,
      },
      Brown2: { name: 'fbuilder_belt', colorHex: '#3B3028', roughness: 0.76, metalness: 0.06 },
      Brown_02: { name: 'fbuilder_pouches', colorHex: '#6A533F', roughness: 0.78, metalness: 0.04 },
      Black: {
        name: 'fbuilder_boots',
        colorHex: '#2B2F34',
        roughness: 0.76,
        metalness: 0.08,
        pattern: 'leather',
        accentHex: '#1C1E22',
        seed: 606,
      },
      DarkBrown: { name: 'fbuilder_hair', colorHex: '#38271D', roughness: 0.88, metalness: 0.0 },
      Skin: { name: 'fbuilder_skin', colorHex: '#B37A56', roughness: 0.72, metalness: 0.0 },
    },
  },
  {
    id: 'p3-engineer-chief',
    sourceRel: 'quaternius/modular_men/Adventurer.glb',
    modularParts: [
      {
        sourceRel: 'quaternius/modular_men/Adventurer.glb',
        meshName: 'Adventurer_Body',
        targetName: 'Chief_Body',
      },
      { sourceRel: 'quaternius/modular_men/Suit.glb', meshName: 'Suit_Head', targetName: 'Chief_Head' },
      { sourceRel: 'quaternius/modular_men/Farmer.glb', meshName: 'Farmer_Pants', targetName: 'Chief_Legs' },
      { sourceRel: 'quaternius/modular_men/Worker.glb', meshName: 'Worker_Feet', targetName: 'Chief_Feet' },
    ],
    isWomen: false,
    targetHeight: 1.84,
    bodyWidthScale: 1.02,
    seed: 701,
    hasRadioPack: true,
    hasWeldingGoggles: true,
    maxTrisTarget: 5850,
    materials: {
      Green: {
        name: 'chief_field_coat',
        colorHex: '#3F565E',
        roughness: 0.78,
        metalness: 0.05,
        pattern: 'fabric',
        accentHex: '#2A3B41',
        seed: 702,
      },
      LightGreen: {
        name: 'chief_collar_trim',
        colorHex: '#E09F2D',
        roughness: 0.68,
        metalness: 0.06,
        pattern: 'twill',
        accentHex: '#B07718',
        seed: 703,
      },
      LightBlue: {
        name: 'chief_trousers',
        colorHex: '#434A52',
        roughness: 0.84,
        metalness: 0.02,
        pattern: 'twill',
        accentHex: '#2E3338',
        seed: 704,
      },
      Brown: { name: 'chief_straps', colorHex: '#4B3A2C', roughness: 0.76, metalness: 0.06 },
      Gold: { name: 'chief_buckles', colorHex: '#E09F2D', roughness: 0.48, metalness: 0.35 },
      Black: {
        name: 'chief_boots',
        colorHex: '#2C3035',
        roughness: 0.75,
        metalness: 0.08,
        pattern: 'leather',
        accentHex: '#1B1E21',
        seed: 705,
      },
      Grey: { name: 'chief_boot_trim', colorHex: '#69747E', roughness: 0.65, metalness: 0.16 },
      Hair: { name: 'chief_silver_hair', colorHex: '#AEB4BA', roughness: 0.84, metalness: 0.0 },
      Skin: { name: 'chief_skin', colorHex: '#C2916F', roughness: 0.74, metalness: 0.0 },
    },
  },
  {
    id: 'p3-engineer-female',
    sourceRel: 'quaternius/modular_women/SciFi.glb',
    modularParts: [
      { sourceRel: 'quaternius/modular_women/SciFi.glb', meshName: 'SciFi_Body', targetName: 'Robo_Body' },
      { sourceRel: 'quaternius/modular_women/SciFi.glb', meshName: 'SciFi_Head', targetName: 'Robo_Head' },
      {
        sourceRel: 'quaternius/modular_women/Soldier.glb',
        meshName: 'Soldier_Legs',
        targetName: 'Robo_Legs',
      },
      {
        sourceRel: 'quaternius/modular_women/Soldier.glb',
        meshName: 'Soldier_Feet',
        targetName: 'Robo_Feet',
      },
    ],
    isWomen: true,
    targetHeight: 1.71,
    bodyWidthScale: 0.97,
    seed: 801,
    hasArVisor: true,
    maxTrisTarget: 5850,
    materials: {
      Black: {
        name: 'robo_harness',
        colorHex: '#2E343B',
        roughness: 0.74,
        metalness: 0.14,
        pattern: 'painted-metal',
        accentHex: '#1F2429',
        seed: 802,
      },
      LightBlue: {
        name: 'robo_tech_panels',
        colorHex: '#4C827D',
        roughness: 0.65,
        metalness: 0.12,
        pattern: 'painted-metal',
        accentHex: '#375E5A',
        seed: 803,
      },
      Blue: {
        name: 'robo_undersuit',
        colorHex: '#5B6773',
        roughness: 0.82,
        metalness: 0.04,
        pattern: 'fabric',
        accentHex: '#424B54',
        seed: 804,
      },
      Metal: { name: 'robo_chest_plate', colorHex: '#9EA6AD', roughness: 0.45, metalness: 0.42 },
      Swat: {
        name: 'robo_cargo_legs',
        colorHex: '#3C434A',
        roughness: 0.84,
        metalness: 0.04,
        pattern: 'twill',
        accentHex: '#292E33',
        seed: 805,
      },
      Grey: { name: 'robo_knee_pads', colorHex: '#69747E', roughness: 0.65, metalness: 0.16 },
      Hair_Black: { name: 'robo_hair', colorHex: '#232428', roughness: 0.86, metalness: 0.0 },
      Brown: { name: 'robo_boots_belt', colorHex: '#3A322C', roughness: 0.78, metalness: 0.06 },
      Skin: { name: 'robo_skin', colorHex: '#9C6846', roughness: 0.72, metalness: 0.0 },
    },
  },
  {
    id: 'p3-medic-female',
    sourceRel: 'quaternius/modular_women/Suit.glb',
    modularParts: [
      { sourceRel: 'quaternius/modular_women/Suit.glb', meshName: 'Suit_Body', targetName: 'Med_Body' },
      { sourceRel: 'quaternius/modular_women/Suit.glb', meshName: 'Suit_Head', targetName: 'Med_Head' },
      {
        sourceRel: 'quaternius/modular_women/Worker.glb',
        meshName: 'Worker_Legs',
        targetName: 'Med_Legs',
      },
      { sourceRel: 'quaternius/modular_women/Worker.glb', meshName: 'Worker_Feet', targetName: 'Med_Feet' },
    ],
    isWomen: true,
    targetHeight: 1.69,
    bodyWidthScale: 0.96,
    seed: 901,
    hasFirstAidKit: true,
    maxTrisTarget: 5850,
    materials: {
      Black: {
        name: 'med_coat',
        colorHex: '#DDD6C7',
        roughness: 0.78,
        metalness: 0.02,
        pattern: 'fabric',
        accentHex: '#BFB7A6',
        seed: 902,
      },
      White: {
        name: 'med_undershirt',
        colorHex: '#B85D3B',
        roughness: 0.82,
        metalness: 0.02,
        pattern: 'knit',
        accentHex: '#8E4429',
        seed: 903,
      },
      Green: {
        name: 'med_trousers',
        colorHex: '#434C54',
        roughness: 0.85,
        metalness: 0.02,
        pattern: 'twill',
        accentHex: '#2E353B',
        seed: 904,
      },
      Brown_02: { name: 'med_belt', colorHex: '#5E4532', roughness: 0.76, metalness: 0.06 },
      Brown2: { name: 'med_strap', colorHex: '#7A5B43', roughness: 0.78, metalness: 0.04 },
      Brown: { name: 'med_eyes_brows', colorHex: '#453225', roughness: 0.86, metalness: 0.0 },
      Hair_Blond: { name: 'med_hair', colorHex: '#A8824C', roughness: 0.86, metalness: 0.0 },
      Hair_Brown: { name: 'med_hair_root', colorHex: '#6E502D', roughness: 0.88, metalness: 0.0 },
      Skin: { name: 'med_skin', colorHex: '#CE9E7B', roughness: 0.72, metalness: 0.0 },
    },
  },
  {
    id: 'p3-security-warden',
    sourceRel: 'quaternius/modular_men/Swat.glb',
    isWomen: false,
    targetHeight: 1.87,
    bodyWidthScale: 1.07,
    seed: 1001,
    hasTorchHip: true,
    maxTrisTarget: 5850,
    materials: {
      Swat_Black: {
        name: 'warden_armor_vest',
        colorHex: '#2C3137',
        roughness: 0.68,
        metalness: 0.16,
        pattern: 'painted-metal',
        accentHex: '#1B1F24',
        seed: 1002,
      },
      Swat: {
        name: 'warden_uniform',
        colorHex: '#4A5661',
        roughness: 0.82,
        metalness: 0.04,
        pattern: 'twill',
        accentHex: '#333C45',
        seed: 1003,
      },
      Visor: { name: 'warden_helmet_visor', colorHex: '#4FD1E5', roughness: 0.22, metalness: 0.28 },
      Skin: { name: 'warden_skin', colorHex: '#8C5B3C', roughness: 0.74, metalness: 0.0 },
    },
  },
  {
    id: 'p3-scout-female',
    sourceRel: 'quaternius/modular_women/Adventurer.glb',
    isWomen: true,
    targetHeight: 1.67,
    bodyWidthScale: 0.94,
    seed: 1101,
    hasSurvivalBackpack: true,
    maxTrisTarget: 5850,
    materials: {
      Green: {
        name: 'scout_jacket',
        colorHex: '#597466',
        roughness: 0.82,
        metalness: 0.03,
        pattern: 'fabric',
        accentHex: '#3F5449',
        seed: 1102,
      },
      LightGreen: {
        name: 'scout_collar',
        colorHex: '#B5AEA0',
        roughness: 0.84,
        metalness: 0.02,
        pattern: 'knit',
        accentHex: '#8F887A',
        seed: 1103,
      },
      Gold: { name: 'scout_buckle', colorHex: '#E09F2D', roughness: 0.5, metalness: 0.28 },
      White: { name: 'scout_eyes', colorHex: '#EAE6DE', roughness: 0.4, metalness: 0.0 },
      Brown_02: {
        name: 'scout_straps',
        colorHex: '#6A4C35',
        roughness: 0.78,
        metalness: 0.05,
        pattern: 'leather',
        accentHex: '#483222',
        seed: 1104,
      },
      Brown2: { name: 'scout_belt', colorHex: '#4F3725', roughness: 0.78, metalness: 0.05 },
      Brown: {
        name: 'scout_boots',
        colorHex: '#38291E',
        roughness: 0.78,
        metalness: 0.06,
        pattern: 'leather',
        accentHex: '#241A12',
        seed: 1105,
      },
      Hair_Brown: { name: 'scout_hair', colorHex: '#5E3B28', roughness: 0.88, metalness: 0.0 },
      Skin: { name: 'scout_skin', colorHex: '#C6936F', roughness: 0.72, metalness: 0.0 },
    },
  },
  {
    id: 'p3-mechanic-punk',
    sourceRel: 'quaternius/modular_men/Punk.glb',
    modularParts: [
      { sourceRel: 'quaternius/modular_men/Punk.glb', meshName: 'Punk_Head', targetName: 'Mech_Head' },
      { sourceRel: 'quaternius/modular_men/Worker.glb', meshName: 'Worker_Body', targetName: 'Mech_Body' },
      { sourceRel: 'quaternius/modular_men/Punk.glb', meshName: 'Punk_Legs', targetName: 'Mech_Legs' },
      { sourceRel: 'quaternius/modular_men/Worker.glb', meshName: 'Worker_Feet', targetName: 'Mech_Feet' },
    ],
    isWomen: false,
    targetHeight: 1.76,
    bodyWidthScale: 0.98,
    seed: 1201,
    hasWeldingGoggles: true,
    maxTrisTarget: 5850,
    materials: {
      Red: { name: 'mech_hair', colorHex: '#9C4828', roughness: 0.86, metalness: 0.0 },
      Earrings: { name: 'mech_earring', colorHex: '#E09F2D', roughness: 0.4, metalness: 0.45 },
      Worker_Vest: {
        name: 'mech_vest',
        colorHex: '#B85D3B',
        roughness: 0.82,
        metalness: 0.04,
        pattern: 'fabric',
        accentHex: '#8C4429',
        seed: 1202,
      },
      LightBrown: {
        name: 'mech_shirt',
        colorHex: '#565E66',
        roughness: 0.85,
        metalness: 0.02,
        pattern: 'knit',
        accentHex: '#3E444A',
        seed: 1203,
      },
      Black: {
        name: 'mech_trousers_boots',
        colorHex: '#343A40',
        roughness: 0.82,
        metalness: 0.06,
        pattern: 'twill',
        accentHex: '#212529',
        seed: 1204,
      },
      Grey: { name: 'mech_steel_toe', colorHex: '#7A838C', roughness: 0.62, metalness: 0.2 },
      Brown: { name: 'mech_belt', colorHex: '#4E3B2B', roughness: 0.78, metalness: 0.05 },
      Skin: { name: 'mech_skin', colorHex: '#C59570', roughness: 0.72, metalness: 0.0 },
    },
  },
  {
    id: 'p3-operator-female',
    sourceRel: 'quaternius/modular_women/Soldier.glb',
    modularParts: [
      { sourceRel: 'quaternius/modular_women/Soldier.glb', meshName: 'Soldier_Head', targetName: 'Op_Head' },
      { sourceRel: 'quaternius/modular_women/Soldier.glb', meshName: 'Soldier_Body', targetName: 'Op_Body' },
      { sourceRel: 'quaternius/modular_women/Casual.glb', meshName: 'Casual_Legs', targetName: 'Op_Legs' },
      { sourceRel: 'quaternius/modular_women/Worker.glb', meshName: 'Worker_Feet', targetName: 'Op_Feet' },
    ],
    isWomen: true,
    targetHeight: 1.74,
    bodyWidthScale: 1.0,
    seed: 1301,
    hasRadioPack: true,
    maxTrisTarget: 5850,
    materials: {
      Swat: {
        name: 'op_vest',
        colorHex: '#4C827D',
        roughness: 0.78,
        metalness: 0.06,
        pattern: 'fabric',
        accentHex: '#365E5A',
        seed: 1302,
      },
      Black: {
        name: 'op_pads_boots',
        colorHex: '#2F3439',
        roughness: 0.76,
        metalness: 0.08,
        pattern: 'leather',
        accentHex: '#1D2024',
        seed: 1303,
      },
      Jeans: {
        name: 'op_pants',
        colorHex: '#5B6268',
        roughness: 0.85,
        metalness: 0.02,
        pattern: 'twill',
        accentHex: '#41474C',
        seed: 1304,
      },
      Grey: { name: 'op_trim', colorHex: '#9299A0', roughness: 0.7, metalness: 0.14 },
      Hair_Brown: { name: 'op_hair', colorHex: '#6F4329', roughness: 0.86, metalness: 0.0 },
      Brown: { name: 'op_brows', colorHex: '#3B281E', roughness: 0.86, metalness: 0.0 },
      Skin: { name: 'op_skin', colorHex: '#D1A484', roughness: 0.72, metalness: 0.0 },
    },
  },
  {
    id: 'p3-logistics-driver',
    sourceRel: 'quaternius/modular_men/Casual.glb',
    modularParts: [
      {
        sourceRel: 'quaternius/modular_men/Adventurer.glb',
        meshName: 'Adventurer_Head',
        targetName: 'Drv_Head',
      },
      { sourceRel: 'quaternius/modular_men/Casual.glb', meshName: 'Casual_Body', targetName: 'Drv_Body' },
      { sourceRel: 'quaternius/modular_men/Worker.glb', meshName: 'Worker_Legs', targetName: 'Drv_Legs' },
      { sourceRel: 'quaternius/modular_men/Casual2.glb', meshName: 'Casual2_Feet', targetName: 'Drv_Feet' },
    ],
    isWomen: false,
    targetHeight: 1.82,
    bodyWidthScale: 1.05,
    seed: 1401,
    hasWeldingGoggles: true,
    maxTrisTarget: 5850,
    materials: {
      Purple: {
        name: 'drv_windbreaker',
        colorHex: '#D4912A',
        roughness: 0.74,
        metalness: 0.04,
        pattern: 'fabric',
        accentHex: '#A66E1B',
        seed: 1402,
      },
      LightBrown: {
        name: 'drv_cargo_pants',
        colorHex: '#4D555C',
        roughness: 0.85,
        metalness: 0.02,
        pattern: 'twill',
        accentHex: '#363C42',
        seed: 1403,
      },
      Brown2: { name: 'drv_belt', colorHex: '#3B2F26', roughness: 0.78, metalness: 0.06 },
      Brown: { name: 'drv_shoes', colorHex: '#38302A', roughness: 0.8, metalness: 0.04 },
      Hair: { name: 'drv_hair', colorHex: '#3A2C22', roughness: 0.88, metalness: 0.0 },
      Skin: { name: 'drv_skin', colorHex: '#AA7652', roughness: 0.72, metalness: 0.0 },
    },
  },
  {
    id: 'p3-survivor-elder',
    sourceRel: 'quaternius/modular_men/Casual2.glb',
    modularParts: [
      { sourceRel: 'quaternius/modular_men/Suit.glb', meshName: 'Suit_Head', targetName: 'Elder_Head' },
      { sourceRel: 'quaternius/modular_men/Casual2.glb', meshName: 'Casual2_Body', targetName: 'Elder_Body' },
      { sourceRel: 'quaternius/modular_men/Suit.glb', meshName: 'Suit_Legs', targetName: 'Elder_Legs' },
      { sourceRel: 'quaternius/modular_men/Suit.glb', meshName: 'Suit_Feet', targetName: 'Elder_Feet' },
    ],
    isWomen: false,
    targetHeight: 1.74,
    bodyWidthScale: 0.96,
    seed: 1501,
    maxTrisTarget: 5850,
    materials: {
      LightBrown: {
        name: 'elder_cardigan',
        colorHex: '#7A6D5C',
        roughness: 0.86,
        metalness: 0.02,
        pattern: 'knit',
        accentHex: '#5B5144',
        seed: 1502,
      },
      Suit: {
        name: 'elder_slacks',
        colorHex: '#3B4249',
        roughness: 0.84,
        metalness: 0.02,
        pattern: 'twill',
        accentHex: '#282D32',
        seed: 1503,
      },
      Black: { name: 'elder_shoes', colorHex: '#2C2F33', roughness: 0.78, metalness: 0.06 },
      Hair: { name: 'elder_white_hair', colorHex: '#D0D3D6', roughness: 0.84, metalness: 0.0 },
      Skin: { name: 'elder_skin', colorHex: '#C59A7C', roughness: 0.75, metalness: 0.0 },
    },
  },
  {
    id: 'p3-survivor-punk-female',
    sourceRel: 'quaternius/modular_women/Punk.glb',
    modularParts: [
      { sourceRel: 'quaternius/modular_women/Punk.glb', meshName: 'Punk_Head', targetName: 'Scrap_Head' },
      { sourceRel: 'quaternius/modular_women/Punk.glb', meshName: 'Punk_Body', targetName: 'Scrap_Body' },
      {
        sourceRel: 'quaternius/modular_women/Punk.glb',
        meshName: 'Punk_Legs',
        targetName: 'Scrap_Legs',
      },
      { sourceRel: 'quaternius/modular_women/Punk.glb', meshName: 'Punk_Feet', targetName: 'Scrap_Feet' },
    ],
    isWomen: true,
    targetHeight: 1.66,
    bodyWidthScale: 0.94,
    seed: 1601,
    hasTorchHip: true,
    maxTrisTarget: 5850,
    materials: {
      Pink: {
        name: 'scrap_hair_streak',
        colorHex: '#B85D3B',
        roughness: 0.84,
        metalness: 0.0,
      },
      Hair_Brown: { name: 'scrap_hair', colorHex: '#35261F', roughness: 0.88, metalness: 0.0 },
      Black: {
        name: 'scrap_jacket_boots',
        colorHex: '#32373D',
        roughness: 0.76,
        metalness: 0.1,
        pattern: 'leather',
        accentHex: '#202428',
        seed: 1602,
      },
      Grey: { name: 'scrap_shirt', colorHex: '#B5AEA0', roughness: 0.84, metalness: 0.02 },
      Green: {
        name: 'scrap_cargo_pants',
        colorHex: '#59675B',
        roughness: 0.85,
        metalness: 0.02,
        pattern: 'twill',
        accentHex: '#404A41',
        seed: 1603,
      },
      Brown_02: { name: 'scrap_belt', colorHex: '#4F3B2B', roughness: 0.78, metalness: 0.05 },
      Brown2: { name: 'scrap_straps', colorHex: '#69503C', roughness: 0.78, metalness: 0.04 },
      Brown: { name: 'scrap_brows', colorHex: '#3B2A1E', roughness: 0.86, metalness: 0.0 },
      Skin: { name: 'scrap_skin', colorHex: '#BD8A67', roughness: 0.72, metalness: 0.0 },
    },
  },
];

async function main() {
  const onlyId = process.argv[2];
  mkdirSync(OUT_DIR, { recursive: true });
  await MeshoptSimplifier.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const ual1 = await io.read(join(SRC, 'ual/UAL1_Standard.glb'));
  const ual2 = await io.read(join(SRC, 'ual/UAL2_Standard.glb'));

  const targets = onlyId ? CHARACTER_CONFIGS.filter((c) => c.id === onlyId) : CHARACTER_CONFIGS;
  if (!targets.length) throw new Error(`Unknown character id: ${onlyId}`);

  for (const cfg of targets) {
    const doc = await io.read(join(SRC, cfg.sourceRel));
    for (const a of [...doc.getRoot().listAnimations()]) a.dispose();

    if (cfg.modularParts) {
      await composeModularParts(io, doc, cfg.modularParts);
    }

    const charHeight = cfg.targetHeight ?? 1.8;
    const dstInfo = normalizeAndUnifyCharacterRig(
      doc,
      charHeight,
      Boolean(cfg.modularParts),
      cfg.bodyWidthScale ?? 1.0,
    );

    // Bake all character body materials into ONE compact 512x256 PBR atlas and merge all primitives into ONE SkinnedMesh primitive!
    const unifiedMesh =
      doc
        .getRoot()
        .listMeshes()
        .find((m) => m.getName() === 'character_mesh') ?? doc.getRoot().listMeshes()[0];
    const origPrims = [...unifiedMesh.listPrimitives()];
    const slotList = [];
    const slotIndexByMat = new Map();
    for (const prim of origPrims) {
      const m = prim.getMaterial();
      const key = m ? m.getName() : '_default';
      if (!slotIndexByMat.has(key)) {
        const spec = cfg.materials[key] ?? {
          name: key,
          colorHex: '#7A838C',
          roughness: 0.85,
          metalness: 0.02,
          pattern: 'skin',
        };
        slotIndexByMat.set(key, slotList.length);
        slotList.push({
          pattern: spec.pattern ?? 'skin',
          hex: spec.colorHex ?? '#7A838C',
          accentHex: spec.accentHex ?? spec.colorHex ?? '#48525B',
          baseRoughness: spec.roughness ?? 0.82,
          baseMetalness: spec.metalness ?? 0.02,
          seed: spec.seed ?? cfg.seed + slotList.length * 7,
        });
      }
    }

    const atlas = generateAtlasPbrMapSet(slotList, { tileSize: 128, cols: 4, padPx: 4 });
    const atlasAlbedo = doc
      .createTexture(`${cfg.id}_atlas_albedo`)
      .setImage(atlas.baseColorPng)
      .setMimeType('image/png');
    const atlasNormal = doc
      .createTexture(`${cfg.id}_atlas_normal`)
      .setImage(atlas.normalPng)
      .setMimeType('image/png');
    const atlasMr = doc.createTexture(`${cfg.id}_atlas_mr`).setImage(atlas.mrPng).setMimeType('image/png');
    const atlasMat = doc
      .createMaterial(`${cfg.id}_atlas`)
      .setBaseColorFactor([1, 1, 1, 1])
      .setBaseColorTexture(atlasAlbedo)
      .setNormalTexture(atlasNormal)
      .setNormalScale(0.55)
      .setMetallicRoughnessTexture(atlasMr)
      .setRoughnessFactor(1.0)
      .setMetallicFactor(1.0);

    // Concatenate all primitives' typed arrays into a single primitive with atlas UVs
    let totalVerts = 0;
    let totalIndices = 0;
    for (const p of origPrims) {
      const pos = p.getAttribute('POSITION');
      const idx = p.getIndices();
      totalVerts += pos.getCount();
      totalIndices += idx ? idx.getCount() : pos.getCount();
    }
    const mergedPos = new Float32Array(totalVerts * 3);
    const mergedNorm = new Float32Array(totalVerts * 3);
    const mergedUv = new Float32Array(totalVerts * 2);
    const mergedJoints = new Uint16Array(totalVerts * 4);
    const mergedWeights = new Float32Array(totalVerts * 4);
    const mergedIdx = new Uint32Array(totalIndices);

    let vOff = 0;
    let iOff = 0;
    for (const p of origPrims) {
      const m = p.getMaterial();
      const slotIdx = slotIndexByMat.get(m ? m.getName() : '_default') ?? 0;
      const bounds = atlas.slotBounds[slotIdx];
      const pos = p.getAttribute('POSITION');
      const norm = p.getAttribute('NORMAL');
      const jAttr = p.getAttribute('JOINTS_0');
      const wAttr = p.getAttribute('WEIGHTS_0');
      const idx = p.getIndices();
      const count = pos.getCount();

      for (let i = 0; i < count; i++) {
        const pv = pos.getElement(i, []);
        const vi = vOff + i;
        mergedPos[vi * 3] = pv[0];
        mergedPos[vi * 3 + 1] = pv[1];
        mergedPos[vi * 3 + 2] = pv[2];
        const nv = norm ? norm.getElement(i, []) : [0, 1, 0];
        mergedNorm[vi * 3] = nv[0];
        mergedNorm[vi * 3 + 1] = nv[1];
        mergedNorm[vi * 3 + 2] = nv[2];
        // Map normalized body position inside this material's atlas tile without UV wrap seams
        const uNorm = Math.max(0, Math.min(1, 0.5 + (pv[0] * 0.85 + pv[2] * 0.52) * 0.85));
        const vNorm = Math.max(0, Math.min(1, pv[1] / charHeight));
        mergedUv[vi * 2] = bounds.u0 + uNorm * (bounds.u1 - bounds.u0);
        mergedUv[vi * 2 + 1] = bounds.v0 + vNorm * (bounds.v1 - bounds.v0);
        const jv = jAttr ? jAttr.getElement(i, []) : [0, 0, 0, 0];
        const wv = wAttr ? wAttr.getElement(i, []) : [1, 0, 0, 0];
        let wSum = 0;
        for (let k = 0; k < 4; k++) {
          const wk = Number.isFinite(wv[k]) && wv[k] > 0 ? wv[k] : 0;
          wv[k] = wk;
          wSum += wk;
        }
        if (wSum <= 0) {
          wv[0] = 1;
          wSum = 1;
        }
        for (let k = 0; k < 4; k++) {
          mergedJoints[vi * 4 + k] = jv[k] ?? 0;
          mergedWeights[vi * 4 + k] = wv[k] / wSum;
        }
      }
      if (idx) {
        const ic = idx.getCount();
        for (let k = 0; k < ic; k++) mergedIdx[iOff + k] = vOff + idx.getScalar(k);
        iOff += ic;
      } else {
        for (let k = 0; k < count; k++) mergedIdx[iOff + k] = vOff + k;
        iOff += count;
      }
      vOff += count;
      unifiedMesh.removePrimitive(p);
      p.dispose();
    }

    const buf = doc.getRoot().listBuffers()[0];
    const singlePrim = doc
      .createPrimitive()
      .setMaterial(atlasMat)
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(mergedPos).setBuffer(buf))
      .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(mergedNorm).setBuffer(buf))
      .setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(mergedUv).setBuffer(buf))
      .setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(mergedJoints).setBuffer(buf))
      .setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(mergedWeights).setBuffer(buf))
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(mergedIdx).setBuffer(buf));
    unifiedMesh.addPrimitive(singlePrim);
    for (const mat of [...doc.getRoot().listMaterials()]) {
      if (mat !== atlasMat) mat.dispose();
    }

    await doc.transform(weld({ tolerance: 0.0005 }), dedup(), prune({ keepLeaves: true }));

    let tris = 0;
    for (const m of doc.getRoot().listMeshes())
      for (const p of m.listPrimitives()) tris += getGLPrimitiveCount(p);

    const budgetCap = cfg.maxTrisTarget ?? 5850;
    const reserveForAttachments =
      (cfg.hasBackpack ? 80 : 0) +
      (cfg.hasTablet ? 180 : 0) +
      (cfg.hasArVisor ? 30 : 0) +
      (cfg.hasSurvivalBackpack ? 80 : 0) +
      (cfg.hasRadioPack ? 490 : 0) +
      (cfg.hasFirstAidKit ? 280 : 0) +
      (cfg.hasTorchHip ? 320 : 0) +
      (cfg.hasWeldingGoggles ? 40 : 0);
    const atlasRows = Math.max(1, Math.ceil(slotList.length / 4));
    const bodyTarget = budgetCap - reserveForAttachments;
    if (tris > bodyTarget) {
      // Unify split facet normals within the same atlas tile so weld() connects manifold edges before simplify()
      for (const p of unifiedMesh.listPrimitives()) {
        const pos = p.getAttribute('POSITION');
        const norm = p.getAttribute('NORMAL');
        const uv = p.getAttribute('TEXCOORD_0');
        if (!pos || !norm) continue;
        const accum = new Map();
        const keys = new Array(pos.getCount());
        for (let i = 0; i < pos.getCount(); i++) {
          const pv = pos.getElement(i, []);
          const uvv = uv ? uv.getElement(i, []) : [0, 0];
          const k = `${Math.round(pv[0] * 1000)},${Math.round(pv[1] * 1000)},${Math.round(pv[2] * 1000)},${Math.floor(uvv[0] * 4)},${Math.floor(uvv[1] * atlasRows)}`;
          keys[i] = k;
          const nv = norm.getElement(i, []);
          const acc = accum.get(k) ?? [0, 0, 0];
          acc[0] += nv[0];
          acc[1] += nv[1];
          acc[2] += nv[2];
          accum.set(k, acc);
        }
        for (let i = 0; i < pos.getCount(); i++) {
          const acc = accum.get(keys[i]);
          const len = Math.hypot(acc[0], acc[1], acc[2]) || 1;
          norm.setElement(i, [acc[0] / len, acc[1] / len, acc[2] / len]);
        }
      }
      await doc.transform(
        weld({ tolerance: 0.002 }),
        simplify({
          simplifier: MeshoptSimplifier,
          ratio: Math.max(0.65, (bodyTarget * 0.94) / tris),
          error: 0.04,
          lockBorder: false,
        }),
      );
    }

    await doc.transform(
      unweld(),
      tangents({ generateTangents }),
      weld({ tolerance: 0.0001 }),
      dedup(),
      prune({ keepLeaves: true }),
    );
    for (const m of doc.getRoot().listMeshes()) {
      for (const p of m.listPrimitives()) {
        const tan = p.getAttribute('TANGENT');
        if (!tan) continue;
        for (let i = 0; i < tan.getCount(); i++) {
          const v = tan.getElement(i, []);
          const len = Math.hypot(v[0], v[1], v[2]);
          if (len < 1e-4) tan.setElement(i, [1, 0, 0, v[3] || 1]);
          else if (Math.abs(len - 1) > 1e-3)
            tan.setElement(i, [v[0] / len, v[1] / len, v[2] / len, v[3] || 1]);
        }
      }
    }

    const sockets = attachSockets(doc, dstInfo.byName);
    for (const clip of CLIPS_SPEC) {
      retargetClip(doc, dstInfo, clip.source === 'ual1' ? ual1 : ual2, clip.name, cfg.isWomen);
    }

    if (cfg.hasBackpack && sockets.has('socket_backpack')) {
      // Sleek armored field programming pack (~84 tris total, keeps Hero strictly <= 6,000 budget!)
      const packGroup = doc.createNode('hero_field_backpack').setTranslation([0, -0.09, -0.02]);
      packGroup.addChild(
        createSimpleBoxMeshNode(doc, 'hero_pack_chassis', [0.27, 0.36, 0.14], [0, 0, 0], {
          name: 'hero_pack_shell',
          colorHex: '#3B4148',
          roughness: 0.72,
          metalness: 0.18,
          pattern: 'painted-metal',
          accentHex: '#25292E',
          seed: 91,
        }),
      );
      packGroup.addChild(
        createSimpleBoxMeshNode(doc, 'hero_pack_top_module', [0.23, 0.11, 0.16], [0, 0.16, -0.01], {
          name: 'hero_pack_cloth',
          colorHex: '#4C827D',
          roughness: 0.78,
          metalness: 0.04,
          pattern: 'fabric',
          accentHex: '#375E5A',
          seed: 92,
        }),
      );
      packGroup.addChild(
        createSimpleBoxMeshNode(doc, 'hero_pack_amber_trim', [0.28, 0.05, 0.15], [0, -0.08, -0.01], {
          name: 'hero_pack_amber',
          colorHex: '#E09F2D',
          roughness: 0.58,
          metalness: 0.12,
        }),
      );
      packGroup.addChild(
        createSimpleBoxMeshNode(doc, 'hero_pack_cyan_bar', [0.16, 0.035, 0.03], [0, 0.16, -0.095], {
          name: 'hero_pack_cyan_trim',
          colorHex: '#4FD1E5',
          roughness: 0.25,
          metalness: 0.15,
          emissiveHex: '#4FD1E5',
        }),
      );
      sockets.get('socket_backpack').addChild(packGroup);
    }

    if (cfg.hasTablet && dstInfo.byName.has('LowerArm.L')) {
      const forearm = dstInfo.byName.get('LowerArm.L');
      const tabletNode = await importStaticAttachment(
        doc,
        'quaternius/survival_pack/Phone.glb',
        'hero_wrist_tablet',
        34.0,
        [0.02, 0.14, 0.045],
        [Math.PI / 2, 0, Math.PI / 2],
        {
          White: {
            name: 'hero_tablet_screen',
            colorHex: '#4FD1E5',
            roughness: 0.25,
            metalness: 0.1,
            emissiveHex: '#4FD1E5',
          },
          Grey: { name: 'hero_tablet_chassis', colorHex: '#3B4148', roughness: 0.65, metalness: 0.25 },
          Black: { name: 'hero_tablet_bezel', colorHex: '#24272B', roughness: 0.75, metalness: 0.15 },
        },
      );
      forearm.addChild(tabletNode);
    }

    if (cfg.hasArVisor && dstInfo.byName.has('Head')) {
      const headBone = dstInfo.byName.get('Head');
      // Subtle sleek AR visor & comm headband matching REBOOT #4FD1E5 Hero identity
      const visor = createSimpleBoxMeshNode(
        doc,
        'hero_ar_visor',
        [0.09, 0.045, 0.05],
        [-0.055, 0.115, 0.105],
        {
          name: 'hero_visor_glass',
          colorHex: '#4FD1E5',
          roughness: 0.18,
          metalness: 0.2,
          emissiveHex: '#4FD1E5',
        },
      );
      const band = createSimpleBoxMeshNode(doc, 'hero_comm_band', [0.21, 0.025, 0.19], [0, 0.115, 0.015], {
        name: 'hero_comm_frame',
        colorHex: '#2C3137',
        roughness: 0.65,
        metalness: 0.35,
      });
      headBone.addChild(visor);
      headBone.addChild(band);
    }

    if (cfg.hasWeldingGoggles && dstInfo.byName.has('Head')) {
      const headBone = dstInfo.byName.get('Head');
      const strap = createSimpleBoxMeshNode(doc, 'goggles_strap', [0.22, 0.032, 0.2], [0, 0.145, 0.01], {
        name: 'goggles_strap_mat',
        colorHex: '#2C3137',
        roughness: 0.72,
        metalness: 0.12,
      });
      const lens = createSimpleBoxMeshNode(doc, 'goggles_lens', [0.15, 0.042, 0.045], [0, 0.148, 0.11], {
        name: 'goggles_lens_mat',
        colorHex: '#E09F2D',
        roughness: 0.25,
        metalness: 0.25,
        emissiveHex: '#805212',
      });
      headBone.addChild(strap);
      headBone.addChild(lens);
    }

    if (cfg.hasSurvivalBackpack && sockets.has('socket_backpack')) {
      // Modular expedition field rucksack with top flap, amber strap & rolled bedroll (60 tris)
      const packGroup = doc.createNode('explorer_field_pack').setTranslation([0, -0.08, -0.02]);
      packGroup.addChild(
        createSimpleBoxMeshNode(doc, 'exp_pack_main', [0.28, 0.34, 0.15], [0, 0, 0], {
          name: 'exp_pack_canvas',
          colorHex: '#5C6658',
          roughness: 0.84,
          metalness: 0.02,
          pattern: 'fabric',
          accentHex: '#3F473C',
          seed: 1121,
        }),
      );
      packGroup.addChild(
        createSimpleBoxMeshNode(doc, 'exp_pack_flap', [0.29, 0.09, 0.16], [0, 0.14, 0], {
          name: 'exp_pack_leather',
          colorHex: '#6A4C35',
          roughness: 0.78,
          metalness: 0.05,
          pattern: 'leather',
          accentHex: '#483222',
          seed: 1122,
        }),
      );
      packGroup.addChild(
        createSimpleBoxMeshNode(doc, 'exp_pack_roll', [0.3, 0.085, 0.085], [0, 0.22, -0.01], {
          name: 'exp_pack_roll_mat',
          colorHex: '#B5AEA0',
          roughness: 0.86,
          metalness: 0.02,
        }),
      );
      packGroup.addChild(
        createSimpleBoxMeshNode(doc, 'exp_pack_clasp', [0.06, 0.05, 0.03], [0, 0.09, -0.09], {
          name: 'exp_pack_brass',
          colorHex: '#E09F2D',
          roughness: 0.45,
          metalness: 0.35,
        }),
      );
      sockets.get('socket_backpack').addChild(packGroup);
    }

    if (cfg.hasRadioPack && sockets.has('socket_backpack')) {
      const radioNode = await importStaticAttachment(
        doc,
        'quaternius/survival_pack/Radio.glb',
        'field_comms_radio',
        20.0,
        [-0.04, 0.04, 0.04],
        [0, 0, 0],
        {
          Black: { name: 'radio_body', colorHex: '#3B4148', roughness: 0.7, metalness: 0.2 },
          Grey: { name: 'radio_trim', colorHex: '#69747E', roughness: 0.6, metalness: 0.25 },
          White: {
            name: 'radio_dial',
            colorHex: '#4FD1E5',
            roughness: 0.3,
            metalness: 0.1,
            emissiveHex: '#2C8FA0',
          },
        },
      );
      sockets.get('socket_backpack').addChild(radioNode);
    }

    if (cfg.hasFirstAidKit && sockets.has('socket_backpack')) {
      const medNode = await importStaticAttachment(
        doc,
        'quaternius/survival_pack/FirstAidKit_Hard.glb',
        'medic_trauma_kit',
        24.0,
        [0, -0.06, 0.03],
        [Math.PI / 2, 0, 0],
        {
          White: { name: 'med_box_shell', colorHex: '#DDD6C7', roughness: 0.72, metalness: 0.08 },
          Red: { name: 'med_cross_accent', colorHex: '#B85D3B', roughness: 0.65, metalness: 0.05 },
          Black: { name: 'med_latch', colorHex: '#2C3137', roughness: 0.7, metalness: 0.2 },
        },
      );
      sockets.get('socket_backpack').addChild(medNode);
    }

    if (cfg.hasTorchHip && sockets.has('socket_backpack')) {
      const torchNode = await importStaticAttachment(
        doc,
        'quaternius/survival_pack/Torch.glb',
        'utility_hip_lantern',
        22.0,
        [0.15, -0.22, 0.13],
        [Math.PI / 2, 0, 0],
        {
          Black: { name: 'torch_grip', colorHex: '#2C3137', roughness: 0.74, metalness: 0.18 },
          Grey: { name: 'torch_collar', colorHex: '#69747E', roughness: 0.55, metalness: 0.3 },
          Yellow: {
            name: 'torch_beam',
            colorHex: '#E09F2D',
            roughness: 0.25,
            metalness: 0.1,
            emissiveHex: '#E09F2D',
          },
        },
        0.5,
      );
      sockets.get('socket_backpack').addChild(torchNode);
    }

    // Sanitize tangents cleanly on attachments too
    await doc.transform(unweld(), tangents({ generateTangents }), weld({ tolerance: 0.0001 }));
    for (const m of doc.getRoot().listMeshes()) {
      for (const p of m.listPrimitives()) {
        const tan = p.getAttribute('TANGENT');
        if (!tan) continue;
        for (let i = 0; i < tan.getCount(); i++) {
          const v = tan.getElement(i, []);
          const len = Math.hypot(v[0], v[1], v[2]);
          if (len < 1e-4) tan.setElement(i, [1, 0, 0, v[3] || 1]);
          else if (Math.abs(len - 1) > 1e-3)
            tan.setElement(i, [v[0] / len, v[1] / len, v[2] / len, v[3] || 1]);
        }
      }
    }

    tris = 0;
    for (const m of doc.getRoot().listMeshes())
      for (const p of m.listPrimitives()) tris += getGLPrimitiveCount(p);
    const outPath = join(OUT_DIR, `${cfg.id}.glb`);
    const bytes = await io.writeBinary(doc);
    writeFileSync(outPath, bytes);
    const report = await validateBytes(bytes);
    console.log(
      `BUILT ${cfg.id}: ${tris} tris, ${(bytes.byteLength / 1024).toFixed(1)} KB, skins=${doc.getRoot().listSkins().length}, anims=${doc.getRoot().listAnimations().length}, errs=${report.issues.numErrors}, warns=${report.issues.numWarnings}`,
    );
    if (report.issues.numErrors > 0) console.error(report.issues.messages.slice(0, 6));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
