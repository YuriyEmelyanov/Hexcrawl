import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, rm, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { verify } from '../scripts/ci/release-bundle.mjs';

const digest = value => createHash('sha256').update(value).digest('hex');
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'hx-ci-bundle-'));
  t.after(() => rm(root, { force: true, recursive: true }));
  const dist = join(root, 'dist');
  await mkdir(dist);
  const contents = { '.hidden': 'retained', 'index.html': 'editor', 'vtt-play.html': 'player' };
  for (const [path, value] of Object.entries(contents)) await writeFile(join(dist, path), value);
  const manifest = {schema_version:1, repository:'YuriyEmelyanov/Hexcrawl', workflow_run_id:123,
    workflow_run_attempt:1, checkout_sha:'a'.repeat(40), checkout_tree:'b'.repeat(40), event:'pull_request',
    pr_number:557,base_sha:'c'.repeat(40),head_sha:'d'.repeat(40),
    files:Object.entries(contents).map(([path,value])=>({path,size:Buffer.byteLength(value),sha256:digest(value)}))};
  const writeManifest = () => writeFile(join(root,'manifest.json'), JSON.stringify(manifest));
  await writeManifest();
  return {root,dist,manifest,writeManifest};
}

test('canonical release bundle validates exact files including dotfiles and binds workflow identity', async t => {
  const {root,manifest}=await fixture(t);
  assert.deepEqual(await verify(root,{workflow_run_id:123,checkout_tree:'b'.repeat(40),pr_number:557}),manifest);
  await assert.rejects(verify(root,{workflow_run_attempt:2}),/Provenance mismatch/);
});
test('changed bytes, unexpected and missing files must block release', async t => {
  const {root,dist}=await fixture(t);
  await writeFile(join(dist,'index.html'),'tampered');
  await assert.rejects(verify(root),/file set\/bytes changed/);
  await writeFile(join(dist,'index.html'),'editor');
  await writeFile(join(dist,'.extra'),'injected');
  await assert.rejects(verify(root),/file set\/bytes changed/);
  await rm(join(dist,'.extra'));
  await rm(join(dist,'vtt-play.html'));
  await assert.rejects(verify(root),/file set\/bytes changed/);
});
test('linked objects, malformed manifest and duplicate entries must block release', async t => {
  const {root,dist,manifest,writeManifest}=await fixture(t);
  await symlink(join(dist,'index.html'),join(dist,'link'));
  await assert.rejects(verify(root),/regular, nonlinked file/);
  await rm(join(dist,'link'));
  manifest.files.splice(1,0,manifest.files[0]);
  await writeManifest();
  await assert.rejects(verify(root),/duplicate manifest path/);
  manifest.files.shift();
  manifest.workflow_run_id=0;
  await writeManifest();
  await assert.rejects(verify(root),/workflow_run_id/);
});

test('Pages tar compares all packaged bytes, including ordinary hidden files', async t => {
  const {root,dist}=await fixture(t);
  const { execFileSync }=await import('node:child_process');
  const tar=join(root,'pages.tar');
  const script=new URL('../scripts/ci/verify-pages-tar.py',import.meta.url);
  const pack=()=>execFileSync('tar',['--directory',dist,'-cf',tar,'.']);
  const check=()=>execFileSync('python3',[script.pathname,tar,join(root,'manifest.json')],{stdio:'pipe'});
  pack();assert.match(check().toString(),/3 exact files/);
  await rm(join(dist,'.hidden'));pack();assert.throws(check);
  await writeFile(join(dist,'.hidden'),'retained');
  await writeFile(join(dist,'index.html'),'xxxxxx');pack();assert.throws(check);
  await writeFile(join(dist,'index.html'),'editor');
  await writeFile(join(dist,'unexpected'),'not approved');pack();assert.throws(check);
});
