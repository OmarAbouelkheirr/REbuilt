#!/usr/bin/env node
// REBOOT 3D Asset Pipeline:
//   Kiln saved asset -> raw GLB export -> glTF Transform + Meshopt -> manifest & catalog
//   Local asset pack GLB/glTF -> inspect/adapt -> glTF Transform + Meshopt -> catalog (Awaiting Model Approval)
//
// Commands:
//   node scripts/asset-pipeline.mjs list-kiln
//   node scripts/asset-pipeline.mjs export <kilnAssetId|name> [revisionId]
//   node scripts/asset-pipeline.mjs optimize <in.glb> <out.glb>
//   node scripts/asset-pipeline.mjs ingest <id|kilnAssetId|name> [revisionId] [--id game-id] [--collider hull|trimesh|cuboid|none] [--disposable-test]
//   node scripts/asset-pipeline.mjs import-pack <path.glb|gltf> --id <id> --name "<Name>" --category <cat> --phase <phase> --source-pack "<Pack>" --license "<License>" [--author "<Author>"] [--license-url "<URL>"] [--scale 1.0] [--center-ground] [--collider hull|cuboid|trimesh|none]
//   node scripts/asset-pipeline.mjs list
//   node scripts/asset-pipeline.mjs remove <id>

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getBounds, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, instance, meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { validateBytes } from 'gltf-validator';
import { readCatalog, writeCatalog, syncPreviewCatalog, verifyAssetApprovals } from './asset-catalog.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = join(root, 'src/assets/assetManifest.json');
const exportsDir = join(root, 'assets/exports');
const importsDir = join(root, 'assets/imports');
const modelsDir = join(root, 'public/models');
const kilnCli = process.env.KILN_CLI ?? join(root, 'kiln.mjs');

const PROTECTED_NODE_RE =
  /^(anchor_|port_|joint_|socket_|mount_|fx_|vfx_|light_|interact_|door_|gate_|hatch_|bay_|roof$|crane_|arm_|turret_|wheel_|fan_|radar_|dish_|antenna_|hologram_|screen_|prop_|collider_|worker_|loading_|state_|pivot_)/i;

const kiln = (...args) =>
  JSON.parse(
    execFileSync(process.execPath, [kilnCli, ...args], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    }),
  );

const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'asset';

function readManifest() {
  if (!existsSync(manifestPath)) return { schemaVersion: 1, project: 'reboot', assets: [] };
  return JSON.parse(readFileSync(manifestPath, 'utf8'));
}

function writeManifest(manifest) {
  manifest.assets.sort((a, b) => a.id.localeCompare(b.id));
  mkdirSync(dirname(manifestPath), { recursive: true });
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
}

function flag(args, name) {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
}

function hasFlag(args, name) {
  const i = args.indexOf(name);
  if (i < 0) return false;
  args.splice(i, 1);
  return true;
}

function newestRevisions() {
  const byAsset = new Map();
  for (const rev of kiln('assets').assets ?? []) {
    const prev = byAsset.get(rev.assetId);
    if (!prev || rev.createdAt > prev.createdAt) byAsset.set(rev.assetId, rev);
  }
  return [...byAsset.values()];
}

async function createIO() {
  await MeshoptDecoder.ready;
  await MeshoptEncoder.ready;
  return new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
}

function computeBounds(doc) {
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
  if (!scene) return { width: 0, height: 0, depth: 0, min: [0, 0, 0], max: [0, 0, 0] };
  const { min, max } = getBounds(scene);
  if (!Number.isFinite(min[0])) return { width: 0, height: 0, depth: 0, min: [0, 0, 0], max: [0, 0, 0] };
  return {
    width: Number((max[0] - min[0]).toFixed(3)),
    height: Number((max[1] - min[1]).toFixed(3)),
    depth: Number((max[2] - min[2]).toFixed(3)),
    min: min.map((n) => Number(n.toFixed(3))),
    max: max.map((n) => Number(n.toFixed(3))),
  };
}

export async function validateGlbFile(glbPath) {
  const bytes = new Uint8Array(readFileSync(glbPath));
  const report = await validateBytes(bytes);
  const { numErrors = 0, numWarnings = 0, numInfos = 0, messages = [] } = report.issues ?? {};
  return {
    valid: numErrors === 0,
    numErrors,
    numWarnings,
    numInfos,
    errors: messages.filter((m) => m.severity === 0),
    warnings: messages.filter((m) => m.severity === 1),
  };
}

// Flatten/join are intentionally excluded so semantic node names, interaction anchors,
// animations, materials, and faceted/industrial normals survive intact.
export async function optimize(input, output, options = {}) {
  const io = await createIO();
  const doc = await io.read(input);

  if (options.scale && options.scale !== 1) {
    const s = Number(options.scale);
    for (const scene of doc.getRoot().listScenes()) {
      const wrapper = doc.createNode('reboot_scale_root').setScale([s, s, s]);
      for (const child of [...scene.listChildren()]) {
        scene.removeChild(child);
        wrapper.addChild(child);
      }
      scene.addChild(wrapper);
    }
  }

  if (options.centerGround) {
    const b = computeBounds(doc);
    const scaleFactor = options.scale ? Number(options.scale) : 1;
    const cx = ((b.min[0] + b.max[0]) / 2) * scaleFactor;
    const minY = b.min[1] * scaleFactor;
    const cz = ((b.min[2] + b.max[2]) / 2) * scaleFactor;
    for (const scene of doc.getRoot().listScenes()) {
      const wrapper = doc.createNode('reboot_ground_root').setTranslation([-cx, -minY, -cz]);
      for (const child of [...scene.listChildren()]) {
        scene.removeChild(child);
        wrapper.addChild(child);
      }
      scene.addChild(wrapper);
    }
  }

  const animations = doc
    .getRoot()
    .listAnimations()
    .map((a) => a.getName() || 'unnamed_clip');
  const namedNodes = doc
    .getRoot()
    .listNodes()
    .map((n) => n.getName())
    .filter((name) => Boolean(name) && PROTECTED_NODE_RE.test(name));

  const preserveHierarchy =
    animations.length > 0 || namedNodes.length > 0 || Boolean(options.preserveHierarchy);
  const transforms = [dedup()];
  if (!preserveHierarchy) transforms.push(instance({ min: 2 }));

  // Measure world-space bounds BEFORE meshopt quantization transforms vertex attributes.
  const bounds = computeBounds(doc);

  await doc.transform(
    ...transforms,
    weld(),
    prune({ keepLeaves: true, keepAttributes: true }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );

  mkdirSync(dirname(output), { recursive: true });
  await io.write(output, doc);

  const gltfValidation = await validateGlbFile(output);
  if (!gltfValidation.valid) {
    throw new Error(
      `Khronos glTF Validator failed for ${output}: ${gltfValidation.errors.map((e) => e.message).join('; ')}`,
    );
  }

  let triangles = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const count = prim.getIndices()?.getCount() ?? prim.getAttribute('POSITION')?.getCount() ?? 0;
      if (prim.getMode() === 4) triangles += Math.round(count / 3);
    }
  }

  return {
    bytesIn: statSync(input).size,
    bytesOut: statSync(output).size,
    triangles,
    dimensions: { width: bounds.width, height: bounds.height, depth: bounds.depth },
    materials: doc
      .getRoot()
      .listMaterials()
      .map((m) => m.getName() || 'unnamed_material'),
    namedNodes,
    animations,
  };
}

function exportKiln(args) {
  const [ref, revisionArg] = args;
  if (!ref) throw new Error('usage: export <kilnAssetId|name> [revisionId]');
  const revisions = newestRevisions();
  const match =
    revisions.find((r) => r.assetId === ref) ?? revisions.find((r) => r.name === ref || slug(r.name) === ref);
  if (!match) throw new Error(`No saved Kiln asset "${ref}". Run list-kiln to inspect saved assets.`);
  const revisionId = revisionArg ?? match.revisionId;
  const raw = join(exportsDir, match.assetId, `${revisionId}.glb`);
  if (!existsSync(raw)) {
    mkdirSync(dirname(raw), { recursive: true });
    const receipt = kiln('export', match.assetId, revisionId, '--format', 'glb', '--out', raw, '--json');
    if (receipt.ok === false) throw new Error(`Kiln export failed: ${JSON.stringify(receipt)}`);
  }
  console.log(`exported ${match.assetId} @ ${revisionId} -> ${relative(root, raw).replaceAll('\\', '/')}`);
  return { match, revisionId, raw };
}

async function ingest(args) {
  const idFlag = flag(args, '--id');
  const collider = flag(args, '--collider');
  const disposableTest = hasFlag(args, '--disposable-test');
  if (collider && !['hull', 'trimesh', 'cuboid', 'none'].includes(collider)) {
    throw new Error('--collider must be hull, trimesh, cuboid, or none');
  }
  const [ref, revisionArg] = args;
  if (!ref) {
    throw new Error(
      'usage: ingest <id|kilnAssetId|name> [revisionId] [--id game-id] [--collider hull|trimesh|cuboid|none] [--disposable-test]',
    );
  }

  const catalog = readCatalog();
  const revisions = newestRevisions();
  const catEntry = catalog.assets.find((a) => a.id === ref || a.kiln?.assetId === ref);
  const kilnLookup = catEntry?.kiln?.assetId ?? ref;
  const match =
    revisions.find((r) => r.assetId === kilnLookup) ??
    revisions.find((r) => r.name === ref || slug(r.name) === ref);
  if (!match) throw new Error(`No saved Kiln asset "${ref}". Run list-kiln to see saved Kiln assets.`);

  const revisionId = revisionArg ?? catEntry?.kiln?.activeRevisionId ?? match.revisionId;
  const gameId = idFlag ?? catEntry?.id ?? slug(match.name);

  // Enforce mandatory 2-gate human approval for all non-disposable production assets!
  const isDisposable = Boolean(catEntry?.disposable && disposableTest);
  if (!isDisposable) {
    if (!catEntry) {
      throw new Error(
        `APPROVAL BLOCKED: "${gameId}" is not registered in assets/catalog/asset-catalog.json. Follow the mandatory human approval workflow first.`,
      );
    }
    if (!catEntry.thirdParty?.isThirdParty && !catEntry.approvals?.reference?.approved) {
      throw new Error(
        `GATE 1 BLOCKED: "${gameId}" does not have an approved reference image. Run catalog:approve-ref first.`,
      );
    }
    if (!catEntry.approvals?.model?.approved || catEntry.approvals.model.revisionId !== revisionId) {
      throw new Error(
        `GATE 2 BLOCKED: "${gameId}" revision "${revisionId}" is not approved. Run catalog:approve-model after user review.`,
      );
    }
    const approvalIssues = verifyAssetApprovals(catEntry);
    if (approvalIssues.length > 0) {
      throw new Error(
        `APPROVAL INVALIDATED for "${gameId}": ${approvalIssues.map((i) => i.reason).join(' | ')}`,
      );
    }
  }

  const raw = join(exportsDir, match.assetId, `${revisionId}.glb`);
  if (!existsSync(raw)) {
    mkdirSync(dirname(raw), { recursive: true });
    const receipt = kiln('export', match.assetId, revisionId, '--format', 'glb', '--out', raw, '--json');
    if (receipt.ok === false) throw new Error(`Kiln export failed: ${JSON.stringify(receipt)}`);
  }

  const out = join(modelsDir, `${gameId}.glb`);
  const stats = await optimize(raw, out);
  const now = new Date().toISOString();

  // Update runtime manifest
  const manifest = readManifest();
  const prev = manifest.assets.find((a) => a.id === gameId);
  const entry = {
    id: gameId,
    name: catEntry?.name ?? match.name,
    category: catEntry?.category ?? prev?.category ?? 'small-prop',
    phase: catEntry?.phase ?? prev?.phase ?? 'validation',
    disposable: isDisposable,
    file: `/models/${gameId}.glb`,
    kiln: { projectId: 'reboot', collection: 'project', assetId: match.assetId, revisionId },
    collider: collider ?? catEntry?.export?.collider ?? prev?.collider ?? 'hull',
    dimensions: stats.dimensions,
    stats: {
      triangles: stats.triangles,
      bytes: stats.bytesOut,
      rawBytes: stats.bytesIn,
      materials: stats.materials,
      namedNodes: stats.namedNodes,
      animations: stats.animations,
    },
    ingestedAt: now,
  };
  manifest.assets = manifest.assets.filter((a) => a.id !== gameId).concat(entry);
  writeManifest(manifest);

  // Update catalog record
  if (catEntry) {
    catEntry.kiln.assetId = match.assetId;
    catEntry.kiln.activeRevisionId = revisionId;
    catEntry.export = {
      rawGlbPath: relative(root, raw).replaceAll('\\', '/'),
      optimizedGlbPath: relative(root, out).replaceAll('\\', '/'),
      publicUrl: `/models/${gameId}.glb`,
      bytesRaw: stats.bytesIn,
      bytesOptimized: stats.bytesOut,
      triangles: stats.triangles,
      dimensions: stats.dimensions,
      materials: stats.materials,
      namedNodes: stats.namedNodes,
      animations: stats.animations,
      collider: entry.collider,
    };
    catEntry.status = 'Game Ready';
    catEntry.updatedAt = now;
    writeCatalog(catalog);
  }

  console.log(`ingested ${gameId} (${match.assetId} @ ${revisionId})`);
  console.log(`  raw       ${relative(root, raw).replaceAll('\\', '/')}  ${stats.bytesIn} B`);
  console.log(
    `  optimized ${relative(root, out).replaceAll('\\', '/')}  ${stats.bytesOut} B, ${stats.triangles} tris`,
  );
  console.log(
    `  size      ${stats.dimensions.width}m x ${stats.dimensions.height}m x ${stats.dimensions.depth}m`,
  );
  console.log(`  materials ${stats.materials.join(', ') || '(none)'}`);
  if (stats.namedNodes.length) console.log(`  anchors   ${stats.namedNodes.join(', ')}`);
  if (stats.animations.length) console.log(`  clips     ${stats.animations.join(', ')}`);
}

async function importPack(args) {
  const id = flag(args, '--id');
  const name = flag(args, '--name');
  const category = flag(args, '--category');
  const phase = flag(args, '--phase') ?? 'phase-1';
  const sourcePack = flag(args, '--source-pack');
  const license = flag(args, '--license');
  const author = flag(args, '--author') ?? 'Unknown';
  const licenseUrl = flag(args, '--license-url') ?? null;
  const adaptations =
    flag(args, '--adaptations') ?? 'Normalized scale/grounding and Meshopt optimized for REBOOT.';
  const scaleArg = flag(args, '--scale');
  const collider = flag(args, '--collider') ?? 'hull';
  const centerGround = hasFlag(args, '--center-ground');
  const [inputPath] = args;

  if (!inputPath || !id || !name || !category || !sourcePack || !license) {
    throw new Error(
      'usage: import-pack <path.glb|gltf> --id <id> --name "<Name>" --category <cat> --phase <phase> --source-pack "<Pack>" --license "<License>" [--author "<Author>"] [--scale 1.0] [--center-ground] [--collider hull|cuboid|trimesh|none]',
    );
  }
  const absInput = resolve(inputPath);
  if (!existsSync(absInput)) throw new Error(`Local asset file not found: ${absInput}`);

  const revId = `import_${Date.now()}`;
  const rawDest = join(importsDir, id, revId, basename(absInput));
  mkdirSync(dirname(rawDest), { recursive: true });
  copyFileSync(absInput, rawDest);

  const out = join(modelsDir, `${id}.glb`);
  const stats = await optimize(rawDest, out, {
    scale: scaleArg ? Number(scaleArg) : 1,
    centerGround,
    preserveHierarchy: true,
  });

  const now = new Date().toISOString();
  const catalog = readCatalog();
  let catEntry = catalog.assets.find((a) => a.id === id);
  if (!catEntry) {
    catEntry = {
      id,
      name,
      category,
      phase,
      disposable: false,
      status: 'Awaiting Model Approval',
      brief: `assets/briefs/${id}.md`,
      references: { active: null, history: [] },
      approvals: {
        reference: {
          approved: false,
          refPath: null,
          refSha256: null,
          approvedAt: null,
          notes: 'Third-party local pack import',
        },
        model: { approved: false, revisionId: null, renderPaths: [], approvedAt: null, notes: null },
      },
      kiln: {
        projectId: 'reboot',
        collection: 'import',
        assetId: null,
        activeRevisionId: revId,
        sourcePath: null,
      },
      revisions: [],
      export: {},
      thirdParty: {},
      createdAt: now,
      updatedAt: now,
    };
    catalog.assets.push(catEntry);
  }

  for (const old of catEntry.revisions) {
    if (old.status === 'active') old.status = 'superseded';
  }
  catEntry.revisions.push({
    revisionId: revId,
    kilnAssetId: null,
    sourcePath: relative(root, rawDest).replaceAll('\\', '/'),
    renderPaths: [],
    createdAt: now,
    status: 'active',
    notes: `Imported from ${sourcePack} (${basename(absInput)})`,
  });
  catEntry.kiln.activeRevisionId = revId;
  catEntry.status = 'Awaiting Model Approval';
  catEntry.export = {
    rawGlbPath: relative(root, rawDest).replaceAll('\\', '/'),
    optimizedGlbPath: relative(root, out).replaceAll('\\', '/'),
    publicUrl: `/models/${id}.glb`,
    bytesRaw: stats.bytesIn,
    bytesOptimized: stats.bytesOut,
    triangles: stats.triangles,
    dimensions: stats.dimensions,
    materials: stats.materials,
    namedNodes: stats.namedNodes,
    animations: stats.animations,
    collider,
  };
  catEntry.thirdParty = {
    isThirdParty: true,
    sourcePack,
    originalFile: basename(absInput),
    author,
    license,
    licenseUrl,
    adaptations,
  };
  catEntry.updatedAt = now;
  writeCatalog(catalog);

  // Also register in manifest so it can be inspected immediately in the Asset Previewer
  const manifest = readManifest();
  manifest.assets = manifest.assets
    .filter((a) => a.id !== id)
    .concat({
      id,
      name,
      category,
      phase,
      disposable: false,
      file: `/models/${id}.glb`,
      kiln: { projectId: 'reboot', collection: 'import', assetId: null, revisionId: revId },
      collider,
      dimensions: stats.dimensions,
      stats: {
        triangles: stats.triangles,
        bytes: stats.bytesOut,
        rawBytes: stats.bytesIn,
        materials: stats.materials,
        namedNodes: stats.namedNodes,
        animations: stats.animations,
      },
      ingestedAt: now,
    });
  writeManifest(manifest);

  console.log(`imported local pack model -> ${id} (${revId}) [Awaiting Model Approval]`);
  console.log(
    `  optimized ${relative(root, out).replaceAll('\\', '/')}  ${stats.bytesOut} B, ${stats.triangles} tris`,
  );
  console.log(
    `  size      ${stats.dimensions.width}m x ${stats.dimensions.height}m x ${stats.dimensions.depth}m`,
  );
  console.log(`  license   ${license} (${sourcePack} by ${author})`);
  console.log(
    `  next      Inspect in Asset Previewer, then run: npm run catalog:approve-model -- ${id} ${revId}`,
  );
}

const [command, ...rest] = process.argv.slice(2);
switch (command) {
  case 'list-kiln':
    for (const r of newestRevisions())
      console.log(`${r.assetId}  ${r.revisionId}  ${r.createdAt}  ${r.name}`);
    break;
  case 'export':
    exportKiln(rest);
    break;
  case 'optimize': {
    const [input, output] = rest;
    if (!input || !output) throw new Error('usage: optimize <in.glb> <out.glb>');
    console.log(JSON.stringify(await optimize(input, output), null, 2));
    break;
  }
  case 'validate-glb': {
    const [target] = rest;
    if (!target) throw new Error('usage: validate-glb <path.glb>');
    const res = await validateGlbFile(resolve(target));
    console.log(JSON.stringify(res, null, 2));
    if (!res.valid) process.exit(1);
    break;
  }
  case 'ingest':
    await ingest(rest);
    break;
  case 'import-pack':
    await importPack(rest);
    break;
  case 'list':
    for (const a of readManifest().assets) {
      console.log(
        `${a.id.padEnd(26)} ${a.file.padEnd(32)} ${String(a.stats.triangles).padStart(6)} tris  ${String(a.stats.bytes).padStart(8)} B  ${a.kiln.collection}:${a.kiln.revisionId}`,
      );
    }
    break;
  case 'remove': {
    const [gameId] = rest;
    if (!gameId) throw new Error('usage: remove <id>');
    const manifest = readManifest();
    const entry = manifest.assets.find((a) => a.id === gameId);
    if (!entry) throw new Error(`No manifest asset "${gameId}"`);
    manifest.assets = manifest.assets.filter((a) => a.id !== gameId);
    writeManifest(manifest);
    rmSync(join(root, 'public', entry.file), { force: true });
    syncPreviewCatalog();
    console.log(`removed ${gameId} from runtime manifest and public/models (Kiln/catalog history preserved)`);
    break;
  }
  default:
    console.log(
      'Usage: node scripts/asset-pipeline.mjs <list-kiln|export|optimize|ingest|import-pack|list|remove>',
    );
    process.exit(command ? 1 : 0);
}
