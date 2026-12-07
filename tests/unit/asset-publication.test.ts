import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

it('publishes only the reviewed import and keeps the release intact during a re-import', () => {
  const tempRoot = join(process.cwd(), '.kiln', 'tmp');
  mkdirSync(tempRoot, { recursive: true });
  const workspace = mkdtempSync(join(tempRoot, 'publication-'));
  const copy = (path: string) => {
    const target = join(workspace, path);
    mkdirSync(join(target, '..'), { recursive: true });
    copyFileSync(path, target);
  };
  const read = (path: string) => JSON.parse(readFileSync(join(workspace, path), 'utf8'));
  const run = (script: string, ...args: string[]) =>
    execFileSync(process.execPath, [join(workspace, 'scripts', script + '.mjs'), ...args], {
      cwd: workspace,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });

  try {
    for (const path of ['scripts/asset-catalog.mjs', 'scripts/asset-pipeline.mjs', 'src/style/tokens.json'])
      copy(path);
    const input = join(process.cwd(), 'public/models/test-validation-crate.glb');
    const catalogPath = 'assets/catalog/asset-catalog.json';
    const manifestPath = 'src/assets/assetManifest.json';
    mkdirSync(join(workspace, 'assets/catalog'), { recursive: true });
    writeFileSync(join(workspace, catalogPath), JSON.stringify({ assets: [] }));

    const importCandidate = () =>
      run(
        'asset-pipeline',
        'import-pack',
        input,
        '--id',
        'crate',
        '--name',
        'Crate',
        '--category',
        'small-prop',
        '--source-pack',
        'Fixture',
        '--license',
        'CC0',
        '--scale',
        '2',
        '--center-ground',
      );
    importCandidate();
    const candidate = read(catalogPath).assets[0];
    const revisionId = candidate.kiln.activeRevisionId;
    expect(candidate.status).toBe('Awaiting Model Approval');
    expect(existsSync(join(workspace, manifestPath))).toBe(false);
    expect(() => run('asset-catalog', 'approve-model', 'crate', 'unknown')).toThrow(
      /Unknown or inactive revision/,
    );
    expect(() => run('asset-pipeline', 'ingest', 'crate')).toThrow(/GATE 2 BLOCKED/);

    run('asset-catalog', 'approve-model', 'crate', revisionId);
    run('asset-pipeline', 'ingest', 'crate');
    const manifest = read(manifestPath);
    const releasedFile = join(workspace, 'public', manifest.assets[0].file);
    const releasedBytes = readFileSync(releasedFile);
    expect(manifest.assets[0].kiln.revisionId).toBe(revisionId);
    expect(read(catalogPath).assets[0].status).toBe('Game Ready');

    importCandidate();
    const replacement = read(catalogPath).assets[0];
    expect(replacement.kiln.activeRevisionId).not.toBe(revisionId);
    expect(replacement.approvals.model.approved).toBe(false);
    expect(replacement.export.publicUrl).not.toBe(manifest.assets[0].file);
    expect(read(manifestPath)).toEqual(manifest);
    expect(readFileSync(releasedFile).equals(releasedBytes)).toBe(true);

    run('asset-catalog', 'approve-model', 'crate', replacement.kiln.activeRevisionId);
    writeFileSync(join(workspace, 'public', replacement.export.publicUrl), 'different review bytes');
    expect(() => run('asset-pipeline', 'ingest', 'crate')).toThrow(/APPROVAL INVALIDATED/);
    expect(read(manifestPath)).toEqual(manifest);
    expect(readFileSync(releasedFile).equals(releasedBytes)).toBe(true);
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
}, 20_000);
