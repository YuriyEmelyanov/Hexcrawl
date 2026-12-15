import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {Miniflare} from 'miniflare';

const root = resolve(process.argv[2]);
const storage = await mkdtemp(join(tmpdir(), 'hx16-d1-'));
const origin = 'http://localhost';
const id = '1ceb451c-5984-401b-a349-41c95df40291';
const runtime = (local) => ({
  modules: true,
  scriptPath: join(root, 'dist/server/index.js'),
  compatibilityDate: '2026-07-30',
  d1Databases: {DB: id},
  assets: {directory: join(root, 'dist/client'), binding: 'ASSETS', routerConfig: {invoke_user_worker_ahead_of_assets: true, has_user_worker: true}},
  bindings: {VTT_LOCAL_PILOT: local ? '1' : '0'}
});
const start = (local = true) => {
  const first = runtime(local);
  const {assets, ...second} = first;
  return new Miniflare({cf: false, d1Persist: storage, workers: [
    {...first, name: 'vtt-pilot'}, {...second, name: 'vtt-peer'}
  ]});
};
const read = (name) => readFile(join(root, name), 'utf8');
let worker = start();
try {
  const db = await worker.getD1Database('DB', 'vtt-pilot');
  await db.prepare(await read('db/migrations/0001_vtt_pilot_rooms.sql')).run();
  const request = (path, options) => worker.dispatchFetch(origin + path, options);
  const get = async (path, headers, status = 200) => {
    const response = await request(path, {headers});
    assert.equal(response.status, status);
    return response;
  };
  const body = (data) => ({method: 'POST', body: JSON.stringify(data)});
  const post = (path, headers, data) => request(path, {...body(data), headers: {...headers, 'content-type': 'application/json'}});
  const save = JSON.parse(await read('test/fixtures/classic-six-regions-seed42.json'));
  const mapInput = {save, position: {q: 0, r: 1}, crossingArtworkVersion: 3, routes: [], marks: []};
  const editor = await get('/');
  assert.match(await editor.text(), /<div id="root">/);
  const opened = await post('/open', {origin}, mapInput);
  assert.equal(opened.status, 200, await opened.clone().text());
  const {masterPath} = await opened.json();
  const master = {authorization: 'Bearer ' + masterPath.split('#')[1]};
  const startState = await (await get('/state', master)).json();
  const invite = startState.playerPath;
  const player = {'x-preview-room': invite};
  for (const path of ['/master', invite, '/ui.mjs', '/style.css', '/engraving-catalog.json', '/vtt-map-cache.mjs']) {
    assert.equal((await get(path)).status, 200);
  }
  assert.match(await (await get(invite)).text(), /<svg id="map"/);
  const [first, second] = await Promise.all(Array.from({length: 2}, async () => (await get('/state', player)).json()));
  assert.deepEqual(first, second);
  assert.equal(startState.cells.length, 52);
  assert.equal(first.cells.length, 7);
  assert.equal(first.playerPath, undefined);
  assert.equal(first.history, undefined);

  assert.equal((await post('/state', player, {kind: 'propose', direction: 2})).status, 200);
  const proposed = await (await get('/state', player)).json();
  assert.equal(proposed.proposal, 2);
  assert.deepEqual(proposed.position, startState.position);
  const peer = await worker.getWorker('vtt-peer');
  const confirmation = {kind: 'confirm', revision: proposed.revision};
  const confirms = await Promise.all([
    post('/state', master, confirmation),
    peer.fetch(origin + '/state', {...body(confirmation), headers: master})
  ]);
  assert.deepEqual(confirms.map(response => response.status).sort(), [200, 409]);
  const moved = await (await get('/state', player)).json();
  assert.deepEqual(moved.position, {q: 0, r: 0});
  assert.equal(moved.revision, proposed.revision + 1);
  assert.equal(moved.cells.length, 6);

  await worker.dispose();
  worker = start();
  const reopened = await post('/open', {...master, origin}, {...mapInput, resume: true});
  assert.equal(reopened.status, 200);
  assert.equal((await reopened.json()).masterPath, masterPath);
  const restored = await (await get('/state', master)).json();
  assert.equal(restored.playerPath, invite);
  assert.deepEqual(restored.position, moved.position);
  assert.deepEqual(await (await get('/state', player)).json(), moved);

  const revocation = await post('/state', master, {kind: 'close-player-access', expectedPlayerPath: invite});
  assert.equal(revocation.status, 200);
  assert.equal((await (await get('/state', player, 404)).json()).revoked, true);
  await get(invite, player, 404);

  await worker.dispose();
  worker = start(false);
  assert.equal((await (await get('/state', player, 404)).json()).revoked, true);
  const check = await post('/open', {origin}, {});
  assert.equal(check.status, 404);
  console.log(JSON.stringify({fixture:'classic-six-regions-seed42.json',masterCells:52,playerCells:[7,6],twoIndependentPlayerRequests:true,from:'0,1',to:'0,0',confirmedExactlyOnce:true,twoWorkerInstances:true,confirmedStatuses:[200,409],workerRecreated:true,editorReopenedSameRoom:true,originalInviteSurvived:true,revocationSurvived:true,hostedModeCreationDisabled:true,roomAndEditorAssetsServed:true}));
} finally {
  await worker.dispose();
  await rm(storage, {recursive:true, force:true});
}
