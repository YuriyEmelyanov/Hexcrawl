import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {Miniflare} from 'miniflare';

const root=resolve(process.argv[2]);
const source=resolve(process.argv[3]);
process.chdir(root);
const dir=await mkdtemp(join(root,'hx24-d1-'));
const origin='http://localhost';
const options={
  modules:true,scriptPath:join(root,'dist/server/index.js'),compatibilityDate:'2026-07-30',cf:false,
  d1Databases:{DB:'f327ccce-c2e4-47f5-a9eb-0bfbec7c3f61'},d1Persist:dir,
  assets:{directory:join(root,'dist/client'),binding:'ASSETS',routerConfig:{invoke_user_worker_ahead_of_assets:true,has_user_worker:true}}
};
const configured={VTT_SITES_MASTER_USER_ID:'local-fixture-master'};
const masterIdentity={'oai-authenticated-user-id':'local-fixture-master'};
const secondIdentity={'oai-authenticated-user-id':'local-fixture-player'};
let runtime=new Miniflare(options);
let worker=await runtime.getWorker();
const get=(path,headers)=>worker.fetch(origin+path,{headers});
const post=(path,headers,data)=>worker.fetch(origin+path,{method:'POST',
  headers:{...headers,'content-type':'application/json'},body:JSON.stringify(data)});
const readState=async headers=>{
  const response=await get('/state',headers);
  assert.equal(response.status,200);
  return response.json();
};
const assertStatus=async (promise,status)=>{
  const answer=await promise;
  assert.equal(answer.status,status,await answer.clone().text());
  return answer;
};
const boot=async bindings=>{
  await runtime.dispose();
  runtime=new Miniflare({...options,bindings});
  worker=await runtime.getWorker();
};
try {
  const manifest=JSON.parse(await readFile(join(root,'dist/.openai/hosting.json'),'utf8'));
  assert.equal(manifest.d1,'DB');
  assert.equal(manifest.static,undefined);
  const journal=JSON.parse(await readFile(join(root,'dist/.openai/drizzle/meta/_journal.json'),'utf8'));
  const migration=await readFile(join(root,'dist/.openai/drizzle',journal.entries[0].tag+'.sql'),'utf8');
  const db=await runtime.getD1Database('DB');
  await db.prepare(migration).run();
  const editor=await assertStatus(get('/'),200);
  assert.match(await editor.text(),/Hexcrawl/);
  const save=JSON.parse(await readFile(join(source,'test/fixtures/classic-six-regions-seed42.json'),'utf8'));
  const input={save,position:{q:0,r:1},routes:[],marks:[],crossingArtworkVersion:3};
  const unavailable=await assertStatus(post('/open',{origin,...masterIdentity},{}),503);
  assert.equal((await unavailable.json()).code,'master-not-configured');

  await boot(configured);
  const unsigned=await assertStatus(post('/open',{origin},{}),401);
  assert.equal((await unsigned.json()).code,'sign-in-required');
  const viewer=await assertStatus(post('/open',{origin,...secondIdentity},{}),403);
  assert.equal((await viewer.json()).code,'forbidden');
  await assertStatus(get('/master',secondIdentity),404);
  const creation=await assertStatus(post('/open',{origin,...masterIdentity},input),200);
  const {masterPath}=await creation.json();
  const master={...masterIdentity,authorization:'Bearer '+masterPath.split('#')[1]};
  const roomPage=await assertStatus(get('/master',masterIdentity),200);
  assert.match(roomPage.headers.get('content-type'),/^text\/html/);
  const initial=await readState(master);
  const missing=await assertStatus(post('/open',{origin,...masterIdentity,authorization:'Bearer '+ 'Z'.repeat(32)},{...input,resume:true}),404);
  assert.equal((await missing.json()).error,'Room unavailable');
  const invite=initial.playerPath;
  const p1={'x-preview-room':invite};
  const p2={...p1,...secondIdentity};
  await assertStatus(get(invite),200);
  const a=await readState(p1), b=await readState(p2);
  assert.deepEqual(a,b);
  assert.equal(a.history,undefined);
  assert.deepEqual(a.position,{q:0,r:1});
  await assertStatus(post('/state',p1,{kind:'propose',direction:2}),200);
  const pending=await readState(master);
  assert.equal(pending.proposal,2);
  await assertStatus(post('/state',master,{kind:'confirm',revision:pending.revision}),200);
  const moved=await readState(p2);
  assert.deepEqual(moved.position,{q:0,r:0});
  assert.equal(moved.proposal,null);

  await boot(configured);
  const reopened=await assertStatus(post('/open',{...master,origin},{...input,resume:true}),200);
  assert.equal((await reopened.json()).masterPath,masterPath);
  const restored=await readState(master);
  assert.equal(restored.playerPath,invite);
  assert.deepEqual(restored.position,moved.position);
  assert.deepEqual(await readState(p1),moved);
  assert.deepEqual(await readState(p2),moved);
  await assertStatus(post('/state',master,{kind:'rotate-player-link',expectedPlayerPath:invite}),200);
  const rotated=await readState(master);
  assert.notEqual(rotated.playerPath,invite);
  await assertStatus(get(invite),404);
  const old=await assertStatus(get('/state',p1),404);
  assert.equal((await old.json()).revoked,true);
  assert.deepEqual((await readState({'x-preview-room':rotated.playerPath})).position,moved.position);
  console.log(JSON.stringify({fixture:'Classic seed 42',archiveWorker:true,archiveAssets:true,archiveD1Migration:true,
    unavailableUntilConfigured503:true,absentRoomReturns404:true,signedOut401:true,nonMaster403:true,masterPage200:true,
    twoPlayerViewsMatch:true,positionBefore:'0,1',positionAfter:'0,0',sameMasterAfterWorkerRestart:true,
    sameInviteAfterWorkerRestart:true,oldInviteRevoked:true,newInviteRetainsPosition:true}));
} finally {
  await runtime.dispose();
  await rm(dir,{force:true,recursive:true});
}
