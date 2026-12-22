import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createWriteStream} from 'node:fs';
import {appendFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve, join} from 'node:path';
import {Transform, Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {verify} from './release-bundle.mjs';

export const REPOSITORY = 'YuriyEmelyanov/Hexcrawl';
export const REQUIRED_JOBS = ['build', 'types', 'check', 'browser', 'world-random',
  'browser-editor', 'browser-workspace', 'browser-crows', 'browser-transport', 'promotion-dry-run', 'release-ready'];
const API = 'https://api.github.com/repos/' + REPOSITORY;
const PUBLIC_SITE = 'https://app.hexcrawl.ru';
const WORKFLOW = '.github/workflows/check.yml';
const sha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const digest = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const positive = value => Number.isSafeInteger(value) && value > 0;
const hash = body => createHash('sha256').update(body).digest('hex');
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const repoMatches = repo => repo?.full_name === REPOSITORY;
const sameSequence = (actual, expected) =>
  Array.isArray(actual) && actual.length === expected.length && actual.every((value, i) => value === expected[i]);
const fail = message => { throw new Error(message); };

export function validateReceipt(receipt, prNumber) {
  assert.ok(isRecord(receipt), 'Release receipt must be an object');
  assert.equal(receipt.schema_version, 1, 'Unknown release receipt schema');
  assert.equal(receipt.repository, REPOSITORY, 'Receipt belongs to another repository');
  assert.equal(receipt.pr_number, prNumber, 'Receipt is for another PR or release kind');
  for (const key of ['checkout_sha', 'checkout_tree', 'head_sha']) {
    assert.ok(sha(receipt[key]), 'Invalid receipt ' + key);
  }
  assert.ok(prNumber === null ? receipt.base_sha === null : sha(receipt.base_sha), 'Invalid receipt base SHA');
  for (const key of ['workflow_run_id', 'workflow_run_attempt', 'artifact_id']) {
    assert.ok(positive(receipt[key]), 'Invalid receipt ' + key);
  }
  assert.ok(digest(receipt.artifact_digest), 'Missing exact Actions artifact SHA256 digest');
  assert.ok(/^sha256:[a-f0-9]{64}$/.test(receipt.manifest_digest ?? ''), 'Missing exact staged manifest digest');
  assert.ok(isRecord(receipt.stand) && positive(receipt.stand.version)
    && typeof receipt.stand.deployment_id === 'string' && /^appgdep_[A-Za-z0-9]+$/.test(receipt.stand.deployment_id),
    'Missing private stand deployment and version');
  assert.equal(receipt.approval?.by, 'YuriyEmelyanov', 'Missing owner release acceptance');
  assert.ok(typeof receipt.approval.at === 'string'
    && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(receipt.approval.at)
    && Number.isFinite(Date.parse(receipt.approval.at)), 'Invalid owner approval time');
  return receipt;
}

export async function assertCurrent(get, current) {
  assert.ok(sha(current), 'Expected an exact main commit');
  const actual = await get('/git/ref/heads/main');
  assert.equal(actual?.object?.sha, current, 'Main moved; this release has not been published');
}

// Both invocation paths find a fixed receipt in the same repository. No
// candidate-provided path, workflow name, or executable code is used.
export async function decide(get, {event, current, receiptKey}) {
  await assertCurrent(get, current);
  const production = await get('/git/commits/' + current);
  assert.equal(production.sha, current);
  assert.ok(sha(production.tree?.sha), 'Missing current main tree');
  let pr = null;
  let key;
  if (event === 'push') {
    const associated = await get('/commits/' + current + '/pulls?per_page=100');
    assert.ok(Array.isArray(associated) && associated.length > 0 && associated.length < 100,
      'No unambiguous merged PR for this push');
    const possible = [...new Set(associated.filter(row => positive(row?.number) &&
      (row.merge_commit_sha === current || row.merge_commit_sha == null)).map(row => row.number))];
    assert.ok(possible.length > 0 && possible.length <= 15, 'No bounded set of PRs for this exact main commit');
    const exact = (await Promise.all(possible.map(async number => {
      const row = await get('/pulls/' + number);
      assert.equal(row.number, number);
      return row;
    }))).filter(row => row.merged && row.merge_commit_sha === current);
    assert.equal(exact.length, 1, 'No unique merged PR for this exact main commit');
    pr = exact[0];
    assert.ok(pr.merged && pr.merged_at && pr.merge_commit_sha === current &&
      pr.base?.ref === 'main' && repoMatches(pr.base?.repo) && repoMatches(pr.head?.repo),
      'Not a verified same-repository PR merge into main');
    key = 'pr-' + pr.number;
  } else if (event === 'workflow_dispatch') {
    key = 'main-' + current;
    assert.equal(receiptKey, key, 'Manual promotion requires main-<current full main SHA>');
  } else {
    fail('Production promotion only runs on a main push or explicit dispatch');
  }

  const operations = (await get('/git/ref/heads/agent-operations'))?.object?.sha;
  assert.ok(sha(operations), 'Cannot pin approval branch');
  const location = '/contents/agent-work/releases/approved/' + key + '.json?ref=' + operations;
  const entry = await get(location);
  assert.ok(entry?.type === 'file' && entry.encoding === 'base64' && typeof entry.content === 'string'
    && entry.content.length <= 32_000, 'Cannot read approved release receipt');
  const receipt = validateReceipt(JSON.parse(Buffer.from(entry.content, 'base64').toString('utf8')), pr?.number ?? null);
  assert.equal(receipt.checkout_tree, production.tree.sha, 'Staged tree differs from main');
  if (pr) {
    assert.equal(receipt.head_sha, pr.head.sha, 'PR head changed after staging');
    assert.equal(receipt.base_sha, production.parents?.[0]?.sha, 'Main base changed after staging');
    assert.ok(Date.parse(receipt.approval.at) <= Date.parse(pr.merged_at), 'Approval postdates the PR merge');
    const candidate = await get('/git/commits/' + receipt.checkout_sha);
    assert.equal(candidate.sha, receipt.checkout_sha, 'GitHub did not resolve the exact staged merge checkout');
    assert.equal(candidate.tree?.sha, receipt.checkout_tree, 'Staged merge checkout tree differs');
    assert.ok(sameSequence(candidate.parents?.map(parent => parent.sha), [receipt.base_sha, receipt.head_sha]),
      'Staged checkout is not the exact test merge of this PR and base');
  } else {
    assert.equal(receipt.checkout_sha, current, 'Manual candidate is not this main commit');
    assert.equal(receipt.head_sha, current, 'Manual candidate has a stale main head');
  }

  const source = await get('/actions/workflows/check.yml');
  assert.ok(positive(source?.id) && source.path === WORKFLOW, 'Trusted Check workflow is unavailable');
  const attemptPath = '/actions/runs/' + receipt.workflow_run_id + '/attempts/' + receipt.workflow_run_attempt;
  const run = await get(attemptPath);
  const sourceEvent = pr ? 'pull_request' : 'workflow_dispatch';
  assert.ok(run?.id === receipt.workflow_run_id && run.run_attempt === receipt.workflow_run_attempt &&
    run.workflow_id === source.id && typeof run.path === 'string' && run.path.split('@')[0] === WORKFLOW &&
    run.event === sourceEvent && run.status === 'completed' && run.conclusion === 'success' &&
    repoMatches(run.repository) && repoMatches(run.head_repository) &&
    [receipt.head_sha, receipt.checkout_sha].includes(run.head_sha),
    'Candidate is not a successful attempt of this repository’s Check workflow');
  if (pr && run.pull_requests?.length) {
    assert.ok(run.pull_requests.some(row => row.number === pr.number), 'Check run was associated with another PR');
  }
  if (!pr) assert.equal(run.head_branch, 'main', 'Manual candidate was not run on main');

  const jobPage = await get(attemptPath + '/jobs?per_page=100');
  assert.ok(Array.isArray(jobPage?.jobs) && jobPage.total_count === jobPage.jobs.length,
    'Cannot prove completeness of candidate job list');
  for (const name of REQUIRED_JOBS) {
    const matches = jobPage.jobs.filter(job => job.name === name);
    assert.equal(matches.length, 1, 'Missing or duplicate required Check job: ' + name);
    assert.equal(matches[0].status, 'completed', 'Required Check job did not finish: ' + name);
    assert.equal(matches[0].conclusion, 'success', 'Required Check job did not pass: ' + name);
  }
  const artifacts = await get('/actions/runs/' + receipt.workflow_run_id + '/artifacts?per_page=100');
  assert.ok(Array.isArray(artifacts?.artifacts) && artifacts.total_count === artifacts.artifacts.length,
    'Cannot verify candidate artifact list');
  const artifact = artifacts.artifacts.find(row => row.id === receipt.artifact_id);
  const expectedName = 'hexcrawl-release-' + receipt.workflow_run_id + '-' + receipt.workflow_run_attempt;
  assert.ok(artifact && artifact.name === expectedName && artifact.expired === false &&
    artifact.digest === receipt.artifact_digest, 'Approved artifact is absent, expired, or has a different digest');
  const expected = {
    schema_version: 1, repository: REPOSITORY, event: sourceEvent, pr_number: receipt.pr_number,
    checkout_sha: receipt.checkout_sha, checkout_tree: receipt.checkout_tree,
    base_sha: receipt.base_sha, head_sha: receipt.head_sha,
    workflow_run_id: receipt.workflow_run_id, workflow_run_attempt: receipt.workflow_run_attempt,
  };
  return {receipt, expected, operations, key};
}

function client(token) {
  assert.ok(typeof token === 'string' && token.length, 'Missing GitHub read token');
  async function request(path) {
    return fetch(API + path, {redirect: 'manual', signal: AbortSignal.timeout(20_000),
      headers: {authorization: 'Bearer ' + token, accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28'}});
  }
  async function get(path) {
    const response = await request(path);
    if (!response.ok) fail('GitHub API ' + response.status + ' for ' + path);
    return response.json();
  }
  async function download(artifactId, output, expectedDigest) {
    assert.ok(positive(artifactId) && digest(expectedDigest), 'Invalid artifact ID or digest');
    let response = await request('/actions/artifacts/' + artifactId + '/zip');
    if (response.status === 302) {
      const location = new URL(response.headers.get('location'));
      assert.ok(location.protocol === 'https:' && !location.username && !location.password,
        'Invalid artifact storage redirect');
      // Deliberately do not forward GITHUB_TOKEN to artifact object storage.
      response = await fetch(location, {redirect: 'error', signal: AbortSignal.timeout(120_000)});
    }
    assert.ok(response.ok && response.body, 'Could not download approved artifact');
    const checksum = createHash('sha256');
    let bytes = 0;
    await pipeline(Readable.fromWeb(response.body), new Transform({
      transform(chunk, _encoding, done) {
        bytes += chunk.length;
        if (bytes > 950_000_000) return done(new Error('Artifact exceeds download limits'));
        checksum.update(chunk);
        done(null, chunk);
      },
    }), createWriteStream(output, {flags: 'wx', mode: 0o600}));
    assert.equal('sha256:' + checksum.digest('hex'), expectedDigest, 'Downloaded artifact digest differs from approved ZIP');
  }
  return {get, download};
}

function context(env = process.env) {
  assert.equal(env.GITHUB_REPOSITORY, REPOSITORY, 'Not the production repository');
  assert.equal(env.GITHUB_REF, 'refs/heads/main', 'Not the protected main ref');
  assert.ok(sha(env.GITHUB_SHA), 'Missing exact main commit');
  const current = execFileSync('git', ['rev-parse', 'HEAD'], {encoding: 'utf8'}).trim();
  assert.equal(current, env.GITHUB_SHA, 'Local promotion scripts are not from this main checkout');
  return {event: env.GITHUB_EVENT_NAME, current, receiptKey: env.RELEASE_RECEIPT};
}

function smokePaths(html, page) {
  const re = /\b(?:src|href)=["'](\/assets\/[a-zA-Z0-9._/-]+\.(?:css|js))["']/g;
  const paths = [...new Set([...html.matchAll(re)].map(match => match[1]))];
  const prefix = page === 'index.html' ? '/assets/editor-' : '/assets/player-';
  assert.ok(paths.some(path => path.startsWith(prefix) && path.endsWith('.js')),
    'Missing production entry module for ' + page);
  return paths.map(path => path.slice(1));
}

export async function makeSmoke(bundle, manifest) {
  const paths = new Set(['index.html', 'vtt-play.html']);
  for (const page of [...paths]) {
    const html = await readFile(join(bundle, 'dist', page), 'utf8');
    for (const path of smokePaths(html, page)) paths.add(path);
  }
  return [...paths].sort().map(path => {
    const entry = manifest.files.find(file => file.path === path);
    assert.ok(entry, 'No approved digest for ' + path);
    return entry;
  });
}

async function prepare(destination) {
  const args = context();
  const api = client(process.env.GH_TOKEN);
  const {receipt, expected, operations, key} = await decide(api.get, args);
  await mkdir(destination, {mode: 0o700});
  const archive = join(destination, 'download.zip');
  const bundle = join(destination, 'bundle');
  await api.download(receipt.artifact_id, archive, receipt.artifact_digest);
  execFileSync('python3', [fileURLToPath(new URL('./extract-release-zip.py', import.meta.url)), archive, bundle],
    {stdio: 'inherit'});
  const manifest = await verify(bundle, expected);
  const bytes = await readFile(join(bundle, 'manifest.json'));
  assert.equal('sha256:' + hash(bytes), receipt.manifest_digest, 'Bundle is not the one verified on the private stand');
  const files = await makeSmoke(bundle, manifest);
  await writeFile(join(destination, 'smoke.json'), JSON.stringify({files, main: args.current, artifact: receipt.artifact_id,
    approval_ref_sha: operations, approval_key: key}, null, 2) + '\n', {flag: 'wx'});
  await assertCurrent(api.get, args.current);
  const summary = '### Approved Pages artifact\n\n' +
    '- Main: ' + args.current + '\n- Source run/attempt: ' + receipt.workflow_run_id + '/' + receipt.workflow_run_attempt +
    '\n- Artifact: ' + receipt.artifact_id + ' (' + receipt.artifact_digest + ')\n- Private stand: v' +
    receipt.stand.version + ' (' + receipt.stand.deployment_id + ')\n- Approval receipt: ' + key + ' at ' + operations +
    '\n- Exact checked app tree: ' + receipt.checkout_tree + '\n';
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
  console.log(summary);
}

async function fetchPublic(path, maxSize) {
  assert.ok(path === 'index.html' || path === 'vtt-play.html' ||
    /^assets\/[a-zA-Z0-9._/-]+\.(css|js)$/.test(path), 'Invalid smoke path');
  assert.ok(path.split('/').every(part => !['', '.', '..'].includes(part)), 'Unsafe smoke path');
  const url = new URL(path === 'index.html' ? '/' : '/' + path, PUBLIC_SITE);
  url.searchParams.set('deploymentCheck', String(Date.now()));
  let response = await fetch(url, {redirect: 'manual', signal: AbortSignal.timeout(12_000)});
  if ([301, 302, 307, 308].includes(response.status)) {
    const next = new URL(response.headers.get('location'), url);
    assert.equal(next.origin, url.origin, 'Public smoke unexpectedly redirected to another origin');
    response = await fetch(next, {redirect: 'error', signal: AbortSignal.timeout(12_000)});
  }
  assert.equal(response.status, 200, path + ' did not load from production');
  const checksum = createHash('sha256');
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    assert.ok(size <= maxSize, path + ' returned unexpected public payload size');
    checksum.update(chunk);
  }
  return {size, sha256: checksum.digest('hex')};
}

async function smoke(receiptPath) {
  const {files, main, artifact} = JSON.parse(await readFile(receiptPath, 'utf8'));
  assert.ok(sha(main) && positive(artifact) && Array.isArray(files) &&
    files.some(entry => entry.path === 'index.html') && files.some(entry => entry.path === 'vtt-play.html'),
    'Incomplete public smoke manifest');
  let last;
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      await Promise.all(files.map(async ({path, size, sha256}) => {
        assert.ok(positive(size) && /^[a-f0-9]{64}$/.test(sha256), 'Invalid expected public content');
        const actual = await fetchPublic(path, size);
        assert.equal(actual.size, size, 'Public byte count differs: ' + path);
        assert.equal(actual.sha256, sha256, 'Public digest differs: ' + path);
      }));
      console.log('Verified production editor, player, and ' + (files.length - 2) +
        ' directly referenced assets for artifact ' + artifact + ' (' + main + ').');
      return;
    } catch (error) {
      last = error;
      if (attempt < 7) await delay(6_000);
    }
  }
  throw last;
}

async function main() {
  const [mode, path] = process.argv.slice(2);
  if (mode === 'prepare' && path) return prepare(resolve(path));
  if (mode === 'current' && !path) return assertCurrent(client(process.env.GH_TOKEN).get, context().current);
  if (mode === 'smoke' && path) return smoke(resolve(path));
  fail('usage: promote-release.mjs prepare <new-dir> | current | smoke <smoke.json>');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    await main();
  } catch (error) {
    console.error(error.message);
    if (process.argv[2] === 'prepare') {
      console.error('Nothing published. Use Check on the current main to prepare a fresh artifact; ' +
        'verify it on the private stand, record owner approval as main-<SHA>.json, ' +
        'then manually run Deploy to GitHub Pages on main with the matching receipt key.');
    }
    process.exitCode = 1;
  }
}
