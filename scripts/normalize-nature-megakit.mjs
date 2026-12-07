#!/usr/bin/env node
/**
 * Normalizes and restyles selected CC0 assets from the Stylized Nature MegaKit
 * into REBOOT's locked visual identity (src/style/tokens.json):
 * - Color-grades foliage, bark, and rock textures to REBOOT's muted post-collapse palette
 * - Resizes oversized 2K source textures down to crisp 512x512 game textures
 * - Grounds every asset pivot cleanly to y = 0 (centered XZ)
 * - Fixes opaque bark/rock alphaMode & doubleSided flags for crisp shadows & outlines
 * - Packs into modular Meshopt-compressed GLB kits & records full CC0 catalog provenance
 *
 * Usage:
 *   node scripts/normalize-nature-megakit.mjs --source-dir "<path-to-extracted-glTF-folder>"
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, dequantize, meshopt, prune, tangents, unweld, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { generateTangents } from 'mikktspace';
import { validateBytes } from 'gltf-validator';
import { createHash } from 'node:crypto';
import { readCatalog, writeAtomically, writeCatalog } from './asset-catalog.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const tokens = JSON.parse(readFileSync(join(root, 'src/style/tokens.json'), 'utf8'));

function getArg(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : null;
}

const sourceDir = getArg('--source-dir') ? resolve(getArg('--source-dir')) : null;

async function kitIO() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  return new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
}

async function prepareKit(doc, reduceTriangles) {
  await doc.transform(dequantize(), dedup(), weld());
  if (reduceTriangles) {
    const budget = tokens.geometry.triangleBudgets.environment[1];
    for (const mesh of doc.getRoot().listMeshes()) {
      const primitives = mesh.listPrimitives();
      const totalIndices = primitives.reduce((sum, primitive) => sum + primitive.getIndices().getCount(), 0);
      if (totalIndices <= budget * 3) continue;
      for (const primitive of primitives) {
        const indices = primitive.getIndices();
        const source = indices.getArray();
        const positions = primitive.getAttribute('POSITION').getArray();
        const target = Math.max(3, Math.floor((source.length * budget) / totalIndices) * 3);
        // Limit geometric error and keep seams and disconnected foliage cards.
        const [simplified] = MeshoptSimplifier.simplify(source, positions, 3, target, 0.02);
        if (simplified.length >= 3) {
          primitive.setIndices(
            doc.createAccessor().setBuffer(indices.getBuffer()).setType('SCALAR').setArray(simplified),
          );
        }
      }
    }
  }
  if (
    doc
      .getRoot()
      .listMaterials()
      .some((material) => material.getNormalTexture())
  ) {
    await doc.transform(unweld(), tangents({ generateTangents, overwrite: true }), weld());
  }
  await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true);
}

async function writeKit(io, doc, id) {
  const bytes = await io.writeBinary(doc);
  const report = await validateBytes(bytes);
  if (report.issues.numErrors) {
    const errors = report.issues.messages.filter((issue) => issue.severity === 0);
    throw new Error(`Invalid nature kit: ${errors.map((issue) => issue.message).join(', ')}`);
  }
  const version = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  const revisionId = `cc0_${version}`;
  const modelPath = `public/models/review/${id}/${revisionId}.glb`;
  writeAtomically(join(root, modelPath), bytes);
  return { revisionId, modelPath, size: bytes.length };
}

function registerKit(entry, artifact, notes, artifactPaths = []) {
  const { revisionId, modelPath } = artifact;
  if (
    entry.kiln.activeRevisionId === revisionId &&
    entry.revisions.some((revision) => revision.revisionId === revisionId)
  )
    return false;
  for (const revision of entry.revisions) {
    if (revision.status === 'active') revision.status = 'superseded';
  }
  if (!entry.revisions.some((revision) => revision.revisionId === revisionId)) {
    entry.revisions.push({
      revisionId,
      kilnAssetId: null,
      sourcePath: null,
      modelPath,
      artifactPaths,
      renderPaths: [],
      createdAt: new Date().toISOString(),
      status: 'active',
      notes,
    });
  }
  entry.kiln.activeRevisionId = revisionId;
  entry.approvals.model = {
    approved: false,
    revisionId: null,
    renderPaths: [],
    approvedAt: null,
    notes: null,
  };
  entry.status = 'Awaiting Model Approval';
  entry.updatedAt = new Date().toISOString();
  return true;
}

async function refreshTreeKit() {
  const catalog = readCatalog();
  const entry = catalog.assets.find((asset) => asset.id === 'p1-nature-trees-kit');
  const source = entry.revisions.find((revision) => revision.revisionId === 'cc0_reboot_v1');
  if (!source?.modelPath) throw new Error('The tracked original tree kit revision is missing.');
  const io = await kitIO();
  const doc = await io.read(join(root, source.modelPath));
  await prepareKit(doc, true);
  const artifact = await writeKit(io, doc, entry.id);
  const notes =
    'Generated MikkTSpace tangents and simplified high-poly variants within a bounded geometric error.';
  if (!registerKit(entry, artifact, notes, [source.modelPath])) return;
  entry.export = {
    ...entry.export,
    optimizedGlbPath: artifact.modelPath,
    publicUrl: artifact.modelPath.slice('public'.length),
    bytesOptimized: artifact.size,
    triangles: countTriangles(doc),
  };
  writeCatalog(catalog);
  console.log(`Registered ${entry.id} @ ${artifact.revisionId} (${entry.export.triangles} triangles).`);
}

function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Derived directly from REBOOT locked palette tokens (src/style/tokens.json)
const PAL = {
  grass: hexToRgb(tokens.palette['ground-grass'].hex),
  dirt: hexToRgb(tokens.palette['ground-dirt'].hex),
  ruin: hexToRgb(tokens.palette['ruin-concrete'].hex),
  concreteMid: hexToRgb(tokens.palette['concrete-mid'].hex),
  concreteLight: hexToRgb(tokens.palette['concrete-light'].hex),
  ochre: hexToRgb(tokens.palette['wood-crate'].hex),
  ink: hexToRgb(tokens.palette['ink-charcoal'].hex),
};

function mixRgb(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

/**
 * Re-grade an alpha-masked leaf texture into a REBOOT muted stylized palette while
 * preserving painterly shading, brush alpha edges, and subtle per-pixel tonal relief.
 */
async function restyleLeafTexture(inputPath, darkRgb, midRgb, lightRgb, size = 512) {
  const { data, info } = await sharp(inputPath)
    .resize(size, size, { fit: 'fill' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const out = Buffer.alloc(data.length);
  for (let y = 0; y < info.height; y++) {
    const vGrad = 1 - y / info.height; // gentle top-lit canopy gradient
    for (let x = 0; x < info.width; x++) {
      const i = (y * info.width + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      // Extract perceptual luminance from source leaf paint
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      // Bright sunlit painterly variation so double-sided self-shadowed canopies stay warm & luminous!
      const wave = Math.sin(x * 0.09 + y * 0.06) * 0.07;
      const t = Math.max(0, Math.min(1, lum * 0.45 + vGrad * 0.35 + 0.34 + wave));
      const rgb = t < 0.5 ? mixRgb(darkRgb, midRgb, t * 2) : mixRgb(midRgb, lightRgb, (t - 0.5) * 2);
      out[i] = rgb[0];
      out[i + 1] = rgb[1];
      out[i + 2] = rgb[2];
      // Crisp alpha edge preservation (avoid white halos on mipmaps!)
      out[i + 3] = a;
    }
  }
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/**
 * Re-grade an opaque bark or rock diffuse texture by mapping luminance cleanly
 * onto a REBOOT dark -> mid -> light ramp while retaining all hand-painted cracks & bevels.
 */
async function restyleOpaqueRampTexture(inputPath, darkRgb, midRgb, lightRgb, size = 512) {
  const { data, info } = await sharp(inputPath)
    .resize(size, size, { fit: 'fill' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Measure min/max luminance for auto-normalized contrast preservation
  let minL = 1;
  let maxL = 0;
  for (let i = 0; i < data.length; i += 4) {
    const l = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
    if (l < minL) minL = l;
    if (l > maxL) maxL = l;
  }
  const span = Math.max(0.15, maxL - minL);

  const out = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const l = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
    const t = Math.max(0, Math.min(1, (l - minL) / span));
    const rgb = t < 0.5 ? mixRgb(darkRgb, midRgb, t * 2) : mixRgb(midRgb, lightRgb, (t - 0.5) * 2);
    out[i] = rgb[0];
    out[i + 1] = rgb[1];
    out[i + 2] = rgb[2];
    out[i + 3] = 255;
  }
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

async function resizeNormalTexture(inputPath, size = 512) {
  return sharp(inputPath).resize(size, size, { fit: 'fill' }).png({ compressionLevel: 9 }).toBuffer();
}

/**
 * Center a node's geometry XZ around 0 and rest its lowest vertex cleanly on y = 0,
 * baking a uniform scale (or exact targetHeight normalization) directly into vertex positions.
 */
function normalizeDocGeometry(doc, scale = 1.0, targetHeight = null) {
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;

  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      if (!pos) continue;
      for (let i = 0; i < pos.getCount(); i++) {
        const [rx, ry, rz] = pos.getElement(i, [0, 0, 0]);
        if (rx < minX) minX = rx;
        if (ry < minY) minY = ry;
        if (rz < minZ) minZ = rz;
        if (rx > maxX) maxX = rx;
        if (ry > maxY) maxY = ry;
        if (rz > maxZ) maxZ = rz;
      }
    }
  }
  if (!Number.isFinite(minY)) return { width: 0, height: 0, depth: 0 };

  const rawH = Math.max(0.01, maxY - minY);
  const finalScale = targetHeight ? targetHeight / rawH : scale;

  const cx = (minX + maxX) * 0.5 * finalScale;
  const cz = (minZ + maxZ) * 0.5 * finalScale;
  const baseY = minY * finalScale;
  const v = [0, 0, 0];
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      if (!pos) continue;
      for (let i = 0; i < pos.getCount(); i++) {
        pos.getElement(i, v);
        pos.setElement(i, [v[0] * finalScale - cx, v[1] * finalScale - baseY, v[2] * finalScale - cz]);
      }
    }
  }
  // Reset any root transforms so node identity matches baked geometry
  for (const node of doc.getRoot().listNodes()) {
    node.setTranslation([0, 0, 0]);
    node.setRotation([0, 0, 0, 1]);
    node.setScale([1, 1, 1]);
  }
  return {
    width: +((maxX - minX) * finalScale).toFixed(2),
    height: +((maxY - minY) * finalScale).toFixed(2),
    depth: +((maxZ - minZ) * finalScale).toFixed(2),
  };
}

function countTriangles(doc) {
  let tris = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices();
      const pos = prim.getAttribute('POSITION');
      tris += idx ? idx.getCount() / 3 : pos ? pos.getCount() / 3 : 0;
    }
  }
  return Math.round(tris);
}

/**
 * Build a combined multi-asset kit GLB with each asset placed cleanly under a named root node
 * spaced neatly for single-kit Previewer inspection (while RebootWorldMap extracts each part
 * by name and recenters it individually for InstancedMesh rendering!).
 */
async function buildKit({ id, name, items, texturesMap, briefPath, adaptations }) {
  const io = await kitIO();

  const { Document } = await import('@gltf-transform/core');
  const kitDoc = new Document();
  const kitBuffer = kitDoc.createBuffer(id);
  const kitScene = kitDoc.createScene(id);

  // Create shared REBOOT restyled textures inside kitDoc
  const createdTextures = new Map();
  for (const [key, buf] of Object.entries(texturesMap)) {
    const tex = kitDoc.createTexture(key).setImage(buf).setMimeType('image/png');
    createdTextures.set(key, tex);
  }

  // Create shared REBOOT materials inside kitDoc
  const matCache = new Map();
  function getMaterial(matKind) {
    if (matCache.has(matKind)) return matCache.get(matKind);
    const m = kitDoc.createMaterial(matKind).setMetallicFactor(0.0);
    if (matKind === 'reboot_bark_normal') {
      m.setBaseColorTexture(createdTextures.get('barkNormal'))
        .setNormalTexture(createdTextures.get('barkNormalNrm'))
        .setRoughnessFactor(0.92)
        .setAlphaMode('OPAQUE')
        .setDoubleSided(false);
    } else if (matKind === 'reboot_bark_twisted') {
      m.setBaseColorTexture(createdTextures.get('barkTwisted'))
        .setNormalTexture(createdTextures.get('barkTwistedNrm'))
        .setRoughnessFactor(0.93)
        .setAlphaMode('OPAQUE')
        .setDoubleSided(false);
    } else if (matKind === 'reboot_bark_dead') {
      m.setBaseColorTexture(createdTextures.get('barkDead'))
        .setNormalTexture(createdTextures.get('barkDeadNrm'))
        .setRoughnessFactor(0.95)
        .setAlphaMode('OPAQUE')
        .setDoubleSided(false);
    } else if (matKind === 'reboot_leaves_olive') {
      m.setBaseColorTexture(createdTextures.get('leavesOlive'))
        .setEmissiveFactor([0.052, 0.064, 0.032])
        .setRoughnessFactor(0.92)
        .setAlphaMode('MASK')
        .setAlphaCutoff(0.42)
        .setDoubleSided(true);
    } else if (matKind === 'reboot_leaves_pine') {
      m.setBaseColorTexture(createdTextures.get('leavesPine'))
        .setEmissiveFactor([0.036, 0.048, 0.026])
        .setRoughnessFactor(0.92)
        .setAlphaMode('MASK')
        .setAlphaCutoff(0.42)
        .setDoubleSided(true);
    } else if (matKind === 'reboot_leaves_ochre') {
      m.setBaseColorTexture(createdTextures.get('leavesOchre'))
        .setEmissiveFactor([0.088, 0.064, 0.028])
        .setRoughnessFactor(0.92)
        .setAlphaMode('MASK')
        .setAlphaCutoff(0.42)
        .setDoubleSided(true);
    } else if (matKind === 'reboot_leaves_bush') {
      m.setBaseColorTexture(createdTextures.get('leavesBush'))
        .setEmissiveFactor([0.048, 0.058, 0.03])
        .setRoughnessFactor(0.92)
        .setAlphaMode('MASK')
        .setAlphaCutoff(0.42)
        .setDoubleSided(true);
    } else if (matKind === 'reboot_leaves_fern') {
      m.setBaseColorTexture(createdTextures.get('leavesFern'))
        .setEmissiveFactor([0.05, 0.06, 0.032])
        .setRoughnessFactor(0.92)
        .setAlphaMode('MASK')
        .setAlphaCutoff(0.42)
        .setDoubleSided(true);
    } else if (matKind === 'reboot_grass_wild') {
      m.setBaseColorTexture(createdTextures.get('grassWild'))
        .setEmissiveFactor([0.055, 0.062, 0.034])
        .setRoughnessFactor(0.93)
        .setAlphaMode('MASK')
        .setAlphaCutoff(0.38)
        .setDoubleSided(true);
    } else if (matKind === 'reboot_rock_limestone') {
      m.setBaseColorTexture(createdTextures.get('rockLimestone'))
        .setRoughnessFactor(0.92)
        .setAlphaMode('OPAQUE')
        .setDoubleSided(false);
    }
    matCache.set(matKind, m);
    return m;
  }

  const namedNodes = [];
  const cols = Math.ceil(Math.sqrt(items.length));
  const spacing = items[0]?.spacing ?? 4.6;

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const srcPath = join(sourceDir, item.file);
    const srcDoc = await io.read(srcPath);
    normalizeDocGeometry(srcDoc, item.scale ?? 1.0, item.targetHeight ?? null);

    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const px = (col - (cols - 1) * 0.5) * spacing;
    const pz = (row - (Math.ceil(items.length / cols) - 1) * 0.5) * spacing;

    const partNode = kitDoc.createNode(item.nodeName).setTranslation([px, 0, pz]);
    kitScene.addChild(partNode);
    namedNodes.push(item.nodeName);

    const mesh = kitDoc.createMesh(`Mesh_${item.nodeName}`);
    for (const srcMesh of srcDoc.getRoot().listMeshes()) {
      for (const srcPrim of srcMesh.listPrimitives()) {
        const srcMatName = srcPrim.getMaterial()?.getName() ?? '';
        const targetMatKind = item.mapMaterial(srcMatName);
        const prim = kitDoc.createPrimitive().setMaterial(getMaterial(targetMatKind));

        // Copy indices & attributes into kitDoc buffer
        const srcIdx = srcPrim.getIndices();
        if (srcIdx) {
          const acc = kitDoc
            .createAccessor()
            .setBuffer(kitBuffer)
            .setType(srcIdx.getType())
            .setArray(srcIdx.getArray().slice());
          prim.setIndices(acc);
        }
        for (const sem of ['POSITION', 'NORMAL', 'TEXCOORD_0']) {
          const srcAttr = srcPrim.getAttribute(sem);
          if (!srcAttr) continue;
          const acc = kitDoc
            .createAccessor()
            .setBuffer(kitBuffer)
            .setType(srcAttr.getType())
            .setArray(srcAttr.getArray().slice());
          prim.setAttribute(sem, acc);
        }
        mesh.addPrimitive(prim);
      }
    }
    partNode.setMesh(mesh);
  }

  await prepareKit(kitDoc, id === 'p1-nature-trees-kit');
  const artifact = await writeKit(io, kitDoc, id);
  const { size: bytesOut, modelPath } = artifact;
  const tris = countTriangles(kitDoc);
  const materials = kitDoc
    .getRoot()
    .listMaterials()
    .map((m) => m.getName());

  // Write concise REBOOT asset brief
  mkdirSync(dirname(briefPath), { recursive: true });
  writeFileSync(
    briefPath,
    `# ${name} (\`${id}\`)\n\n` +
      `- **Phase:** Phase 1 (Environment Completion / Pre-Buildings)\n` +
      `- **Source Pack:** Stylized Nature MegaKit [Standard] by Quaternius\n` +
      `- **License:** CC0 1.0 Universal (Public Domain Dedication)\n` +
      `- **Named Assets (${namedNodes.length}):** ${namedNodes.map((n) => `\`${n}\``).join(', ')}\n` +
      `- **Triangles (entire kit):** ${tris}\n` +
      `- **REBOOT Style Adaptations:** ${adaptations}\n`,
  );

  // Register / update in centralized asset catalog (preserving Gate 2 human approval requirement!)
  const catalog = readCatalog();
  const now = new Date().toISOString();

  let entry = catalog.assets.find((a) => a.id === id);
  if (!entry) {
    entry = {
      id,
      name,
      category: 'environment',
      phase: 'phase-1',
      disposable: false,
      status: 'Awaiting Model Approval',
      brief: relative(root, briefPath).replaceAll('\\', '/'),
      references: { active: null, history: [] },
      approvals: {
        reference: {
          approved: false,
          refPath: null,
          refSha256: null,
          approvedAt: null,
          notes: 'Third-party CC0 pack adapted to REBOOT locked Visual Style tokens',
        },
        model: {
          approved: false,
          revisionId: null,
          sourceSha256: null,
          renderPaths: [],
          approvedAt: null,
          notes: null,
        },
      },
      kiln: {
        projectId: 'reboot',
        collection: 'import',
        assetId: null,
        activeRevisionId: null,
        sourcePath: null,
      },
      revisions: [],
      export: {},
      thirdParty: {},
      createdAt: now,
      updatedAt: now,
    };
    catalog.assets.push(entry);
  }

  entry.name = name;
  if (!registerKit(entry, artifact, adaptations)) return;
  entry.brief = relative(root, briefPath).replaceAll('\\', '/');
  entry.export = {
    rawGlbPath: null,
    optimizedGlbPath: modelPath,
    publicUrl: modelPath.slice('public'.length),
    bytesRaw: bytesOut,
    bytesOptimized: bytesOut,
    triangles: tris,
    dimensions: {
      width: +(cols * spacing).toFixed(1),
      height: 6.5,
      depth: +(Math.ceil(items.length / cols) * spacing).toFixed(1),
    },
    materials,
    namedNodes,
    animations: [],
    collider: 'hull',
  };
  entry.thirdParty = {
    isThirdParty: true,
    sourcePack: 'Stylized Nature MegaKit [Standard]',
    originalFile: items.map((i) => i.file).join(', '),
    author: 'Quaternius',
    license: 'CC0 1.0 Universal (Public Domain)',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    adaptations,
  };
  entry.updatedAt = now;
  writeCatalog(catalog);

  console.log(
    `Built ${id}.glb: ${(bytesOut / 1024).toFixed(1)} KB, ${tris} tris, ${namedNodes.length} named parts`,
  );
}

async function main() {
  if (!sourceDir || !existsSync(sourceDir)) {
    throw new Error('Pass --source-dir with the extracted glTF folder, or use --refresh-tree-kit.');
  }
  console.log('Re-grading Stylized Nature MegaKit textures to REBOOT locked palette...');

  // Richer REBOOT Post-Collapse Botanical & Limestone Ramps (derived from tokens.json)
  // Distinct deeper forest value contrast so canopies & pines read cleanly against #95A068 ground grass!
  const oliveDark = mixRgb(PAL.grass, PAL.ink, 0.48);
  const oliveMid = mixRgb(PAL.grass, PAL.ink, 0.16);
  const oliveLight = mixRgb(PAL.grass, PAL.concreteLight, 0.24);

  const pineDark = mixRgb(PAL.grass, PAL.ink, 0.62);
  const pineMid = mixRgb(PAL.grass, PAL.ink, 0.36);
  const pineLight = mixRgb(PAL.grass, PAL.ink, 0.1);

  const ochreDark = mixRgb(PAL.ochre, PAL.ink, 0.34);
  const ochreMid = mixRgb(PAL.ochre, PAL.dirt, 0.16);
  const ochreLight = mixRgb(PAL.ochre, PAL.concreteLight, 0.42);

  const bushDark = mixRgb(PAL.grass, PAL.ink, 0.44);
  const bushMid = mixRgb(PAL.grass, PAL.ink, 0.14);
  const bushLight = mixRgb(PAL.grass, PAL.concreteLight, 0.22);

  const grassDark = mixRgb(PAL.grass, PAL.ink, 0.3);
  const grassMid = mixRgb(PAL.grass, PAL.dirt, 0.22);
  const grassLight = mixRgb(PAL.dirt, PAL.concreteLight, 0.25);

  const barkDark = mixRgb(PAL.ruin, PAL.ink, 0.54);
  const barkMid = mixRgb(PAL.ruin, PAL.dirt, 0.22);
  const barkLight = mixRgb(PAL.concreteMid, PAL.dirt, 0.28);

  const deadDark = mixRgb(PAL.ruin, PAL.ink, 0.42);
  const deadMid = mixRgb(PAL.ruin, PAL.concreteMid, 0.38);
  const deadLight = mixRgb(PAL.concreteLight, PAL.dirt, 0.26);

  // Warm sandy-limestone matching our Kiln stratified rock outcrops & tri-planar cliff faces!
  const rockDark = mixRgb(PAL.ruin, PAL.ink, 0.46);
  const rockMid = mixRgb(PAL.ruin, PAL.dirt, 0.34);
  const rockLight = mixRgb(PAL.concreteLight, PAL.dirt, 0.26);

  const [
    barkNormal,
    barkNormalNrm,
    barkTwisted,
    barkTwistedNrm,
    barkDead,
    barkDeadNrm,
    leavesOlive,
    leavesPine,
    leavesOchre,
    leavesBush,
    leavesFern,
    grassWild,
    rockLimestone,
  ] = await Promise.all([
    restyleOpaqueRampTexture(join(sourceDir, 'Bark_NormalTree.png'), barkDark, barkMid, barkLight, 256),
    resizeNormalTexture(join(sourceDir, 'Bark_NormalTree_Normal.png'), 256),
    restyleOpaqueRampTexture(join(sourceDir, 'Bark_TwistedTree.png'), barkDark, barkMid, barkLight, 256),
    resizeNormalTexture(join(sourceDir, 'Bark_TwistedTree_Normal.png'), 256),
    restyleOpaqueRampTexture(join(sourceDir, 'Bark_DeadTree.png'), deadDark, deadMid, deadLight, 256),
    resizeNormalTexture(join(sourceDir, 'Bark_DeadTree_Normal.png'), 256),
    restyleLeafTexture(join(sourceDir, 'Leaves_NormalTree_C.png'), oliveDark, oliveMid, oliveLight, 256),
    restyleLeafTexture(join(sourceDir, 'Leaf_Pine_C.png'), pineDark, pineMid, pineLight, 256),
    restyleLeafTexture(join(sourceDir, 'Leaves_TwistedTree_C.png'), ochreDark, ochreMid, ochreLight, 256),
    restyleLeafTexture(join(sourceDir, 'Leaves_TwistedTree_C.png'), bushDark, bushMid, bushLight, 256),
    restyleLeafTexture(join(sourceDir, 'Leaves.png'), bushDark, bushMid, bushLight, 256),
    restyleLeafTexture(join(sourceDir, 'Grass.png'), grassDark, grassMid, grassLight, 256),
    restyleOpaqueRampTexture(join(sourceDir, 'Rocks_Desert_Diffuse.png'), rockDark, rockMid, rockLight, 512),
  ]);

  // 1. Build REBOOT Normalized Trees & Shrubs MegaKit (22 distinct stylized post-collapse botanical models!)
  await buildKit({
    id: 'p1-nature-trees-kit',
    name: 'Stylized Trees, Pines & Scrub Kit (REBOOT Adapted)',
    briefPath: join(root, 'assets/briefs/p1-nature-trees-kit.md'),
    adaptations:
      'Expanded to 22 botanical species variants (CommonTree 1-5, Pine 1-5, TwistedTree 1-4, DeadTree 1-3, Bush, Fern, Large Woodland Plants, Wild Tall Grass). Color-graded foliage to REBOOT locked muted olive, deep highland conifer, and dry ochre for strong ground contrast; weathered bark; downsampled 2K textures to 256px; fixed solid opaque bark materials; normalized heights & grounded pivots; Meshopt compressed.',
    texturesMap: {
      barkNormal,
      barkNormalNrm,
      barkTwisted,
      barkTwistedNrm,
      barkDead,
      barkDeadNrm,
      leavesOlive,
      leavesPine,
      leavesOchre,
      leavesBush,
      leavesFern,
      grassWild,
    },
    items: [
      {
        file: 'CommonTree_1.gltf',
        nodeName: 'CommonTree_1',
        targetHeight: 6.6,
        spacing: 5.8,
        mapMaterial: (n) => (n.includes('Bark') ? 'reboot_bark_normal' : 'reboot_leaves_olive'),
      },
      {
        file: 'CommonTree_2.gltf',
        nodeName: 'CommonTree_2',
        targetHeight: 7.2,
        spacing: 5.8,
        mapMaterial: (n) => (n.includes('Bark') ? 'reboot_bark_normal' : 'reboot_leaves_olive'),
      },
      {
        file: 'CommonTree_3.gltf',
        nodeName: 'CommonTree_3',
        targetHeight: 6.2,
        spacing: 5.8,
        mapMaterial: (n) => (n.includes('Bark') ? 'reboot_bark_normal' : 'reboot_leaves_olive'),
      },
      {
        file: 'CommonTree_4.gltf',
        nodeName: 'CommonTree_4',
        targetHeight: 6.4,
        spacing: 5.8,
        mapMaterial: (n) => (n.includes('Bark') ? 'reboot_bark_normal' : 'reboot_leaves_ochre'),
      },
      {
        file: 'CommonTree_5.gltf',
        nodeName: 'CommonTree_5',
        targetHeight: 7.5,
        spacing: 5.8,
        mapMaterial: (n) => (n.includes('Bark') ? 'reboot_bark_normal' : 'reboot_leaves_olive'),
      },
      {
        file: 'Pine_1.gltf',
        nodeName: 'Pine_1',
        targetHeight: 7.8,
        spacing: 5.8,
        mapMaterial: (n) => (n.includes('Bark') ? 'reboot_bark_normal' : 'reboot_leaves_pine'),
      },
      {
        file: 'Pine_2.gltf',
        nodeName: 'Pine_2',
        targetHeight: 8.4,
        spacing: 5.8,
        mapMaterial: (n) => (n.includes('Bark') ? 'reboot_bark_normal' : 'reboot_leaves_pine'),
      },
      {
        file: 'Pine_3.gltf',
        nodeName: 'Pine_3',
        targetHeight: 7.0,
        spacing: 5.8,
        mapMaterial: (n) => (n.includes('Bark') ? 'reboot_bark_normal' : 'reboot_leaves_pine'),
      },
      {
        file: 'Pine_4.gltf',
        nodeName: 'Pine_4',
        targetHeight: 8.8,
        spacing: 5.8,
        mapMaterial: (n) => (n.includes('Bark') ? 'reboot_bark_normal' : 'reboot_leaves_pine'),
      },
      {
        file: 'Pine_5.gltf',
        nodeName: 'Pine_5',
        targetHeight: 7.4,
        spacing: 5.8,
        mapMaterial: (n) => (n.includes('Bark') ? 'reboot_bark_normal' : 'reboot_leaves_pine'),
      },
      {
        file: 'TwistedTree_1.gltf',
        nodeName: 'TwistedTree_1',
        targetHeight: 5.8,
        spacing: 5.8,
        mapMaterial: (n) => (n.includes('Bark') ? 'reboot_bark_twisted' : 'reboot_leaves_bush'),
      },
      {
        file: 'TwistedTree_2.gltf',
        nodeName: 'TwistedTree_2',
        targetHeight: 6.0,
        spacing: 5.8,
        mapMaterial: (n) => (n.includes('Bark') ? 'reboot_bark_twisted' : 'reboot_leaves_ochre'),
      },
      {
        file: 'TwistedTree_3.gltf',
        nodeName: 'TwistedTree_3',
        targetHeight: 6.4,
        spacing: 5.8,
        mapMaterial: (n) => (n.includes('Bark') ? 'reboot_bark_twisted' : 'reboot_leaves_olive'),
      },
      {
        file: 'TwistedTree_4.gltf',
        nodeName: 'TwistedTree_4',
        targetHeight: 5.6,
        spacing: 5.8,
        mapMaterial: (n) => (n.includes('Bark') ? 'reboot_bark_twisted' : 'reboot_leaves_ochre'),
      },
      {
        file: 'DeadTree_1.gltf',
        nodeName: 'DeadTree_1',
        targetHeight: 5.6,
        spacing: 5.8,
        mapMaterial: () => 'reboot_bark_dead',
      },
      {
        file: 'DeadTree_2.gltf',
        nodeName: 'DeadTree_2',
        targetHeight: 5.0,
        spacing: 5.8,
        mapMaterial: () => 'reboot_bark_dead',
      },
      {
        file: 'DeadTree_3.gltf',
        nodeName: 'DeadTree_3',
        targetHeight: 5.8,
        spacing: 5.8,
        mapMaterial: () => 'reboot_bark_dead',
      },
      {
        file: 'Bush_Common.gltf',
        nodeName: 'Bush_Common',
        targetHeight: 1.85,
        spacing: 5.8,
        mapMaterial: () => 'reboot_leaves_bush',
      },
      {
        file: 'Fern_1.gltf',
        nodeName: 'Fern_1',
        targetHeight: 1.05,
        spacing: 5.8,
        mapMaterial: () => 'reboot_leaves_fern',
      },
      {
        file: 'Plant_1_Big.gltf',
        nodeName: 'Plant_1_Big',
        targetHeight: 1.45,
        spacing: 5.8,
        mapMaterial: () => 'reboot_leaves_fern',
      },
      {
        file: 'Plant_7_Big.gltf',
        nodeName: 'Plant_7_Big',
        targetHeight: 1.35,
        spacing: 5.8,
        mapMaterial: () => 'reboot_leaves_bush',
      },
      {
        file: 'Grass_Wispy_Tall.gltf',
        nodeName: 'Grass_Wispy_Tall',
        targetHeight: 0.95,
        spacing: 5.8,
        mapMaterial: () => 'reboot_grass_wild',
      },
    ],
  });

  // 2. Build REBOOT Normalized Fractured Limestone Rock Landmarks Kit (3 angular sculpted rocks)
  await buildKit({
    id: 'p1-nature-rocks-kit',
    name: 'Sculpted Limestone Boulders Kit (REBOOT Adapted)',
    briefPath: join(root, 'assets/briefs/p1-nature-rocks-kit.md'),
    adaptations:
      'Replaced cool mossy diffuse with warm REBOOT sandy-limestone hand-painted ramp derived from Rocks_Desert_Diffuse (harmonizing with Kiln stratified outcrops and tri-planar cliff walls); resized to 512x512; set opaque single-sided rock material for crisp silhouette outlines; grounded pivots to y=0; Meshopt compressed.',
    texturesMap: {
      rockLimestone,
    },
    items: [
      {
        file: 'Rock_Medium_1.gltf',
        nodeName: 'Rock_Medium_1',
        scale: 1.35,
        spacing: 4.4,
        mapMaterial: () => 'reboot_rock_limestone',
      },
      {
        file: 'Rock_Medium_2.gltf',
        nodeName: 'Rock_Medium_2',
        scale: 1.35,
        spacing: 4.4,
        mapMaterial: () => 'reboot_rock_limestone',
      },
      {
        file: 'Rock_Medium_3.gltf',
        nodeName: 'Rock_Medium_3',
        scale: 1.35,
        spacing: 4.4,
        mapMaterial: () => 'reboot_rock_limestone',
      },
    ],
  });
}

(process.argv.includes('--refresh-tree-kit') ? refreshTreeKit() : main()).catch((err) => {
  console.error(err);
  process.exit(1);
});
