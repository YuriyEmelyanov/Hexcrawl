import assert from 'node:assert/strict';
import test from 'node:test';
import {chatColors, chatRetentionMs, createChatRelay, parseChatDice} from '../scripts/vtt-static/chat-relay.mjs';

const room = 'first-room';
const master = crypto.randomUUID();
const firstGuest = crypto.randomUUID();
const secondGuest = crypto.randomUUID();
const message = text => ({kind: 'message', text, requestId: crypto.randomUUID()});

test('master rolls supported dice once per request and feeds one immutable author snapshot', () => {
  assert.deepEqual(parseChatDice(' 20d100-99 '), {count: 20, sides: 100, modifier: -99});
  for (const invalid of ['d6', '0d20', '21d6', '1d2', '1d6+100', '1d10 + 3']) {
    assert.equal(parseChatDice(invalid), null);
  }
  const draws = [0, 1, 2, 2, 17];
  const relay = createChatRelay({periodic: false, random: () => draws.shift()});
  const from = relay.view(room).cursor;
  const guest = relay.profile(room, 'player', firstGuest, {name: ' Тум ', color: chatColors[1]});
  const roll = {kind: 'roll', formula: '4dF+3', requestId: crypto.randomUUID(), faces: [6], total: 99};
  const event = relay.accept(room, 'player', roll, guest, firstGuest);
  assert.deepEqual(event.faces, [-1, 0, 1, 1]);
  assert.equal(event.total, 4);
  assert.equal(relay.accept(room, 'player', roll, guest, firstGuest), event);
  relay.profile(room, 'player', firstGuest, {name: 'Джаз', color: chatColors[2]});
  const other = relay.accept(room, 'master', {...roll, formula: '1d20'}, {role: 'master'}, master);
  assert.deepEqual(other.faces, [18]);
  assert.deepEqual(relay.view(room, from).events.map(item => [item.total, item.author.name]), [[4, 'Тум'], [18, undefined]]);
  assert.deepEqual(draws, []);
});

test('new guests join at the live cursor and movement geography respects guest visibility', () => {
  const relay = createChatRelay({periodic: false});
  const before = relay.view(room).cursor;
  relay.accept(room, 'master', message('Before join'), {role: 'master'}, master);
  relay.profile(room, 'player', firstGuest);
  const joined = relay.view(room, undefined, 'player', firstGuest);
  assert.deepEqual(joined.events, []);
  assert.equal(joined.gap, false);

  const from = {q: 0, r: 0};
  const to = {q: 1, r: 0};
  relay.movement(room, [{from, to, road: 'road', river: true, crossing: 'bridge'}], [{from, to}]);
  relay.movement(room, [{from: to, to: {q: 2, r: 0}, road: 'trail'}]);
  const playerEvents = relay.view(room, before, 'player', firstGuest).events;
  assert.deepEqual(playerEvents.map(event => event.steps), [[{from, to}], []]);
  assert.ok(playerEvents.every(event => !Object.hasOwn(event, 'guestSteps')));
  assert.equal(relay.view(room, before).events[1].steps[0].crossing, 'bridge');

  relay.profile(room, 'player', secondGuest);
  assert.deepEqual(relay.view(room, before, 'player', secondGuest).events, []);
  assert.deepEqual(relay.view(room, before, 'player', 'invalid').events, []);
});

test('only the last 100 events can replay while an evicted duplicate keeps its acknowledgement', () => {
  const author = {role: 'master'};
  const relay = createChatRelay({periodic: false});
  const before = relay.view(room).cursor;
  const first = message('First');
  relay.accept(room, 'master', first, author, master);
  for (let i = 0; i < 100; i++) relay.accept(room, 'master', message(String(i)), author, master);
  const view = relay.view(room, before);
  assert.equal(view.gap, true);
  assert.equal(view.events.length, 100);
  assert.deepEqual(view.events.map(event => event.sequence), Array.from({length: 100}, (_, i) => i + 2));
  assert.deepEqual(relay.accept(room, 'master', first, author, master), {sequence: 1});
  assert.deepEqual(relay.view(room, view.cursor).events, []);
});

test('the idle timer expires events and request receipts without a subsequent room request', t => {
  t.mock.timers.enable({apis: ['setInterval']});
  let time = 0;
  const relay = createChatRelay({now: () => time});
  t.after(() => relay.dispose());
  const before = relay.view(room).cursor;
  const input = message('Expires on its own');
  relay.accept(room, 'master', input, {role: 'master'}, master);
  time = chatRetentionMs;
  t.mock.timers.tick(chatRetentionMs);
  // Move the injected clock back so request-time expiry alone could not remove this event.
  time = 0;
  assert.equal(relay.view(room, before).gap, true);
  assert.deepEqual(relay.view(room, before).events, []);
  assert.equal(relay.accept(room, 'master', input, {role: 'master'}, master).sequence, 2);
});

test('only guest profiles persist across host sessions when storage is available', () => {
  const storage = new Map();
  const options = {periodic: false, readProfiles: key => storage.get(key), saveProfiles: (key, records) => storage.set(key, records)};
  const relay = createChatRelay(options);
  relay.profile(room, 'player', firstGuest);
  const profile = relay.profile(room, 'player', secondGuest, {name: 'Руна', color: chatColors[3]});
  const before = relay.view(room).cursor;
  relay.accept(room, 'player', message('Only in memory'), profile, secondGuest);
  assert.equal(relay.profile('another-room', 'player', secondGuest).number, 1);
  relay.clear(room);
  assert.deepEqual(relay.profile(room, 'player', secondGuest), profile);

  const restarted = createChatRelay(options);
  assert.deepEqual(restarted.profile(room, 'player', secondGuest), {role: 'player', number: 2, name: 'Руна', color: chatColors[3]});
  assert.deepEqual(storage.get(room).map(record => Object.keys(record).sort()), [['client', 'color', 'name'], ['client', 'color', 'name']]);
  const view = restarted.view(room, before);
  assert.equal(view.gap, true);
  assert.deepEqual(view.events, []);
});

test('master tab handover keeps the guest cursor and recent receipts in memory', () => {
  let time = 0;
  const options = {now: () => time, periodic: false};
  const original = createChatRelay(options);
  const successor = createChatRelay(options);
  const author = {role: 'master'};
  original.profile(room, 'player', firstGuest);
  const initial = original.view(room, undefined, 'player', firstGuest).cursor;
  const input = message('Missed during reconnect');
  const accepted = original.accept(room, 'master', input, author, master);
  successor.restore(room, original.snapshot(room));
  original.clear(room);

  const replay = successor.view(room, initial, 'player', firstGuest);
  assert.equal(replay.gap, false);
  assert.deepEqual(replay.events, [accepted]);
  assert.deepEqual(successor.accept(room, 'master', input, author, master), accepted);
  assert.deepEqual(successor.view(room, replay.cursor, 'player', firstGuest).events, []);
  successor.profile(room, 'player', secondGuest);
  assert.deepEqual(successor.view(room, initial, 'player', secondGuest).events, []);

  time = chatRetentionMs;
  const expired = successor.view(room, initial, 'player', firstGuest);
  assert.equal(expired.gap, true);
  assert.deepEqual(expired.events, []);
});
