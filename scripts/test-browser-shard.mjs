import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

// Keep the full npm suite canonical; every command is assigned exactly once.
const root = new URL('../', import.meta.url);
const [indexText, countText, mode] = process.argv.slice(2);
const index = Number(indexText), count = Number(countText);
assert.ok(Number.isInteger(index) && Number.isInteger(count) && count > 0 && index >= 1 && index <= count);
assert.ok(mode === undefined || mode === '--list');
const suite = JSON.parse(readFileSync(new URL('package.json', root), 'utf8')).scripts['test:browser'];
const commands = suite.split(' && ');
assert.ok(commands.length >= count);
assert.equal(new Set(commands).size, commands.length, 'Duplicate browser command');
for (const command of commands) {
  assert.match(command, /^node test\/browser\/[A-Za-z0-9._-]+\.mjs(?: --[A-Za-z0-9_-]+)*$/, 'Unrecognized browser command; update the shard runner, do not omit it');
  assert.ok(existsSync(new URL(command.split(' ')[1], root)), 'Missing browser script: ' + command);
}
const start = Math.floor(commands.length * (index - 1) / count);
const end = Math.floor(commands.length * index / count);
const slice = commands.slice(start, end);
if (mode === '--list') console.log(JSON.stringify(slice));
else {
  console.log(`Browser shard ${index}/${count}: commands ${start + 1}–${end} of ${commands.length}`);
  let failures = 0;
  for (const command of slice) {
    console.log(`>>> ${command}`);
    const result = spawnSync(process.execPath, command.split(' ').slice(1), { cwd: fileURLToPath(root), stdio: 'inherit' });
    if (result.error || result.status !== 0 || result.signal) {
      console.error(`Browser command failed: ${command} (${result.error ?? result.signal ?? result.status})`);
      failures++;
    }
  }
  console.log(`Browser shard ${index}/${count}: ${slice.length - failures}/${slice.length} passed`);
  if (failures) process.exitCode = 1;
}
