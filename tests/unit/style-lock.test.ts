import { describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hashFile } from '../../scripts/asset-catalog.mjs';

const ROOT = process.cwd();

describe('Visual Style Lock', () => {
  it('matches live SHA-256 hashes for all 3 master references and locked style standards', () => {
    const lock = JSON.parse(readFileSync(join(ROOT, 'docs/style/style-lock.json'), 'utf8'));
    expect(lock.locked).toBe(true);
    expect(lock.masterReferences).toHaveLength(3);
    expect(lock.lockedStandards).toHaveLength(3);

    for (const item of [...lock.masterReferences, ...lock.lockedStandards]) {
      const abs = join(ROOT, item.path);
      expect(existsSync(abs), `Locked file missing: ${item.path}`).toBe(true);
      expect(hashFile(abs), `Hash mismatch for ${item.path}`).toBe(item.sha256);
    }
  });

  it('detects unauthorized modification of a locked file via hash comparison', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'reboot-style-lock-'));
    try {
      const file = join(tempDir, 'tokens.json');
      writeFileSync(file, '{"palette":{"safety-amber":"#E09F2D"}}');
      const lockedHash = hashFile(file);

      // Unauthorized modification
      writeFileSync(file, '{"palette":{"safety-amber":"#FF00FF"}}');
      expect(hashFile(file)).not.toBe(lockedHash);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
