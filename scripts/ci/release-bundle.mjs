import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cp, lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const sha = /^[a-f0-9]{40}$/;
const sha256 = /^[a-f0-9]{64}$/;
const positive = value => Number.isSafeInteger(value) && value > 0;
const sorted = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const fields = ['schema_version', 'repository', 'workflow_run_id', 'workflow_run_attempt',
  'checkout_sha', 'checkout_tree', 'event', 'pr_number', 'base_sha', 'head_sha', 'files'];

async function fileInventory(root) {
  assert((await lstat(root)).isDirectory(), 'dist must be a real directory');
  const files = [];
  async function walk(path, prefix) {
    for (const name of await readdir(path)) {
      assert(!/[\\\x00-\x1f\x7f]/.test(name), 'Unsafe artifact filename');
      assert(!['.git', '.github'].includes(name), 'Reserved Pages path');
      const relative = prefix + name;
      const child = join(path, name);
      const stat = await lstat(child);
      if (stat.isDirectory()) await walk(child, relative + '/');
      else {
        assert(stat.isFile() && stat.nlink === 1, 'Artifact entry must be a regular, nonlinked file: ' + relative);
        const bytes = await readFile(child);
        files.push({ path: relative, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
      }
    }
  }
  await walk(root, '');
  return files.sort((a, b) => sorted(a.path, b.path));
}

function metadata(manifest, expected) {
  assert.deepEqual(Object.keys(manifest).sort(), [...fields].sort(), 'Unexpected release manifest fields');
  assert.equal(manifest.schema_version, 1, 'Unexpected release manifest schema');
  assert.match(manifest.repository, /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/);
  for (const key of ['workflow_run_id', 'workflow_run_attempt']) assert(positive(manifest[key]), key);
  for (const key of ['checkout_sha', 'checkout_tree', 'head_sha']) assert.match(manifest[key], sha, key);
  if (manifest.event === 'pull_request') {
    assert(positive(manifest.pr_number), 'Expected PR number');
    assert.match(manifest.base_sha, sha);
  } else {
    assert.equal(manifest.event, 'workflow_dispatch');
    assert.equal(manifest.pr_number, null);
    assert.equal(manifest.base_sha, null);
    assert.equal(manifest.head_sha, manifest.checkout_sha);
  }
  for (const [key, value] of Object.entries(expected)) {
    assert(fields.includes(key) && key !== 'files', 'Unknown expected provenance field: ' + key);
    assert.equal(manifest[key], value, 'Provenance mismatch: ' + key);
  }
}

export async function verify(root, expected = {}) {
  assert((await lstat(root)).isDirectory(), 'Bundle must be a real directory');
  assert.deepEqual((await readdir(root)).sort(), ['dist', 'manifest.json']);
  const path = join(root, 'manifest.json');
  const stat = await lstat(path);
  assert(stat.isFile() && stat.nlink === 1, 'Manifest must be a regular file');
  const manifest = JSON.parse(await readFile(path, 'utf8'));
  metadata(manifest, expected);
  assert(Array.isArray(manifest.files) && manifest.files.length > 0, 'Empty manifest');
  let previous = '';
  for (const entry of manifest.files) {
    assert.deepEqual(Object.keys(entry).sort(), ['path', 'sha256', 'size']);
    assert(typeof entry.path === 'string' && sorted(previous, entry.path) < 0, 'Unsorted/duplicate manifest path');
    assert(Number.isSafeInteger(entry.size) && entry.size >= 0);
    assert.match(entry.sha256, sha256);
    previous = entry.path;
  }
  for (const needed of ['index.html', 'vtt-play.html']) {
    assert(manifest.files.some(x => x.path === needed), 'Missing public entry point: ' + needed);
  }
  assert.deepEqual(await fileInventory(join(root, 'dist')), manifest.files, 'Artifact file set/bytes changed');
  return manifest;
}

async function checkoutMetadata() {
  const env = process.env;
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
  const checkout = git('rev-parse', 'HEAD');
  const tree = git('rev-parse', 'HEAD^{tree}');
  assert.equal(checkout, env.GITHUB_SHA, 'Build checkout differs from the workflow SHA');
  const pr = env.GITHUB_EVENT_NAME === 'pull_request';
  let prNumber = null;
  let base = null;
  let head = checkout;
  if (pr) {
    const event = JSON.parse(await readFile(env.GITHUB_EVENT_PATH, 'utf8'));
    prNumber = event.number;
    base = event.pull_request.base.sha;
    head = event.pull_request.head.sha;
    const parents = git('cat-file', '-p', 'HEAD').split('\n\n')[0]
      .split('\n').filter(line => line.startsWith('parent ')).map(line => line.slice(7));
    assert.deepEqual(parents, [base, head], 'Test the exact GitHub merge candidate for this PR event');
  } else {
    assert.equal(env.GITHUB_EVENT_NAME, 'workflow_dispatch');
    assert.equal(env.GITHUB_REF, 'refs/heads/main', 'Manual canonical build requires main');
  }
  return {
    schema_version: 1, repository: env.GITHUB_REPOSITORY,
    workflow_run_id: Number(env.GITHUB_RUN_ID), workflow_run_attempt: Number(env.GITHUB_RUN_ATTEMPT),
    checkout_sha: checkout, checkout_tree: tree, event: env.GITHUB_EVENT_NAME,
    pr_number: prNumber, base_sha: base, head_sha: head
  };
}

async function create(root, source) {
  const manifest = { ...await checkoutMetadata(), files: await fileInventory(source) };
  metadata(manifest, {});
  await mkdir(root);
  await cp(source, join(root, 'dist'), { recursive: true, errorOnExist: true, force: false });
  await writeFile(join(root, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
  await verify(root);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [command, root, source] = process.argv.slice(2);
  assert(root && ['create', 'verify'].includes(command), 'Usage: release-bundle.mjs create BUNDLE DIST | verify BUNDLE');
  if (command === 'create') {
    assert(source, 'DIST is required');
    await create(resolve(root), resolve(source));
  } else {
    assert(!source || source === '--workflow', 'Use verify BUNDLE [--workflow]');
    await verify(resolve(root), source ? await checkoutMetadata() : {});
  }
  console.log('Verified exact release bundle: ' + root);
}
