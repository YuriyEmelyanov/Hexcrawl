import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync, spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {assertCurrent, decide, REPOSITORY, REQUIRED_JOBS} from '../scripts/ci/promote-release.mjs';

const main = 'a'.repeat(40), base = 'b'.repeat(40), head = 'c'.repeat(40), checkout = 'd'.repeat(40);
const tree = 'e'.repeat(40), operations = 'f'.repeat(40);
const repo = {full_name: REPOSITORY};
const artifactDigest = 'sha256:' + '3'.repeat(64), manifestDigest = 'sha256:' + '4'.repeat(64);
const attempt = '/actions/runs/201/attempts/1';
const artifactList = '/actions/runs/201/artifacts?per_page=100';
const list = '/commits/' + main + '/pulls?per_page=100';
const mainRef = '/git/ref/heads/main';

function fixture(manual = false) {
  const key = manual ? 'main-' + main : 'pr-557';
  const contents = '/contents/agent-work/releases/approved/' + key + '.json?ref=' + operations;
  const receipt = {
    schema_version: 1, repository: REPOSITORY, pr_number: manual ? null : 557,
    checkout_sha: manual ? main : checkout, base_sha: manual ? null : base,
    head_sha: manual ? main : head, checkout_tree: tree,
    workflow_run_id: 201, workflow_run_attempt: 1, artifact_id: 501,
    artifact_digest: artifactDigest, manifest_digest: manifestDigest,
    stand: {deployment_id: 'appgdep_fixture123', version: 110},
    approval: {by: 'YuriyEmelyanov', at: '2026-12-22T11:38:00Z'},
  };
  const expectedPR = {
    number: 557, merged: true, merge_commit_sha: main, merged_at: '2026-12-22T11:51:35Z',
    base: {ref: 'main', repo}, head: {sha: head, repo},
  };
  const response = {
    [mainRef]: {object: {sha: main}},
    ['/git/commits/' + main]: {sha: main, tree: {sha: tree}, parents: [{sha: base}]},
    ['/git/commits/' + checkout]: {sha: checkout, tree: {sha: tree}, parents: [{sha: base}, {sha: head}]},
    [list]: [{number: 557, merge_commit_sha: main}],
    '/pulls/557': expectedPR,
    '/git/ref/heads/agent-operations': {object: {sha: operations}},
    '/actions/workflows/check.yml': {id: 42, path: '.github/workflows/check.yml'},
    [attempt]: {
      id: 201, run_attempt: 1, workflow_id: 42, path: '.github/workflows/check.yml',
      event: manual ? 'workflow_dispatch' : 'pull_request', status: 'completed', conclusion: 'success',
      repository: repo, head_repository: repo, head_sha: manual ? main : head, head_branch: manual ? 'main' : 'feature',
      pull_requests: manual ? [] : [{number: 557}],
    },
    [attempt + '/jobs?per_page=100']: {total_count: REQUIRED_JOBS.length,
      jobs: REQUIRED_JOBS.map(name => ({name, status: 'completed', conclusion: 'success'}))},
    [artifactList]: {total_count: 1, artifacts: [{
      id: 501, name: 'hexcrawl-release-201-1', expired: false, digest: artifactDigest,
    }]},
  };
  function updateReceipt(value = receipt) {
    response[contents] = {type: 'file', encoding: 'base64', content: Buffer.from(JSON.stringify(value)).toString('base64')};
  }
  updateReceipt();
  return {receipt, response, contents, updateReceipt,
    run(options = {}) {
      return decide(async path => {
        if (!Object.hasOwn(response, path)) throw new Error('GitHub API 404 for ' + path);
        return response[path];
      }, {event: manual ? 'workflow_dispatch' : 'push', current: main, receiptKey: manual ? key : '', ...options});
    }};
}

test('squash: run head differs from tested checkout and actual main, tree and exact parents agree', async () => {
  const {expected, receipt, key} = await fixture().run();
  assert.equal(expected.checkout_sha, checkout);
  assert.equal(expected.head_sha, head);
  assert.equal(expected.checkout_tree, tree);
  assert.equal(receipt.artifact_id, 501);
  assert.equal(key, 'pr-557');
});

test('API association is not the checkout proof; detailed PR and Git validation still required', async () => {
  const f = fixture();
  f.response[list] = [{number: 557}];
  f.response[attempt].pull_requests = [];
  assert.equal((await f.run()).expected.checkout_sha, checkout);
  f.response['/git/commits/' + checkout].parents.reverse();
  await assert.rejects(f.run(), /exact test merge/);
});

test('direct push, missing receipt and changed main do not use an older artifact', async () => {
  const direct = fixture(); direct.response[list] = [];
  await assert.rejects(direct.run(), /merged PR/);
  const missing = fixture(); delete missing.response[missing.contents];
  await assert.rejects(missing.run(), /404/);
  const stale = fixture(); stale.response[mainRef].object.sha = base;
  await assert.rejects(stale.run(), /Main moved/);
  await assert.rejects(assertCurrent(async () => ({object: {sha: base}}), main), /Main moved/);
});

test('manual fresh main candidate requires exact main key, SHA and event', async () => {
  const f = fixture(true);
  assert.equal((await f.run()).key, 'main-' + main);
  await assert.rejects(f.run({receiptKey: 'pr-557'}), /Manual promotion/);
  f.response[attempt].event = 'pull_request';
  await assert.rejects(f.run(), /successful attempt/);
});

test('changed tree, base and head each reject stale acceptance', async () => {
  const changedTree = fixture();
  changedTree.response['/git/commits/' + main].tree.sha = base;
  await assert.rejects(changedTree.run(), /Staged tree/);
  const changedBase = fixture();
  changedBase.response['/git/commits/' + main].parents[0].sha = main;
  await assert.rejects(changedBase.run(), /Main base changed/);
  const changedHead = fixture();
  changedHead.response['/pulls/557'].head.sha = main;
  await assert.rejects(changedHead.run(), /PR head changed/);
});

test('wrong workflow, attempt, fork and failed source are not eligible', async () => {
  for (const changes of [{workflow_id: 2}, {run_attempt: 2},
    {head_repository: {full_name: 'example-fork/Hexcrawl'}}, {event: 'pull_request_target'},
    {conclusion: 'failure'}, {status: 'in_progress'}]) {
    const f = fixture();
    Object.assign(f.response[attempt], changes);
    await assert.rejects(f.run(), /successful attempt/);
  }
  const f = fixture();
  f.response['/pulls/557'].head.repo = {full_name: 'example-fork/Hexcrawl'};
  await assert.rejects(f.run(), /same-repository/);
});

test('a successful parent run does not excuse a skipped, absent or duplicated shard', async () => {
  for (const mutation of [jobs => {jobs[0].conclusion = 'skipped';}, jobs => jobs.shift(),
    jobs => jobs.push({...jobs[0]})]) {
    const f = fixture();
    const page = f.response[attempt + '/jobs?per_page=100'];
    mutation(page.jobs);
    page.total_count = page.jobs.length;
    await assert.rejects(f.run(), /required Check job|required Check job|Required Check job/);
  }
});

test('approval must match the stage deployment, immutable artifact and time before merge', async () => {
  for (const changes of [{artifact_id: 502}, {artifact_digest: manifestDigest}, {stand: {}},
    {approval: {by: 'someone', at: '2026-12-22T11:38:00Z'}},
    {approval: {by: 'YuriyEmelyanov', at: '2026-12-22T11:52:00Z'}}]) {
    const f = fixture();
    f.updateReceipt({...f.receipt, ...changes});
    await assert.rejects(f.run(), /Approved artifact|private stand|owner release acceptance|postdates/);
  }
  const f = fixture();
  f.response[artifactList].artifacts[0].expired = true;
  await assert.rejects(f.run(), /expired/);
});

test('artifact extraction admits exact hidden files and rejects path tricks, extra files and symlinks', async () => {
  const baseDir = await mkdtemp(join(tmpdir(), 'hx-release-zip-'));
  const extractor = fileURLToPath(new URL('../scripts/ci/extract-release-zip.py', import.meta.url));
  try {
    for (const [i, extra] of [null, '../overwrite', 'extra', 'dist/nested/../overwrite',
      'dist/index.html', 'dist/x\\overwrite', 'dist/link:SPECIAL', 'dist/evil-link'].entries()) {
      const archive = join(baseDir, 'package-' + i + '.zip');
      const target = join(baseDir, 'out-' + i);
      execFileSync('python3', ['-c', [
        'import sys, stat, zipfile, warnings',
        'warnings.filterwarnings("ignore")',
        'with zipfile.ZipFile(sys.argv[1], "w") as z:',
        ' for path in ["manifest.json", "dist/index.html", "dist/vtt-play.html", "dist/.nojekyll"]:',
        '  z.writestr(path, path)',
        ' extra=sys.argv[2]',
        ' if extra == "dist/evil-link":',
        '  f=zipfile.ZipInfo(extra); f.create_system=3; f.external_attr=(stat.S_IFLNK|0o777)<<16; z.writestr(f, "/tmp/outside")',
        ' elif extra: z.writestr(extra, "wrong")',
      ].join('\n'), archive, extra ?? '']);
      const result = spawnSync('python3', [extractor, archive, target], {encoding: 'utf8'});
      if (extra === null) {
        assert.equal(result.status, 0, result.stderr);
        assert.equal(await readFile(join(target, 'dist/.nojekyll'), 'utf8'), 'dist/.nojekyll');
      } else {
        assert.equal(result.status, 1, extra);
        assert.match(result.stderr, /Release ZIP rejected:/);
      }
    }
  } finally { await rm(baseDir, {recursive: true, force: true}); }
});
