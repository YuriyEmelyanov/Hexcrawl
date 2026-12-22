import assert from 'node:assert/strict';
import {createHash, randomBytes} from 'node:crypto';
import test from 'node:test';
import {
  applyMasterBackup, candidateRoom, confirmedMasterBackup, currentMasterDocument,
  editedRoom, hydratePointDescriptions, needsPointDescriptions, nextRoom, recoverMasterBackup, reopenedRoom, restoreRoom, roomView,
  serialiseRoom, withNotesRoomId
} from '../scripts/vtt-preview/room-model.mjs';

import {hydrateMasterStorage, packMasterStorage} from '../scripts/vtt-sites/master-storage.mjs';
import {decodeRoomSnapshot, maxSnapshotBytes} from '../scripts/vtt-sites/room-snapshot.mjs';
import {reconcilePoiMetadata} from '../src/poiDiscovery.ts';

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

test('reopening a stored room ignores empty place fields but applies an explicit clear', () => {
  const save = makeSave(initial, {}, '');
  const empty = keyedRoom(save, '');
  const stored = {...empty, masterKey:'M'.repeat(32), playerPath:'/play/'+'A'.repeat(22), retiredPlayerKeys:[]};
  const reopened = restoreRoom(serialiseRoom(stored), poiPaths);
  assert.equal(reopenedRoom(reopened, empty, false), reopened);
  assert.equal(reopened.state.revision, stored.state.revision);

  const withName = keyedRoom(save, 'A named place');
  const cleared = reopenedRoom({...stored, pois:withName.pois}, empty, false);
  assert.equal(cleared.state.revision, stored.state.revision + 1);
  assert.equal(roomView(cleared, true).pois[0].fields, undefined);
  assert.equal(reopenedRoom(cleared, empty, false), cleared);
});

for (const mode of ['classic', 'crows']) {
  test('PLACE-AC17 ' + mode + ': guest reading is independent of place visibility and its master-only binding', () => {
    const save = makeSave(initial, {}, 'Visible mill');
    save.ui.crowsEnabled = mode === 'crows';
    const room = keyedRoom(save, 'Visible mill');
    const noteId = room.pois.get('0,0')[0].noteId;
    assert.ok(noteId);
    const card = {id:'hidden-binding-id', type:'rule', title:'Mill rule', text:'Private', public:true};
    const open = {...room, fieldPermissions:{[noteId]:['name']}, visibilityOverrides:{[point.visibilityKey]:'show'},
      referenceLibrary:{version:1,cards:[card],tables:[],results:[]}};
    const linked = {...open,placeReferences:{[noteId]:card.id}};
    assert.equal(roomView(linked,true).pois[0].referenceCard.id,card.id);
    for (const participant of [undefined,'first','second']) {
      const guest = roomView(linked,false,undefined,participant);
      assert.equal(guest.pois[0].fields.name,'Visible mill');
      assert.deepEqual(guest,roomView(open,false,undefined,participant));
      assert.equal(JSON.stringify(guest).includes(card.id),false);
    }
    for (const mapVisibility of ['show','hide']) {
      const readable = {...open, visibilityOverrides:{[point.visibilityKey]:mapVisibility},
        referenceLibrary:{...open.referenceLibrary, cards:[{...card, readable:true,
          sections:[{id:'secret-section', title:'Secret room', text:'Private section'}]}]}};
      const bound = {...readable, placeReferences:{[noteId]:card.id}};
      const guest = roomView(bound,false,undefined,'first');
      assert.deepEqual(guest,roomView(readable,false,undefined,'first'));
      assert.deepEqual(guest.referenceReading,[{id:card.id,title:card.title,text:card.text}]);
      assert.doesNotMatch(JSON.stringify(guest), /referenceCard|placeReferences|secret-section|Private section/);
    }
  });

  test('PLACE-AC13 ' + mode + ': a moved place keeps its description and never reveals its destination hex note', async () => {
    const oldHex = '0,0';
    const newHex = '0,1';
    const oldLocator = 'poi:1:' + oldHex;
    const newLocator = 'poi:1:' + newHex;
    const placeId = '80a10b2c-73bd-48ff-9c6a-7cc75058c2cb';
    const originalText = 'Wheel shared from the mill';
    const hexNote = 'Secret note about the destination hex';
    const make = (position, descriptions = {}, sourceIds = {[oldLocator]:placeId}) => ({
      regions:[{id:1, biomeId:'forest', heightLevel:1, centerHex:initial[0], hexes:initial,
        pointsOfInterest:[position], pointOfInterestKinds:{[position.q + ',' + position.r]:'mill'}}],
      waterPoiByKey:new Map(),
      terrainByHexKey:{}, biomeOverrideByHexKey:{},
      gmNotesByHexKey:{[oldHex]:originalText,[newHex]:hexNote},
      vttPoiSourceIds:sourceIds, vttPoiDescriptionsById:descriptions,
      generation:{masterSeed:42}
    });
    const save = map => ({schema:'hexcrawl-map',version:10,counters:{},
      ui:{generationMode:'classic',crowsEnabled:mode === 'crows',isMapRotated:false},map});
    const roomFor = (document, position, locator) => ({
      ...candidateRoom({save:document,position:initial[0],routes:[],marks:[],
        pois:[{...point,...position,visibilityKey:'poi:'+locator+':monastery'}],crossingArtworkVersion:6},poiPaths),
      mapDigest:digest([mode,document.map])
    });
    const originalMap = make(initial[0]);
    const baseSave = save(originalMap);
    const first = {...roomFor(baseSave,initial[0],oldLocator), masterKey:'M'.repeat(32),
      playerPath:'/play/'+'A'.repeat(22),retiredPlayerKeys:[],
      visibilityOverrides:{['poi:'+oldLocator+':monastery']:'show'}};
    const noteId = first.pois.get(oldHex)[0].noteId;
    const original = await nextRoom(first, {kind:'set-poi-fields',revision:0,noteId,fields:['description'],open:true},true,{});
    const snapshot = await confirmedMasterBackup(original,digest);
    const nextMap = reconcilePoiMetadata(originalMap,make(initial[1]),new Map([[oldLocator,newLocator]]));
    const candidate = roomFor(save(nextMap),initial[1],newLocator);
    const moved = editedRoom(original,candidate,1,'c'.repeat(36));
    const shown = {...moved,visibilityOverrides:{['poi:'+newLocator+':monastery']:'show'}};
    const guest = roomView(shown,false);
    assert.equal(guest.pois[0].noteId,noteId);
    assert.deepEqual(guest.pois[0].fields,{description:originalText});
    assert.equal(JSON.stringify(guest).includes(hexNote),false);
    assert.equal(currentMasterDocument(shown).save.map.gmNotesByHexKey[newHex],hexNote);
    assert.deepEqual(currentMasterDocument(shown).save.map.vttPoiDescriptionsById,{[placeId]:originalText});

    const closed = await nextRoom(shown, {kind:'set-poi-fields',revision:2,noteId,fields:['description'],open:false},true,{});
    const kept = await applyMasterBackup(closed,{snapshot,save:baseSave,expectedRevision:3,policy:'keep-newer'},digest,poiPaths);
    assert.ok(kept.room);
    assert.equal(roomView(kept.room,false).pois[0].fields?.description,undefined);
    assert.equal(roomView(kept.room,true).pois[0].fields.description,originalText);
    const replaced = await applyMasterBackup(closed,{snapshot,save:baseSave,expectedRevision:3,policy:'replace-all'},digest,poiPaths);
    assert.equal(roomView(replaced.room,false).pois[0].fields.description,originalText);

    const replacementId = 'eee12ca1-1212-1231-bc61-32e987b7352c';
    const replacement = roomFor(save(make(initial[1],{}, {[newLocator]:replacementId})),initial[1],newLocator);
    const newRoom = editedRoom(shown,replacement,2,'d'.repeat(36));
    assert.notEqual(newRoom.pois.get(newHex)[0].noteId,noteId);
    assert.equal(JSON.stringify(roomView({...newRoom,visibilityOverrides:shown.visibilityOverrides},false)).includes(hexNote),false);
  });
}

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

test('newer names follow surviving objects, including a point that moved since the backup', async () => {
  const position = {q:0, r:0};
  const moved = {q:0, r:1};
  const movedLocator = 'poi:1:0,1';
  const sourceId = '80a10b2c-73bd-48ff-9c6a-7cc75058c2cb';
  const save = makeSave(initial, {}, 'old point name');
  const name = text => ({ru:text, en:text});
  save.map.roads = [1, 2].map(id => ({id,segments:[{from:position,to:moved}]}));
  save.map.vttPoiSourceIds = {[locator]:sourceId};
  const base = {...keyedRoom(save, 'old point name'),masterKey:'M'.repeat(32),
    playerPath:'/play/'+'A'.repeat(22),retiredPlayerKeys:[]};
  const id = base.pois.get('0,0')[0].noteId;
  const old = {...base, fieldPermissions:{[id]:['name']},visibilityOverrides:{[point.visibilityKey]:'show'}};
  const backup = await confirmedMasterBackup(old, digest);
  const changes = {...save,map:{...save.map,
    roads:[...save.map.roads,{id:3,segments:[{from:position,to:moved}]}],
    vttPoiSourceIds:{[movedLocator]:sourceId},
    editorNames:{'road:1':name('First name for a surviving road'),'road:3':name('Later road'),[movedLocator]:name('new point name')}
  }};
  const movedPoint = {...point,...moved,visibilityKey:'poi:'+movedLocator+':monastery',authorFields:{name:'new point name'}};
  const candidate = {...candidateRoom({save:changes,position,routes:[],marks:[],pois:[movedPoint],crossingArtworkVersion:6}, poiPaths),
    mapDigest:digest(['classic',changes.map])};
  const live = editedRoom(old,candidate,0,'b'.repeat(36));
  assert.equal(live.pois.get('0,1')[0].noteId,id);
  const restored = await applyMasterBackup(live,{snapshot:backup,save,expectedRevision:1,policy:'keep-newer'},digest,poiPaths);
  const doc = currentMasterDocument(restored.room);
  assert.deepEqual(doc.save.map.editorNames,{[locator]:name('new point name'),'road:1':name('First name for a surviving road')});
  assert.deepEqual(doc.detachedRecords,[{kind:'editorNames',key:'road:3',value:name('Later road')}]);
  assert.deepEqual(roomView(restored.room,false).pois[0].fields,{name:'new point name'});
});

test('large point descriptions fit in storage and a signed backup without leaking to players', async () => {
  const description = randomBytes(880_000).toString('base64');
  const save = makeSave(initial, {'0,0':description}, 'old name');
  const original = await withNotesRoomId({...keyedRoom(save, 'old name'), masterKey:'M'.repeat(32),
    playerPath:'/play/'+'A'.repeat(22), retiredPlayerKeys:[], visibilityOverrides:{[point.visibilityKey]:'show'}}, digest);
  const noteId = original.pois.get('0,0')[0].noteId;
  const backup = await confirmedMasterBackup(original, digest);
  assert.equal(JSON.stringify(backup).includes(description), false);
  assert.equal(backup.recovery.artwork.pois[0].descriptionFromSave, true);

  const packed = await packMasterStorage(serialiseRoom(original));
  assert.ok(Buffer.byteLength(packed.snapshot) < maxSnapshotBytes);
  const parts = packed.parts.get('authorSave');
  assert.ok(parts.length > 1);
  const row = await decodeRoomSnapshot(packed.snapshot);
  assert.equal(row.pois[0].descriptionFromSave, true);
  assert.equal(row.pois[0].authorFields.description, undefined);
  const stored = {...restoreRoom(row, poiPaths), masterParts:row.masterParts};
  assert.equal(needsPointDescriptions(stored), true);
  assert.equal(needsPointDescriptions(stored, roomView(stored, false)), false);

  const db = {prepare: () => ({bind: () => ({all: () => ({
    results: parts.map((body, part_index) => ({part_index, body}))
  })})})};
  const document = await hydrateMasterStorage(db, stored, ['authorSave']);
  const hydrated = hydratePointDescriptions(document);
  assert.equal(roomView(hydrated, true).pois[0].fields.description, description);
  assert.equal(roomView(hydrated, false).pois[0].fields?.description, undefined);
  const open = await nextRoom(hydrated, {kind:'set-poi-fields', revision:0, noteId, fields:['description'], open:true}, true, {});
  const exposed = {...stored, fieldPermissions:open.fieldPermissions};
  const guest = roomView(exposed, false);
  assert.equal(needsPointDescriptions(exposed, guest), true);
  const shared = roomView(hydratePointDescriptions(exposed, document.authorSave), false).pois[0];
  assert.deepEqual(shared.fields, {description});
  assert.equal('descriptionFromSave' in shared, false);

  const liveSave = makeSave(initial, {'0,0':'new description'}, 'old name');
  const live = editedRoom(original, keyedRoom(liveSave, 'old name'), 0, 'c'.repeat(36));
  for (const policy of ['replace-all', 'keep-newer']) {
    const {room} = await applyMasterBackup(live, {snapshot:backup, save, expectedRevision:1, policy}, digest, poiPaths);
    const expected = policy === 'replace-all' ? description : 'new description';
    assert.equal(currentMasterDocument(room).save.map.gmNotesByHexKey['0,0'], expected);
    assert.equal(roomView(room, true).pois[0].fields.description, expected);
    assert.equal(roomView(room, false).pois[0].fields?.description, undefined);
  }
});

test('repeated restore keeps replacement point descriptions separate and private on the same hex', async () => {
  const originalDescription = 'Original description shared with the players';
  const replacementDescription = 'Private note about the replacement';
  const legacyRecord = {kind:'gmNotesByHexKey', key:'0,9', value:'An older detached note'};
  const originalSave = makeSave(initial, {'0,0':originalDescription}, 'original point');
  originalSave.map.vttPoiSourceIds = {[locator]:'80a10b2c-73bd-48ff-9c6a-7cc75058c2cb'};
  const original = {...keyedRoom(originalSave, 'original point'), masterKey:'M'.repeat(32),
    playerPath:'/play/'+'A'.repeat(22), retiredPlayerKeys:[], detachedMasterRecords:[legacyRecord],
    visibilityOverrides:{[point.visibilityKey]:'show'}};
  const originalId = original.pois.get('0,0')[0].noteId;
  const shared = await nextRoom(original, {kind:'set-poi-fields', revision:0, noteId:originalId,
    fields:['description'], open:true}, true, {});
  assert.equal(roomView(shared, false).pois[0].fields.description, originalDescription);
  const snapshot = await confirmedMasterBackup(shared, digest);

  const replacementSave = makeSave(initial, {'0,0':replacementDescription}, 'replacement point');
  replacementSave.map.vttPoiSourceIds = {[locator]:'eee12ca1-1212-1231-bc61-32e987b7352c'};
  const live = editedRoom(shared, keyedRoom(replacementSave, 'replacement point'), 1, 'd'.repeat(36));
  assert.notEqual(live.pois.get('0,0')[0].noteId, originalId);
  assert.equal(JSON.stringify(roomView(live, false)).includes(replacementDescription), false);

  const notes = room => currentMasterDocument(room).detachedRecords
    .filter(entry => entry.kind === 'gmNotesByHexKey').map(entry => entry.value);
  const assertGuest = room => {
    const player = roomView(room, false);
    assert.equal(player.pois[0].noteId, originalId);
    assert.deepEqual(player.pois[0].fields, {description:originalDescription});
    assert.equal(player.detachedRecords, undefined);
  };
  const restore = (room, policy, file = snapshot) => applyMasterBackup(room, {
    snapshot:file, save:originalSave, expectedRevision:room.state.revision, policy
  }, digest, poiPaths);
  const {room:replaced} = await restore(live, 'replace-all');
  assertGuest(replaced);
  assert.deepEqual(notes(replaced), [legacyRecord.value]);
  const {room:first} = await restore(live, 'keep-newer');
  assertGuest(first);
  assert.deepEqual(notes(first), [legacyRecord.value, replacementDescription]);

  const anotherDescription = 'Independent note about a second replacement';
  const anotherSave = makeSave(initial, {'0,0':anotherDescription}, 'another point');
  anotherSave.map.vttPoiSourceIds = {[locator]:'f974c8d8-12ff-4520-a16f-7f8c813d4b8a'};
  const another = editedRoom(first, keyedRoom(anotherSave, 'another point'), first.state.revision, 'e'.repeat(36));
  const {room:second} = await restore(another, 'keep-newer');
  assertGuest(second);
  assert.deepEqual(notes(second), [legacyRecord.value, replacementDescription, anotherDescription]);
  assert.deepEqual(currentMasterDocument(second).detachedRecords.filter(entry => entry.kind === 'editorNames')
    .map(entry => entry.value.en), ['replacement point', 'another point']);

  const backupWithNotes = await confirmedMasterBackup(second, digest);
  const advanced = await nextRoom(second, {kind:'set-visibility-mode', revision:second.state.revision,
    mode:'remembered'}, true, {});
  const {room:again} = await restore(advanced, 'keep-newer', backupWithNotes);
  assertGuest(again);
  assert.deepEqual(notes(again), notes(second));

  const correction = 'Corrected note about the first replacement';
  replacementSave.map.gmNotesByHexKey['0,0'] = correction;
  const returned = editedRoom(again, keyedRoom(replacementSave, 'replacement point'), again.state.revision, 'f'.repeat(36));
  const {room:corrected} = await restore(returned, 'keep-newer');
  assertGuest(corrected);
  assert.deepEqual(notes(corrected), [legacyRecord.value, correction, anotherDescription]);
});


test('lost-room backup restores hero assignments without credentials and rejects incompatible packages', async () => {
  const {save, snapshot, live} = await fixture();
  const hero = 'a09186b0-bf04-432e-9c9b-abf3c530468b';
  const player = 'a09186b0-bf04-432e-9c9b-abf3c530468c';
  const credentialHash = 'd'.repeat(64);
  const source = {...live, heroCards:[{id:hero, name:'Rin', description:'Scout', revision:2}],
    heroAccess:{revision:3, players:[{id:player, name:'Keeper', digest:credentialHash}], assignments:{[hero]:player}}};
  const backup = await confirmedMasterBackup(source, digest);
  assert.ok(!JSON.stringify(backup).includes(credentialHash));
  assert.ok(!JSON.stringify(backup).includes(source.playerPath));
  const recovered = await recoverMasterBackup(source.masterKey, {snapshot:backup, save:source.authorSave},digest,poiPaths);
  assert.deepEqual(recovered.heroCards, source.heroCards);
  assert.deepEqual(recovered.heroAccess, {revision:0, players:[{id:player,name:'Keeper',digest:null}], assignments:{[hero]:player}});
  assert.equal(recovered.state.revision,0);
  assert.equal(recovered.state.proposal,null);
  assert.equal(recovered.playerPath,null);
  assert.equal(recovered.notesRoomId,undefined);
  assert.equal(roomView(recovered,false).heroCards,undefined);
  const {backupSeal:_oldSeal, ...invalid} = structuredClone(backup);
  invalid.recovery.heroes.assignments[hero] = 'a09186b0-bf04-432e-9c9b-abf3c530468d';
  const seal = digest(['vtt-master-backup-v1', source.masterKey, invalid]);
  await assert.rejects(recoverMasterBackup(source.masterKey,
    {snapshot:{...invalid,backupSeal:seal}, save:source.authorSave},digest,poiPaths), /Invalid saved hero assignments/);
  assert.equal(source.heroAccess.players[0].digest,credentialHash);

  const {backupSeal:_seal,...legacy} = structuredClone(snapshot);
  delete legacy.recovery.heroes;
  delete legacy.recovery.detachedRecords;
  const old = await recoverMasterBackup(source.masterKey,
    {snapshot:{...legacy,backupSeal:digest(['vtt-master-backup-v1',source.masterKey,legacy])},save},digest,poiPaths);
  assert.equal(old.heroAccess,undefined);
  assert.deepEqual(old.state.position,snapshot.position);
});

for (const mode of ['classic', 'crows']) {
  test('PLACE-AC15/16 ' + mode + ': keep-newer preserves revoked access, replace-all restores old grant', async () => {
    const make = text => {
      const save = makeSave(initial, {'0,0':text}, 'Mill');
      save.ui.crowsEnabled = mode === 'crows';
      const room = keyedRoom(save, 'Mill');
      assert.equal(room.state.mapMode, mode);
      return {...room, mapDigest:digest([mode, save.map])};
    };
    const base = {...make('Wheel'), masterKey:'M'.repeat(32), playerPath:'/play/'+'A'.repeat(22),
      retiredPlayerKeys:[], visibilityOverrides:{[point.visibilityKey]:'show'}};
    const noteId = base.pois.get('0,0')[0].noteId;
    const grant = (room, open) => nextRoom(room, {kind:'set-poi-fields', revision:room.state.revision,
      fields:['description'], noteId, open}, true, {});
    const shared = await grant(base, true);
    const snapshot = await confirmedMasterBackup(shared, digest);
    assert.equal(roomView(shared, false).pois[0].fields.description, 'Wheel');
    const closed = await grant(shared, false);
    const live = editedRoom(closed, make('Hidden cellar'), closed.state.revision, 'd'.repeat(36));
    for (const policy of ['replace-all','keep-newer']) {
      const {room} = await applyMasterBackup(live, {snapshot, save:base.authorSave,
        expectedRevision:live.state.revision, policy}, digest, poiPaths);
      const full = policy === 'replace-all';
      assert.equal(roomView(room, true).pois[0].fields.description, full ? 'Wheel' : 'Hidden cellar');
      assert.equal(roomView(room, false).pois[0].fields?.description, full ? 'Wheel' : undefined);
      assert.equal(JSON.stringify(roomView(room, false)).includes('Hidden cellar'), false);
    }
  });
}

test('the master document preserves detached grids without exposing them to players', () => {
  const save = makeSave(initial, {}, '');
  save.oneMileDraft = {version:3, fineCellEdits:{'0,0':{note:'private grid note'}}};
  save.oneMileDraftHistory = [{version:4}];
  const room = keyedRoom(save, '');
  assert.deepEqual(room.authorSave, save);
  assert.ok(!JSON.stringify(roomView(room, false)).includes('private grid note'));
});

test('private entity notes survive an author edit and private restore without replacing the room or granting text', async () => {
  const privatePointId = 'c8c0c752-8c88-4bd1-a6eb-5bb9958a7511';
  const save = makeSave(initial, {'0,0':'Previously granted description'},'Monastery');
  Object.assign(save.map.regions[0],{id:1, anchorHex:initial[0], centerHex:initial[0], pointsOfInterest:[initial[0]]});
  save.generation = {masterSeed:71};
  save.map.gmEntityNotePoiIds = {[locator]:privatePointId};
  save.map.gmEntityNotes = {world:'Old world note', 'hex:0,0':'Old hex note',
    ['poi:'+privatePointId]:'Old private point note'};
  const room = await withNotesRoomId({...keyedRoom(save,'Monastery'), masterKey:'M'.repeat(32),
    playerPath:'/play/'+'A'.repeat(22), retiredPlayerKeys:[],
    visibilityOverrides:{[point.visibilityKey]:'show'}},digest);
  const noteId = room.pois.get('0,0')[0].noteId;
  const shared = await nextRoom(room,{kind:'set-poi-fields', revision:0, noteId,
    fields:['description'], open:true},true,{});
  const older = await confirmedMasterBackup(shared,digest);
  const editedSave = structuredClone(save);
  editedSave.map.gmEntityNotes = {world:'GM only revised world', 'region:1':'GM only region',
    'hex:0,0':'', ['poi:'+privatePointId]:'GM only revised point'};
  const edited = editedRoom(shared,keyedRoom(editedSave,'Monastery'),shared.state.revision,'e'.repeat(36));
  const resumed = hydratePointDescriptions(restoreRoom(serialiseRoom(edited),poiPaths),editedSave);
  assert.equal(resumed.playerPath,shared.playerPath);
  assert.equal(resumed.masterKey,shared.masterKey);
  assert.deepEqual(resumed.state.position,shared.state.position);
  assert.deepEqual(resumed.calendar,shared.calendar);
  assert.deepEqual(currentMasterDocument(resumed).save.map.gmEntityNotes,editedSave.map.gmEntityNotes);
  assert.equal(roomView(resumed,false).pois[0].fields.description,'Previously granted description');
  assert.equal(JSON.stringify(roomView(resumed,false)).includes('GM only'),false);

  const full = await confirmedMasterBackup(resumed,digest);
  const fromPrivateBackup = await recoverMasterBackup(resumed.masterKey,{snapshot:full, save:editedSave},digest,poiPaths);
  assert.deepEqual(currentMasterDocument(fromPrivateBackup).save.map.gmEntityNotes,editedSave.map.gmEntityNotes);
  const kept = await applyMasterBackup(resumed,{snapshot:older,save,expectedRevision:resumed.state.revision,
    policy:'keep-newer'},digest,poiPaths);
  assert.deepEqual(currentMasterDocument(kept.room).save.map.gmEntityNotes,editedSave.map.gmEntityNotes);
  const replaced = await applyMasterBackup(resumed,{snapshot:older,save,expectedRevision:resumed.state.revision,
    policy:'replace-all'},digest,poiPaths);
  assert.deepEqual(currentMasterDocument(replaced.room).save.map.gmEntityNotes,save.map.gmEntityNotes);
  assert.equal(JSON.stringify(roomView(kept.room,false)).includes('GM only'),false);
});

test('older room backups never attach the newer private note of a replacement point to the former point', async () => {
  const first = '80a10b2c-73bd-48ff-9c6a-7cc75058c2cb';
  const second = 'eee12ca1-1212-1231-bc61-32e987b7352c';
  const original = makeSave(initial, {},'Original');
  Object.assign(original.map.regions[0],{id:1, anchorHex:initial[0], centerHex:initial[0], pointsOfInterest:[initial[0]]});
  original.generation = {masterSeed:11};
  original.map.gmEntityNotePoiIds = {[locator]:first};
  original.map.gmEntityNotes = {['poi:'+first]:'Former private point note'};
  const before = await withNotesRoomId({...keyedRoom(original,'Original'), masterKey:'M'.repeat(32),
    playerPath:'/play/'+'A'.repeat(22), retiredPlayerKeys:[]},digest);
  const snapshot = await confirmedMasterBackup(before,digest);
  const newer = structuredClone(original);
  newer.map.gmEntityNotePoiIds = {[locator]:second};
  newer.map.gmEntityNotes = {['poi:'+second]:'Replacement private point note'};
  const live = editedRoom(before,keyedRoom(newer,'Replacement'),before.state.revision,'f'.repeat(36));
  const result = await applyMasterBackup(live,{snapshot,save:original,expectedRevision:live.state.revision,
    policy:'keep-newer'},digest,poiPaths);
  assert.deepEqual(currentMasterDocument(result.room).save.map.gmEntityNotes,original.map.gmEntityNotes);
  assert.deepEqual(currentMasterDocument(result.room).detachedRecords,[
    {kind:'gmEntityNotes',key:'poi:'+second,value:'Replacement private point note',pointIds:[second]}
  ]);
  assert.equal(roomView(result.room,false).detachedRecords,undefined);
  assert.doesNotMatch(JSON.stringify(roomView(result.room,false)),/private point note/);

  const invalid = structuredClone(original);
  invalid.map.gmEntityNotes['hex:99,99']='Outside the world';
  assert.throws(()=>keyedRoom(invalid,'Original'),/Invalid private author notes/);
});

test('keep-newer restores a legacy point’s first private alias only for the same stable room point', async () => {
  const privateId = 'c8c0c752-8c88-4bd1-a6eb-5bb9958a7511';
  const save = makeSave(initial, {'0,0':'Legacy public description'},'Original');
  Object.assign(save.map.regions[0],{id:1, anchorHex:initial[0], centerHex:initial[0], pointsOfInterest:[initial[0]]});
  const old = await withNotesRoomId({...keyedRoom(save,'Original'), masterKey:'M'.repeat(32),
    playerPath:'/play/'+'A'.repeat(22), retiredPlayerKeys:[]},digest);
  const backup = await confirmedMasterBackup(old,digest);
  const latest = structuredClone(save);
  latest.map.gmEntityNotePoiIds = {[locator]:privateId};
  latest.map.gmEntityNotes = {['poi:'+privateId]:'Private text added after the old file'};
  const live = editedRoom(old,keyedRoom(latest,'Renamed original'),old.state.revision,'e'.repeat(36));
  assert.equal(live.pois.get('0,0')[0].noteId,old.pois.get('0,0')[0].noteId);
  const result = await applyMasterBackup(live,{snapshot:backup,save,expectedRevision:live.state.revision,
    policy:'keep-newer'},digest,poiPaths);
  assert.deepEqual(currentMasterDocument(result.room).save.map.gmEntityNotePoiIds,latest.map.gmEntityNotePoiIds);
  assert.deepEqual(currentMasterDocument(result.room).save.map.gmEntityNotes,latest.map.gmEntityNotes);
  assert.deepEqual(currentMasterDocument(result.room).detachedRecords,[]);
  assert.doesNotMatch(JSON.stringify(roomView(result.room,false)),/Private text added/);
});
