import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile, readdir} from 'node:fs/promises';
import {registerHooks} from 'node:module';
import {DatabaseSync} from 'node:sqlite';

const fromRepo = path => new URL('repo/' + path, import.meta.url);
const workerFile = process.argv[2] ? new URL(process.argv[2], import.meta.url) : fromRepo('scripts/vtt-sites/worker.mjs');
const poiPaths = ['/poi/v2/unknown.svg'];
for (const layer of ['land', 'water']) {
  const prefix = '/poi/v2/' + layer + '/';
  for (const asset of await readdir(fromRepo('public' + prefix), {withFileTypes: true})) {
    if (asset.isFile() && asset.name.endsWith('.svg')) poiPaths.push(prefix + asset.name);
  }
}
const artworkSource = 'export const poiPaths = new Set(' + JSON.stringify(poiPaths) + ')';
registerHooks({resolve(specifier, context, nextResolve) {
  if (specifier === 'vtt-sites-artwork') {
    return {shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(artworkSource)};
  }
  return nextResolve(specifier, context);
}});
const {default: worker} = await import(workerFile);
const sqlite = new DatabaseSync(':memory:');
for (const migration of (await readdir(fromRepo('drizzle'))).filter(name => name.endsWith('.sql')).sort()) {
  sqlite.exec(await readFile(fromRepo('drizzle/' + migration), 'utf8'));
}
const database = {
  prepare(query) {
    const sql = sqlite.prepare(query);
    return {
      bind(...args) {
        const execute = () => ({meta: {changes: sql.run(...args).changes}});
        return {
          first: async () => sql.get(...args) ?? null,
          all: async () => ({results: sql.all(...args)}),
          run: async () => execute(),
          execute
        };
      }
    };
  },
  async batch(statements) {
    sqlite.exec('BEGIN');
    try {
      const results = statements.map(statement => statement.execute());
      sqlite.exec('COMMIT');
      return results;
    } catch (error) {
      sqlite.exec('ROLLBACK');
      throw error;
    }
  }
};

const env = {DB: database};
const origin = 'https://hexcrawl-local.test';
const save = JSON.parse(await readFile(fromRepo('test/fixtures/classic-six-regions-seed42.json'), 'utf8'));
const openInput = {save, position: {q: 0, r: 1}, routes: [], marks: [], pois: []};
const systemNow = Date.now;
let clock = 4_000_000;
let requests = 0;
Date.now = () => clock;

async function request(path, headers, input, expectedStatus = 200, runtime = worker) {
  const post = input !== undefined;
  requests++;
  const response = await runtime.fetch(new Request(origin + path, {
    method: post ? 'POST' : 'GET',
    headers: post ? {origin, 'content-type': 'application/json', ...headers} : headers,
    ...(post && {body: JSON.stringify(input)})
  }), env);
  const body = await response.json();
  assert.equal(response.status, expectedStatus, path + ' ' + JSON.stringify(body));
  return body;
}

function tab(credentials, client = randomUUID()) {
  return {...credentials, 'x-vtt-chat-client': client, 'x-vtt-chat-tab': randomUUID()};
}

async function open() {
  const {masterPath} = await request('/open', {}, openInput);
  const secret = masterPath.split('#')[1];
  const master = tab({authorization: 'Bearer ' + secret});
  const {playerPath} = await request('/state', master);
  const {roomKey} = sqlite.prepare(
    "SELECT json_extract(snapshot, '$.notesRoomId') AS roomKey FROM vtt_rooms WHERE master_key = ?"
  ).get(secret);
  return {roomKey, master, guest: tab({'x-preview-room': playerPath})};
}

function row(room) {
  const stored = sqlite.prepare('SELECT revision, expires_at, state FROM vtt_chat WHERE room_key = ?')
    .get(room.roomKey);
  return {...stored, ...JSON.parse(stored.state)};
}

const heartbeat = (participant, status = 200) => request('/chat', participant, {kind: 'presence'}, status);
const leave = participant => request('/chat', participant, {kind: 'leave'});
const post = (participant, text) => request('/chat', participant, {kind: 'message', text});
const feed = (participant, cursor) => request('/chat' + (cursor ? '?after=' + encodeURIComponent(cursor) : ''), participant);
const start = clock;
try {
  const room = await open();
  assert.equal((await heartbeat(room.guest)).ok, true);
  const initial = await feed(room.guest);
  assert.equal(row(room).presence[0].until, start + 120_000);
  const initialRevision = row(room).revision;

  clock = start + 24_000;
  await feed(room.guest, initial.cursor);
  assert.equal(row(room).revision, initialRevision, 'passive fetch reuses the same recent lease');
  assert.equal(row(room).presence[0].until, start + 120_000);

  clock = start + 25_000;
  assert.equal((await heartbeat(room.guest)).ok, true);
  const persisted = row(room);
  if (process.env.REVIEW_PARENT === '1') {
    assert.equal(persisted.revision, initialRevision, 'parent acknowledged without writing a fresh lease');
    assert.equal(persisted.presence[0].until, start + 120_000);
  } else {
    assert.equal(persisted.revision, initialRevision + 1);
    assert.equal(persisted.presence[0].until, start + 145_000);
  }

  clock = start + 26_000;
  assert.equal((await post(room.guest, 'Event younger than either tested lease')).event.at, clock);
  assert.equal(row(room).presence[0].until, persisted.presence[0].until, 'passive message leaves the lease deadline untouched');

  const roomRequests = requests;
  clock = start + 120_000;
  await worker.scheduled({}, env);
  if (process.env.REVIEW_PARENT === '1') {
    assert.deepEqual(row(room).events, [], 'parent prematurely removes a 94-second-old event at the old deadline');
    console.log('Parent reproduced: 200 heartbeat at +25000, old lease remained, event purged at +120000.');
    process.exitCode = 0;
  } else {
    assert.equal(row(room).events.length, 1);
    clock = start + 144_999;
    await worker.scheduled({}, env);
    assert.equal(row(room).events.length, 1);
    clock = start + 145_000;
    await worker.scheduled({}, env);
    assert.deepEqual(row(room).events, []);
    assert.equal(row(room).expires_at, null);
    assert.equal(requests, roomRequests, 'scheduler operated with no room HTTP calls');
    console.log('Exact head retained event at +120000 and +144999, purged at +145000 (event age 119000) with no room calls.');

    const shared = await open();
    const otherRoom = await open();
    await heartbeat(otherRoom.master);
    await post(otherRoom.master, 'Independent room');
    await Promise.all([heartbeat(shared.master), heartbeat(shared.guest)]);
    const mainCursor = (await feed(shared.master)).cursor;
    const guestCursor = (await feed(shared.guest)).cursor;
    await request('/chat', shared.guest, {kind: 'profile', name: 'Review guest', color: '#9fcbff'});
    await post(shared.guest, 'Guest to master');
    await post(shared.master, 'Master to guest');
    const mainEvents = (await feed(shared.master, mainCursor)).events;
    const guestEvents = (await feed(shared.guest, guestCursor)).events;
    assert.deepEqual(mainEvents.map(event => event.text), ['Guest to master', 'Master to guest']);
    assert.deepEqual(guestEvents.map(event => event.text), ['Guest to master', 'Master to guest']);
    assert.equal(mainEvents[0].author.name, 'Review guest');
    assert.equal(mainEvents[1].author.role, 'master');

    await leave(shared.master);
    assert.equal(row(shared).events.length, 2, 'one remaining guest keeps the working buffer');
    await leave(shared.guest);
    assert.equal(row(shared).events.length, 0, 'last departure purges immediately');

    clock++;
    const newGuest = tab({'x-preview-room': shared.guest['x-preview-room']}, shared.guest['x-vtt-chat-client']);
    await heartbeat(newGuest);
    const freshCursor = (await feed(newGuest)).cursor;
    assert.equal((await feed(newGuest)).profile.name, 'Review guest');
    await Promise.all([
      post(newGuest, 'New tab survives'),
      leave(shared.guest),
      worker.scheduled({}, env)
    ]);
    await heartbeat(shared.guest, 400);
    await request('/chat', shared.guest, undefined, 409);
    const reloadPath = new URL(workerFile);
    reloadPath.search = '?fresh';
    const {default: restarted} = await import(reloadPath);
    const afterReload = await request('/chat?after=' + encodeURIComponent(freshCursor), newGuest, undefined, 200, restarted);
    assert.deepEqual(afterReload.events.map(event => event.text), ['New tab survives']);
    assert.deepEqual(row(shared).presence.filter(entry => !entry.closed).map(entry => entry.tab), [newGuest['x-vtt-chat-tab']]);
    assert.deepEqual(row(otherRoom).events.map(event => event.text), ['Independent room']);
    console.log('Main and guest exchanged messages with role/profile; last departure cleared immediately; new tab survived stale leave and concurrent scheduled sweep across Worker import; other room preserved.');
  }
} finally {
  Date.now = systemNow;
  sqlite.close();
}
