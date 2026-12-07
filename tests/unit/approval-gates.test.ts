import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hashFile, invalidateStaleApprovals, verifyAssetApprovals } from '../../scripts/asset-catalog.mjs';

describe('Mandatory 2-Gate Approval Integrity & Invalidation', () => {
  it('invalidates Gate 1 and Gate 2 approvals when an approved reference image is modified', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'reboot-gate1-'));
    try {
      const refFile = join(tempDir, 'ref-v1.png');
      writeFileSync(refFile, 'original-reference-bytes');
      const refHash = hashFile(refFile);
      writeFileSync(join(tempDir, 'hub.glb'), 'approved-model');

      const catalog = {
        assets: [
          {
            id: 'central-hub',
            disposable: false,
            status: 'Game Ready',
            approvals: {
              reference: { approved: true, refPath: 'ref-v1.png', refSha256: refHash },
              model: {
                approved: true,
                revisionId: 'rev_1',
                artifactHashes: { 'hub.glb': hashFile(join(tempDir, 'hub.glb')) },
              },
            },
            references: { active: { path: 'ref-v1.png', sha256: refHash } },
            revisions: [{ revisionId: 'rev_1', modelPath: 'hub.glb', renderPaths: [] }],
            kiln: { activeRevisionId: 'rev_1', sourcePath: null },
            updatedAt: '',
          },
        ],
      };

      expect(verifyAssetApprovals(catalog.assets[0], tempDir)).toHaveLength(0);

      // Modify the reference image on disk -> must invalidate Gate 1 AND Gate 2!
      writeFileSync(refFile, 'modified-reference-bytes');
      const invalidated = invalidateStaleApprovals(catalog, tempDir);

      expect(invalidated).toHaveLength(1);
      expect(catalog.assets[0].approvals.reference.approved).toBe(false);
      expect(catalog.assets[0].approvals.model.approved).toBe(false);
      expect(catalog.assets[0].status).toBe('Awaiting Reference Approval');
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('invalidates Gate 2 approval when an approved model source or revision changes', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'reboot-gate2-'));
    try {
      const refFile = join(tempDir, 'ref-v1.png');
      const srcFile = join(tempDir, 'hub.kiln.js');
      writeFileSync(refFile, 'approved-ref');
      writeFileSync(srcFile, 'const v = 1;');
      writeFileSync(join(tempDir, 'hub.glb'), 'approved-model');

      const catalog = {
        assets: [
          {
            id: 'central-hub',
            disposable: false,
            status: 'Model Approved',
            approvals: {
              reference: { approved: true, refPath: 'ref-v1.png', refSha256: hashFile(refFile) },
              model: {
                approved: true,
                revisionId: 'rev_1',
                artifactHashes: {
                  'hub.glb': hashFile(join(tempDir, 'hub.glb')),
                  'hub.kiln.js': hashFile(srcFile),
                },
              },
            },
            references: { active: { path: 'ref-v1.png', sha256: hashFile(refFile) } },
            revisions: [
              { revisionId: 'rev_1', modelPath: 'hub.glb', sourcePath: 'hub.kiln.js', renderPaths: [] },
            ],
            kiln: { activeRevisionId: 'rev_1', sourcePath: 'hub.kiln.js' },
            updatedAt: '',
          },
        ],
      };

      expect(verifyAssetApprovals(catalog.assets[0], tempDir)).toHaveLength(0);

      // Modify the model source on disk -> must invalidate Gate 2 while keeping Gate 1 intact!
      writeFileSync(srcFile, 'const v = 2;');
      const invalidated = invalidateStaleApprovals(catalog, tempDir);

      expect(invalidated).toHaveLength(1);
      expect(catalog.assets[0].approvals.reference.approved).toBe(true);
      expect(catalog.assets[0].approvals.model.approved).toBe(false);
      expect(catalog.assets[0].status).toBe('Awaiting Model Approval');
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
