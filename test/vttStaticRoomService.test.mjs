import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {candidateRoom, confirmedMasterBackup, withNotesRoomId} from '../scripts/vtt-preview/room-model.mjs';
import {createChatRelay} from '../scripts/vtt-static/chat-relay.mjs';
import {createLocalVttRoomService} from '../scripts/vtt-static/room-service.mjs';

const save = JSON.parse(readFileSync(new URL('./fixtures/classic-six-regions-seed42.json', import.meta.url), 'utf8'));
const position = {q:0, r:1};
const openInput = {save, position, routes:[], marks:[], pois:[]};
const poiPaths = new Set();
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function memoryRoomStore() {
  const records = new Map();
  let writeId = 0;
  const row = snapshot => ({...snapshot, snapshot, writeId:++writeId});
  return {
    listHeaders:()=>structuredClone([...records.values()]),
    header: key => structuredClone(records.get(key)),
    master: key => structuredClone(records.get(key)),
    guest: playerPath => structuredClone([...records.values()].find(record => record.playerPath === playerPath)),
    revoked: retired => [...records.values()].some(record => record.retiredPlayerKeys.includes(retired)),
    create(snapshot) { records.set(snapshot.masterKey, structuredClone(row(snapshot))); },
    update(previous, next) {
      if (records.get(previous.masterKey)?.writeId !== previous.writeId) return false;
      if (next) records.set(next.masterKey, structuredClone(row(next)));
      else records.delete(previous.masterKey);
      return true;
    }
  };
}

function service(store, chat, paths = poiPaths) {
  const authority = createLocalVttRoomService({store, poiPaths:paths, chat,
    makePlayerUrl: async path => 'https://test.example/vtt-play.html#room=' + path.slice(6)});
  const request = (path, {method = 'GET', key, invite, body, after, heroToken, chatClient} = {}) => authority.request(new Request('https://test.example' + path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: {...(key && {authorization:'Bearer ' + key}), ...(invite && {'x-preview-room':invite}),
      ...(after !== undefined && {'x-vtt-travel-after':String(after)}), ...(heroToken && {'x-vtt-hero-access':heroToken}),
      ...(chatClient && {'x-vtt-chat-client':chatClient})}
  }));
  return Object.assign(request, {clearChat:authority.clearChat,listMasterRooms:authority.listMasterRooms});
}

test('PLACE-AC02/07: a personal place grant follows verified access and a new link after recovery', async () => {
  const icon = '/mill.svg';
  const placeId = '80a10b2c-73bd-48ff-9c6a-7cc75058c2cb';
  const locator = 'poi:1:0,1';
  const visibilityKey = 'poi:' + locator + ':mill';
  const privateText = 'Details granted to one player';
  const map = {...save.map, vttPoiSourceIds:{[locator]:placeId}, vttPoiDescriptionsById:{[placeId]:privateText}};
  const input = {...openInput, save:{...save,map}, pois:[{...position, icon, fill:'#112233', visibilityKey}]};
  const request = service(memoryRoomStore(),undefined,new Set([icon]));
  const {key} = await openRoom(request,input);
  const read = async (target, options) => {
    const response = await target('/state',options);
    assert.equal(response.status,200);
    return response.json();
  };
  const {playerPath:invite} = await read(request,{key});
  const first = {invite,heroToken:'a'.repeat(64)};
  const second = {invite,heroToken:'b'.repeat(64)};
  const register = async (target, player) => {
    const response = await target('/state?view=heroes',{...player, method:'POST',body:{kind:'register-hero-player'}});
    assert.equal(response.status,200);
    return (await response.json()).view.player;
  };
  const firstPlayer = await register(request,first);
  await register(request,second);
  const masterAction = async (target, masterKey, action) => {
    const current = await read(target,{key:masterKey});
    const response = await target('/state',{key:masterKey,method:'POST',
      body:{revision:current.revision,accessRevision:current.heroAccessRevision,...action}});
    assert.equal(response.status,200);
    return (await response.json()).view;
  };
  const shown = await masterAction(request,key,{kind:'set-object-visibility',targets:[visibilityKey],visibility:'show'});
  const noteId = shown.pois.find(point => point.visibilityKey === visibilityKey).noteId;
  const grant = {kind:'set-poi-fields',noteId,fields:['description'],playerId:firstPlayer.id,open:true};
  const opened = await masterAction(request,key,grant);
  assert.deepEqual(opened.pois[0].personalFields,{description:[firstPlayer.id]});
  const text = async (target, guest) => (await read(target,guest)).pois.find(point => point.noteId === noteId)?.fields?.description;
  assert.equal(await text(request,first),privateText);
  assert.equal(await text(request,second),undefined);
  assert.equal(await text(request,{invite}),undefined);
  assert.equal(JSON.stringify(await read(request,second)).includes(firstPlayer.id),false);

  const shared = {kind:'set-poi-fields',noteId,fields:['description'],open:true};
  await masterAction(request,key,shared);
  assert.equal(await text(request,second),privateText);
  await masterAction(request,key,{...shared,open:false});
  await masterAction(request,key,{kind:'edit-poi-description',noteId,description:'GM revision'});
  assert.equal(await text(request,first),undefined);
  assert.equal(await text(request,second),undefined);
  await masterAction(request,key,grant);
  const newer = 'Updated detail for the same recipient';
  const edited = await masterAction(request,key,{kind:'edit-poi-description',noteId,description:newer});
  assert.equal(edited.pois[0].fields.description,newer);
  assert.equal(await text(request,first),newer);
  assert.equal(await text(request,second),undefined);
  const backupResponse = await request('/open?route-backup=1',{key});
  assert.equal(backupResponse.status,200);
  const backup = await backupResponse.json();
  assert.deepEqual(backup.snapshot.recovery.personalPointFields[noteId],{description:[firstPlayer.id]});
  assert.equal(backup.snapshot.recovery.placeDescriptionEdits[noteId],newer);
  assert.equal(JSON.stringify(backup).includes(first.heroToken),false);
  await masterAction(request,key,{...grant,open:false});
  assert.equal(await text(request,first),undefined);

  const recovered = service(memoryRoomStore(),undefined,new Set([icon]));
  const response = await recovered('/open?recover=1',{key,method:'POST',body:{...backup,deferActivation:true}});
  assert.equal(response.status,200);
  const recoveredKey = (await response.json()).masterPath.slice('/master#'.length);
  assert.equal((await recovered('/activate',{key:recoveredKey,method:'POST'})).status,204);
  const newPath = (await read(recovered,{key:recoveredKey})).playerPath;
  assert.notEqual(newPath,invite);
  assert.equal((await recovered('/state',first)).status,404);
  assert.equal(await text(recovered,{...first,invite:newPath}),undefined);
  await register(recovered,{...first,invite:newPath});
  assert.equal(await text(recovered,{...first,invite:newPath}),undefined);
  const newToken = 'c'.repeat(64);
  await masterAction(recovered,recoveredKey,{kind:'set-hero-access',id:firstPlayer.id,digest:digest(newToken)});
  assert.equal(await text(recovered,{invite:newPath,heroToken:newToken}),newer);
  assert.equal(await text(recovered,{...first,invite:newPath}),undefined);
});

async function openRoom(request, body = openInput) {
  const reply = await request('/open', {method:'POST', body});
  assert.equal(reply.status, 200);
  const result = await reply.json();
  return {...result, key: result.masterPath.slice('/master#'.length)};
}

test('local VTT stages, persists and resumes a room while keeping the master map private', async () => {
  const store = memoryRoomStore();
  const request = service(store);
  const {key} = await openRoom(request, {...openInput, deferActivation:true});
  assert.equal((await request('/open', {method:'HEAD', key})).status, 202);
  assert.equal((await request('/state', {key})).status, 404);
  const resumed = service(store);
  assert.equal((await resumed('/activate', {method:'POST', key})).status, 204);
  assert.equal((await resumed('/open', {method:'DELETE', key})).status, 204);
  assert.equal((await resumed('/open', {method:'HEAD', key})).status, 204);

  const master = await (await resumed('/state', {key})).json();
  const invite = master.playerPath;
  assert.equal(master.playerUrl, 'https://test.example/vtt-play.html#room=' + invite.slice(6));
  const guest = await (await request('/state', {key, invite})).json();
  assert.ok(guest.cells.length < master.cells.length);
  assert.equal(guest.playerPath, undefined);
  assert.equal(guest.heroCards, undefined);
  assert.equal((await request('/open?document=1', {key, invite})).status, 404);
  assert.equal((await request('/state', {invite, after:guest.revision})).status, 304);
  assert.equal((await request('/state', {method:'POST', key, invite,
    body:{kind:'relocate-party', revision:0, position:{q:4, r:-2}}})).status, 409);

  const proposal = {kind:'propose-route', revision:0, route:[0, 2, 2]};
  assert.equal((await request('/state', {method:'POST', invite, body:proposal})).status, 200);
  const confirmation = {method:'POST', key, body:{kind:'confirm', revision:1}};
  const concurrent = await Promise.all([request('/state', confirmation), resumed('/state', confirmation)]);
  assert.deepEqual(concurrent.map(reply => reply.status).sort(), [200, 409]);
  const saved = store.master(key).snapshot.routeJournal;
  assert.equal(saved.active.turns.length, 1);
  const [turn] = saved.active.turns;
  assert.equal(turn.revision, 2);
  assert.deepEqual(turn.steps.map(step => step.to), [{q:1,r:1}, {q:1,r:0}, {q:1,r:-1}]);
  assert.equal((await (await resumed('/state', {key})).json()).lastRouteTurn.id, turn.id);
  const replay = await resumed('/state', {invite, after:1});
  assert.equal(replay.headers.get('content-type'), 'application/x-ndjson');
  const frames = (await replay.text()).trim().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(frames.map(frame => frame.view.position), [position, {q:1,r:1}, {q:1,r:0}, {q:1,r:-1}]);
  assert.equal(frames.at(-1).final, true);
  assert.ok(frames.every(frame => frame.view.playerPath === undefined));
  assert.ok(frames.every(frame => frame.view.lastRouteTurn === undefined));
  const rotated = await request('/state', {method:'POST', key, body:{kind:'rotate-player-link', expectedPlayerPath:invite}});
  assert.equal(rotated.status, 200);
  const {view} = await rotated.json();
  assert.notEqual(view.playerPath, invite);
  assert.deepEqual(await (await resumed('/state', {invite})).json(), {error:'Room unavailable', revoked:true});
  assert.deepEqual((await (await resumed('/state', {invite:view.playerPath})).json()).position, {q:1,r:-1});
});

test('ending an expedition preserves its turns and only a confirmed move opens the next one', async () => {
  const store = memoryRoomStore();
  const request = service(store);
  const {key} = await openRoom(request);
  const post = (body, identity = {key}) => request('/state', {method:'POST', body, ...identity});
  const {playerPath} = await (await request('/state', {key})).json();
  assert.equal((await post({kind:'propose', direction:0})).status, 200);
  assert.equal((await post({kind:'confirm', revision:1})).status, 200);

  const before = store.master(key).snapshot;
  const {id} = before.routeJournal.active;
  assert.deepEqual(await (await request('/state?view=route-archive',{key})).json(),{expeditions:[],nextOffset:null});
  const ongoing=await (await request('/state?view=route-archive&includeActive=1',{key})).json();
  assert.equal(ongoing.expeditions[0].id,id);assert.equal(ongoing.expeditions[0].active,true);
  assert.deepEqual((await (await request('/state?view=route-archive&includeActive=1&expedition='+id,{key})).json()).turns,before.routeJournal.active.turns);
  assert.equal((await request('/state?view=route-archive&includeActive=1',{invite:playerPath})).status,404);
  const end = {kind:'finish-route-expedition', revision:2, expeditionId:id};
  assert.equal((await post(end, {invite:playerPath})).status, 409);
  assert.equal((await post(end)).status, 200);
  assert.equal((await post(end)).status, 200);
  const after = store.master(key).snapshot;
  assert.deepEqual(after.routeJournal.archive, [before.routeJournal.active]);
  assert.equal(after.routeJournal.active, null);
  assert.deepEqual(after.state.position, before.state.position);
  assert.deepEqual(after.calendar, before.calendar);
  assert.equal((await request('/state?view=route-archive', {invite:playerPath})).status, 404);
  const archive = await (await request('/state?view=route-archive', {key})).json();
  assert.deepEqual(archive, {expeditions:[{id, number:1, from:position, to:{q:1,r:1}, stepCount:1}], nextOffset:null});
  const details = await (await request('/state?view=route-archive&expedition=' + id, {key})).json();
  assert.deepEqual(details.turns, before.routeJournal.active.turns);

  assert.equal((await post({kind:'relocate-party', revision:3, position})).status, 200);
  assert.equal((await post({kind:'propose', direction:0})).status, 200);
  assert.equal((await post({kind:'confirm', revision:5})).status, 200);
  const resumed = service(store);
  const current = await (await resumed('/state', {key})).json();
  assert.equal(current.routeArchiveCount, 1);
  assert.notEqual(current.routeExpeditionId, id);
  assert.notEqual(current.lastRouteTurn.id, before.routeJournal.active.turns[0].id);
  assert.equal(current.lastRouteTurn.order, 2);
});

test('a private route backup restores the same archived steps and starts new turn identities', async () => {
  const store = memoryRoomStore();
  const request = service(store);
  const {key} = await openRoom(request);
  const post = (body, masterKey = key) => request('/state', {method:'POST', key:masterKey, body});
  await post({kind:'propose', direction:0});
  assert.equal((await post({kind:'confirm', revision:1})).status, 200);
  const old = store.master(key).snapshot;
  assert.equal((await post({kind:'finish-route-expedition', revision:2, expeditionId:old.routeJournal.active.id})).status, 200);
  const backup = await (await request('/open?backup=1', {key})).json();
  const recovered = service(memoryRoomStore());
  const {backupSeal:_, ...original} = backup;
  const broken = {...original, position};
  const rejected = await recovered('/open?recover=1', {method:'POST', key, body:{
    save, deferActivation:true, snapshot:{...broken, backupSeal:digest(['vtt-master-backup-v1', key, broken])}
  }});
  assert.equal(rejected.status, 400, 'position must match the journal boundary');
  const reply = await recovered('/open?recover=1', {method:'POST', key, body:{save, snapshot:backup, deferActivation:true}});
  assert.equal(reply.status, 200);
  const imported = await reply.json();
  const recoveredKey = imported.masterPath.slice('/master#'.length);
  assert.equal((await recovered('/activate', {method:'POST', key:recoveredKey})).status, 204);
  const active = await (await recovered('/state', {key:recoveredKey})).json();
  assert.equal(active.routeArchiveCount, 1);
  assert.deepEqual(active.position, old.state.position);
  const recoveredJournal = await (await recovered('/state?view=route-archive&expedition=' + old.routeJournal.active.id,
    {key:recoveredKey})).json();
  assert.deepEqual(recoveredJournal.turns, old.routeJournal.active.turns);
  const movement = async (target, options) => (await (await target('/state?view=movement-history',options)).json()).rows;
  assert.deepEqual(await movement(recovered,{key:recoveredKey}),await movement(request,{key}));
  assert.equal((await movement(recovered,{invite:active.playerPath})).length,1);
  const send = body => recovered('/state', {method:'POST', key:recoveredKey, body});
  await send({kind:'propose', direction:2});
  const moved = await (await send({kind:'confirm', revision:1})).json();
  assert.equal(moved.view.lastRouteTurn.order, 2);
  assert.notEqual(moved.view.lastRouteTurn.id, old.routeJournal.active.turns[0].id);
  assert.deepEqual((await movement(recovered,{key:recoveredKey})).map(row => row.id),
    [moved.view.lastRouteTurn.id,old.routeJournal.active.turns[0].id]);
  const {routeHistory: __, ...recovery} = original.recovery;
  const legacy = {...original, recovery};
  const legacyReply = await service(memoryRoomStore())('/open?recover=1', {method:'POST', key, body:{
    save, deferActivation:true, snapshot:{...legacy, backupSeal:digest(['vtt-master-backup-v1', key, legacy])}
  }});
  assert.equal(legacyReply.status, 200);
  const routeHistory = original.recovery.routeHistory;
  const outsideBoundary = structuredClone(routeHistory.journal);
  outsideBoundary.archive[0].turns[0].revision = 1_000_000;
  outsideBoundary.revisionLimits[routeHistory.boundary.lineageId] = 1_000_000;
  for (const [journal, count] of [
    [{...routeHistory.journal, version:2}, undefined],
    [outsideBoundary, undefined],
    [{...routeHistory.journal, archive:[...routeHistory.journal.archive, routeHistory.journal.archive[0]]}, 1]
  ]) {
    const snapshot = {...original, recovery:{...recovery, routeHistory:{...routeHistory, journal}}};
    const saved = {...snapshot, backupSeal:digest(['vtt-master-backup-v1', key, snapshot])};
    const target = service(memoryRoomStore());
    const opened = await target('/open?recover=1', {method:'POST', key, body:{save, snapshot:saved, deferActivation:true}});
    assert.equal(opened.status, 200);
    const receipt = await opened.json();
    const newKey = receipt.masterPath.slice('/master#'.length);
    assert.equal((await target('/activate', {method:'POST', key:newKey})).status, 204);
    const restored = await (await target('/state', {key:newKey})).json();
    assert.deepEqual(restored.position, original.position);
    assert.equal(restored.routeHistoryPartial, true);
    assert.equal(restored.routeArchiveCount, count);
    assert.equal(restored.routeKnownThrough, count);
  }
});

test('a guest replay and a fresh chat omit a hex hidden before confirming the route', async () => {
  const request = service(memoryRoomStore());
  const {key} = await openRoom(request);
  const master = {key, chatClient:crypto.randomUUID()};
  const {playerPath} = await (await request('/state', master)).json();
  const guest = {invite:playerPath, chatClient:crypto.randomUUID()};
  const post = (body, identity = master) => request('/state', {method:'POST', body, ...identity});
  assert.equal((await post({kind:'set-object-visibility', revision:0, visibility:'hide', targets:['hex:0,0']})).status, 200);
  assert.equal((await post({kind:'propose-route', revision:1, route:[2,0]}, guest)).status, 200);
  assert.equal((await post({kind:'confirm', revision:2})).status, 200);
  const replay = await request('/state', {...guest, after:2});
  assert.match(replay.headers.get('content-type'), /application\/json/);
  const guestView = await replay.json();
  assert.deepEqual(guestView.position, {q:1,r:0});
  assert.ok(!guestView.cells.some(cell => cell.q === 0 && cell.r === 0));
  const guestChat = await (await request('/state?view=chat', guest)).json();
  assert.deepEqual(guestChat.events[0].steps, []);
  const masterChat = await (await request('/state?view=chat', master)).json();
  assert.deepEqual(masterChat.events[0].steps[0].to, {q:0,r:0});
  const readHistory = async identity => (await (await request('/state?view=movement-history',identity)).json()).rows;
  assert.deepEqual(await readHistory(guest),[]);
  assert.equal((await readHistory(master))[0].id, masterChat.events[0].eventId);
  // Disclosing the hex later cannot backfill a step that was hidden at confirmation.
  await post({kind:'set-object-visibility', revision:3, visibility:'show', targets:['hex:0,0']});
  assert.deepEqual(await readHistory(guest),[]);
});

test('local VTT imports a valid legacy master backup and keeps the existing room on failure', async () => {
  const legacyKey = 'M'.repeat(32);
  const legacy = await withNotesRoomId({...candidateRoom(openInput, poiPaths),
    mapDigest:digest(['classic', save.map]), masterKey:legacyKey, playerPath:'/play/' + 'A'.repeat(22), retiredPlayerKeys:[]}, digest);
  const snapshot = await confirmedMasterBackup(legacy, digest);
  const request = service(memoryRoomStore());
  const original = await openRoom(request);
  const recover = body => request('/open?recover=1', {method:'POST', key:legacyKey, body:{save, deferActivation:true, snapshot:body}});
  assert.equal((await recover({...snapshot, history:[]})).status, 400);
  assert.equal((await request('/open', {method:'HEAD', key:original.key})).status, 204);
  const reply = await recover(snapshot);
  assert.equal(reply.status, 200);
  const recovered = await reply.json();
  const key = recovered.masterPath.slice('/master#'.length);
  assert.notEqual(key, legacyKey);
  assert.deepEqual(recovered.snapshot.position, position);
  assert.equal((await request('/activate', {method:'POST', key})).status, 204);
  assert.equal((await request('/open?backup=1', {key})).status, 200);
  assert.equal((await request('/state', {invite:legacy.playerPath})).status, 404);
  assert.deepEqual((await (await request('/open?document=1', {key})).json()).snapshot.position, position);
});

test('local VTT records confirmed travel once, projects visible geography, and clears the transient feed', async () => {
  const request = service(memoryRoomStore());
  const {key} = await openRoom(request, {...openInput, routes:[
    {kind:'road', width:2, points:[[0, 0], [24.249, 42]], visibilityKey:'road:1:0,0_0,1'},
    {kind:'river', width:2, points:[[0, 28], [24.249, 14]], visibilityKey:'river:1:0,28_24d249,14'}
  ]});
  const master = {key, chatClient:crypto.randomUUID()};
  const invite = (await (await request('/state', master)).json()).playerPath;
  const player = {invite, chatClient:crypto.randomUUID()};
  const chat = async (side, cursor) =>
    (await request('/state?view=chat' + (cursor ? '&after=' + encodeURIComponent(cursor) : ''), side)).json();
  const act = (side, body) => request('/state', {...side, method:'POST', body});
  const masterStart = await chat(master);
  const playerStart = await chat(player);
  const status = await act(master, {kind:'set-object-visibility', revision:0, visibility:'hide', targets:['river:1:0,28_24d249,14']});
  assert.equal(status.status, 200);
  const proposed = await act(player, {kind:'propose-route', revision:1, route:[2], chatClient:player.chatClient});
  assert.equal(proposed.status, 200);
  assert.equal((await chat(master, masterStart.cursor)).proposalAuthor.number, 1);
  const confirm = {kind:'confirm', revision:2};
  const confirmations = await Promise.all([act(master, confirm), act(master, confirm)]);
  assert.deepEqual(confirmations.map(response => response.status).sort(), [200, 409]);
  const masterFeed = await chat(master, masterStart.cursor);
  assert.deepEqual(masterFeed.events.map(event => event.steps), [[{
    from:{q:0,r:1}, to:{q:0,r:0}, direction:2, road:'road', river:true, crossing:'bridge'
  }]]);
  const guestFeed = await chat(player, playerStart.cursor);
  assert.deepEqual(guestFeed.events.map(event => event.steps), [[{
    from:{q:0,r:1}, to:{q:0,r:0}, direction:2, road:'road'
  }]]);
  const settled = await (await request('/state', master)).json();
  assert.deepEqual(settled.lastRouteTurn.steps, masterFeed.events[0].steps);
  assert.equal(masterFeed.events[0].eventId, settled.lastRouteTurn.id);
  assert.equal(guestFeed.events[0].eventId, settled.lastRouteTurn.id);
  const newPlayer = {...player, chatClient:crypto.randomUUID()};
  const initialFeed = await chat(newPlayer);
  assert.equal(initialFeed.gap, false);
  assert.equal(initialFeed.profile.number, 2);
  assert.deepEqual(initialFeed.events, guestFeed.events);
  assert.deepEqual((await chat(newPlayer, initialFeed.cursor)).events, []);
  assert.equal((await request('/state?view=chat', {invite:'/play/' + 'X'.repeat(22), chatClient:player.chatClient})).status, 404);
  assert.equal((await chat(master, masterFeed.cursor)).events.length, 0);
  request.clearChat(key);
  assert.deepEqual((await chat(master, masterStart.cursor)).events, []);
});

test('local VTT returns a tray roll result to its requester and keeps its private feed restricted', async () => {
  const request = service(memoryRoomStore());
  const {key} = await openRoom(request);
  const master = {key, chatClient:crypto.randomUUID()};
  const invite = (await (await request('/state', master)).json()).playerPath;
  const sender = {invite, chatClient:crypto.randomUUID()};
  const other = {invite, chatClient:crypto.randomUUID()};
  const chatPath = '/state?view=chat';
  const action = {kind:'gm-roll', formula:'1d17', requestId:crypto.randomUUID()};
  const send = async () => (await request(chatPath, {...sender, method:'POST', body:action})).json();
  const result = await send();
  assert.equal(result.ok, true);
  assert.equal(result.roll.formula, '1d17');
  assert.ok(result.roll.total >= 1 && result.roll.total <= 17);
  assert.deepEqual(await send(), result);

  const feed = async side => (await request(chatPath, side)).json();
  for (const recipient of [master, sender]) {
    const {events} = await feed(recipient);
    assert.equal(events.length, 1);
    assert.equal(events[0].total, result.roll.total);
  }
  assert.deepEqual((await feed(other)).events, []);
  const publicMessage = await (await request(chatPath, {...sender, method:'POST',
    body:{kind:'message', text:'Обычное сообщение', requestId:crypto.randomUUID()}})).json();
  assert.equal(publicMessage.ok, true);
  assert.match(publicMessage.eventId, /^[0-9a-f]{64}$/);
});

test('guest replay acknowledgement and authorized feeds use the same opaque event identity', async () => {
  let time = 200_000;
  const store = memoryRoomStore();
  const createRequest = () => service(store, createChatRelay({now: () => time, periodic:false}));
  const request = createRequest();
  const {key} = await openRoom(request);
  const master = {key, chatClient:crypto.randomUUID()};
  const invite = (await (await request('/state', master)).json()).playerPath;
  const sender = {invite, chatClient:crypto.randomUUID()};
  const other = {invite, chatClient:crypto.randomUUID()};
  const path = '/state?view=chat';
  const action = {kind:'guest-chat-replay', requestId:crypto.randomUUID(), queuedAgeMs:60_000,
    replayDeadline:260_000, action:{kind:'gm-message', text:'Приватный отложенный 1d17'}};
  const post = (side, body) => request(path, {...side, method:'POST', body});
  const expectedId = createHash('sha256')
    .update('hexcrawl:chat-event:v1:' + sender.chatClient + ':' + action.requestId).digest('hex');
  const reply = await post(sender, action);
  assert.equal(reply.status, 200);
  assert.deepEqual(await reply.json(), {ok:true, eventId:expectedId});
  assert.deepEqual(await (await post(sender, action)).json(), {ok:true, eventId:expectedId});
  for (const recipient of [master, sender]) {
    const {events, guestChatClock} = await (await request(path, recipient)).json();
    assert.equal(guestChatClock, recipient === sender ? time : undefined);
    assert.equal(events.length, 1);
    assert.equal(events[0].eventId,expectedId);
    assert.equal(events[0].at,140_000);
  }
  assert.deepEqual((await (await request(path, other)).json()).events, []);
  assert.equal((await post(master, action)).status, 400);
  assert.equal((await post(sender, {...action, queuedAgeMs:120_000})).status, 400);
  assert.equal((await post(sender, {...action, requestId:crypto.randomUUID(), queuedAgeMs:119_000, replayDeadline:time})).status, 400);
  assert.equal((await post(sender, {...action, replayDeadline:undefined})).status, 400);
  assert.equal((await post(sender, {...action, action:{kind:'profile', name:'Руна', color:'#9fcbff'}})).status, 400);
  assert.equal((await post(sender, {...action.action, requestId:crypto.randomUUID(), queuedAgeMs:10})).status, 400);
  const readHeader = store.header;
  store.header = roomKey => {
    time += 1;
    return readHeader(roomKey);
  };
  const elapsed = await post(sender, {...action, requestId:crypto.randomUUID(), queuedAgeMs:119_999});
  assert.equal(elapsed.status, 400);
  store.header = readHeader;
  assert.doesNotMatch(JSON.stringify((await store.master(key)).snapshot), /Приватный отложенный/);
  const resumed = createRequest();
  assert.deepEqual((await (await resumed(path, master)).json()).events, []);
  const otherRoom = await openRoom(request);
  const otherInvite = (await (await request('/state', {key:otherRoom.key})).json()).playerPath;
  assert.deepEqual((await (await request(path, {...sender, invite:otherInvite})).json()).events, []);
  const rotated = await request('/state', {...master, method:'POST', body:{kind:'rotate-player-link', expectedPlayerPath:invite}});
  assert.equal(rotated.status, 200);
  const newPath = (await rotated.json()).view.playerPath;
  const rejected = await post(sender, {...action, requestId:crypto.randomUUID()});
  assert.equal(rejected.status, 404);
  assert.equal((await rejected.json()).revoked, true);
  const view = await (await request(path, {...sender, invite:newPath})).json();
  assert.deepEqual(view.events.map(event => event.eventId), [expectedId]);
});

test('campaign rolls preserve faces over expiry and recovery without saving prose or granting by name', async () => {
  let time = 600_000;
  const faces = [2,4,3,5,4,4];
  const store = memoryRoomStore();
  const request = service(store,createChatRelay({now:() => time,random:() => faces.shift(),periodic:false}));
  const {key} = await openRoom(request);
  const master = {key,chatClient:crypto.randomUUID()};
  const invite = (await (await request('/state',master)).json()).playerPath;
  const sender = {invite,chatClient:crypto.randomUUID(),heroToken:'a'.repeat(64)};
  const other = {invite,chatClient:crypto.randomUUID(),heroToken:'b'.repeat(64)};
  const post = (who,body) => request('/state?view=chat',{...who,method:'POST',
    body:{requestId:crypto.randomUUID(),...body}});
  const archive = async (target,who,view = 'roll-history') =>
    (await (await target('/state?view=' + view,who)).json()).rows;
  const registered = await request('/state?view=heroes',{...sender,method:'POST',body:{kind:'register-hero-player'}});
  assert.equal(registered.status,200);
  const {view:{player}} = await registered.json();
  for (const who of [sender,other]) {
    assert.equal((await post(who,{kind:'profile',name:'Same name',color:'#9fcbff'})).status,200);
  }
  const draft = {kind:'message',text:'Surrounding prose 2d6',requestId:crypto.randomUUID()};
  const open = await (await post(sender,draft)).json();
  assert.deepEqual(await (await post(sender,draft)).json(),open);
  time += 1;
  const shared = await (await post(sender,{kind:'gm-roll',formula:'2d6'})).json();
  time += 1;
  const gm = await (await post(master,{kind:'gm-roll',formula:'2d6'})).json();
  const forMaster = await archive(request,master);
  assert.deepEqual(forMaster.map(row => row.rolls[0].groups[0].faces),[[5,5],[4,6],[3,5]]);
  assert.deepEqual(forMaster.map(row => row.rolls[0].total),[10,10,8]);
  assert.deepEqual(forMaster.map(row => row.id),[gm.eventId,shared.eventId,open.eventId]);
  assert.deepEqual((await archive(request,sender)).map(row => row.id),[shared.eventId,open.eventId]);
  assert.deepEqual((await archive(request,other)).map(row => row.id),[open.eventId]);
  assert.deepEqual((await archive(request,{...other,chatClient:sender.chatClient})).map(row => row.id),[open.eventId]);
  const backup = await (await request('/open?backup=1',master)).json();
  const backupText = JSON.stringify(backup);
  assert.doesNotMatch(backupText,new RegExp('Surrounding prose|' + sender.chatClient));
  assert.deepEqual(backup.recovery.rollHistory.map(row => row.id),[open.eventId,shared.eventId,gm.eventId]);
  time += 31 * 86400_000;
  assert.deepEqual((await (await request('/state?view=chat',sender)).json()).events,[]);
  assert.deepEqual(await archive(request,master),forMaster);
  const recovered = service(memoryRoomStore());
  const response = await recovered('/open?recover=1',{method:'POST',key,body:{save,snapshot:backup,deferActivation:true}});
  assert.equal(response.status,200);
  const restoredKey = (await response.json()).masterPath.slice('/master#'.length);
  assert.equal((await recovered('/activate',{method:'POST',key:restoredKey})).status,204);
  const restored = {key:restoredKey};
  assert.deepEqual(await archive(recovered,restored),forMaster);
  const restoredInvite = (await (await recovered('/state',restored)).json()).playerPath;
  assert.deepEqual((await archive(recovered,{...other,invite:restoredInvite})).map(row => row.id),[open.eventId]);
  const restoredSender = {invite:restoredInvite,chatClient:crypto.randomUUID(),heroToken:'c'.repeat(64)};
  for (const view of ['roll-history','game-history']) {
    assert.deepEqual((await archive(recovered,restoredSender,view)).map(row => row.id),[open.eventId]);
  }
  const restoredState = await (await recovered('/state',restored)).json();
  const reissue = await recovered('/state',{...restored,method:'POST',body:{kind:'set-hero-access',id:player.id,
    digest:digest(restoredSender.heroToken),revision:restoredState.revision,accessRevision:restoredState.heroAccessRevision}});
  assert.equal(reissue.status,200);
  for (const view of ['roll-history','game-history']) {
    const restoredRolls = await archive(recovered,restoredSender,view);
    assert.deepEqual(restoredRolls.map(row => row.id),[shared.eventId,open.eventId]);
    assert.deepEqual(restoredRolls[0].rolls[0].groups[0].faces,[4,6]);
    assert.doesNotMatch(JSON.stringify(restoredRolls),new RegExp(player.id+'|verifiedAuthor|'+restoredSender.heroToken));
    const namesake = {...other,invite:restoredInvite};
    assert.deepEqual((await archive(recovered,namesake,view)).map(row => row.id),[open.eventId]);
  }
  const updatedState = await (await recovered('/state',restored)).json();
  const revoke = await recovered('/state',{...restored,method:'POST',body:{kind:'set-hero-access',id:player.id,
    digest:null,revision:updatedState.revision,accessRevision:updatedState.heroAccessRevision}});
  assert.equal(revoke.status,200);
  assert.deepEqual((await archive(recovered,restoredSender,'game-history')).map(row => row.id),[open.eventId]);
  // A failed persistence attempt does not discard the earlier archive.
  const update = store.update;
  store.update = () => false;
  const pending = {kind:'roll',formula:'1d6',requestId:crypto.randomUUID()};
  faces.push(1);
  assert.equal((await post(sender,pending)).status,503);
  assert.deepEqual(await archive(request,master),forMaster);
  store.update = update;
  const retried = await (await post(sender,pending)).json();
  assert.equal(retried.roll.total,2);
  assert.deepEqual((await archive(request,master)).map(row => row.id),[retried.eventId,...forMaster.map(row => row.id)]);
});

test('shared-link players create and share one private sheet with recoverable access', async () => {
  const store = memoryRoomStore();
  const request = service(store);
  const {key} = await openRoom(request);
  const master = async () => (await request('/state', {key})).json();
  const invite = (await master()).playerPath;
  const heroes = '/state?view=heroes';
  const [first, second, third] = ['a', 'b', 'c'].map(value => value.repeat(64));
  const guest = async (heroToken, body, expected = 200) => {
    const response = await request(heroes, {invite, heroToken, ...(body && {method:'POST', body})});
    assert.equal(response.status, expected);
    const result = await response.json();
    return body ? result.view : result;
  };
  const actAsMaster = async (body, expected = 200) => {
    const response = await request('/state', {method:'POST', key, body});
    assert.equal(response.status, expected);
    return (await response.json()).view;
  };
  const register = {kind:'register-hero-player'};
  const id = 'a09186b0-bf04-432e-9c9b-abf3c530468b';
  const create = {kind:'create-player-hero', id, card:{name:'Mira', description:'Scout'}};
  await guest(first, create, 409);
  const firstView = await guest(first, register);
  assert.deepEqual(await guest(first, register), firstView);
  const secondView = await guest(second, register);
  const thirdView = await guest(third, register);
  assert.equal(new Set(thirdView.players.map(({name}) => name)).size, 3);
  assert.deepEqual(Object.keys(thirdView.players[0]).sort(), ['id', 'name']);
  const created = await guest(first, create);
  assert.equal(created.cards[0].id, id);
  assert.deepEqual(created.assignments[id], [firstView.player.id]);
  assert.deepEqual(await guest(first, create), created);
  await guest(second, create, 409);
  assert.deepEqual((await guest(second)).cards, []);
  assert.deepEqual((await guest(third)).assignments, {});
  const grant = player => ({kind:'grant-hero-control', id, playerId:player.id});
  const edit = (name, cardRevision) => ({kind:'edit-assigned-hero', id, cardRevision, card:{name, description:'Scout'}});
  await guest(second, grant(thirdView.player), 409);
  await guest(second, edit('Unauthorised', 0), 409);
  await guest(first, grant(secondView.player));
  const shared = await guest(second, grant(thirdView.player));
  assert.deepEqual(shared.assignments[id], [firstView.player.id, secondView.player.id, thirdView.player.id]);
  assert.equal((await guest(second, edit('New name', 0))).cards[0].name, 'New name');
  await guest(first, edit('Stale edit', 0), 409);
  assert.equal((await guest(third)).cards[0].name, 'New name');
  const beforeMasterEdit = await master();
  const updated = await actAsMaster({...edit('GM edit', 1), kind:'edit-hero', revision:beforeMasterEdit.revision});
  assert.equal(updated.heroCards.length, 1);
  assert.equal(updated.heroCards[0].name, 'GM edit');
  const resumed = service(store);
  const reconnected = await (await resumed(heroes, {invite, heroToken:second})).json();
  assert.equal(reconnected.cards[0].name, 'GM edit');
  assert.deepEqual(reconnected.assignments, shared.assignments);
  assert.equal((await (await resumed('/state', {invite})).json()).heroCards, undefined);

  const backup = await (await request('/open?backup=1', {key})).json();
  assert.deepEqual(backup.recovery.heroes.assignments, shared.assignments);
  assert.equal(backup.recovery.heroes.players.some(player => Object.hasOwn(player, 'digest')), false);
  const remove = {kind:'assign-hero', id, playerIds:[firstView.player.id, thirdView.player.id], accessRevision:updated.heroAccessRevision};
  await actAsMaster(remove);
  assert.deepEqual((await guest(second)).cards, []);
  await guest(second, grant(firstView.player), 409);
  assert.deepEqual((await guest(first)).assignments[id], [firstView.player.id, thirdView.player.id]);
});

test('reference rolls persist in the master room and project only permitted result labels to chat', async () => {
  const store = memoryRoomStore();
  let time = 10_000;
  const relay = createChatRelay({now: () => time, periodic:false});
  const request = service(store, relay);
  const {key} = await openRoom(request);
  const master = {key, chatClient:crypto.randomUUID()};
  const view = async () => (await request('/state', master)).json();
  const act = async (action, suppliedRevision) => {
    const revision = suppliedRevision ?? (await view()).revision;
    const response = await request('/state?view=reference', {...master, method:'POST', body:{...action, revision}});
    assert.equal(response.status, 200);
    return (await response.json()).view;
  };
  const invited = (await view()).playerPath;
  const guestA = {invite:invited, chatClient:crypto.randomUUID()};
  const guestB = {invite:invited, chatClient:crypto.randomUUID()};
  const chat = async (user, after) => (await request('/state?view=chat' + (after ? '&after=' + encodeURIComponent(after) : ''), user)).json();
  const card = {id:crypto.randomUUID(), type:'creature', title:'Хранитель моста', text:'У этого существа есть секрет.', public:false};
  const table = {id:crypto.randomUUID(), title:'На мосту', version:0, method:'range', sides:[6], public:false,
    rows:[{id:crypto.randomUUID(), min:1, max:6, cardId:card.id}]};
  const resultId = crypto.randomUUID();
  await act({kind:'reference-save-card', card});
  await act({kind:'reference-save-table', table});
  assert.equal((await request('/state?view=reference', {...guestA, method:'POST',
    body:{kind:'reference-roll', tableId:table.id, requestId:resultId}})).status, 404);
  assert.equal((await (await request('/state', guestA)).json()).referenceLibrary, undefined);

  const first = await act({kind:'reference-roll', tableId:table.id, requestId:resultId});
  const result = first.referenceLibrary.results[0];
  assert.equal(result.text, card.title);
  assert.equal(result.tableVersion, 1);
  assert.deepEqual((await chat(guestA)).events, []);
  const history = async (user, current = request) =>
    (await current('/state?view=game-history&kind=roll',user)).json();
  const [privateRoll] = (await history(master)).rows;
  assert.equal(privateRoll.id,resultId);
  assert.equal(privateRoll.at,time);
  assert.equal(privateRoll.visibility,'gm');
  assert.deepEqual(privateRoll.reference,{formula:'1d6',faces:result.faces,text:card.title});
  assert.deepEqual((await history(guestA)).rows,[]);
  time += 5_000;
  const repeated = await act({kind:'reference-roll', tableId:table.id, requestId:resultId});
  assert.deepEqual(repeated.referenceLibrary.results,[result]);
  const afterReload = service(store, relay);
  const restored = await (await afterReload('/state', master)).json();
  assert.deepEqual(restored.referenceLibrary.results[0], result);

  await act({kind:'reference-save-card', card:{...card, public:true}});
  const revision = (await view()).revision;
  const published = await Promise.all([
    act({kind:'reference-publish', resultId}, revision), act({kind:'reference-publish', resultId}, revision)
  ]);
  assert.equal(published[0].referenceLibrary.results[0].publication.eventId, published[1].referenceLibrary.results[0].publication.eventId);
  const visible = await chat(guestA);
  assert.deepEqual(visible.events.map(event => [event.text, event.faces]), [[card.title, result.faces]]);
  assert.ok(visible.events.every(event => event.referenceResultId === undefined));
  const [sharedRoll] = (await history(guestA)).rows;
  const olderRolls = async until => (await (await request('/state?view=game-history&kind=roll&until='+until,guestA)).json()).rows;
  assert.deepEqual(await olderRolls(visible.events[0].at),[],'published after the draw, still in live chat');
  assert.deepEqual(await olderRolls(visible.events[0].at+1),[sharedRoll]);
  assert.deepEqual(sharedRoll,{...privateRoll,date:privateRoll.date.slice(0,5),visibility:'public'});
  assert.equal((await history(master)).rows.length,1);
  assert.equal((await history(guestA)).rows.length,1);

  await act({kind:'reference-save-card', card});
  assert.deepEqual((await chat(guestA, visible.cursor)).events, []);
  const fresh = await chat(guestB);
  assert.deepEqual(fresh.events.map(event => [event.referenceLabel, event.faces]), [['card-unavailable', result.faces]]);
  assert.ok(!JSON.stringify(fresh).includes(card.title) && !JSON.stringify(fresh).includes(card.id) &&
    !JSON.stringify(fresh).includes(card.text));
  const revokedHistory = await history(guestB);
  assert.deepEqual(revokedHistory.rows[0].reference,{formula:'1d6',faces:result.faces,fallback:'card-unavailable'});
  assert.doesNotMatch(JSON.stringify(revokedHistory),/Хранитель моста|У этого существа есть секрет/);
  time += 120_000;
  await act({kind:'reference-publish', resultId}, revision);
  assert.deepEqual((await chat({...guestB, chatClient:crypto.randomUUID()})).events, []);
  assert.equal((await view()).referenceLibrary.results[0].publication.eventId, visible.events[0].eventId);
});

test('REF-REV-02: a stale card draft conflicts even when it uses the latest room revision', async () => {
  const store = memoryRoomStore();
  const firstTab = service(store);
  const secondTab = service(store);
  const {key} = await openRoom(firstTab);
  const view = async tab => (await tab('/state', {key})).json();
  const act = (tab, revision, action) =>
    tab('/state?view=reference', {key, method:'POST', body:{...action, revision}});
  const original = {
    id:crypto.randomUUID(), type:'creature', title:'Хранитель моста', text:'Ушёл к переправе.', public:true
  };
  const create = await act(firstTab, (await view(firstTab)).revision, {kind:'reference-save-card', card:original});
  assert.equal(create.status, 200);
  const firstDraft = (await view(firstTab)).referenceLibrary.cards[0];
  const staleDraft = (await view(secondTab)).referenceLibrary.cards[0];
  const latest = {...firstDraft, title:'Хранитель брода', text:'Спрятался под мостом.', public:false};
  const save = await act(firstTab, (await view(firstTab)).revision,
    {kind:'reference-save-card', card:latest, expectedCard:firstDraft});
  assert.equal(save.status, 200);
  const refreshed = await view(secondTab);
  assert.deepEqual(refreshed.referenceLibrary.cards, [latest]);
  const conflict = await act(secondTab, refreshed.revision, {kind:'reference-save-card',
    card:{...staleDraft, title:'Хранитель леса', text:'Старая версия текста.'}, expectedCard:staleDraft});
  assert.equal(conflict.status, 409);
  assert.equal((await conflict.json()).code, 'card-version');
  const after = await view(firstTab);
  assert.equal(after.revision, refreshed.revision);
  assert.deepEqual(after.referenceLibrary.cards, [latest]);
  const backup = await (await firstTab('/open?backup=1', {key})).json();
  assert.deepEqual(backup.recovery.referenceLibrary.cards, [latest]);

  assert.equal((await act(firstTab, after.revision, {kind:'reference-delete-card', cardId:latest.id})).status, 200);
  const deleted = await view(secondTab);
  const resurrect = await act(secondTab, deleted.revision,
    {kind:'reference-save-card', card:latest, expectedCard:latest});
  assert.equal(resurrect.status, 409);
  assert.equal((await resurrect.json()).code, 'card-version');
  assert.deepEqual((await view(firstTab)).referenceLibrary.cards, []);
});

test('reference publication retries pending delivery only, and private copies restore without chat', async () => {
  const store = memoryRoomStore();
  let time = 15_000;
  const updates = [];
  const hostChat = createChatRelay({now:()=>time, periodic:false});
  const host = createLocalVttRoomService({store, poiPaths, chat:hostChat});
  const follower = createLocalVttRoomService({store, poiPaths, chat:createChatRelay({now:()=>time, periodic:false}),
    ownsChat:()=>false, shareChatUpdate:(_room, update) => updates.push(update)});
  const headers = key => ({authorization:'Bearer ' + key, 'x-vtt-chat-client':crypto.randomUUID()});
  const send = (authority, path, init) => authority.request(new Request('https://test.example' + path, init));
  const {masterPath} = await (await send(host, '/open', {method:'POST', body:JSON.stringify(openInput)})).json();
  const key = masterPath.slice('/master#'.length);
  const current = async () => (await send(host, '/state', {headers:headers(key)})).json();
  const action = async (authority, input) => send(authority, '/state?view=reference', {
    method:'POST', headers:headers(key), body:JSON.stringify({revision:(await current()).revision, ...input})
  });
  const table = {id:crypto.randomUUID(), version:0, title:'На переправе', method:'uniform', public:true,
    rows:[{id:crypto.randomUUID(), text:'Брод открыт'}]};
  const resultId = crypto.randomUUID();
  assert.equal((await action(host, {kind:'reference-save-table', table})).status, 200);
  assert.equal((await action(follower, {kind:'reference-roll', tableId:table.id, requestId:resultId})).status, 200);
  assert.equal((await current()).referenceLibrary.results[0].publication.delivered, false);
  assert.equal(updates.length, 1);
  time += 5_000;
  assert.equal((await action(host, {kind:'reference-roll', tableId:table.id, requestId:resultId})).status, 200);
  assert.equal((await current()).referenceLibrary.results[0].publication.delivered, true);
  const chatBefore = await (await send(host, '/state?view=chat', {headers:headers(key)})).json();
  assert.deepEqual(chatBefore.events.map(event => event.text), ['Брод открыт']);

  const backup = await (await send(host, '/open?backup=1', {headers:headers(key)})).json();
  assert.equal(backup.recovery.referenceLibrary.results[0].id, resultId);
  const destination = service(memoryRoomStore(), createChatRelay({now:()=>time, periodic:false}));
  const recover = snapshot => destination('/open?recover=1', {key, method:'POST', body:{save, snapshot, deferActivation:true}});
  const bad = structuredClone(backup);
  bad.recovery.referenceLibrary.version = 2;
  assert.equal((await recover(bad)).status, 400);
  const restored = await (await recover(backup)).json();
  const newKey = restored.masterPath.slice('/master#'.length);
  assert.equal((await destination('/activate', {key:newKey, method:'POST'})).status, 204);
  const restoredMaster = await (await destination('/state', {key:newKey})).json();
  assert.deepEqual(restoredMaster.referenceLibrary.results, backup.recovery.referenceLibrary.results);
  const recoveredHistory = await (await destination('/state?view=game-history&kind=roll',{key:newKey})).json();
  assert.equal(recoveredHistory.rows[0].id,resultId);
  assert.deepEqual(recoveredHistory.rows[0].reference,{formula:'',faces:[],text:'Брод открыт'});
  assert.deepEqual((await (await destination('/state?view=chat', {key:newKey, chatClient:crypto.randomUUID()})).json()).events, []);
  assert.equal((await destination('/state?view=reference', {key:newKey, method:'POST', body:{kind:'reference-publish', resultId}})).status, 200);
  assert.deepEqual((await (await destination('/state?view=chat', {key:newKey, chatClient:crypto.randomUUID()})).json()).events, []);
});

test('map table definitions initialize a new local room without its original cards or history', async () => {
  const store = memoryRoomStore();
  const request = service(store);
  const sourceCard = crypto.randomUUID();
  const sourceTable = crypto.randomUUID();
  const portable = {schema:'hexcrawl-reference-tables', version:1, cards:[], tables:[{
    id:sourceTable, title:'На переправе', method:'weighted', rows:[
      {id:crypto.randomUUID(), text:'Лодка', cardId:sourceCard, weight:0.5},
      {id:crypto.randomUUID(), text:'Мост', weight:1.5}
    ]
  }]};
  const {key} = await openRoom(request, {...openInput, save:{...save, referenceTables:portable}});
  const master = await (await request('/state', {key})).json();
  const guest = await (await request('/state', {invite:master.playerPath})).json();
  assert.equal(guest.referenceLibrary, undefined);
  const [table] = master.referenceLibrary.tables;
  assert.notEqual(table.id, sourceTable);
  assert.deepEqual(table.rows.map(({text, weight, cardId, cardUnavailable}) => [text, weight, cardId, cardUnavailable]),
    [['Лодка', 0.5, undefined, true], ['Мост', 1.5, undefined, undefined]]);
  assert.deepEqual(master.referenceLibrary.cards, []);
  assert.deepEqual(master.referenceLibrary.results, []);
  assert.equal((await request('/open', {method:'POST', body:{...openInput, save:{...save,
    referenceTables:{...portable, version:3}}}})).status, 400);
  assert.equal((await request('/open', {method:'HEAD', key})).status, 204);
});

test('v2 map table definitions keep classifications and behavior without importing audience or room data', async () => {
  const request = service(memoryRoomStore());
  const lookupId = crypto.randomUUID(), dualId = crypto.randomUUID(), rowId = crypto.randomUUID();
  const originalCard = {id:crypto.randomUUID(), type:'item', title:'Закрытая карточка', text:'Закрытый текст',
    public:false, readerIds:['source-reader']};
  const portable = {schema:'hexcrawl-reference-tables', version:2, cards:[],
    results:[{id:'source-roll', text:'Старый бросок'}], tables:[
      {id:lookupId, title:'Дары', gameId:'crows', kindId:'relationships', method:'lookup', usage:'lookup',
        lookupAudience:'players', rows:[{id:rowId, text:'Дар', cardId:originalCard.id}]},
      {id:dualId, title:'Предыстории', gameId:'crows', kindId:'backgrounds', method:'pair', usage:'dual',
        sides:[6,6], rows:[{id:'dice-12', text:'Вор', first:1, second:2}]}
    ]};
  const bodyFor = referenceTables => ({...openInput, save:{...save, referenceTables}});
  assert.equal((await request('/open', {method:'POST',
    body:bodyFor({...portable, cards:[originalCard]})})).status, 400);
  const {key} = await openRoom(request, bodyFor(portable));
  const master = await (await request('/state', {key})).json();
  const guest = await (await request('/state', {invite:master.playerPath})).json();
  const [lookup, dual] = master.referenceLibrary.tables;
  assert.equal(master.referenceLibrary.version, 1, 'map file version is independent from room format');
  assert.equal(guest.referenceLibrary, undefined);
  assert.notEqual(lookup.id, lookupId);
  assert.notEqual(dual.id, dualId);
  assert.notEqual(lookup.id, dual.id);
  assert.deepEqual([lookup.gameId,lookup.kindId,lookup.method,lookup.usage],
    ['crows','relationships','lookup','lookup']);
  assert.deepEqual([dual.gameId,dual.kindId,dual.method,dual.usage,dual.sides],
    ['crows','backgrounds','pair','dual',[6,6]]);
  assert.equal(lookup.lookupAudience,undefined);
  assert.deepEqual(lookup.rows,[{id:rowId,text:'Дар',cardUnavailable:true}]);
  assert.deepEqual(dual.rows,[{id:'dice-12',text:'Вор',first:1,second:2}]);
  assert.deepEqual(master.referenceLibrary.cards,[]);
  assert.deepEqual(master.referenceLibrary.results,[]);
  const attempt = await request('/state?view=reference',{key,method:'POST',body:{
    kind:'reference-roll', revision:master.revision, tableId:lookup.id, requestId:crypto.randomUUID()}});
  assert.equal(attempt.status,400);
  const after = await (await request('/state',{key})).json();
  assert.deepEqual(after.referenceLibrary,master.referenceLibrary);
  const history = await (await request('/state?view=game-history&kind=roll',{key})).json();
  assert.deepEqual(history.rows,[]);
});

test('a guest registration does not reject a portable reference import based on the previous room revision', async () => {
  const request = service(memoryRoomStore());
  const {key} = await openRoom(request);
  const master = async () => (await request('/state', {key})).json();
  const before = await master();
  const heroToken = 'a'.repeat(64);
  const registered = await request('/state?view=heroes', {invite:before.playerPath, heroToken, method:'POST',
    body:{kind:'register-hero-player'}});
  assert.equal(registered.status, 200);
  const after = await master();
  assert.ok(after.revision > before.revision);
  assert.equal(after.heroPlayers.length, 1);

  const card = {id:crypto.randomUUID(), title:'Хранитель моста', type:'creature', text:'Описание', public:false};
  const source = {id:crypto.randomUUID(), title:'На мосту', method:'uniform', public:false,
    rows:[{id:crypto.randomUUID(), cardId:card.id}]};
  const packageFile = {schema:'hexcrawl-reference-tables', version:1, cards:[card], tables:[source]};
  const response = await request('/state?view=reference', {key, method:'POST',
    body:{kind:'reference-import', revision:before.revision, file:packageFile}});
  assert.equal(response.status, 200);
  const {view} = await response.json();
  assert.ok(view.revision > after.revision);
  assert.deepEqual(view.heroPlayers, after.heroPlayers);
  const [importedCard] = view.referenceLibrary.cards;
  const [importedTable] = view.referenceLibrary.tables;
  assert.notEqual(importedCard.id, card.id);
  assert.notEqual(importedTable.id, source.id);
  assert.equal(importedTable.rows[0].cardId, importedCard.id);

  const staleDelete = await request('/state?view=reference', {key, method:'POST',
    body:{kind:'reference-delete-card', revision:before.revision, cardId:importedCard.id}});
  assert.equal(staleDelete.status, 409);
  assert.deepEqual((await master()).referenceLibrary, view.referenceLibrary);
});

test('campaign inventories transfer immediately, protect hero balances and restore a private copy', async () => {
  const request = service(memoryRoomStore());
  const {key} = await openRoom(request);
  const readMaster = () => request('/state', {key}).then(response => response.json());
  const invite = (await readMaster()).playerPath;
  const first = {invite, heroToken:'1'.repeat(64)};
  const second = {invite, heroToken:'2'.repeat(64)};
  const heroAction = (side, body) => request('/state?view=heroes', {...side, method:'POST', body});
  const guestView = side => request('/state?view=heroes', side).then(response => response.json());
  const masterAction = body => request('/state', {key, method:'POST', body});
  const referenceAction = async body => request('/state?view=reference', {key, method:'POST',
    body:{...body, revision:(await readMaster()).revision}});
  const quantity = (view, id) => view.inventory.find(row => row.id === id)?.quantity;

  assert.equal((await heroAction(first, {kind:'register-hero-player'})).status, 200);
  assert.equal((await heroAction(second, {kind:'register-hero-player'})).status, 200);
  const mira = crypto.randomUUID();
  const ren = crypto.randomUUID();
  assert.equal((await heroAction(first, {kind:'create-player-hero', id:mira, card:{name:'Мира', description:''}})).status, 200);
  assert.equal((await heroAction(second, {kind:'create-player-hero', id:ren, card:{name:'Рен', description:''}})).status, 200);

  const firstEntry = crypto.randomUUID();
  const create = {kind:'inventory-add', requestId:firstEntry, holder:mira, name:'Походный рацион', quantity:2,
    revision:(await readMaster()).revision};
  assert.equal((await heroAction(second, create)).status, 409);
  assert.equal((await masterAction(create)).status, 200);
  const card = {id:crypto.randomUUID(), type:'item', title:'Закрытый рацион', text:'Закрытое описание', public:false};
  assert.equal((await referenceAction({kind:'reference-save-card', card})).status, 200);
  const link = {kind:'inventory-link', requestId:crypto.randomUUID(), entryId:firstEntry,
    cardId:card.id, revision:(await readMaster()).revision};
  assert.equal((await heroAction(first, link)).status, 409);
  assert.equal((await masterAction(link)).status, 200);
  assert.equal((await readMaster()).inventory.find(row => row.id === firstEntry).cardId, card.id);
  const firstView = await guestView(first);
  assert.equal(firstView.inventoryRecipients.find(holder => holder.id === mira).name, 'Мира');
  assert.equal(firstView.inventoryRecipients.find(holder => holder.id === ren).name, 'Игрок 2 · 1');
  assert.equal(firstView.cards.some(hero => hero.id === ren), false);
  for (const hidden of [card.id, card.title, card.text]) assert.equal(JSON.stringify(firstView).includes(hidden), false);

  const renEntry = crypto.randomUUID();
  const transfer = {kind:'inventory-transfer', requestId:renEntry, entryId:firstEntry,
    holder:ren, quantity:1, revision:(await readMaster()).revision};
  assert.equal((await heroAction(first, transfer)).status, 200);
  assert.equal((await heroAction(first, transfer)).status, 200);
  assert.equal((await heroAction(first, {...transfer, quantity:2})).status, 409);
  assert.equal(quantity(await guestView(first), firstEntry), 1);
  assert.equal(quantity(await guestView(first), renEntry), undefined);
  assert.equal(quantity(await guestView(second), firstEntry), undefined);
  assert.equal(quantity(await guestView(second), renEntry), 1);
  assert.equal((await guestView(second)).inventory.find(row => row.id === renEntry).cardId, undefined);
  const renamedCard = {...card,title:'Новый рацион', public:true};
  assert.equal((await referenceAction({kind:'reference-save-card', card:renamedCard, expectedCard:card})).status, 200);
  assert.equal((await readMaster()).inventory.find(row => row.id === renEntry).card.title, renamedCard.title);
  assert.equal((await guestView(second)).inventory.find(row => row.id === renEntry).card, undefined);

  const stashId=crypto.randomUUID();
  assert.equal((await masterAction({kind:'expedition',op:'store',storeId:stashId,name:'Схрон у лагеря',hero:'',revision:(await readMaster()).revision})).status,200);
  const common = crypto.randomUUID();
  assert.equal((await heroAction(second, {kind:'inventory-transfer', requestId:common, entryId:renEntry,
    holder:stashId, quantity:1, revision:(await readMaster()).revision})).status, 200);
  assert.equal(quantity(await guestView(first), common), 1);
  assert.equal(quantity(await guestView(second), common), 1);
  assert.equal((await guestView({invite})).inventory, undefined);
  assert.equal((await request('/state', {invite}).then(response => response.json())).inventory, undefined);

  const revision = (await readMaster()).revision;
  const consume = {kind:'inventory-spend', requestId:crypto.randomUUID(), entryId:common, quantity:1, revision};
  const competing = {...consume, requestId:crypto.randomUUID()};
  const response = await Promise.all([heroAction(first, consume), heroAction(second, competing)]);
  assert.deepEqual(response.map(result => result.status).sort(), [200, 409]);
  const accepted = response[0].ok ? [first, consume] : [second, competing];
  assert.equal((await heroAction(...accepted)).status, 200);
  assert.equal((await readMaster()).revision, revision + 1);
  assert.equal(quantity(await readMaster(), common), 0);
  for (const invalid of [-1, 0, 0.5, 2]) {
    const spend = {...consume, requestId:crypto.randomUUID(), quantity:invalid, revision:revision + 1};
    assert.equal((await heroAction(first, spend)).status, 409);
  }

  const backupResponse = await request('/open?backup=1', {key});
  const backup = await backupResponse.json();
  assert.equal(backupResponse.status, 200);
  assert.ok(backup.recovery.inventory);
  const workspace = service(memoryRoomStore());
  const restored = await workspace('/open?recover=1', {method:'POST', key, body:{save, snapshot:backup, deferActivation:true}});
  assert.equal(restored.status, 200);
  const restoredKey = (await restored.json()).masterPath.slice('/master#'.length);
  assert.equal((await workspace('/activate', {method:'POST', key:restoredKey})).status, 204);
  const restoredView = await workspace('/state', {key:restoredKey}).then(reply => reply.json());
  assert.deepEqual(restoredView.inventory, (await readMaster()).inventory);
  assert.notEqual(restoredView.playerPath, invite);
  assert.equal((await workspace('/state', {invite})).status, 404);
  assert.equal((await workspace('/state?view=heroes', {...first, invite:restoredView.playerPath})
    .then(reply => reply.json())).inventory, undefined);
  assert.equal((await referenceAction({kind:'reference-delete-card', cardId:card.id})).status, 200);
  assert.equal((await readMaster()).inventory.find(row => row.id === firstEntry).card, undefined);
  assert.equal(quantity(await guestView(first), firstEntry), 1);
  const reassignment = {kind:'assign-hero', id:mira, playerIds:[(await guestView(second)).player.id],
    accessRevision:(await readMaster()).heroAccessRevision};
  assert.equal((await masterAction(reassignment)).status, 200);
  const revoked = await guestView(first);
  assert.equal(quantity(revoked, firstEntry), undefined);
  assert.equal(quantity(revoked, common), 0);
  assert.equal((await heroAction(first, {kind:'inventory-spend', entryId:firstEntry, quantity:1,
    revision:revoked.revision, requestId:crypto.randomUUID()})).status, 409);
});

test('Party across maps: forecast, equipment, player scope, midnight, undo and recovery',async()=>{
 const {pace}=await import('../src/expedition.ts');
 for(const mode of ['classic','crows','knave','mythic']){
 const map={...save,ui:{...save.ui,generationMode:mode==='mythic'?mode:'classic',crowsEnabled:mode==='crows',knaveEnabled:mode==='knave'}};
 const api=service(memoryRoomStore()),{key}=await openRoom(api,{...openInput,save:map});
 const read=()=>api('/state',{key}).then(r=>r.json());
 const invite=(await read()).playerPath;
 assert.equal((await read()).mapMode,mode);
 const player={invite,heroToken:'c'.repeat(64)};
 const view=()=>api('/state?view=heroes',player).then(r=>r.json());
 async function send(a,guest=false,status=200){
  const res=await api(guest?'/state?view=heroes':'/state',{...guest?player:{key},method:'POST',body:{kind:'expedition',revision:(await read()).revision,...a}});
  assert.equal(res.status,status,mode+JSON.stringify(a));return (await read()).expedition;
 }
 await send({kind:'register-hero-player'},true);
 const ids=Array.from({length:4},()=>crypto.randomUUID());
 const crow={version:1,edition:'PT3',speed:5};
 for(const [i,id] of ids.entries())await send({kind:i?'create-hero':'create-player-hero',id,card:{name:'A'+i,description:'secret',...(mode==='crows'&&{crow})}},!i);
 if(mode==='crows') for(const hero of ids) await send({op:'hero',hero,fields:{away:false}});
 await send({op:'hero',hero:ids[1],fields:{away:true}},true,409);
 await send({op:'settings',manual:100},true,409);
 await send({op:'store',name:'private',hero:ids[1]});
 assert.ok(!JSON.stringify(await view()).includes('private'));
 const stash=(await read()).expedition.stores.find(store=>store.name==='private').id;
 for(const holder of ids.slice(0,3))await send({op:'add',type:'horse',name:'Horse',holder,seats:1,speed:10},holder===ids[0]);
 const entry=crypto.randomUUID();
 let j=await send({kind:'inventory-add',requestId:entry,quantity:12,holder:ids[3],name:'packs'});
 if(mode==='crows'){
  const editCrow=async patch=>send({kind:'edit-hero',id:ids[3],cardRevision:(await read()).heroCards.find(card=>card.id===ids[3]).revision,card:{name:'A3',description:'secret',crow:patch}});
  assert.equal(pace(j).speed,5);
  await send({op:'hero',hero:ids[3],fields:{wounds:2}},false,409);
  assert.equal(pace(await editCrow({...crow,wound2:2,slotEntry1:entry})).speed,5);
  j=await editCrow({...crow,wound1:2,slotEntry1:entry});
 }
 assert.equal(pace(j).speed,mode==='crows'?4:3);
 assert.equal(pace((await view()).expedition).speed,mode==='crows'?4:3);
 await send({op:'move',asset:entry,holder:'shared'},true,409);
 j=await send({op:'move',asset:entry,holder:stash});
 assert.equal(pace(j).speed,5);
 assert.equal((await view()).expedition.assets.some(a=>a.id===entry),false);
 await send({op:'move',asset:entry,holder:ids[3]});
 if(mode==='crows'){
 const editCrow=async patch=>send({kind:'edit-hero',id:ids[3],cardRevision:(await read()).heroCards.find(card=>card.id===ids[3]).revision,card:{name:'A3',description:'secret',crow:patch}});
 const unknown={version:1,edition:'PT3',mind:1,slotEntry1:entry};
 assert.equal(pace(await editCrow(unknown)).calculated,null);
 assert.equal(pace((await view()).expedition).calculated,null);
 assert.equal(pace(await send({op:'day',manualRange:2})).day.total,2);
 await send({op:'day',manualRange:null});
 const mounted=await send({op:'add',type:'horse',name:'Spare',holder:ids[3],seats:1,speed:8});
 assert.equal(pace(mounted).calculated,8);
 assert.equal(pace(await send({op:'remove',asset:mounted.assets.find(a=>a.name==='Spare').id})).calculated,null);
 const zero=pace(await editCrow({...unknown,speed:0}));
 assert.equal(zero.calculated,0);
 assert.equal(zero.day.ready,true);
 await editCrow({...crow,slotEntry1:entry});
 await send({op:'day',base:6,clock:true},true,409);
 await send({op:'day',clock:'true'},false,409);
 assert.equal((await send({op:'day',clock:true})).clock,true);
 await send({kind:'set-weather',operation:'choose',weather:'clear'});
 await send({kind:'set-calendar',calendar:{mode:'date-time',date:{year:109,month:12,day:31},time:'23:00'}});
 j=await send({op:'day',base:3,spent:55});
 assert.equal(j.day.spent,0);
 j=await send({kind:'propose-route',route:[2]});
 assert.equal(pace(j).day.road,true);
 assert.equal(pace(j).day.bridge,true);
 assert.equal(pace(j).day.total,2);
 const guest=(await view()).expedition;
 // The fixture provides no public route artwork; the private bridge/road
 // cannot affect this forecast. The GM still sees and confirms the real route.
 assert.equal(pace(guest).day.total,1);
 assert.equal(guest.segments[0].road,undefined);
 await send({kind:'cancel'});
 await send({kind:'propose-route',route:[2,5,2]});
 await send({kind:'confirm'},false,409);
 await send({kind:'cancel'});
 await send({kind:'propose-route',route:[2]});
 j=await send({kind:'confirm'});
 assert.equal(j.day.spent,1);
 assert.equal(pace(j).day.left,1);
 assert.equal((await read()).calendar.time,'23:00');
 j=await send({op:'rest'});
 assert.equal(j.day.spent,0);
 assert.equal((await read()).calendar.date.year,110);
 }else{
 await send({op:'settings',manual:6});
 j=await send({op:'hero',hero:ids[3],fields:{away:true}});
 assert.equal(pace(j).auto,10); assert.equal(pace(j).speed,6);
 await send({op:'hero',hero:ids[3],fields:{away:false}});
 await send({op:'settings',manual:0,km:8.04672,clock:true});
 await send({kind:'set-calendar',calendar:{mode:'date-time',date:{year:109,month:12,day:31},time:'23:00'}});
 j=await send({kind:'propose-route',route:[2]});
 assert.equal(pace(j).arrival,'00:40');
 assert.equal(pace(j).days,1);
 j=await send({op:'settings',costs:[{terrain:j.segments[0].terrain,factor:2}]});
 assert.equal(pace(j).mins,200);
 await send({kind:'cancel'});
 assert.equal((await read()).calendar.time,'23:00');
 await send({kind:'propose-route',route:[2]});
 const rev=(await read()).revision;
 await send({kind:'confirm'});
 await send({kind:'confirm',revision:rev},false,409);
 assert.equal((await read()).calendar.time,'02:20');
 assert.equal((await read()).calendar.date.year,110);
 }
 const snapshot=await api('/open?backup=1',{key}).then(r=>r.json());
 const other=service(memoryRoomStore());
 const restored=await other('/open?recover=1',{method:'POST',key,body:{save:map,snapshot,deferActivation:true}});
 assert.equal(restored.status,200);
 const newKey=(await restored.json()).masterPath.slice('/master#'.length);
 await other('/activate',{method:'POST',key:newKey});
 const loaded=await other('/state',{key:newKey}).then(r=>r.json());
 const current=(await read()).expedition;
 // A recovered room has a fresh route lineage and revision basis. The
 // opaque retry stamp must never be treated as saved gameplay state.
 const {procedureRestBasis:restoredBasis,stashContext:restoredStash,...restoredExpedition}=loaded.expedition;
 const {procedureRestBasis:originalBasis,stashContext:originalStash,...originalExpedition}=current;
 if(loaded.mapMode==='crows'||originalBasis!==undefined){assert.ok(Number.isSafeInteger(restoredBasis));assert.ok(Number.isSafeInteger(originalBasis));}
 if(originalStash){assert.ok(Number.isSafeInteger(originalStash.basis));assert.ok(Number.isSafeInteger(restoredStash.basis));assert.equal(restoredStash.placed,originalStash.placed);}
 assert.deepEqual(restoredExpedition,originalExpedition);
 }
});

test('game history orders actions, filters projected fields and loses historical names when permission is revoked', async () => {
  const icon = '/mill.svg';
  const visibilityKey = 'poi:poi:1:0,1:mill';
  const makeInput = (name, localized) => ({
    ...openInput,
    ...(localized && {save:{...save,map:{...save.map,editorNames:{...save.map.editorNames,'poi:1:0,1':localized}}}}),
    pois:[{...position,icon,visibilityKey,discovery:'passage',fill:'#112233',authorFields:{name}}]
  });
  const store = memoryRoomStore();
  const request = service(store,undefined,new Set([icon]));
  const input = makeInput('Old Mill',{ru:'Старая мельница',en:'Old Mill'});
  const {key} = await openRoom(request,input);
  const master = {key,chatClient:crypto.randomUUID()};
  const state = async () => (await (await request('/state',master)).json());
  const invite = (await state()).playerPath;
  const guest = {invite,chatClient:crypto.randomUUID(),heroToken:'c'.repeat(64)};
  const lateGuest = {invite,chatClient:crypto.randomUUID(),heroToken:'d'.repeat(64)};
  const send = async (path,who,body) => {
    const response = await request(path,{...who, method:'POST',body});
    assert.equal(response.status,200,JSON.stringify(body));
    return response.json();
  };
  const action = async body => send('/state',master,{revision:(await state()).revision,...body});
  const calendar = {mode:'date',date:{year:93,month:12,day:15},parts:['date']};
  await action({kind:'set-calendar',calendar});
  const {view:{player}} = await send('/state?view=heroes',guest,{kind:'register-hero-player'});
  await send('/state?view=chat',guest,{kind:'profile',name:'Следопыт',color:'#9fcbff',requestId:crypto.randomUUID()});
  const noteId = (await state()).pois[0].noteId;
  const grant = {kind:'set-poi-fields',noteId,fields:['name'],playerId:player.id};
  await action({...grant,open:true});
  const first = await send('/state?view=chat',guest,{kind:'roll',formula:'1d6',requestId:crypto.randomUUID()});
  await send('/state',guest,{kind:'propose',direction:2,revision:(await state()).revision,chatClient:guest.chatClient});
  const turn = (await action({kind:'confirm'})).view.lastRouteTurn.id;
  await new Promise(resolve => setTimeout(resolve,5));
  const last = await send('/state?view=chat',guest,{kind:'gm-roll',formula:'1d17',requestId:crypto.randomUUID()});
  const read = async (who, parameters = {}, target = request) => {
    const response = await target('/state?'+ new URLSearchParams({view:'game-history',...parameters}),who);
    assert.equal(response.status,200);
    return response.json();
  };
  const shared = await read(guest);
  assert.deepEqual(shared.rows.map(row => row.id),[last.eventId,turn,first.eventId]);
  assert.equal((await read(master,{field:'date',query:'15.12.0093'})).rows.length,3);
  assert.equal((await read(guest,{field:'date',query:'0093'})).rows.length,0);
  assert.equal((await read(guest,{field:'actor',query:'следопыт'})).rows.length,3);
  const search = async (viewer,query) => (await read(viewer,{lang:'ru',field:'any',query})).rows.map(row=>row.id);
  assert.deepEqual(await search(master,'15.12.0093'),[last.eventId,turn,first.eventId]);
  assert.deepEqual(await search(guest,'0093'),[]);
  assert.deepEqual(await search(guest,'СЛЕДОПЫТ'),[last.eventId,turn,first.eventId]);
  assert.deepEqual(await search(guest,'Old Mill'),[turn,first.eventId]);
  assert.deepEqual(await search(lateGuest,'Old Mill'),[]);
  assert.deepEqual(await search(guest,'1d17'),[last.eventId]);
  assert.deepEqual(await search(lateGuest,'1d17'),[]);
  const russian = await read(guest,{lang:'ru',field:'place',query:'мельница'});
  assert.deepEqual(russian.rows.map(row => row.id),[turn,first.eventId]);
  assert.deepEqual(russian.placeSuggestions,['Старая мельница']);
  assert.doesNotMatch(JSON.stringify(russian),/Old Mill|aliases/);
  assert.deepEqual((await read(guest,{lang:'ru',field:'place',query:'Old Mill'})).rows.map(row => row.id),[turn,first.eventId]);
  const english = await read(guest,{lang:'en',field:'place',query:'mill'});
  assert.deepEqual(english.rows.map(row => row.id),[turn,first.eventId]);
  assert.deepEqual(english.placeSuggestions,['Old Mill']);
  const late = await read(lateGuest,{lang:'ru'});
  assert.deepEqual(late.rows.map(row => row.id),[turn,first.eventId]);
  assert.doesNotMatch(JSON.stringify(late),/мельница|Old Mill|0093/i);
  assert.deepEqual(late.placeSuggestions,[]);
  const room = await state();
  const updatedInput = makeInput('Мельница у брода',{ru:'Мельница у брода',en:'Ford Mill'});
  const renamed = await send('/open',master,{...updatedInput,resume:true,editRevision:room.revision,
    editBase:room.mapVersion,editId:crypto.randomUUID()});
  assert.equal(renamed.view.pois[0].fields.name,'Мельница у брода');
  assert.match(JSON.stringify(await read(guest,{lang:'ru',field:'place',query:'старая'})),/Старая мельница/);
  assert.deepEqual((await read(guest,{lang:'en',field:'place',query:'Ford Mill'})).rows,[]);
  await action({...grant,open:false});
  assert.deepEqual((await read(guest,{lang:'ru',field:'place',query:'мельница'})).rows,[]);
  assert.doesNotMatch(JSON.stringify(await read(guest,{lang:'ru'})),/мельница|Old Mill/i);
  assert.deepEqual((await read(guest,{lang:'en'})).placeSuggestions,[]);
  assert.match(JSON.stringify(await read(master,{lang:'ru',field:'place',query:'старая'})),/Старая мельница/);
  await action({kind:'set-calendar',calendar:{...calendar,parts:[]}});
  assert.equal((await read(guest,{field:'date',query:'15.12'})).rows.length,0);
  const backup = await (await request('/open?backup=1',master)).json();
  assert.doesNotMatch(JSON.stringify(backup),/Следопыт|#9fcbff/);
  assert.equal(backup.recovery.rollHistory[0].context.actor.number,1);
  assert.equal(backup.recovery.routeHistory.journal.active.turns[0].context.actor.number,1);
  assert.equal((await read(master,{field:'actor',query:'следопыт'})).rows.length,3,'export preserves current-room actor search');
  const recovered = service(memoryRoomStore(),undefined,new Set([icon]));
  const response = await recovered('/open?recover=1',{method:'POST',key,body:{save:updatedInput.save,snapshot:backup,deferActivation:true}});
  assert.equal(response.status,200);
  const restoredKey = (await response.json()).masterPath.slice('/master#'.length);
  assert.equal((await recovered('/activate',{method:'POST',key:restoredKey})).status,204);
  assert.deepEqual((await read({key:restoredKey},{},recovered)).rows.map(row => row.id),[last.eventId,turn,first.eventId]);
  assert.equal((await read({key:restoredKey},{field:'actor',query:'игрок 1'},recovered)).rows.length,3);
  assert.equal((await read({key:restoredKey},{field:'actor',query:'следопыт'},recovered)).rows.length,0);
  const stored = JSON.stringify(store.master(key).snapshot);
  assert.doesNotMatch(stored,new RegExp(guest.chatClient));
});

test('Crows portable export by assigned peer is read-only and import creates one separate copy',async()=>{
 const store=memoryRoomStore();
 const api=service(store),{key}=await openRoom(api,{...openInput,save:{...save,ui:{...save.ui,generationMode:'classic',crowsEnabled:true}}});
 const invite=(await (await api('/state',{key})).json()).playerPath;
 const guest={invite,heroToken:'d'.repeat(64)}, stranger={invite,heroToken:'e'.repeat(64)};
 const send=(who,body)=>api('/state?view=heroes',{...who,method:'POST',body});
 for(const who of [guest,stranger])assert.equal((await send(who,{kind:'register-hero-player'})).status,200);
 const id=crypto.randomUUID();
 assert.equal((await send(guest,{kind:'create-player-hero',id,generateCrow:true,ru:false})).status,200);
 const before=store.master(key);
 const response=await send(guest,{kind:'export-crow-hero',id});
 assert.equal(response.status,200);
 assert.equal(response.headers.get('cache-control'),'no-store');
 const bundle=await response.json();
 assert.equal(bundle.schema,'hexcrawl-crows-hero');
 assert.ok(bundle.items.length);
 assert.ok(!JSON.stringify(bundle).includes(id));
 assert.deepEqual(store.master(key),before);
 assert.equal((await send(stranger,{kind:'export-crow-hero',id})).status,404);
 assert.equal((await send({invite},{kind:'export-crow-hero',id})).status,404);
 assert.equal((await api('/state?view=crow-portable&hero='+id,{key})).status,200);
 const requestId=crypto.randomUUID(), action={kind:'import-crow-hero',requestId,bundle};
 const result=await send(guest,action);
 assert.equal(result.status,200);
 const copy=await result.json();
 assert.notEqual(copy.importedHeroId,id);
 assert.equal(copy.view.cards.length,2);
 const after=store.master(key);
 assert.equal((await (await send(guest,action)).json()).importedHeroId,copy.importedHeroId);
 assert.deepEqual(store.master(key),after);
 assert.equal((await send(stranger,action)).status,409);
 assert.equal((await send(guest,{...action,requestId:crypto.randomUUID(),bundle:{...bundle,roomKey:key}})).status,409);
 assert.deepEqual(store.master(key),after);
 const copied=(await (await send(guest,{kind:'export-crow-hero',id:copy.importedHeroId})).json());
 assert.deepEqual(copied.items.map(({name,quantity})=>({name,quantity})),bundle.items.map(({name,quantity})=>({name,quantity})));
 assert.equal(after.snapshot.expedition.stores.filter(row=>row.owner===copy.importedHeroId&&row.home).length,1);
 assert.equal(after.snapshot.expedition.profiles.find(row=>row.id===copy.importedHeroId).away,true);
});

test('Crows archive preserves owned state and assignments, excludes active play, and denies pre-archive drafts',async()=>{
 const store=memoryRoomStore();
 const api=service(store),{key}=await openRoom(api,{...openInput,save:{...save,ui:{...save.ui,generationMode:'classic',crowsEnabled:true}}});
 const invite=(await (await api('/state',{key})).json()).playerPath;
 const guest={invite,heroToken:'d'.repeat(64)};
 const stranger={invite,heroToken:'e'.repeat(64)};
 const outsider=body=>api('/state?view=heroes',{...stranger,method:'POST',body});
 assert.equal((await outsider({kind:'register-hero-player'})).status,200);
 const send=body=>api('/state?view=heroes',{...guest,method:'POST',body});
 const master=body=>api('/state',{key,method:'POST',body});
 assert.equal((await send({kind:'register-hero-player'})).status,200);
 const id=crypto.randomUUID();
 assert.equal((await send({kind:'create-player-hero',id,generateCrow:true,ru:false})).status,200);
 const active=store.master(key).snapshot;
 const card=active.heroCards.find(row=>row.id===id);
 const draft={kind:'edit-assigned-hero',id,requestId:crypto.randomUUID(),cardRevision:card.revision,
   crowChange:{values:{description:'late draft'},positions:{}}};
 const archive={kind:'archive-crow-hero',id,revision:active.state.revision};
 assert.equal((await outsider(archive)).status,409);
 assert.equal((await send(archive)).status,200);
 const arch=await master(archive);
 assert.equal(arch.status,200);
 const {view}=await arch.json();
 assert.deepEqual(view.archivedHeroCards,[{id,name:card.name}]);
 assert.ok(!view.heroCards.some(row=>row.id===id));
 assert.ok(!view.expedition.heroes.some(row=>row.id===id));
 assert.ok(!view.inventory.some(row=>row.holder===id));
 const hidden=await (await api('/state?view=heroes',guest)).json();
 assert.ok(!hidden.cards.some(row=>row.id===id));
 assert.deepEqual(hidden.archivedHeroCards,[{id,name:card.name}]);
 assert.deepEqual((await (await api('/state?view=heroes',stranger)).json()).archivedHeroCards,[]);
 assert.ok(!hidden.expedition.heroes.some(row=>row.id===id));
 assert.equal((await send(draft)).status,409);
 assert.equal((await send({kind:'export-crow-hero',id})).status,404);
 assert.equal((await master(archive)).status,200);
 const saved=store.master(key).snapshot;
 assert.deepEqual(saved.inventory,active.inventory);
 assert.deepEqual(saved.heroAccess,active.heroAccess);
 assert.deepEqual(saved.expedition.stores,active.expedition.stores);
 assert.deepEqual(saved.expedition.assets,active.expedition.assets);
 const restore={kind:'restore-crow-hero',id,revision:saved.state.revision};
 assert.equal((await outsider(restore)).status,409);
 assert.equal((await send(restore)).status,200);
 const restored=(await (await master(restore)).json()).view;
 assert.ok(restored.heroCards.some(row=>row.id===id));
 assert.deepEqual(restored.archivedHeroCards,[]);
 assert.equal(restored.expedition.heroes.find(row=>row.id===id).away,true);
 assert.equal((await send(draft)).status,409);
 const stale=await master(archive);
 assert.equal(stale.status,409);
 assert.equal((await stale.json()).code,'crow-lifecycle-stale');
 const now=store.master(key).snapshot;
 assert.deepEqual(now.inventory,active.inventory);
 assert.deepEqual(now.expedition.stores,active.expedition.stores);
});

test('Crows pet allocation removes physical occupancy, splits counts, survives readback and does not spill a full pack',async()=>{
 const store=memoryRoomStore();
 const api=service(store),{key}=await openRoom(api,{...openInput,save:{...save,ui:{...save.ui,generationMode:'classic',crowsEnabled:true}}});
 const invite=(await (await api('/state',{key})).json()).playerPath;
 const guest={invite,heroToken:'d'.repeat(64)}, other={invite,heroToken:'f'.repeat(64)};
 const g=(body,who=guest)=>api('/state?view=heroes',{...who,method:'POST',body});
 const current=()=>store.master(key).snapshot;
 const m=body=>api('/state',{key,method:'POST',body:{revision:current().state.revision,requestId:crypto.randomUUID(),...body}});
 const read=who=>api('/state?view=heroes',who).then(r=>r.json());
 for(const who of [guest,other])assert.equal((await g({kind:'register-hero-player'},who)).status,200);
 const id=crypto.randomUUID(), petId=crypto.randomUUID();
 assert.equal((await g({kind:'create-player-hero',id,generateCrow:true,ru:false})).status,200);
 assert.equal((await m({kind:'roster-add-pet',heroId:id,requestId:petId,petType:'donkey',label:'Moss'})).status,200);
 const owned=()=>current().inventory.entries.filter(row=>row.holder===id);
 const rope=owned().find(row=>row.name==='Rope'), ration=owned().find(row=>row.name==='Ration');
 const position=(item,view)=>(Object.entries(view).find(([key,value])=>/^(slot|belt|hand)Entry/.test(key)&&value===item)?.[0]);
 const before=await read(guest), first=position(rope.id,before.cards[0].crow);
 assert.ok(first);assert.ok(ration.quantity>=4);
 const crow=(await read(guest)).cards[0];
 assert.equal((await g({kind:'edit-assigned-hero',id,requestId:crypto.randomUUID(),cardRevision:crow.revision,
   crowChange:{values:{['crow.wound'+first.replace('slotEntry','')]:2},positions:{}}})).status,200);
 const cargo=(entryId,quantity,extra={})=>m({kind:'roster-set-cargo',entryId,petId,quantity,stackSize:1,slotsPerStack:1,...extra});
 const reject=async(response,code)=>{assert.equal(response.status,409);assert.equal((await response.json()).code,code);};
 const purse=owned().find(row=>row.gear?.coinPurse), beforePurse=current();
 await reject(await cargo(purse.id,1),'crow-cargo-purse-bound');
 assert.deepEqual(current(),beforePurse);
 const beforeLoad=await read(guest), free=beforeLoad.roster.pets.find(row=>row.id===petId).freeSlots;
 assert.equal((await cargo(rope.id,1)).status,200);
 assert.equal((await cargo(ration.id,2)).status,200);
 const snapshot=current(), after=await read(guest);
 assert.equal(position(rope.id,snapshot.heroCards.find(row=>row.id===id).crow),undefined);
 assert.equal(position(rope.id,after.cards.find(row=>row.id===id).crow),undefined);
 assert.equal(position(ration.id,after.cards.find(row=>row.id===id).crow),position(ration.id,before.cards[0].crow));
 assert.equal(after.roster.pets.find(row=>row.id===petId).freeSlots,free-3);
 assert.equal(after.inventory.find(row=>row.id===rope.id),undefined);
 assert.equal(after.inventory.find(row=>row.id===ration.id).quantity,ration.quantity-2);
 assert.equal(after.expedition.assets.find(row=>row.id===rope.id),undefined);
 assert.ok(after.expedition.heroes.find(row=>row.id===id).wounds<beforeLoad.expedition.heroes.find(row=>row.id===id).wounds);
 assert.equal(owned().find(row=>row.id===ration.id).quantity,ration.quantity);
 const visible=(await (await api('/state',{key})).json());
 assert.ok(!visible.inventory.some(row=>row.id===rope.id));
 assert.equal(visible.inventory.find(row=>row.id===ration.id).quantity,ration.quantity-2);
 const outsider=await read(other);
 assert.ok(!outsider.inventory.some(row=>row.id===ration.id)&&!outsider.roster.cargo.some(row=>row.entryId===rope.id));
 const exported=await (await g({kind:'export-crow-hero',id})).json(), exportedRope=exported.items.find(row=>row.name==='Rope');
 assert.equal(exported.cargo.find(row=>row.entryId===exportedRope.id).quantity,1);
 assert.equal(position(exportedRope.id,exported.hero.crow),undefined);
 assert.equal((await api('/state',{key,method:'POST',body:{kind:'import-crow-hero',requestId:crypto.randomUUID(),bundle:exported}})).status,200);
 const masterAfter=await (await api('/state',{key})).json();
 const copy=masterAfter.heroCards.find(row=>row.id!==id), raw=current().inventory.entries;
 const copyRope=raw.find(row=>row.holder===copy.id&&row.name==='Rope');
 assert.equal(position(copyRope.id,copy.crow),undefined);
 assert.ok(masterAfter.roster.cargo.some(row=>row.entryId===copyRope.id&&row.quantity===1));
 const beforeSpend=current();
 assert.equal((await m({kind:'inventory-spend',entryId:ration.id,quantity:ration.quantity-1})).status,409);
 assert.equal((await m({kind:'inventory-spend',entryId:rope.id,quantity:1})).status,409);
 assert.deepEqual(current(),beforeSpend);
 const filler=[];
 for(let n=0;n<16;n++){
   const requestId=crypto.randomUUID();
   const add=await m({kind:'inventory-add',holder:id,name:'Letter '+n,quantity:1,requestId});
   if(add.status!==200)break;
   filler.push(requestId);
 }
 assert.ok(filler.length);
 const unload={kind:'roster-set-cargo',entryId:rope.id,vehicleId:null};
 const full=current();
 await reject(await m(unload),'crow-cargo-no-space');
 assert.deepEqual(current(),full);
 assert.equal((await m({kind:'inventory-spend',entryId:filler.at(-1),quantity:1})).status,200);
 assert.equal((await m(unload)).status,200);
 const returned=await read(guest);
 assert.ok(position(rope.id,returned.cards.find(row=>row.id===id).crow));
 assert.ok(!returned.roster.cargo.some(row=>row.entryId===rope.id));
 assert.equal(returned.inventory.filter(row=>row.id===rope.id).length,1);
});

test('Classic dedicated slots move the same gear through authorized stash and pet, preserving saves', async ()=>{
  const request=service(memoryRoomStore());
  const {key}=await openRoom(request);
  const readMaster=()=>request('/state',{key}).then(r=>r.json());
  const invite=(await readMaster()).playerPath;
  const first={invite,heroToken:'7'.repeat(64)}, second={invite,heroToken:'8'.repeat(64)};
  const guest=(side,body)=>request('/state?view=heroes',{...side,...(body&&{method:'POST',body})});
  const readGuest=side=>guest(side).then(r=>r.json());
  const act=async(side,body)=>guest(side,{revision:(await readMaster()).revision,...body});
  const a=crypto.randomUUID(),b=crypto.randomUUID(),stash=crypto.randomUUID(),entryId=crypto.randomUUID();
  await guest(first,{kind:'register-hero-player'});await guest(second,{kind:'register-hero-player'});
  assert.equal((await guest(first,{kind:'create-player-hero',id:a,card:{name:'Fox',description:''}})).status,200);
  assert.equal((await guest(second,{kind:'create-player-hero',id:b,card:{name:'Owl',description:''}})).status,200);
  assert.equal((await act(first,{kind:'expedition',op:'store',hero:a,storeId:stash,name:'Chest'})).status,200);
  assert.equal((await act(first,{kind:'expedition',op:'add',type:'pet',holder:stash,name:'Donkey',seats:0,speed:5})).status,200);
  const pet=(await readGuest(first)).classicInventory.find(h=>h.kind==='pet').id;
  assert.equal((await act(first,{kind:'classic-inventory-add',definitionId:'crow-pt3-item-heavy-armor',holder:a,slot:0,requestId:entryId})).status,200);
  const move=(side,holder)=>act(side,{kind:'classic-inventory-move',entryId,holder,slot:0,requestId:crypto.randomUUID()});
  assert.equal((await move(second,'shared')).status,409);
  assert.equal((await move(first,b)).status,409);
  assert.equal((await move(first,stash)).status,200);
  assert.equal((await move(first,pet)).status,200);
  const owner=await readGuest(first),outsider=await readGuest(second);
  const [tile]=owner.classicInventory.find(h=>h.id===pet).slots;
  assert.equal(tile.entry.id,entryId);
  assert.equal(tile.entry.gear,undefined);
  assert.equal(outsider.classicInventory.some(h=>[a,stash,pet].includes(h.id)),false);
  assert.equal((await act(first,{kind:'expedition',op:'remove',asset:pet})).status,409);
  assert.equal((await move(first,a)).status,200);
  assert.equal((await act(first,{kind:'expedition',op:'remove',asset:pet})).status,200);
  const reopened=await readMaster();
  assert.equal(reopened.classicInventory.some(h=>h.id===pet),false);
  assert.equal(reopened.classicInventory.find(h=>h.id===a).slots[0].entry.id,entryId);
  const custom=crypto.randomUUID();
  assert.equal((await act(first,{kind:'classic-inventory-add',holder:a,slot:1,name:'Pencils',quantity:2,requestId:custom})).status,200);
  const give=(id,quantity,holder=b)=>act(first,{kind:'classic-inventory-transfer',entryId:id,requestId:crypto.randomUUID(),holder,quantity});
  assert.equal((await give(custom,1,stash)).status,200);
  assert.equal((await give(entryId,1)).status,200);
  const recipient=await readGuest(second);
  assert.equal(recipient.classicInventory.find(h=>h.id===b).slots[0].entry.id,entryId);
  assert.equal((await readGuest(first)).classicInventory.find(h=>h.id===a).slots[0].entry.quantity,1);
});

test('Classic item action is an authorized, committed plain chat line, not a dice roll',async()=>{
  const store=memoryRoomStore();
  const open=service(store);
  const {key}=await openRoom(open);
  const master=()=>open('/state',{key}).then(r=>r.json());
  const invite=(await master()).playerPath;
  const first={invite,heroToken:'7'.repeat(64)},second={invite,heroToken:'8'.repeat(64)};
  const guest=(side,body,api=open)=>api('/state?view=heroes',{...side,method:'POST',body});
  const a=crypto.randomUUID(),id=crypto.randomUUID();
  await guest(first,{kind:'register-hero-player'});await guest(second,{kind:'register-hero-player'});
  const name='Лис [[2d10]]';
  assert.equal((await guest(first,{kind:'create-player-hero',id:a,card:{name,description:''}})).status,200);
  assert.equal((await guest(first,{kind:'classic-inventory-add',definitionId:'crow-pt3-item-sword',holder:a,slot:0,requestId:id,
    revision:(await master()).revision})).status,200);
  const act={kind:'classic-use-item',entryId:id,requestId:crypto.randomUUID(),language:'ru',revision:(await master()).revision};
  assert.equal((await guest(second,act)).status,409);
  assert.equal((await guest(first,act)).status,200);
  assert.equal((await guest(first,act)).status,200);
  const chat=async(api,side)=>api('/state?view=chat',{...side,chatClient:crypto.randomUUID()}).then(r=>r.json());
  const expected=name+' атакует мечом';
  for(const [api,side] of [[open,{key}],[open,second],[service(store),second]]){
    const events=(await chat(api,side)).events.filter(row=>row.text===expected);
    assert.equal(events.length,1);
    assert.equal(events[0].kind,'message');
    assert.equal(events[0].rolls,undefined);
    assert.equal(events[0].total,undefined);
  }
  assert.equal(store.master(key).snapshot.rollHistory?.length??0,0);
});

test('Classic private battle hero action is durable GM-only chat; sharing does not disclose prior actions',async()=>{
  const store=memoryRoomStore();
  const open=service(store);
  const {key}=await openRoom(open);
  const master=()=>open('/state',{key}).then(r=>r.json());
  const invite=(await master()).playerPath;
  const first={invite,heroToken:'7'.repeat(64)},second={invite,heroToken:'8'.repeat(64)};
  const guest=(side,body,api=open)=>api('/state?view=heroes',{...side,method:'POST',body});
  const a=crypto.randomUUID(),id=crypto.randomUUID();
  await guest(first,{kind:'register-hero-player'});await guest(second,{kind:'register-hero-player'});
  const name='Лис';
  assert.equal((await guest(first,{kind:'create-player-hero',id:a,card:{name,description:''}})).status,200);
  assert.equal((await guest(first,{kind:'classic-inventory-add',definitionId:'crow-pt3-item-sword',holder:a,slot:0,requestId:id,
    revision:(await master()).revision})).status,200);
  const created=await open('/state?view=battle-scene-upload',{key,method:'POST',body:{kind:'battle-create',blank:{columns:8,rows:6},private:true,name:'Private',hex:position}});
  assert.equal(created.status,200,await created.text());
  const board=async body=>{
    const scene=(await master()).battleScene;
    return open('/state?view=battle-scene',{key,method:'POST',body:{...body,sceneId:scene.id,revision:scene.revision}});
  };
  const added=await board({kind:'battle-add-hero',heroId:a,position:{col:1,row:1}});
  assert.equal(added.status,200,await added.text());
  const scene=(await master()).battleScene;
  const act={kind:'classic-use-item',entryId:id,requestId:crypto.randomUUID(),language:'ru',revision:(await master()).revision,
    battleSceneId:scene.id,battleSceneStatus:'paused'};
  assert.equal((await guest(first,act)).status,409);
  const gmAction=async body=>open('/state',{key,method:'POST',body});
  assert.equal((await gmAction(act)).status,200);
  const chat=async(api,side)=>api('/state?view=chat',{...side,chatClient:crypto.randomUUID()}).then(r=>r.json());
  const expected=name+' атакует мечом';
  const lines=async(api,side)=>(await chat(api,side)).events.filter(row=>row.text===expected);
  assert.equal((await lines(open,{key})).length,1);
  assert.equal((await lines(open,{key}))[0].visibility,'gm');
  assert.equal((await lines(open,first)).length,0);
  assert.equal((await lines(service(store),second)).length,0);
  const staleRevision=(await master()).revision;
  assert.equal((await board({kind:'battle-open'})).status,200);
  assert.equal((await gmAction({...act,revision:(await master()).revision})).status,200);
  assert.equal((await gmAction({...act,requestId:crypto.randomUUID(),revision:(await master()).revision})).status,409);
  const stale={...act,requestId:crypto.randomUUID(),revision:staleRevision,battleSceneStatus:'active'};
  assert.equal((await guest(first,stale)).status,409,'pre-share revision rejected');
  const current={...stale,revision:(await master()).revision};
  assert.equal((await guest(second,current)).status,409,'fresh revision grants no authority');
  assert.equal((await guest(first,current)).status,200);
  assert.equal((await guest(first,current)).status,200,'original receipt is idempotent');
  assert.equal((await lines(open,{key})).length,2);
  assert.equal((await lines(open,first)).length,1);
  assert.equal((await lines(service(store),second)).length,1);
  assert.equal((await board({kind:'battle-pause'})).status,200);
  assert.equal((await guest(first,{...current,requestId:crypto.randomUUID(),revision:(await master()).revision})).status,409,'paused scene does not accept a new public action');
});

test('legacy Classic transfer cannot write into an unmanaged unregistered hero pack',async()=>{
  const send=service(memoryRoomStore());
  const {key}=await openRoom(send);
  const read=()=>send('/state',{key}).then(r=>r.json());
  const invite=(await read()).playerPath;
  const first={invite,heroToken:'7'.repeat(64)},second={invite,heroToken:'8'.repeat(64)};
  const guest=(side,body)=>send('/state?view=heroes',{...side,method:'POST',body});
  const a=crypto.randomUUID(),b=crypto.randomUUID(),locked=crypto.randomUUID(),entryId=crypto.randomUUID();
  await guest(first,{kind:'register-hero-player'}); await guest(second,{kind:'register-hero-player'});
  assert.equal((await guest(first,{kind:'create-player-hero',id:a,card:{name:'Fox',description:''}})).status,200);
  assert.equal((await guest(second,{kind:'create-player-hero',id:b,card:{name:'Owl',description:''}})).status,200);
  const gm=async body=>send('/state',{key,method:'POST',body:{...body,revision:(await read()).revision}});
  assert.equal((await gm({kind:'create-hero',id:locked,card:{name:'Private GM hero',description:''}})).status,200);
  const act=async body=>guest(first,{...body,revision:(await read()).revision});
  assert.equal((await act({kind:'inventory-add',holder:a,name:'Pencil',quantity:1,requestId:entryId})).status,200);
  const before=await read();
  const give=holder=>act({kind:'inventory-transfer',entryId,holder,quantity:1,requestId:crypto.randomUUID()});
  assert.equal((await give(locked)).status,409);
  assert.deepEqual((await read()).inventory,before.inventory);
  assert.equal((await give(b)).status,200);
  assert.ok((await read()).inventory.some(item=>item.holder===b&&item.name==='Pencil'));
});

test('only the authenticated author can cancel a pending movement proposal, including after reload',async()=>{
 const store=memoryRoomStore();let request=service(store);
 const {key}=await openRoom(request,{...openInput,connectedOverview:true});
 const read=async opts=>(await request('/state',opts)).json();
 const invite=(await read({key})).playerPath;
 const a={invite,heroToken:'a'.repeat(64)},b={invite,heroToken:'b'.repeat(64)};
 for(const actor of [a,b])assert.equal((await request('/state?view=heroes',{...actor,method:'POST',body:{kind:'register-hero-player'}})).status,200);
 const post=(actor,body)=>request('/state',{...actor,method:'POST',body});
 const proposed=await post(a,{kind:'propose-route',route:[2],revision:(await read(a)).revision});
 assert.equal(proposed.status,200);
 const view=(await proposed.json()).view;
 assert.equal(view.canCancelProposal,true);
 assert.equal((await read(b)).canCancelProposal,undefined);
 assert.ok(!JSON.stringify(view).includes('proposalOwner'));
 assert.equal((await post(b,{kind:'cancel',revision:view.revision})).status,409);
 assert.equal((await post({invite},{kind:'cancel',revision:view.revision})).status,409);
 assert.equal((await post(a,{kind:'cancel',revision:view.revision-1})).status,409);
 request=service(store);
 assert.equal((await read(a)).canCancelProposal,true);
 const cancelled=await post(a,{kind:'cancel',revision:(await read(a)).revision});
 assert.equal(cancelled.status,200);
 const settled=(await cancelled.json()).view;
 assert.equal(settled.proposal,null);assert.equal(settled.canCancelProposal,undefined);
 assert.deepEqual(settled.position,position);
 assert.equal((await read({key})).proposal,null);
 const gm=await post({key},{kind:'propose-route',route:[2],revision:(await read({key})).revision});
 assert.equal(gm.status,200);
 assert.equal((await post(a,{kind:'cancel',revision:(await read(a)).revision})).status,409);
 assert.equal((await post({key},{kind:'cancel',revision:(await read({key})).revision})).status,200);
 const again=await post(a,{kind:'propose-route',route:[2],revision:(await read(a)).revision});
 assert.equal(again.status,200);
 assert.equal((await post({key},{kind:'confirm',revision:(await read({key})).revision})).status,200);
 assert.equal((await post(a,{kind:'cancel',revision:(await read(a)).revision})).status,409);
 assert.deepEqual((await read({key})).position,{q:0,r:0});
});

test('Crows rest continuation after reload replays earlier committed events before new ones, locally and remotely', async () => {
 const input={...openInput,save:{...save,ui:{...save.ui,generationMode:'classic',crowsEnabled:true}}};
 for (const remote of [false,true]) {
  const store=memoryRoomStore();
  const api=service(store,createChatRelay({periodic:false}));
  const {key}=await openRoom(api,input);
  const read=async()=> (await api('/state',{key})).json();
  const actor=crypto.randomUUID();
  const create=await api('/state?view=heroes',{key,method:'POST',body:{kind:'create-hero',revision:(await read()).revision,id:actor,card:{name:'Mira',description:'',crow:{version:1,edition:'PT3',speed:5,mind:1}}}});
  assert.equal(create.status,200);
  const send=async(op,extra={})=>{
   const current=await read();
   const res=await api('/state',{key,method:'POST',body:{kind:'expedition',revision:current.revision,serial:current.expedition.procedure.serial,op,...extra}});
   assert.equal(res.status,200,op+' '+await res.clone().text());
   return (await res.json()).view;
  };
  await send('hero',{hero:actor,fields:{away:false}});
  await send('crow-camp-request');
  await send('crow-camp-set',{field:'miasma',value:false});
  await send('crow-camp-plan',{key:'all',enabled:false});
  await send('crow-camp-plan',{key:'camp:0',enabled:true,audience:'all'});
  await send('crow-camp-plan',{key:'camp:0:category',enabled:true,audience:'master'});
  const random=Math.random;
  let paused;
  try {Math.random=()=>0;paused=await send('crow-confirm-camp',{requestId:crypto.randomUUID()});}
  finally {Math.random=random;}
  assert.equal(paused.expedition.procedure.rest.phase,'event');
  assert.equal(paused.expedition.procedure.rest.elapsed,120);
  // New relay, no chat GET yet. The initial committed history will otherwise
  // be rehydrated only after the finish row has already been appended.
  let timeOffset=0;
  const relay=createChatRelay({periodic:false,now:()=>Date.now()+timeOffset});
  const updates=[];
  const host=createLocalVttRoomService({store,poiPaths,chat:relay});
  const writer=remote?createLocalVttRoomService({store,poiPaths,chat:createChatRelay({periodic:false}),ownsChat:()=>false,shareChatUpdate:(_key,update)=>updates.push(update)}):host;
  const response=await writer.request(new Request('https://test.example/state',{
   method:'POST',headers:{authorization:'Bearer '+key},
   body:JSON.stringify({kind:'expedition',op:'crow-camp-continue',detail:'Passed',revision:paused.revision,serial:paused.expedition.procedure.serial})
  }));
  assert.equal(response.status,200);
  if(remote){
   assert.deepEqual(updates,[{kind:'crow-rest'}]);
   // Repeat/delay notification before any GET; storage is authoritative.
   await Promise.all([host.receiveChatUpdate(key,updates[0]),host.receiveChatUpdate(key,updates[0])]);
  }
  assert.deepEqual(relay.view(key).events.map(x=>x.restEvent.kind),['start','roll','roll','finish']);
  const before=relay.view(key).events.map(x=>x.eventId);
  const publicIds=relay.view(key).events.filter(x=>x.visibility==='public').map(x=>x.eventId);
  const guestA=crypto.randomUUID(),guestB=crypto.randomUUID();
  for(const client of [guestA,guestB]){
   const res=await host.request(new Request('https://test.example/state?view=chat',{headers:{'x-preview-room':paused.playerPath,'x-vtt-chat-client':client}}));
   assert.equal(res.status,200);
   const payload=await res.json();
   assert.deepEqual(payload.events.map(x=>x.restEvent.kind),['start','roll','finish']);
   assert.deepEqual(payload.events.map(x=>x.eventId),publicIds);
  }
  assert.deepEqual(relay.view(key).events.map(x=>x.eventId),before);
  timeOffset=120001;
  await host.receiveChatUpdate(key,{kind:'crow-rest'});
  assert.deepEqual(relay.view(key).events,[],'expired history is not replayed by delayed notifications');
 }
});

test('campaign deletion is master-only, revision-bound, retains revoked invitation and cannot resume the deleted room', async () => {
  const store=memoryRoomStore(), request=service(store);
  const a=await openRoom(request), b=await openRoom(request);
  const viewA=await (await request('/state',{key:a.key})).json();
  const viewB=await (await request('/state',{key:b.key})).json();
  assert.notEqual(a.key,b.key);assert.notEqual(viewA.playerPath,viewB.playerPath);
  assert.deepEqual((await request.listMasterRooms()).active.sort(),[a.key,b.key].sort());
  assert.equal((await request('/games',{key:a.key})).status,404,'master key listing is not a network route');
  const endpoint='/open?delete-game=1&revision='+viewB.revision;
  assert.equal((await request(endpoint,{method:'DELETE',invite:viewB.playerPath,key:b.key})).status,404);
  assert.equal((await request('/open?delete-game=1&revision='+(viewB.revision+1),{method:'DELETE',key:b.key})).status,409);
  assert.equal((await request('/open',{method:'DELETE',key:b.key})).status,204);
  assert.equal((await request('/state',{key:b.key})).status,200,'ordinary launch cleanup does not delete live games');
  assert.equal((await request(endpoint,{method:'DELETE',key:b.key})).status,204);
  assert.equal((await request('/open',{method:'HEAD',key:b.key})).status,410);
  assert.equal((await request('/open',{method:'POST',key:b.key,body:{...openInput,resume:true,verifyOnly:true}})).status,410);
  assert.equal((await request('/activate',{method:'POST',key:b.key})).status,404);
  const after=await request('/state',{invite:viewB.playerPath});
  assert.equal(after.status,404);
  assert.equal((await after.json()).revoked,true);
  const tombstone=await store.master(b.key);
  assert.deepEqual(Object.keys(tombstone.snapshot).sort(),['deleted','masterKey','retiredPlayerKeys']);
  assert.equal((await request('/open',{method:'DELETE',key:b.key})).status,204);
  assert.equal((await request('/open',{method:'HEAD',key:b.key})).status,410,'ordinary cleanup cannot erase a game tombstone');
  assert.deepEqual(await request.listMasterRooms(),{active:[a.key],deleted:[b.key]});
  const untouched=await (await request('/state',{key:a.key})).json();
  assert.deepEqual(untouched,viewA);
  assert.equal((await request('/state',{invite:viewA.playerPath})).status,200);
});
