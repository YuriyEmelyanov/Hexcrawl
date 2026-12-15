import assert from 'node:assert/strict';
import {Miniflare} from 'miniflare';
import {mkdtemp, rm, readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';

const home = resolve(process.argv[2]);
const temporary = await mkdtemp(join(tmpdir(), 'hx18-review-d1-'));
const origin = 'http://127.0.0.1';
const worker = name => ({
  name, modules: true, scriptPath: join(home, 'dist/server/index.js'), compatibilityDate: '2026-07-30',
  d1Databases: {DB: '77dc0956-72ef-4743-acbb-c05ccf631ce0'}, bindings: {VTT_LOCAL_PILOT:'1'}
});
const openRuntime = () => new Miniflare({cf:false, d1Persist:temporary, workers:[worker('master'),worker('second')]});
const saved = name => readFile(join(home,name), 'utf8');
let runtime = openRuntime();
const fetcher = name => runtime.getWorker(name);
const get = async (peer, headers, expected=200) => {
  const response = await peer.fetch(origin+'/state',{headers});
  assert.equal(response.status,expected);
  return response.json();
};
const post = (peer, path, headers, data) => peer.fetch(origin+path,{
  method:'POST', headers:{...headers, 'content-type':'application/json'}, body:JSON.stringify(data)
});
try {
  let db = await runtime.getD1Database('DB','master');
  await db.prepare(await saved('db/migrations/0001_vtt_pilot_rooms.sql')).run();
  const save = JSON.parse(await saved('test/fixtures/classic-six-regions-seed42.json'));
  const options = {save,position:{q:0,r:1},routes:[],marks:[],crossingArtworkVersion:3};
  let [one,two] = await Promise.all(['master','second'].map(fetcher));
  let response = await post(one,'/open',{origin},options);
  assert.equal(response.status,200);
  const {masterPath} = await response.json();
  const master = {authorization:'Bearer '+masterPath.split('#')[1]};
  const initial = await get(one,master);
  let invite = initial.playerPath;
  const players = path => ({'x-preview-room':path});
  const before = await get(two,players(invite));
  assert.equal(initial.cells.length,52);
  assert.equal(before.cells.length,7);
  for (const key of ['history','currentKeys','masterLines','playerPath','playerUrl']) assert.equal(before[key],undefined);
  assert.equal((await post(one,'/state',players(invite),{kind:'propose',direction:0})).status,200);
  const superseded = await get(two,players(invite));
  assert.equal((await post(two,'/state',players(invite),{kind:'propose',direction:2})).status,200);
  const proposed = await get(one,master);
  assert.equal(proposed.proposal,2);
  assert.deepEqual(proposed.position,initial.position);
  assert.deepEqual(proposed.history,initial.history);
  assert.deepEqual((await get(two,players(invite))).cells,before.cells);
  assert.equal((await post(one,'/state',master,{kind:'confirm',revision:superseded.revision})).status,409);
  assert.deepEqual(await get(one,master),proposed);
  await db.prepare("CREATE TRIGGER reject_write BEFORE UPDATE ON vtt_rooms BEGIN SELECT RAISE(ABORT, 'temporary write fault'); END").run();
  const confirm = {kind:'confirm',revision:proposed.revision};
  assert.equal((await post(two,'/state',master,confirm)).status,503);
  assert.deepEqual(await get(one,master),proposed);
  await db.prepare('DROP TRIGGER reject_write').run();
  const outcomes = await Promise.all([one,two].map(peer=>post(peer,'/state',master,confirm)));
  assert.deepEqual(outcomes.map(r=>r.status).sort(),[200,409]);
  const moved = await get(one,master);
  assert.deepEqual(moved.position,{q:0,r:0});
  assert.equal(moved.revision,proposed.revision+1);
  assert.equal(moved.proposal,null);
  assert.equal((await get(two,players(invite))).cells.length,6);
  assert.ok(moved.history.length>initial.history.length);
  const persisted = await db.prepare('SELECT revision FROM vtt_rooms').first();
  assert.equal(persisted.revision,moved.revision);

  await runtime.dispose();
  runtime = openRuntime();
  [one,two] = await Promise.all(['master','second'].map(fetcher));
  response = await post(two,'/open',{...master,origin},{...options,resume:true});
  assert.equal(response.status,200);
  assert.equal((await response.json()).masterPath,masterPath);
  assert.deepEqual(await get(one,master),moved);
  const priorInvite = invite;
  assert.equal((await post(one,'/state',master,{kind:'rotate-player-link',expectedPlayerPath:priorInvite})).status,200);
  invite = (await get(two,master)).playerPath;
  assert.notEqual(priorInvite,invite);
  assert.equal((await get(two,players(priorInvite),404)).revoked,true);
  assert.deepEqual((await get(two,players(invite))).position,moved.position);
  assert.equal((await post(two,'/state',master,{kind:'close-player-access',expectedPlayerPath:invite})).status,200);

  await runtime.dispose();
  runtime = openRuntime();
  [one,two] = await Promise.all(['master','second'].map(fetcher));
  for (const path of [priorInvite,invite]) assert.equal((await get(two,players(path),404)).revoked,true);
  const closed = await get(one,master);
  assert.equal(closed.playerPath,null);
  assert.deepEqual(closed.position,moved.position);
  console.log(JSON.stringify({fixture:'classic-six-regions-seed42.json',before:'0,1',after:'0,0',
    hiddenMasterFieldsExcluded:true,playerCells:[7,6],previousProposal409:true,pendingProposalPreservedOn503:true,
    concurrentConfirmation:[200,409],revisionIncrement:1,sameInviteAndPositionAfterReplacement:true,
    rotatedLinkRestoredPosition:true,bothOldLinksStillRevokedAfterReplacement:true}));
} finally {
  await runtime.dispose();
  await rm(temporary,{recursive:true,force:true});
}
