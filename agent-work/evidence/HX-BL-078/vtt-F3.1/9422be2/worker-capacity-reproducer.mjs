import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const {default:worker} = await import(pathToFileURL(resolve('dist/server/index.js')));
const database = new DatabaseSync(':memory:');
for (const file of ['0001_vtt_pilot_rooms.sql','0002_vtt_room_launches.sql'])
  database.exec(await readFile(resolve('drizzle', file),'utf8'));
const DB = {
  async batch(statements) {
    database.exec('BEGIN');
    try {
      const results = [];
      for (const s of statements) results.push(await s.run());
      database.exec('COMMIT');
      return results;
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
  },
  prepare(sql) {
    const statement = database.prepare(sql);
    return {bind(...parameters) {
      return {first:async () => statement.get(...parameters),
        run:async () => ({meta:{changes:statement.run(...parameters).changes}})};
    }};
  }
};
const origin = 'https://local.example';
async function request(path, {data, auth, playerPath}={}) {
  const response = await worker.fetch(new Request(origin + path, {
    method:data ? 'POST' : 'GET',
    headers:{origin,...(auth && {authorization:'Bearer ' + auth}),
      ...(playerPath && {'x-preview-room':playerPath}),...(data && {'content-type':'application/json'})},
    ...(data && {body:JSON.stringify(data)})
  }),{DB});
  return {status:response.status, body:await response.json()};
}
const initial = {schema:'hexcrawl-map',version:10,counters:{},ui:{generationMode:'classic'},
  map:{regions:[{biomeId:'forest',heightLevel:1,hexes:[{q:0,r:0},{q:0,r:1}]}],
    terrainByHexKey:{},biomeOverrideByHexKey:{},gmNotesByHexKey:{'0,0':'earlier'}}};
for (const policy of ['replace-all','keep-newer']) {
  const base = {save:initial,position:{q:0,r:0},routes:[],marks:[],pois:[],crossingArtworkVersion:6};
  const created = await request('/open',{data:base});
  assert.equal(created.status,200,JSON.stringify(created));
  const auth = created.body.masterPath.slice('/master#'.length);
  const first = (await request('/state',{auth})).body;
  const playerPath=first.playerPath;
  const {body:snapshot} = await request('/open?backup=1',{auth});
  assert.equal((await request('/open?backup=1',{playerPath})).status,404);
  assert.equal((await request('/open?document=1',{playerPath})).status,404);
  const later = {...initial,map:{...initial.map,gmNotesByHexKey:{'0,0':'latest'}}};
  const edited = await request('/open',{auth,data:{...base,save:later,resume:true,editRevision:first.revision,editBase:first.mapVersion,editId:'a'.repeat(36)}});
  assert.equal(edited.status,200,JSON.stringify(edited));
  const proposal = await request('/state',{auth,data:{kind:'propose-route',revision:edited.body.view.revision,route:[5]}});
  assert.equal(proposal.status,200);
  const finished = await request('/state',{auth,data:{kind:'confirm',revision:proposal.body.view.revision}});
  assert.equal(finished.status,200);
  const revision=finished.body.view.revision;
  const data = {restoreBackup:{snapshot,save:initial,expectedRevision:revision,policy}};
  assert.equal((await request('/open',{playerPath,data})).status,404);
  const parallel = await Promise.all([request('/open',{auth,data}),request('/open',{auth,data})]);
  assert.deepEqual(parallel.map(x=>x.status).sort((a,b)=>a-b),[200,409]);
  const read = (await request('/open?document=1',{auth})).body;
  assert.equal(read.snapshot.revision,revision+1);
  assert.equal(read.save.map.gmNotesByHexKey['0,0'],policy==='keep-newer'?'latest':'earlier');
  const guest = (await request('/state',{playerPath})).body;
  assert.deepEqual(guest.position,{q:0,r:0});
  assert.deepEqual(first.notesRoomId, undefined);
  assert.match(guest.notesRoomId,/^[0-9a-f]{64}$/);
  assert.equal(guest.authorSave,undefined);
}
const curated = JSON.parse(await readFile(resolve('test/fixtures/classic-six-regions-seed42.json'),'utf8'));
const start = {q:0,r:1};
const realHex = curated.map.regions.flatMap(region => region.hexes)
  .find(hex => !curated.map.regions.some(region => [region.centerHex,...region.pointsOfInterest]
    .some(p => p?.q === hex.q && p?.r === hex.r)));
assert.ok(realHex);
const large = structuredClone(curated);
large.map.gmNotesByHexKey[realHex.q+','+realHex.r] = randomBytes(1_200_000).toString('base64');
const active = await request('/open',{data:{save:curated,position:start,routes:[],marks:[],pois:[],crossingArtworkVersion:6}});
assert.equal(active.status,200);
const masterKey = active.body.masterPath.slice('/master#'.length);
const before = (await request('/state',{auth:masterKey})).body;
const newer = {save:large,position:start,routes:[],marks:[],pois:[],crossingArtworkVersion:6,resume:true,
  editRevision:before.revision,editBase:before.mapVersion,editId:'b'.repeat(36)};
const inputBytes = Buffer.byteLength(JSON.stringify(newer));
assert.ok(inputBytes < 4 * 1024 * 1024, 'input is inside the existing application limit');
const accepted = await request('/open',{auth:masterKey,data:newer});
assert.equal(accepted.status,200);
const doc = await request('/open?document=1',{auth:masterKey});
assert.equal(doc.status,200);
assert.equal(doc.body.snapshot.revision,before.revision+1);
assert.equal(doc.body.save,undefined);
const survivingGuest = await request('/state',{playerPath:before.playerPath});
assert.equal(survivingGuest.status,200);
assert.equal(survivingGuest.body.revision,before.revision+1);
console.log(JSON.stringify({capacityReproducer:true,existingMap:'Classic seed 42',submittingBytes:inputBytes,
  currentRoomReadable:true,masterDocumentMissing:true,notesHex:realHex}));
database.close();
console.log(JSON.stringify({workerBundle:true,sqliteD1Adapter:true,masterBackupAndDocumentRequireAuthority:true,compareAndSwapTwoWriters:true,policies:2}));
