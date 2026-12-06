import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {cpSync, mkdtempSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';

test('Classic graph rejects a transitive browser viewport module and accepts local document names', () => {
  const root = new URL('../', import.meta.url);
  const fixture = mkdtempSync(join(tmpdir(), 'hexcrawl-core-graph-'));
  const copy = path => cpSync(new URL(path, root), join(fixture, path));
  const write = (path, text) => writeFileSync(join(fixture, path), text);
  function check() {
    const run = spawnSync(process.execPath, ['scripts/check-classic-core.mjs'], {cwd:fixture, encoding:'utf8'});
    if (run.error) throw run.error;
    return run;
  }

  try {
    copy('scripts/check-classic-core.mjs');
    copy('src/rendering/viewportRasterCache.ts');
    copy('tsconfig.json');
    symlinkSync(fileURLToPath(new URL('node_modules', root)), join(fixture, 'node_modules'), 'junction');
    write('src/classicRegionRules.ts', 'export {};\n');
    write('src/regionConstruction.ts', 'export {};\n');
    write('src/classicRegionCommand.ts', "export * from './geometry.ts';\n");
    write('src/geometry.ts', 'export const size = (document: {size:number}) => document.size;\n');
    const clean = check();
    assert.equal(clean.status, 0, clean.stderr);

    write('src/geometry.ts', "export {installViewportRasterCache} from './rendering/viewportRasterCache.ts';\n");
    const invalid = check();
    assert.equal(invalid.status, 1, invalid.stdout + invalid.stderr);
    assert.match(invalid.stderr, /viewportRasterCache\.ts:\d+ uses browser UI/);
    assert.match(invalid.stderr, /classicRegionCommand\.ts:1 \[runtime\] → \.\/geometry\.ts\n\s+src\/geometry\.ts:1 \[runtime\] → \.\/rendering\/viewportRasterCache\.ts/);
  } finally {
    rmSync(fixture, {recursive:true, force:true});
  }
});
