import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import test from 'node:test';
import {createChatRelay, parseChatDice} from '../scripts/vtt-preview/chat-relay.mjs';
import {startPreview} from '../scripts/vtt-preview/server.mjs';
import {chatTransaction, sweepExpiredChat} from '../scripts/vtt-sites/chat-storage.mjs';
import {hasUnrecoveredChatGap} from '../src/vttChat.ts';

test('chat reports an unrecovered event inside the received sequence range', () => {
  const stream = 'room:generation';
  const after = stream + ':1';
  const latest = stream + ':5';
  const cache = (...sequences) => sequences.map(sequence => ({sequence, stream}));
  const partial = cache(1, 2, 3, 5);
  assert.equal(hasUnrecoveredChatGap(after, latest, true, partial), true);
  assert.equal(hasUnrecoveredChatGap(after, latest, false, partial), true);
  assert.equal(hasUnrecoveredChatGap(after, latest, true, cache(1, 2, 3, 4, 5)), false);
  assert.equal(hasUnrecoveredChatGap(after, latest, false, cache(1, 2, 3, 4, 5)), false);
  assert.equal(hasUnrecoveredChatGap(after, latest, true, [...partial, ...cache(3),
    {sequence:4, stream:'room:other'}]), true);
  assert.equal(hasUnrecoveredChatGap(after, 'room:next:1', true, cache(1, 2, 3, 4, 5)), true);
});

test('chat relay validates dice, expires buffered events and signals a restarted relay', t => {
  let time = 0;
  const relay = createChatRelay({now:() => time, random:() => 0});
  t.after(() => relay.dispose());
  assert.equal(parseChatDice('21d6'), null);
  assert.equal(parseChatDice('2d13'), null);
  assert.equal(parseChatDice('2d10-100'), null);
  const {cursor} = relay.view('room');
  const roll = relay.accept('room', 'player', {kind:'roll', formula:'4dF+2'});
  assert.deepEqual(roll.faces, [-1,-1,-1,-1]);
  assert.equal(roll.total, -2);
  assert.deepEqual(relay.view('room', cursor).events, [roll]);
  assert.deepEqual(relay.view('room').events, []);
  time = 120_000;
  assert.equal(relay.view('room', cursor).gap, true);
  assert.deepEqual(relay.view('room', cursor).events, []);

  const restarted = createChatRelay();
  t.after(() => restarted.dispose());
  assert.equal(restarted.view('room', cursor).gap, true);
  for (let i = 0; i < 101; i++) relay.accept('room','master',{kind:'message',text:String(i)});
  const backlog = relay.view('room', cursor);
  assert.equal(backlog.gap, true);
  assert.equal(backlog.events.length, 100);
  assert.equal(backlog.events[0].text, '1');
});

test('VTT Preview shares one transient result with a master and two guests', async t => {
  const origin = 'http://127.0.0.1:4174';
  const preview = await startPreview({editorOrigin:() => origin});
  t.after(() => preview.close());
  const fixture = JSON.parse(await readFile(new URL('./fixtures/classic-six-regions-seed42.json', import.meta.url), 'utf8'));
  const get = (path, headers) => fetch(preview.base + path, {headers});
  const post = (path, value, headers) => fetch(preview.base + path, {
    method:'POST', headers:{origin, 'content-type':'application/json', ...headers}, body:JSON.stringify(value)
  });
  async function room() {
    const reply = await post('/open', {save:fixture, position:{q:0,r:1}, routes:[], marks:[], pois:[]});
    assert.equal(reply.status, 200, await reply.clone().text());
    const {masterPath} = await reply.json();
    const master = {authorization:'Bearer ' + masterPath.split('#')[1]};
    const state = await (await get('/state', master)).json();
    const playerPath = state.playerPath;
    assert.match(playerPath, /^\/play\//);
    return {master, state, guest:{'x-preview-room':playerPath}, playerPath};
  }
  const {master, guest, state, playerPath} = await room();
  const unrelated = await room();
  const join = async headers => {
    const result = await get('/chat', headers);
    assert.equal(result.status, 200, await result.clone().text());
    assert.equal(result.headers.get('cache-control'), 'no-store');
    return (await result.json()).cursor;
  };
  const poll = async (headers, cursor) =>
    (await get('/chat?after=' + encodeURIComponent(cursor), headers)).json();
  const [m, a, b, foreign] = await Promise.all([join(master),join(guest),join(guest),join(unrelated.guest)]);
  const message = 'HX079 transient test marker';
  assert.equal((await post('/chat', {kind:'message',text:message}, master)).status,200);
  const first = await poll(guest, a);
  const reply = await post('/chat', {kind:'roll',formula:'2d10-1'}, guest);
  assert.equal(reply.status,200);
  const {event:roll} = await reply.json();
  assert.equal(roll.total, roll.faces[0] + roll.faces[1] - 1);
  assert.deepEqual((await poll(guest,first.cursor)).events,[roll]);
  for (const [headers, cursor] of [[master,m],[guest,b]]) {
    const missed = await poll(headers,cursor);
    assert.deepEqual(missed.events,[first.events[0],roll]);
    assert.deepEqual((await poll(headers,missed.cursor)).events,[]);
  }
  assert.deepEqual((await poll(unrelated.guest,foreign)).events,[]);
  assert.deepEqual((await poll(guest,await join(guest))).events,[]);
  assert.deepEqual(await (await get('/state',master)).json(),state);
  const playerA = {...guest,'x-vtt-chat-client':crypto.randomUUID()};
  const playerB = {...guest,'x-vtt-chat-client':crypto.randomUUID()};
  const getProfile = async headers => (await (await get('/chat',headers)).json()).profile;
  assert.equal((await getProfile(playerA)).number, 1);
  assert.equal((await getProfile(playerB)).number, 2);
  assert.equal((await post('/chat',{kind:'profile',name:'Scout',color:'#9be1bd'},playerA)).status,200);
  assert.equal((await getProfile(playerA)).name,'Scout');
  assert.equal((await getProfile(playerB)).name,'');
  const current = await join(master);
  assert.equal((await post('/state',{kind:'propose-route',revision:state.revision,route:[2]},playerA)).status,200);
  assert.equal((await (await get('/chat', master)).json()).proposalAuthor.name,'Scout');
  const proposed = await (await get('/state', master)).json();
  assert.equal((await post('/state',{kind:'confirm',revision:proposed.revision},master)).status,200);
  const movement = await poll(playerB,current);
  assert.equal(movement.events.length,1);
  assert.equal(movement.events[0].kind,'movement');
  assert.deepEqual(movement.events[0].steps[0].from,{q:0,r:1});
  assert.deepEqual(movement.events[0].steps[0].to,{q:0,r:0});
  assert.deepEqual((await poll(playerB,movement.cursor)).events,[]);
  const closed = await post('/state',{kind:'close-player-access',expectedPlayerPath:playerPath},master);
  assert.equal(closed.status,200);
  assert.equal((await get('/chat',guest)).status,404);
});

function d1Adapter(sqlite) {
  return {prepare(sql) {
    const statement = sqlite.prepare(sql);
    return {bind(...parameters) {
      return {
        first: () => statement.get(...parameters),
        run: () => ({meta: {changes: statement.run(...parameters).changes}})
      };
    }};
  }};
}

test('D1 activity in a different room clears expired events and preserves newer events and profiles', async t => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  const migration = name => readFile(new URL('../drizzle/' + name, import.meta.url), 'utf8');
  sqlite.exec(await migration('0004_vtt_chat.sql'));
  const db = d1Adapter(sqlite);
  const transcript = sqlite.prepare('SELECT state, expires_at FROM vtt_chat WHERE room_key = ?');
  let now = 1000;
  t.mock.method(Date, 'now', () => now);
  const client = 'ab8261ad-cf03-476a-b879-83e79785db10';
  const cursor = (await chatTransaction(db, 'table-a', relay => ({
    value: relay.view('table-a')
  }))).cursor;
  const send = text => chatTransaction(db, 'table-a', relay => ({
    value: relay.accept('table-a', 'player', {kind: 'message', text},
      relay.profile('table-a', 'player', client))
  }));
  const earlier = await send('first');
  now += 60_000;
  const later = await send('second');

  // Reproduce a row from the older deployment, where expires_at followed the last event.
  sqlite.prepare('UPDATE vtt_chat SET expires_at = ? WHERE room_key = ?')
    .run(later.at + 120_000, 'table-a');
  sqlite.exec(await migration('0005_vtt_chat_event_expiry.sql'));
  assert.equal(transcript.get('table-a').expires_at, earlier.at + 120_000);
  now += 60_000;
  await chatTransaction(db, 'table-b', relay => ({value: relay.view('table-b')}));
  const stored = transcript.get('table-a');
  assert.equal(stored.expires_at, later.at + 120_000);
  assert.deepEqual(JSON.parse(stored.state).events, [later]);
  const recovered = await chatTransaction(db, 'table-a', relay => ({
    value: {
      ...relay.view('table-a', cursor),
      profile: relay.profile('table-a', 'player', client)
    }
  }));
  assert.deepEqual(recovered.events, [later]);
  assert.equal(recovered.gap, true);
  assert.deepEqual(recovered.profile, later.author);
});


test('D1 clears the working buffer at the last tab departure and after a silent lease expires', async t => {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  for (const file of ['0004_vtt_chat.sql','0005_vtt_chat_event_expiry.sql']) {
    sqlite.exec(await readFile(new URL('../drizzle/' + file, import.meta.url), 'utf8'));
  }
  const db = d1Adapter(sqlite);
  const row = key => JSON.parse(sqlite.prepare('SELECT state FROM vtt_chat WHERE room_key = ?').get(key).state);
  let now = 1_000;
  t.mock.method(Date, 'now', () => now);
  const master = crypto.randomUUID();
  const player = crypto.randomUUID();
  const sibling = crypto.randomUUID();
  const newTab = crypto.randomUUID();
  const authorize = (tab, authority, leave = false, key = 'after-leave') =>
    chatTransaction(db, key, relay => ({value:relay.presence(key, tab, authority, leave?'leave':'presence')}));
  const send = (key, text) => chatTransaction(db, key, relay =>
    ({value:relay.accept(key, 'master', {kind:'message', text})}));

  await authorize(master, 'master');
  await authorize(player, 'guest-link');
  await authorize(sibling, 'guest-link');
  await authorize(master, 'master', false, 'control');
  await send('control', 'control room');
  const cursor = await chatTransaction(db, 'after-leave', relay => ({value:relay.view('after-leave').cursor}));
  await send('after-leave', 'original session');
  await authorize(master, 'master', true);
  await authorize(player, 'guest-link', true);
  assert.equal(row('after-leave').events.length, 1);
  await authorize(sibling, 'guest-link', true);
  assert.deepEqual(row('after-leave').events, []);
  assert.equal(row('control').events.length, 1);
  assert.equal(await authorize(sibling, 'guest-link'), false, 'an in-flight poll cannot reopen a closed tab');
  assert.equal(await send('after-leave', 'late message'), null);

  await authorize(newTab, 'guest-link');
  await authorize(sibling, 'guest-link', true);
  const feed = await chatTransaction(db, 'after-leave', relay => ({value:relay.view('after-leave', cursor)}));
  assert.deepEqual(feed.events, []);
  now += 25_000;
  await authorize(newTab, 'guest-link');
  now += 1;
  await send('after-leave', 'message outlives its sender lease');
  await authorize(master, 'master', false, 'control');
  await send('control', 'active session');
  now += 94_999;
  await sweepExpiredChat(db);
  assert.equal(row('after-leave').events.length, 1, 'old deadline cannot expire a confirmed heartbeat');
  now += 24_999;
  await sweepExpiredChat(db);
  assert.equal(row('after-leave').events.length, 1);
  now++;
  // No room request follows the lost connection. Read the table directly.
  await sweepExpiredChat(db);
  await sweepExpiredChat(db);
  assert.deepEqual(row('after-leave').events, []);
  assert.equal(row('control').events.at(-1).text, 'active session');
});

test('preview removes guest leases only for the revoked invitation', async t => {
  const origin = 'http://127.0.0.1:4174';
  const preview = await startPreview({editorOrigin:() => origin});
  t.after(() => preview.close());
  const fixture = JSON.parse(await readFile(new URL('./fixtures/classic-six-regions-seed42.json', import.meta.url), 'utf8'));
  const post = (path, value, headers) => fetch(preview.base + path, {
    method:'POST', headers:{origin, 'content-type':'application/json', ...headers}, body:JSON.stringify(value)
  });
  const opened = await post('/open', {save:fixture, position:{q:0,r:1}, routes:[], marks:[], pois:[]});
  assert.equal(opened.status, 200);
  const masterPath = (await opened.json()).masterPath;
  const master = {authorization:'Bearer ' + masterPath.split('#')[1]};
  const state = await (await fetch(preview.base + '/state', {headers:master})).json();
  const guest = {'x-preview-room':state.playerPath, 'x-vtt-chat-tab':crypto.randomUUID()};
  assert.equal((await post('/chat', {kind:'presence'}, guest)).status, 200);
  const cursor = await (await fetch(preview.base + '/chat', {headers:master})).json();
  assert.equal((await post('/chat', {kind:'message', text:'before revoke'}, master)).status, 200);
  assert.equal((await post('/state', {kind:'close-player-access', expectedPlayerPath:state.playerPath}, master)).status, 200);
  assert.equal((await post('/chat', {kind:'presence'}, guest)).status, 404);
  const after = await fetch(preview.base + '/chat?after=' + encodeURIComponent(cursor.cursor), {headers:master});
  assert.deepEqual((await after.json()).events, []);
});
