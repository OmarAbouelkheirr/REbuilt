#!/usr/bin/env node
// Validates the complete REBOOT asset production pipeline:
//   - Style tokens & generated Kiln style header/project sync
//   - Reference images & category crops existence
//   - Centralized asset catalog schema, statuses, and 2-gate approval integrity
//   - Runtime manifest & exported GLB existence + triangle budget checks
//   - Portability check (no hardcoded machine-specific paths in custom scripts/rules/docs)

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateBytes } from 'gltf-validator';
import { hashFile, VALID_STATUSES, verifyAssetApprovals } from './asset-catalog.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const warnings = [];

const check = (cond, msg) => {
  if (!cond) errors.push(msg);
};

// 1. Style tokens & generated style artifacts
const tokensPath = join(root, 'src/style/tokens.json');
check(existsSync(tokensPath), 'Missing src/style/tokens.json');
const tokens = existsSync(tokensPath) ? JSON.parse(readFileSync(tokensPath, 'utf8')) : null;
check(tokens?.project === 'reboot', 'src/style/tokens.json project must be "reboot"');
check(
  existsSync(join(root, 'assets/style/reboot-style.header.kiln.js')),
  'Missing assets/style/reboot-style.header.kiln.js (run npm run style:sync)',
);
check(
  existsSync(join(root, 'assets/style/kiln-project.json')),
  'Missing assets/style/kiln-project.json (run npm run style:sync)',
);

// 2. Visual Style Lock verification (master references + tokens + Kiln style header)
const styleLockPath = join(root, 'docs/style/style-lock.json');
check(existsSync(styleLockPath), 'Missing docs/style/style-lock.json');
check(existsSync(join(root, 'docs/style/VISUAL_STYLE_LOCK.md')), 'Missing docs/style/VISUAL_STYLE_LOCK.md');
if (existsSync(styleLockPath)) {
  const lock = JSON.parse(readFileSync(styleLockPath, 'utf8'));
  check(lock.locked === true, 'STYLE LOCK VIOLATION: docs/style/style-lock.json must have locked: true');
  check(
    Array.isArray(lock.masterReferences) && lock.masterReferences.length === 3,
    'STYLE LOCK VIOLATION: Exactly 3 master REBOOT reference images must be locked.',
  );
  for (const item of [...(lock.masterReferences ?? []), ...(lock.lockedStandards ?? [])]) {
    const abs = join(root, item.path);
    if (!existsSync(abs)) {
      errors.push(`STYLE LOCK VIOLATION: Locked file missing: ${item.path}`);
    } else {
      const actual = hashFile(abs);
      if (actual !== item.sha256) {
        errors.push(
          `STYLE LOCK VIOLATION: Unauthorized modification detected in ${item.path} (expected ${item.sha256}, got ${actual}). Explicit user approval is required to update the Visual Style Lock.`,
        );
      }
    }
  }
}

// 2b. Style references & crops in Kiln project profile
const kilnProjPath = join(root, 'assets/style/kiln-project.json');
if (existsSync(kilnProjPath)) {
  const kilnProj = JSON.parse(readFileSync(kilnProjPath, 'utf8'));
  check(kilnProj.projectId === 'reboot', 'Kiln projectId must be "reboot"');
  for (const ref of kilnProj.references ?? []) {
    check(existsSync(join(root, ref.uri)), `Missing referenced style image: ${ref.uri}`);
  }
}

// 3. Rules & Skills
const requiredFiles = [
  '.cursor/rules/project-core.mdc',
  '.cursor/rules/asset-creation.mdc',
  '.cursor/rules/visual-style.mdc',
  '.cursor/rules/docs-protocol.mdc',
  '.agents/rules/project-core.md',
  '.agents/rules/asset-creation.md',
  '.agents/rules/visual-style.md',
  '.agents/rules/docs-protocol.md',
  '.agents/skills/reboot-asset-workflow/SKILL.md',
  '.agents/mcp_config.json',
  '.cursor/mcp.json',
  'kiln.mjs',
];
for (const f of requiredFiles) {
  check(existsSync(join(root, f)), `Missing required pipeline file: ${f}`);
}

// 4. Asset catalog & 2-gate approval enforcement
const catalogPath = join(root, 'assets/catalog/asset-catalog.json');
check(existsSync(catalogPath), 'Missing assets/catalog/asset-catalog.json');
if (existsSync(catalogPath)) {
  const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));
  for (const asset of catalog.assets ?? []) {
    check(VALID_STATUSES.includes(asset.status), `Invalid status "${asset.status}" on asset "${asset.id}"`);
    if (!asset.disposable && !asset.thirdParty?.isThirdParty) {
      if (
        ['Modeling', 'Awaiting Model Approval', 'Model Approved', 'Optimized', 'Game Ready'].includes(
          asset.status,
        )
      ) {
        check(
          asset.approvals?.reference?.approved === true,
          `Gate 1 violation: "${asset.id}" is "${asset.status}" without approved reference.`,
        );
      }
    }
    if (!asset.disposable && ['Optimized', 'Game Ready'].includes(asset.status)) {
      check(
        asset.approvals?.model?.approved === true,
        `Gate 2 violation: "${asset.id}" is "${asset.status}" without approved 3D model.`,
      );
    }
    for (const issue of verifyAssetApprovals(asset, root)) {
      errors.push(`Gate ${issue.gate} invalidated on "${asset.id}": ${issue.reason}`);
    }
    if (asset.export?.optimizedGlbPath) {
      const absGlb = join(root, asset.export.optimizedGlbPath);
      check(existsSync(absGlb), `Missing optimized GLB for "${asset.id}": ${asset.export.optimizedGlbPath}`);
      if (existsSync(absGlb)) {
        const report = await validateBytes(new Uint8Array(readFileSync(absGlb)));
        const numErrors = report.issues?.numErrors ?? 0;
        const numWarnings = report.issues?.numWarnings ?? 0;
        if (numErrors > 0) {
          errors.push(`Khronos glTF Validator failed for "${asset.id}" (${numErrors} errors)`);
        } else if (numWarnings > 0) {
          warnings.push(`Khronos glTF Validator reported ${numWarnings} warning(s) for "${asset.id}"`);
        }
      }
      const budget = tokens?.geometry?.triangleBudgets?.[asset.category];
      if (budget && asset.export.triangles > budget[1]) {
        warnings.push(
          `Asset "${asset.id}" (${asset.export.triangles} tris) exceeds ${asset.category} max budget (${budget[1]} tris).`,
        );
      }
    }
  }
}

// 5. Runtime manifest consistency
const manifestPath = join(root, 'src/assets/assetManifest.json');
check(existsSync(manifestPath), 'Missing src/assets/assetManifest.json');
if (existsSync(manifestPath)) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  for (const a of manifest.assets ?? []) {
    const glbPath = join(root, 'public', a.file);
    check(existsSync(glbPath), `Manifest references missing GLB: public${a.file}`);
  }
}

// 6. Portability check: ensure custom scripts, rules, and docs contain no hardcoded user paths
const HARDCODED_RE = /([A-Za-z]:\\Users\\|\/home\/[a-z0-9_-]+\/|\/Users\/[a-z0-9_-]+\/)/;
const scanDirs = ['scripts', '.cursor/rules', '.agents/rules', 'src'];
function scanDir(relDir) {
  const abs = join(root, relDir);
  if (!existsSync(abs)) return;
  for (const entry of readdirSync(abs, { withFileTypes: true })) {
    const rel = join(relDir, entry.name);
    if (entry.isDirectory()) scanDir(rel);
    else if (/\.(mjs|js|ts|tsx|json|md|mdc)$/.test(entry.name)) {
      const content = readFileSync(join(root, rel), 'utf8');
      if (HARDCODED_RE.test(content)) {
        errors.push(`Hardcoded machine path detected in ${rel.replaceAll('\\', '/')}`);
      }
    }
  }
}
for (const d of scanDirs) scanDir(d);

if (warnings.length) {
  console.log('Warnings:');
  for (const w of warnings) console.log(`  ! ${w}`);
}

if (errors.length) {
  console.error('Pipeline validation FAILED:');
  for (const e of errors) console.error(`  x ${e}`);
  process.exit(1);
}

console.log('REBOOT asset pipeline validation PASSED.');
