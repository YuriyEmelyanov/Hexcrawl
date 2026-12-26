import assert from 'node:assert/strict';
import test from 'node:test';
import {chatColors, chatRetentionMs, createChatRelay} from '../scripts/vtt-static/chat-relay.mjs';
import {hasInvalidInlineChatDice, parseChatDice, parseInlineChatDice, rollChatDice} from '../src/vttDice.ts';

const room = 'first-room';
const master = crypto.randomUUID();
const firstGuest = crypto.randomUUID();
const secondGuest = crypto.randomUUID();
const message = text => ({kind: 'message', text, requestId: crypto.randomUUID()});

test('master rolls supported dice once per request and feeds one immutable author snapshot', () => {
  const draws = [0, 1, 2, 2, 17];
  const relay = createChatRelay({periodic: false, random: () => draws.shift()});
  const from = relay.view(room).cursor;
  const guest = relay.profile(room, 'player', firstGuest, {name: ' Тум ', color: chatColors[1]});
  const roll = {kind: 'roll', formula: '4dF+3', requestId: crypto.randomUUID(), faces: [6], total: 99};
  const event = relay.accept(room, 'player', roll, guest, firstGuest);
  assert.deepEqual(event.groups[0].faces, [-1, 0, 1, 1]);
  assert.equal(event.total, 4);
  assert.equal(relay.accept(room, 'player', roll, guest, firstGuest), event);
  relay.profile(room, 'player', firstGuest, {name: 'Джаз', color: chatColors[2]});
  const other = relay.accept(room, 'master', {...roll, formula: '1d20'}, {role: 'master'}, master);
  assert.deepEqual(other.groups[0].faces, [18]);
  assert.deepEqual(relay.view(room, from).events.map(item => [item.total, item.author.name]), [[4, 'Тум'], [18, undefined]]);
  assert.deepEqual(draws, []);
});

test('dice expressions apply keep decisions per group before signed modifiers', () => {
  const dice = parseChatDice('2d20kh1 + 3d6kl2 - d4 + 3 - 1');
  const draws = [4, 17, 3, 5, 0, 2];
  const result = rollChatDice(dice, () => draws.shift());
  assert.deepEqual(result, {formula: '2d20kh1+3d6kl2-1d4+3-1', total: 22, groups: [
    {sign: 1, sides: 20, faces: [5, 18], kept: [1]},
    {sign: 1, sides: 6, faces: [4, 6, 1], kept: [2, 0]},
    {sign: -1, sides: 4, faces: [3]}
  ]});
  assert.deepEqual(draws, []);
  assert.equal(parseChatDice(' 20d100-99 ').modifier, -99);
  assert.equal(parseChatDice('1d17').groups[0].sides, 17);
  assert.equal(rollChatDice(parseChatDice('d999'), sides => sides - 1).total, 999);
  for (const invalid of ['0d20', '21d6', '11d6+10d4', '1d1', '1d1000', '1d6+100', '2d6kh3', '2d6kl0', '1d6++3', '1d6 * 3']) {
    assert.equal(parseChatDice(invalid), null);
  }
});

test('inline rolls preserve surrounding text and skip whole invalid candidates', () => {
  const text = '🪓 Вот у вас 1d17 топоров, и ещё 2d20kl1 + 3 монет.';
  const terms = parseInlineChatDice(text);
  assert.deepEqual(terms.map(({start, end, dice}) => [text.slice(start, end), dice.formula]),
    [['1d17', '1d17'], ['2d20kl1 + 3', '2d20kl1+3']]);
  assert.deepEqual(parseInlineChatDice('xyz1d6 1d6кот a_1d6 100d6 1d1000 2d6kh3 1d6+100 1d6++d8 1d6*3 1d6+2.5'), []);
  const fractional = 'Некорректно: 1.5d6, 1,5d8 и 1d6+2.5d6';
  assert.deepEqual(parseInlineChatDice(fractional), []);
  assert.equal(hasInvalidInlineChatDice(fractional), true);
  assert.equal(hasInvalidInlineChatDice('1,5d8'), true);
  assert.equal(parseInlineChatDice('Снаряжение: d6 + d8.')[0].dice.formula, '1d6+1d8');
  assert.deepEqual(parseInlineChatDice('1d6+2,1d17').map(({dice}) => dice.formula), ['1d6+2', '1d17']);
  assert.equal(hasInvalidInlineChatDice('1d6+2,1d17'), false);

  const relay = createChatRelay({periodic:false, random: () => 0});
  const author = relay.profile(room, 'player', firstGuest);
  relay.profile(room, 'player', secondGuest);
  const input = {...message(`  ${text}  `), rolls:[{start:0,end:1,total:999}]};
  const accepted = relay.accept(room, 'player', input, author, firstGuest);
  assert.equal(accepted.text, text);
  assert.deepEqual(accepted.rolls.map(({formula, total}) => [formula, total]), [['1d17', 1], ['2d20kl1+3', 4]]);
  assert.equal(relay.accept(room, 'player', input, author, firstGuest), accepted);
  assert.deepEqual(relay.view(room, undefined, 'player', firstGuest).events, [accepted]);
  assert.deepEqual(relay.view(room, undefined, 'player', secondGuest).events, [accepted]);
});

test('GM rolls replay for their author and cannot advance another player cursor or remove its public history', () => {
  const relay = createChatRelay({periodic: false, random: () => 0});
  const author = relay.profile(room, 'player', firstGuest);
  relay.profile(room, 'player', secondGuest);
  const before = relay.view(room, undefined, 'player', secondGuest).cursor;
  relay.accept(room, 'master', message('Before private rolls'), {role: 'master'}, master);
  const senderCursor = relay.view(room, undefined, 'player', firstGuest).cursor;
  const otherCursor = relay.view(room, undefined, 'player', secondGuest).cursor;
  for (let i = 0; i < 100; i++) {
    const roll = {kind: 'gm-roll', formula: '2d20kh1+3', requestId: crypto.randomUUID()};
    assert.equal(relay.accept(room, 'player', roll, author, firstGuest).total, 4);
  }
  assert.equal(relay.view(room).events.length, 100);
  assert.ok(relay.view(room).events.every(event => event.visibility === 'gm' && event.author.number === author.number));
  assert.equal(relay.accept(room, 'player', {kind: 'roll', visibility: 'self', formula: 'd6', requestId: crypto.randomUUID()}, author, firstGuest), null);
  const sender = relay.view(room, senderCursor, 'player', firstGuest);
  assert.equal(sender.gap, false);
  assert.deepEqual(sender.events.map(({sequence, total}) => [sequence, total]),
    Array.from({length: 100}, (_, index) => [index + 2, 4]));
  assert.equal(relay.view(room, otherCursor, 'player', secondGuest).cursor, otherCursor);
  relay.accept(room, 'player', {kind: 'roll', formula: '1d6', requestId: crypto.randomUUID()}, author, firstGuest);
  const other = relay.view(room, before, 'player', secondGuest);
  assert.equal(other.gap, false);
  assert.deepEqual(other.events.map(event => [event.sequence, event.visibility, event.text ?? event.formula]),
    [[1, undefined, 'Before private rolls'], [2, 'public', '1d6']]);
  assert.deepEqual(relay.view(room, other.cursor, 'player', secondGuest).events, []);
  assert.deepEqual(relay.view(room, sender.cursor, 'player', firstGuest).events.map(event => [event.sequence, event.visibility, event.formula]),
    [[102, 'public', '1d6']]);
});

test('private inline messages replay only to the same player and master after a host handover', () => {
  let time = 0;
  const options = {now: () => time, periodic:false, random: () => 0};
  const relay = createChatRelay(options);
  const successor = createChatRelay(options);
  const author = relay.profile(room, 'player', firstGuest);
  relay.profile(room, 'player', secondGuest);
  const senderBefore = relay.view(room, undefined, 'player', firstGuest).cursor;
  const otherBefore = relay.view(room, undefined, 'player', secondGuest).cursor;
  const privateMessage = {...message('Скрытый урон 1d17 топорами'), kind:'gm-message'};
  const accepted = relay.accept(room, 'player', privateMessage, author, firstGuest);
  assert.equal(accepted.visibility, 'gm');
  assert.equal(accepted.rolls[0].total, 1);
  const plain = relay.accept(room, 'player', {...message('Plain text'), kind:'gm-message'}, author, firstGuest);
  assert.equal(plain.visibility, 'gm');
  assert.equal(plain.text, 'Plain text');
  assert.equal(plain.rolls, undefined);
  assert.equal(relay.accept(room, 'player', {...message('Roll 1d17'), visibility:'gm'}, author, firstGuest), null);

  const gmOnly = {...message('Скрытый бросок 2d4'), kind:'gm-message'};
  relay.accept(room, 'master', gmOnly, {role:'master'}, master);
  successor.restore(room, relay.snapshot(room));
  assert.deepEqual(successor.view(room).events.map(({text}) => text), [privateMessage.text, plain.text, gmOnly.text]);
  assert.deepEqual(successor.view(room, senderBefore, 'player', firstGuest).events, [accepted, plain]);
  assert.deepEqual(successor.view(room, otherBefore, 'player', secondGuest), {cursor:otherBefore, events:[], gap:false});
  assert.equal(successor.accept(room, 'player', privateMessage, author, firstGuest).sequence, accepted.sequence);
  assert.equal(successor.view(room, senderBefore, 'player', firstGuest).events.length, 2);
  time = chatRetentionMs;
  assert.deepEqual(successor.view(room, senderBefore, 'player', firstGuest).events, []);
  assert.deepEqual(successor.view(room).events, []);
});

test('new guests get the current session history with guest-visible movement geography', () => {
  const relay = createChatRelay({periodic: false});
  const before = relay.view(room).cursor;
  relay.accept(room, 'master', message('Before join'), {role: 'master'}, master);
  relay.profile(room, 'player', firstGuest);
  const joined = relay.view(room, undefined, 'player', firstGuest);
  assert.deepEqual(joined.events.map(event => event.text), ['Before join']);
  assert.equal(joined.gap, false);

  const from = {q: 0, r: 0};
  const to = {q: 1, r: 0};
  relay.movement(room, [{from, to, road: 'road', river: true, crossing: 'bridge'}], [{from, to}]);
  relay.movement(room, [{from: to, to: {q: 2, r: 0}, road: 'trail'}]);
  const playerEvents = relay.view(room, joined.cursor, 'player', firstGuest).events;
  assert.deepEqual(playerEvents.map(event => event.steps), [[{from, to}], []]);
  assert.ok(playerEvents.every(event => !Object.hasOwn(event, 'guestSteps')));
  assert.equal(relay.view(room, before).events[1].steps[0].crossing, 'bridge');

  relay.profile(room, 'player', secondGuest);
  const secondFeed = relay.view(room, undefined, 'player', secondGuest);
  assert.deepEqual(secondFeed.events.map(event => event.kind), ['message', 'movement', 'movement']);
  assert.deepEqual(secondFeed.events.slice(1).map(event => event.steps), [[{from, to}], []]);
  assert.deepEqual(relay.view(room, secondFeed.cursor, 'player', secondGuest).events, []);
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

test('queued guest messages keep their original history deadline and receipt across handover', () => {
  let time = 100_000;
  const options = {now: () => time, periodic:false};
  const relay = createChatRelay(options);
  const successor = createChatRelay(options);
  const player = relay.profile(room, 'player', firstGuest);
  relay.profile(room, 'player', secondGuest);
  const before = relay.view(room, undefined, 'player', secondGuest).cursor;
  relay.accept(room, 'master', message('Now'), {role:'master'}, master);
  const queued = {...message('During the outage'), queuedAgeMs:60_000};
  const accepted = relay.accept(room, 'player', queued, player, firstGuest);
  assert.equal(accepted.at, 40_000);
  relay.accept(room, 'master', message('After the delayed delivery'), {role:'master'}, master);
  successor.restore(room, relay.snapshot(room));
  for (const [role, client] of [['master', master], ['player', firstGuest], ['player', secondGuest]]) {
    assert.deepEqual(successor.view(room, undefined, role, client).events.map(event => event.text),
      ['Now', queued.text, 'After the delayed delivery']);
  }
  assert.equal(successor.accept(room, 'player', queued, player, firstGuest).sequence, accepted.sequence);
  time = 159_999;
  assert.equal(successor.view(room).events.filter(event => event.text === queued.text).length, 1);
  time = 160_000;
  assert.equal(successor.accept(room, 'player', {...queued, queuedAgeMs:120_000}, player, firstGuest), null);
  const after = successor.view(room, before, 'player', secondGuest);
  assert.equal(after.gap, true);
  assert.deepEqual(after.events.map(event => event.sequence), [1, 3]);
  assert.deepEqual(successor.view(room, after.cursor, 'player', secondGuest).events, []);
  for (const queuedAgeMs of [-1, 0.1, null, '60000']) {
    assert.equal(successor.accept(room, 'player', {...message('Invalid age'), queuedAgeMs}, player, firstGuest), null);
  }
  assert.equal(successor.accept(room, 'master', queued, {role:'master'}, master), null);
});

test('an older replay cannot displace the 100 newer guest messages', () => {
  const now = 100_000;
  const relay = createChatRelay({now:() => now, periodic:false});
  const player = relay.profile(room, 'player', firstGuest);
  for (let i = 0; i < 100; i++) relay.accept(room, 'master', message(String(i)), {role:'master'}, master);
  const before = relay.view(room, undefined, 'player', firstGuest);
  relay.accept(room, 'player', {...message('An older message'), queuedAgeMs:60_000}, player, firstGuest);
  const after = relay.view(room, before.cursor, 'player', firstGuest);
  assert.deepEqual(after.events, []);
  assert.equal(after.gap, true);
  assert.deepEqual(relay.view(room, undefined, 'player', firstGuest).events, before.events);
});

test('the idle timer expires events and receipts at the history deadline', t => {
  t.mock.timers.enable({apis: ['setInterval']});
  let time = 0;
  const relay = createChatRelay({now: () => time});
  t.after(() => relay.dispose());
  relay.profile(room, 'player', firstGuest);
  const before = relay.view(room, undefined, 'player', firstGuest).cursor;
  const input = message('Available before expiry');
  relay.accept(room, 'master', input, {role: 'master'}, master);
  relay.movement(room, [{from: {q: 0, r: 0}, to: {q: 1, r: 0}}]);
  time = chatRetentionMs - 1;
  relay.profile(room, 'player', secondGuest);
  assert.deepEqual(relay.view(room, undefined, 'player', secondGuest).events.map(event => event.kind), ['message', 'movement']);
  time = chatRetentionMs;
  t.mock.timers.tick(chatRetentionMs);
  // Move the clock back to prove the idle timer has already pruned the buffers.
  time = 0;
  const snapshot = relay.snapshot(room);
  assert.equal(snapshot.receipts.size, 0);
  assert.deepEqual(snapshot.events, []);
  assert.deepEqual(snapshot.guestEvents, []);
  const returningGuest = relay.view(room, before, 'player', firstGuest);
  assert.equal(returningGuest.gap, true);
  assert.deepEqual(returningGuest.events, []);
  const lateGuest = crypto.randomUUID();
  relay.profile(room, 'player', lateGuest);
  assert.deepEqual(relay.view(room, undefined, 'player', lateGuest).events, []);
  assert.equal(relay.view(room, undefined, 'player', lateGuest).gap, false);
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
  assert.deepEqual(successor.view(room, undefined, 'player', secondGuest).events.map(event => event.text), [input.text]);

  time = chatRetentionMs;
  assert.deepEqual(successor.view(room, initial, 'player', firstGuest).events, []);
  assert.equal(successor.view(room, initial, 'player', firstGuest).gap, true);
  successor.clear(room);
  successor.profile(room, 'player', firstGuest);
  const next = message('New session');
  successor.accept(room, 'master', next, author, master);
  const reconnected = successor.view(room, replay.cursor, 'player', firstGuest);
  assert.equal(reconnected.gap, true);
  assert.deepEqual(reconnected.events.map(event => event.text), [next.text]);
});
