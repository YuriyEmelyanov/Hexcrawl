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

function service(store, chat) {
  const authority = createLocalVttRoomService({store, poiPaths, chat,
    makePlayerUrl: async path => 'https://test.example/vtt-play.html#room=' + path.slice(6)});
  const request = (path, {method = 'GET', key, invite, body, after, heroToken, chatClient} = {}) => authority.request(new Request('https://test.example' + path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: {...(key && {authorization:'Bearer ' + key}), ...(invite && {'x-preview-room':invite}),
      ...(after !== undefined && {'x-vtt-travel-after':String(after)}), ...(heroToken && {'x-vtt-hero-access':heroToken}),
      ...(chatClient && {'x-vtt-chat-client':chatClient})}
  }));
  return Object.assign(request, {clearChat:authority.clearChat});
}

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
  const replay = await resumed('/state', {invite, after:1});
  assert.equal(replay.headers.get('content-type'), 'application/x-ndjson');
  const frames = (await replay.text()).trim().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(frames.map(frame => frame.view.position), [position, {q:1,r:1}, {q:1,r:0}, {q:1,r:-1}]);
  assert.equal(frames.at(-1).final, true);
  assert.ok(frames.every(frame => frame.view.playerPath === undefined));
  const rotated = await request('/state', {method:'POST', key, body:{kind:'rotate-player-link', expectedPlayerPath:invite}});
  assert.equal(rotated.status, 200);
  const {view} = await rotated.json();
  assert.notEqual(view.playerPath, invite);
  assert.deepEqual(await (await resumed('/state', {invite})).json(), {error:'Room unavailable', revoked:true});
  assert.deepEqual((await (await resumed('/state', {invite:view.playerPath})).json()).position, {q:1,r:-1});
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
