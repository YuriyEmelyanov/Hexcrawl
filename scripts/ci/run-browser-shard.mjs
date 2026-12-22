import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const inventory = JSON.parse(readFileSync(new URL('./browser-inventory.json', import.meta.url), 'utf8'));
const ordinaryGroups = ['editor', 'workspace', 'crows'];
const extraGroups = ['transport', 'rng'];
assert.deepEqual(Object.keys(inventory.extra).sort(), [...extraGroups].sort());
const everyFile = [...inventory.ordinary.map(([group, file]) => {
  assert(ordinaryGroups.includes(group), 'Unknown browser shard: ' + group);
  return file;
}), ...Object.values(inventory.extra).flat()];
assert.equal(new Set(everyFile).size, everyFile.length, 'Duplicate browser test');
for (const file of everyFile) {
  assert(/^[a-z0-9][a-z0-9.-]*\.mjs$/.test(file), 'Unexpected browser filename');
  assert(existsSync(new URL('../../test/browser/' + file, import.meta.url)), 'Missing browser test: ' + file);
}
for (const group of ordinaryGroups) {
  assert(inventory.ordinary.some(([g]) => g === group), 'Empty browser shard: ' + group);
}
for (const group of extraGroups) {
  assert(inventory.extra[group].length > 0, 'Empty browser shard: ' + group);
}

const [mode, flag] = process.argv.slice(2);
assert(['all', ...ordinaryGroups, ...extraGroups].includes(mode), 'Specify a valid browser shard or all');
assert(flag === undefined || flag === '--list');
const files = extraGroups.includes(mode) ? inventory.extra[mode] :
  inventory.ordinary.filter(([g]) => mode === 'all' || mode === g).map(([, file]) => file);
let failed = false;
for (const file of files) {
  const script = 'test/browser/' + file;
  console.log((flag === '--list' ? '' : '[browser:' + mode + '] ') + script);
  if (flag === '--list') continue;
  const result = spawnSync(process.execPath, [script], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    if (mode !== 'transport') process.exit(result.status ?? 1);
    failed = true;
  }
}
if (failed) process.exitCode = 1;
