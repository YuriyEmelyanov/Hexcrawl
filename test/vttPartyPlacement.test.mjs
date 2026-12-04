import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {candidateRoom, nextRoom, restoreRoom, roomView, serialiseRoom} from '../scripts/vtt-preview/room-model.mjs';

const save = JSON.parse(readFileSync(new URL('./fixtures/classic-six-regions-seed42.json', import.meta.url), 'utf8'));
const position = {q:0, r:1};
const destination = {q:4, r:-2};
const lake = {q:1, r:-1};
const hash = 'a'.repeat(64);
const masterKey = 'm'.repeat(32);
const originalLink = '/play/' + 'p'.repeat(22);
const service = {newPlayerPath: () => '/play/' + 'n'.repeat(22), digestMap: async () => hash};
const key = ({q,r}) => `${q},${r}`;
const route = (room, extra = {}) => ({kind:'relocate-party', position:destination, revision:room.state.revision, ...extra});
const makeRoom = () => ({
  ...candidateRoom({save, position, routes:[], marks:[], pois:[]}, new Set()), mapDigest:hash,
  masterKey, playerPath:originalLink, retiredPlayerKeys:[]
});

test('master relocation preserves the invitation and visits only the destination area', async () => {
  let room = makeRoom();
  room = await nextRoom(room, {kind:'propose-route', revision:0, route:[0,1]}, false, service);
  room = await nextRoom(room, {kind:'set-object-visibility', revision:1, visibility:'hide', targets:['hex:4,-3']}, true, service);
  const moved = await nextRoom(room, route(room), true, service);
  assert.deepEqual(moved.state.position, destination);
  assert.equal(moved.state.revision, room.state.revision + 1);
  assert.equal(moved.state.proposal, null);
  assert.equal(moved.state.proposedRoute, undefined);
  assert.equal(moved.playerPath, originalLink);
  assert.equal(moved.authorSave, room.authorSave);
  assert.equal(await nextRoom(moved, route(room), true, service), null, 'duplicate request still carries old revision');
  const resumed = restoreRoom(serialiseRoom(moved), new Set());
  assert.deepEqual(resumed.state.position, destination);
  const current = roomView(resumed, false).cells.map(key);
  assert.ok(current.includes('4,-2'));
  assert.ok(!current.includes('0,1'));
  assert.ok(!current.includes('4,-3'), 'destination keeps explicit hidden hexes');
  const remembered = await nextRoom(resumed, {kind:'set-visibility-mode', revision:resumed.state.revision, mode:'remembered'}, true, service);
  const pastAndCurrent = roomView(remembered, false).cells.map(key);
  assert.ok(pastAndCurrent.includes('0,1'));
  assert.ok(pastAndCurrent.includes('4,-2'));
  assert.ok(!pastAndCurrent.includes('2,-1'), 'a skipped hex remains hidden between both views');
});

test('master can relocate onto water while guests, missing hexes and stale revisions are rejected', async () => {
  const room = makeRoom();
  for (const [authorised, payload] of [
    [false, route(room, {position: lake})],
    [true, route(room, {position:{q:999,r:999}})],
    [true, route(room, {position:{q:1.5,r:1}})],
    [true, route(room, {revision:room.state.revision + 1})]
  ]) assert.equal(await nextRoom(room, payload, authorised, service), null);
  assert.deepEqual(room.state.position, position);
  const moved = await nextRoom(room, route(room, {position:lake}), true, service);
  assert.deepEqual(moved.state.position, lake);
  assert.equal(roomView(moved, false).cells.find(cell => key(cell) === key(lake)).water,'lake');
});
