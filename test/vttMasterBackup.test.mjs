import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {
  applyMasterBackup, candidateRoom, confirmedMasterBackup, currentMasterDocument,
  editedRoom, roomView, withNotesRoomId
} from '../scripts/vtt-preview/room-model.mjs';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const icon = '/icons/monastery.svg';
const poiPaths = new Set([icon]);
const locator = 'poi:1:0,0';
const point = {q:0, r:0, icon, fill:'#112233', label:'Monastery',
  visibilityKey:'poi:' + locator + ':monastery'};
const makeSave = (hexes, notes, name) => ({
  schema:'hexcrawl-map', version:10, counters:{}, ui:{generationMode:'classic', isMapRotated:false},
  map:{regions:[{biomeId:'forest', heightLevel:1, hexes}], terrainByHexKey:{},
    biomeOverrideByHexKey:{}, gmNotesByHexKey:notes, editorNames:{[locator]:{ru:name, en:name}}}
});
const initial = [{q:0, r:0}, {q:0, r:1}];
const newHex = {q:0, r:2};

function keyedRoom(save, name) {
  return {...candidateRoom({save, position:initial[0], routes:[], marks:[], pois:[{...point, authorFields:{name}}], crossingArtworkVersion:6}, poiPaths),
    mapDigest:digest(['classic', save.map])};
}

async function fixture() {
  const save = makeSave(initial, {'0,0':'old description'}, 'old name');
  const room = await withNotesRoomId({...keyedRoom(save, 'old name'), masterKey:'M'.repeat(32),
    playerPath:'/play/' + 'A'.repeat(22), retiredPlayerKeys:[]}, digest);
  const id = room.pois.get('0,0')[0].noteId;
  const saved = {...room, fieldPermissions:{[id]:['name']},
    visibilityOverrides:{[point.visibilityKey]:'show'}, visibilityMode:'remembered'};
  const snapshot = await confirmedMasterBackup(saved, digest);
  const latest = makeSave([...initial, newHex], {'0,0':'new description', '0,2':'detached notes'}, 'new name');
  const edited = editedRoom(saved, keyedRoom(latest, 'new name'), 0, 'a'.repeat(36));
  const live = {...edited, playerPath:'/play/' + 'B'.repeat(22),
    retiredPlayerKeys:[digest(room.playerPath)], state:{...edited.state, position:newHex, revision:6, proposal:2}};
  return {save, snapshot, live, id};
}

test('master restores the confirmed map and turn with either old or newer author records', async () => {
  const {save, snapshot, live, id} = await fixture();
  const request = {snapshot, save, expectedRevision:6};
  for (const policy of ['replace-all', 'keep-newer']) {
    const {room} = await applyMasterBackup(live, {...request, policy}, digest, poiPaths);
    assert.ok(room);
    assert.deepEqual(room.state.position, initial[0]);
    assert.equal(room.state.revision, 7);
    assert.equal(room.state.proposal, null);
    assert.equal(room.cells.has('0,2'), false);
    assert.equal(room.playerPath, live.playerPath);
    assert.deepEqual(room.retiredPlayerKeys, live.retiredPlayerKeys);
    assert.equal(room.notesRoomId, live.notesRoomId);
    assert.deepEqual(room.fieldPermissions, {[id]:['name']});
    assert.deepEqual(room.visibilityOverrides, snapshot.recovery.visibilityOverrides);
    assert.equal(room.visibilityMode, 'remembered');
    assert.deepEqual(room.mapMemory, snapshot.recovery.mapMemory);
    const master = currentMasterDocument(room);
    const keep = policy === 'keep-newer';
    assert.equal(master.save.map.gmNotesByHexKey['0,0'], keep ? 'new description' : 'old description');
    assert.deepEqual(master.detachedRecords, keep ? [{kind:'gmNotesByHexKey', key:'0,2', value:'detached notes'}] : []);
    assert.equal(master.snapshot.mapVersion, digest(['classic',master.save.map]) + ':0');
    const guest = roomView(room, false);
    assert.equal(guest.pois[0].noteId, id);
    assert.deepEqual(guest.pois[0].fields, {name:keep ? 'new name' : 'old name'});
    for (const privateText of ['description','detached notes','detachedRecords']) {
      assert.equal(JSON.stringify(guest).includes(privateText), false);
    }
  }
});

test('stale, altered, and foreign backups leave the newer room and its pending turn intact', async () => {
  const {save, snapshot, live} = await fixture();
  const request = {snapshot, save, expectedRevision:6, policy:'replace-all'};
  const foreign = await confirmedMasterBackup({...live, state:{...live.state, revision:0}, masterKey:'N'.repeat(32)}, digest);
  assert.deepEqual(await applyMasterBackup(live, {...request, expectedRevision:5}, digest, poiPaths), {status:409, code:'room-changed'});
  for (const broken of [
    {...request, snapshot:foreign},
    {...request, snapshot:{...snapshot, position:{q:0, r:1}}},
    {...request, save:{...save, map:{...save.map, gmNotesByHexKey:{}}}},
    {...request, save:{...save, ui:{...save.ui, crowsEnabled:true}}}
  ]) {
    assert.deepEqual(await applyMasterBackup(live, broken, digest, poiPaths), {status:400, code:'invalid-backup'});
  }
  assert.equal(live.state.revision, 6);
  assert.equal(live.state.proposal, 2);
  assert.deepEqual(live.state.position, newHex);
  assert.equal(live.authorSave.map.gmNotesByHexKey['0,2'], 'detached notes');
});
