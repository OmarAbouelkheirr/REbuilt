#!/usr/bin/env node
// Centralized REBOOT asset catalog manager.
// Enforces the 9-stage production status lifecycle and 2-gate human approval records.
//
// Commands:
//   node scripts/asset-catalog.mjs list [--phase <phase>] [--category <cat>] [--status <status>]
//   node scripts/asset-catalog.mjs add --id <id> --name "<Name>" --category <cat> --phase <phase> [--brief <path>] [--collider hull|cuboid|trimesh|none] [--disposable]
//   node scripts/asset-catalog.mjs status <id> "<Status>" [--ref <path>] [--kiln-asset <id>] [--kiln-rev <rev>] [--source <path>] [--render <path>] [--notes "<text>"]
//   node scripts/asset-catalog.mjs approve-ref <id> <refPath> [--notes "<text>"]
//   node scripts/asset-catalog.mjs reject-ref <id> <refPath> --reason "<text>"
//   node scripts/asset-catalog.mjs approve-model <id> <revisionId> [--notes "<text>"]
//   node scripts/asset-catalog.mjs sync-preview

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const CATALOG_PATH = join(root, 'assets/catalog/asset-catalog.json');
const PUBLIC_CATALOG_PATH = join(root, 'public/catalog/asset-catalog.json');
const PUBLIC_MEDIA_DIR = join(root, 'public/catalog/media');

export const VALID_STATUSES = [
  'Planned',
  'Reference Generated',
  'Awaiting Reference Approval',
  'Reference Approved',
  'Modeling',
  'Awaiting Model Approval',
  'Model Approved',
  'Optimized',
  'Game Ready',
];

const tokens = JSON.parse(readFileSync(join(root, 'src/style/tokens.json'), 'utf8'));
const VALID_CATEGORIES = Object.keys(tokens.geometry.triangleBudgets);

export function readCatalog() {
  return JSON.parse(readFileSync(CATALOG_PATH, 'utf8'));
}

export function writeCatalog(catalog) {
  catalog.assets.sort((a, b) => a.id.localeCompare(b.id));
  mkdirSync(dirname(CATALOG_PATH), { recursive: true });
  writeFileSync(CATALOG_PATH, JSON.stringify(catalog, null, 2) + '\n');
  syncPreviewCatalog(catalog);
}

export function hashFile(absPath) {
  return 'sha256:' + createHash('sha256').update(readFileSync(absPath)).digest('hex');
}

export function normRel(p) {
  if (!p) return null;
  const abs = existsSync(p) ? p : join(root, p);
  return relative(root, abs).replaceAll('\\', '/');
}

export function syncPreviewCatalog(catalog = readCatalog()) {
  mkdirSync(dirname(PUBLIC_CATALOG_PATH), { recursive: true });
  mkdirSync(PUBLIC_MEDIA_DIR, { recursive: true });

  const previewCopy = JSON.parse(JSON.stringify(catalog));
  for (const asset of previewCopy.assets) {
    const assetMediaDir = join(PUBLIC_MEDIA_DIR, asset.id);
    if (asset.references?.active?.path) {
      const abs = join(root, asset.references.active.path);
      if (existsSync(abs)) {
        mkdirSync(assetMediaDir, { recursive: true });
        const destName = `ref-${basename(abs)}`;
        copyFileSync(abs, join(assetMediaDir, destName));
        asset.references.active.previewUrl = `/catalog/media/${asset.id}/${destName}`;
      }
    }
    if (Array.isArray(asset.revisions)) {
      for (const rev of asset.revisions) {
        if (!Array.isArray(rev.renderPaths)) continue;
        rev.renderUrls = [];
        for (const rp of rev.renderPaths) {
          const abs = join(root, rp);
          if (existsSync(abs)) {
            mkdirSync(assetMediaDir, { recursive: true });
            const destName = `render-${rev.revisionId}-${basename(abs)}`;
            copyFileSync(abs, join(assetMediaDir, destName));
            rev.renderUrls.push(`/catalog/media/${asset.id}/${destName}`);
          }
        }
      }
    }
  }
  writeFileSync(PUBLIC_CATALOG_PATH, JSON.stringify(previewCopy, null, 2) + '\n');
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

function requireAsset(catalog, id) {
  const asset = catalog.assets.find((a) => a.id === id);
  if (!asset) throw new Error(`Asset "${id}" not found in catalog. Run catalog:add first.`);
  return asset;
}

function addAsset(args) {
  const id = flag(args, '--id');
  const name = flag(args, '--name');
  const category = flag(args, '--category');
  const phase = flag(args, '--phase') ?? 'phase-1';
  const brief = flag(args, '--brief') ?? `assets/briefs/${id}.md`;
  const collider = flag(args, '--collider') ?? 'hull';
  const disposable = hasFlag(args, '--disposable');

  if (!id || !name || !category) {
    throw new Error(
      'usage: add --id <id> --name "<Name>" --category <cat> --phase <phase> [--brief <path>] [--collider hull|cuboid|trimesh|none] [--disposable]',
    );
  }
  if (!VALID_CATEGORIES.includes(category)) {
    throw new Error(`Invalid category "${category}". Valid: ${VALID_CATEGORIES.join(', ')}`);
  }

  const catalog = readCatalog();
  if (catalog.assets.some((a) => a.id === id)) {
    throw new Error(`Asset "${id}" already exists in catalog.`);
  }

  const now = new Date().toISOString();
  catalog.assets.push({
    id,
    name,
    category,
    phase,
    disposable,
    status: 'Planned',
    brief: brief.replaceAll('\\', '/'),
    references: { active: null, history: [] },
    approvals: {
      reference: { approved: false, refPath: null, refSha256: null, approvedAt: null, notes: null },
      model: { approved: false, revisionId: null, renderPaths: [], approvedAt: null, notes: null },
    },
    kiln: {
      projectId: 'reboot',
      collection: 'project',
      assetId: null,
      activeRevisionId: null,
      sourcePath: null,
    },
    revisions: [],
    export: {
      rawGlbPath: null,
      optimizedGlbPath: null,
      publicUrl: null,
      bytesRaw: 0,
      bytesOptimized: 0,
      triangles: 0,
      dimensions: null,
      materials: [],
      namedNodes: [],
      animations: [],
      collider,
    },
    thirdParty: {
      isThirdParty: false,
      sourcePack: null,
      originalFile: null,
      author: null,
      license: null,
      licenseUrl: null,
      adaptations: null,
    },
    createdAt: now,
    updatedAt: now,
  });

  writeCatalog(catalog);
  console.log(`added catalog asset ${id} (${name}) [${category}, ${phase}] -> Planned`);
}

function updateStatus(args) {
  const refPath = flag(args, '--ref');
  const kilnAsset = flag(args, '--kiln-asset');
  const kilnRev = flag(args, '--kiln-rev');
  const sourcePath = flag(args, '--source');
  const renderPath = flag(args, '--render');
  const notes = flag(args, '--notes');
  const [id, newStatus] = args;

  if (!id || !newStatus) {
    throw new Error(
      'usage: status <id> "<Status>" [--ref <path>] [--kiln-asset <id>] [--kiln-rev <rev>] [--source <path>] [--render <path>] [--notes "<text>"]',
    );
  }
  if (!VALID_STATUSES.includes(newStatus)) {
    throw new Error(`Invalid status "${newStatus}". Valid: ${VALID_STATUSES.join(' | ')}`);
  }

  const catalog = readCatalog();
  const asset = requireAsset(catalog, id);
  const now = new Date().toISOString();

  // Enforce Gate 1 before Modeling for non-disposable assets
  if (
    !asset.disposable &&
    !asset.thirdParty.isThirdParty &&
    ['Modeling', 'Awaiting Model Approval', 'Model Approved', 'Optimized', 'Game Ready'].includes(
      newStatus,
    ) &&
    !asset.approvals.reference.approved
  ) {
    throw new Error(
      `GATE 1 BLOCKED: Asset "${id}" cannot enter "${newStatus}" without approved Gate 1 reference image. Run catalog:approve-ref first.`,
    );
  }

  // Enforce Gate 2 before Optimized / Game Ready for non-disposable assets
  if (
    !asset.disposable &&
    ['Optimized', 'Game Ready'].includes(newStatus) &&
    !asset.approvals.model.approved
  ) {
    throw new Error(
      `GATE 2 BLOCKED: Asset "${id}" cannot enter "${newStatus}" without approved Gate 2 3D model. Run catalog:approve-model first.`,
    );
  }

  if (refPath) {
    const rel = normRel(refPath);
    const abs = join(root, rel);
    if (!existsSync(abs)) throw new Error(`Reference image not found: ${abs}`);
    const sha256 = hashFile(abs);
    if (asset.references.active && asset.references.active.path !== rel) {
      const prev = asset.references.history.find((h) => h.path === asset.references.active.path);
      if (prev && prev.status === 'candidate') prev.status = 'superseded';
    }
    asset.references.active = { path: rel, sha256, createdAt: now };
    if (!asset.references.history.some((h) => h.path === rel && h.sha256 === sha256)) {
      asset.references.history.push({ path: rel, sha256, status: 'candidate', createdAt: now });
    }
    // New reference invalidates prior reference AND model approval until explicitly re-approved
    if (asset.approvals.reference.refSha256 !== sha256) {
      asset.approvals.reference = {
        approved: false,
        refPath: null,
        refSha256: null,
        approvedAt: null,
        notes: null,
      };
      asset.approvals.model = {
        approved: false,
        revisionId: null,
        sourceSha256: null,
        renderPaths: [],
        approvedAt: null,
        notes: null,
      };
    }
  }

  if (kilnAsset) asset.kiln.assetId = kilnAsset;
  if (sourcePath) asset.kiln.sourcePath = normRel(sourcePath);

  if (kilnRev) {
    asset.kiln.activeRevisionId = kilnRev;
    let rev = asset.revisions.find((r) => r.revisionId === kilnRev);
    if (!rev) {
      for (const old of asset.revisions) {
        if (old.status === 'active') old.status = 'superseded';
      }
      rev = {
        revisionId: kilnRev,
        kilnAssetId: asset.kiln.assetId,
        sourcePath: asset.kiln.sourcePath,
        renderPaths: [],
        createdAt: now,
        status: 'active',
        notes: notes ?? null,
      };
      asset.revisions.push(rev);
    }
    if (renderPath) {
      const rRel = normRel(renderPath);
      if (!existsSync(join(root, rRel))) throw new Error(`Render image not found: ${rRel}`);
      if (!rev.renderPaths.includes(rRel)) rev.renderPaths.push(rRel);
    }
    // New model revision invalidates previous Gate 2 approval
    if (asset.approvals.model.revisionId && asset.approvals.model.revisionId !== kilnRev) {
      asset.approvals.model = {
        approved: false,
        revisionId: null,
        sourceSha256: null,
        renderPaths: [],
        approvedAt: null,
        notes: null,
      };
    }
  }

  asset.status = newStatus;
  asset.updatedAt = now;
  writeCatalog(catalog);
  console.log(`${id} -> ${newStatus}`);
}

function approveRef(args) {
  const notes = flag(args, '--notes') ?? 'Approved by user';
  const [id, refPathArg] = args;
  if (!id || !refPathArg) throw new Error('usage: approve-ref <id> <refPath> [--notes "<text>"]');

  const catalog = readCatalog();
  const asset = requireAsset(catalog, id);
  const rel = normRel(refPathArg);
  const abs = join(root, rel);
  if (!existsSync(abs)) throw new Error(`Reference image not found: ${abs}`);
  const sha256 = hashFile(abs);
  const now = new Date().toISOString();

  asset.references.active = { path: rel, sha256, createdAt: now };
  const hist = asset.references.history.find((h) => h.path === rel && h.sha256 === sha256);
  if (hist) {
    hist.status = 'approved';
    hist.decidedAt = now;
  } else {
    asset.references.history.push({ path: rel, sha256, status: 'approved', createdAt: now, decidedAt: now });
  }

  asset.approvals.reference = { approved: true, refPath: rel, refSha256: sha256, approvedAt: now, notes };
  asset.status = 'Reference Approved';
  asset.updatedAt = now;
  writeCatalog(catalog);
  console.log(`GATE 1 APPROVED: ${id} (${rel}, ${sha256.slice(0, 19)}...)`);
}

function rejectRef(args) {
  const reason = flag(args, '--reason') ?? 'Changes requested by user';
  const [id, refPathArg] = args;
  if (!id || !refPathArg) throw new Error('usage: reject-ref <id> <refPath> --reason "<text>"');

  const catalog = readCatalog();
  const asset = requireAsset(catalog, id);
  const rel = normRel(refPathArg);
  const abs = join(root, rel);
  const sha256 = existsSync(abs) ? hashFile(abs) : null;
  const now = new Date().toISOString();

  const hist = asset.references.history.find((h) => h.path === rel);
  if (hist) {
    hist.status = 'rejected';
    hist.reason = reason;
    hist.decidedAt = now;
  } else {
    asset.references.history.push({
      path: rel,
      sha256,
      status: 'rejected',
      reason,
      createdAt: now,
      decidedAt: now,
    });
  }

  if (asset.references.active?.path === rel) {
    asset.references.active = null;
  }
  asset.approvals.reference = {
    approved: false,
    refPath: null,
    refSha256: null,
    approvedAt: null,
    notes: null,
  };
  asset.status = 'Planned';
  asset.updatedAt = now;
  writeCatalog(catalog);
  console.log(`GATE 1 REJECTED (preserved): ${id} (${rel}) — ${reason}`);
}

function approveModel(args) {
  const notes = flag(args, '--notes') ?? 'Approved by user';
  const [id, revisionId] = args;
  if (!id || !revisionId) throw new Error('usage: approve-model <id> <revisionId> [--notes "<text>"]');

  const catalog = readCatalog();
  const asset = requireAsset(catalog, id);
  const now = new Date().toISOString();

  if (!asset.disposable && !asset.thirdParty.isThirdParty && !asset.approvals.reference.approved) {
    throw new Error(
      `GATE 1 MISSING: Cannot approve 3D model for "${id}" without an approved Gate 1 reference image.`,
    );
  }

  let rev = asset.revisions.find((r) => r.revisionId === revisionId);
  if (!rev) {
    rev = {
      revisionId,
      kilnAssetId: asset.kiln.assetId,
      sourcePath: asset.kiln.sourcePath,
      renderPaths: [],
      createdAt: now,
      status: 'approved',
      notes,
    };
    asset.revisions.push(rev);
  } else {
    rev.status = 'approved';
  }

  asset.kiln.activeRevisionId = revisionId;
  const srcAbs = asset.kiln.sourcePath ? join(root, asset.kiln.sourcePath) : null;
  const sourceSha256 = srcAbs && existsSync(srcAbs) ? hashFile(srcAbs) : null;
  asset.approvals.model = {
    approved: true,
    revisionId,
    sourceSha256,
    renderPaths: rev.renderPaths ?? [],
    approvedAt: now,
    notes,
  };
  asset.status = 'Model Approved';
  asset.updatedAt = now;
  writeCatalog(catalog);
  console.log(`GATE 2 APPROVED: ${id} @ ${revisionId}`);
}

export function verifyAssetApprovals(asset, baseDir = root) {
  const issues = [];
  if (asset.disposable) return issues;

  if (asset.approvals?.reference?.approved) {
    const refRel = asset.approvals.reference.refPath;
    const refAbs = refRel ? join(baseDir, refRel) : null;
    if (!refAbs || !existsSync(refAbs)) {
      issues.push({ gate: 1, reason: `Approved reference missing: ${refRel}` });
    } else if (hashFile(refAbs) !== asset.approvals.reference.refSha256) {
      issues.push({
        gate: 1,
        reason: `Approved reference modified on disk (${refRel}); Gate 1 & Gate 2 approvals invalidated.`,
      });
    }
  }

  if (asset.approvals?.model?.approved) {
    if (asset.kiln?.activeRevisionId && asset.approvals.model.revisionId !== asset.kiln.activeRevisionId) {
      issues.push({
        gate: 2,
        reason: `Active revision (${asset.kiln.activeRevisionId}) differs from approved revision (${asset.approvals.model.revisionId}).`,
      });
    }
    if (asset.approvals.model.sourceSha256 && asset.kiln?.sourcePath) {
      const srcAbs = join(baseDir, asset.kiln.sourcePath);
      if (!existsSync(srcAbs) || hashFile(srcAbs) !== asset.approvals.model.sourceSha256) {
        issues.push({
          gate: 2,
          reason: `Approved model source modified on disk (${asset.kiln.sourcePath}); Gate 2 approval invalidated.`,
        });
      }
    }
  }
  return issues;
}

export function invalidateStaleApprovals(catalog, baseDir = root) {
  const invalidated = [];
  const now = new Date().toISOString();
  for (const asset of catalog.assets ?? []) {
    const issues = verifyAssetApprovals(asset, baseDir);
    if (issues.length === 0) continue;
    const g1Failed = issues.some((i) => i.gate === 1);
    const g2Failed = issues.some((i) => i.gate === 2);
    if (g1Failed) {
      asset.approvals.reference = {
        approved: false,
        refPath: null,
        refSha256: null,
        approvedAt: null,
        notes: null,
      };
      asset.approvals.model = {
        approved: false,
        revisionId: null,
        sourceSha256: null,
        renderPaths: [],
        approvedAt: null,
        notes: null,
      };
      asset.status = 'Awaiting Reference Approval';
    } else if (g2Failed) {
      asset.approvals.model = {
        approved: false,
        revisionId: null,
        sourceSha256: null,
        renderPaths: [],
        approvedAt: null,
        notes: null,
      };
      asset.status = 'Awaiting Model Approval';
    }
    asset.updatedAt = now;
    invalidated.push({ id: asset.id, issues });
  }
  return invalidated;
}

function listAssets(args) {
  const phase = flag(args, '--phase');
  const category = flag(args, '--category');
  const status = flag(args, '--status');
  const catalog = readCatalog();
  const items = catalog.assets.filter((a) => {
    if (phase && a.phase !== phase) return false;
    if (category && a.category !== category) return false;
    if (status && a.status !== status) return false;
    return true;
  });
  if (items.length === 0) {
    console.log('(no assets match filter)');
    return;
  }
  for (const a of items) {
    const g1 = a.approvals.reference.approved ? 'G1:OK' : 'G1:--';
    const g2 = a.approvals.model.approved ? 'G2:OK' : 'G2:--';
    const tag = a.disposable ? ' [DISPOSABLE]' : a.thirdParty.isThirdParty ? ' [3RD-PARTY]' : '';
    console.log(
      `${a.id.padEnd(26)} ${a.category.padEnd(14)} ${a.phase.padEnd(11)} ${a.status.padEnd(28)} ${g1} ${g2}${tag}`,
    );
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [command, ...rest] = process.argv.slice(2);
  switch (command) {
    case 'list':
      listAssets(rest);
      break;
    case 'add':
      addAsset(rest);
      break;
    case 'status':
      updateStatus(rest);
      break;
    case 'approve-ref':
      approveRef(rest);
      break;
    case 'reject-ref':
      rejectRef(rest);
      break;
    case 'approve-model':
      approveModel(rest);
      break;
    case 'sync-preview':
      syncPreviewCatalog();
      console.log('synced public/catalog/asset-catalog.json');
      break;
    case 'verify-approvals': {
      const catalog = readCatalog();
      const invalidated = invalidateStaleApprovals(catalog);
      if (invalidated.length > 0) {
        writeCatalog(catalog);
        for (const item of invalidated) {
          console.error(`INVALIDATED ${item.id}: ${item.issues.map((i) => i.reason).join(' | ')}`);
        }
        process.exit(1);
      }
      console.log('All catalog approvals verified intact.');
      break;
    }
    default:
      console.log(
        'Usage: node scripts/asset-catalog.mjs <list|add|status|approve-ref|reject-ref|approve-model|verify-approvals|sync-preview>',
      );
      process.exit(command ? 1 : 0);
  }
}
