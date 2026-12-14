import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {candidateRoom, guestTravelReplay, nextRoom, restoreRoom, roomView, serialiseRoom, travelFrameView} from '../scripts/vtt-preview/room-model.mjs';
import {travelResponse, travelStepMs} from '../scripts/vtt-preview/room-playback.mjs';

const save = JSON.parse(readFileSync(new URL('./fixtures/classic-six-regions-seed42.json', import.meta.url), 'utf8'));
const position = {q:0, r:1};
const destination = {q:4, r:-2};
const lake = {q:1, r:-1};
const hash = 'a'.repeat(64);
const masterKey = 'm'.repeat(32);
const originalLink = '/play/' + 'p'.repeat(22);
const service = {newPlayerPath: () => '/play/' + 'n'.repeat(22), digestMap: async () => hash};
const guestTravelFrames = (...args) => guestTravelReplay(...args)?.frames ?? null;
const key = ({q,r}) => `${q},${r}`;
const route = (room, extra = {}) => ({kind:'relocate-party', position:destination, revision:room.state.revision, ...extra});
const makeRoom = (party = position) => ({
  ...candidateRoom({save, position:party, routes:[], marks:[], pois:[]}, new Set()), mapDigest:hash,
  masterKey, playerPath:originalLink, retiredPlayerKeys:[]
});

test('a saved unplaced room keeps access and visibility while only its master can place the party', async () => {
  const room = restoreRoom(serialiseRoom(makeRoom(null)), new Set());
  assert.equal(roomView(room, true).position, null);
  assert.equal(roomView(room, true).playerPath, originalLink);
  assert.ok(roomView(room, true).cells.length > 0);
  assert.deepEqual(roomView(room, false).cells, []);
  const place = {kind:'place-party', position:lake, revision:0};
  assert.equal(await nextRoom(room, place, false, service), null);
  for (const kind of ['propose', 'propose-route', 'confirm', 'cancel', 'relocate-party']) {
    assert.equal(await nextRoom(room, {...place, kind, direction:0, route:[0]}, true, service), null);
  }
  const reveal = await nextRoom(room, {kind:'set-object-visibility', revision:0, visibility:'show', targets:['hex:4,-2']}, true, service);
  assert.deepEqual(roomView(reveal, false).cells.map(key), ['4,-2']);
  assert.equal(await nextRoom(reveal, place, true, service), null);
  assert.equal(await nextRoom(reveal, {...place, position:{q:999,r:999}, revision:1}, true, service), null);
  const placed = await nextRoom(reveal, {...place, revision:1}, true, service);
  assert.deepEqual(restoreRoom(serialiseRoom(placed), new Set()).state.position, lake);
  assert.equal(roomView(placed, false).cells.find(cell => key(cell) === key(lake)).water, 'lake');
  assert.equal(placed.playerPath, originalLink);
  assert.equal(await nextRoom(placed, {...place, revision:2}, true, service), null);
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

test('a guest replay projects each step through both fog modes without disclosing the end landmark early', async () => {
  const icon = '/poi/v2/unknown.svg';
  const artifact = {q:1, r:-1, icon, fill:'#36594f', label:'End landmark', discovery:'passage', visibilityKey:'poi:4:1,-1'};
  const initial = {...makeRoom(), ...candidateRoom({save, position, routes:[], marks:[], pois:[artifact]}, new Set([icon]))};
  const proposal = await nextRoom(initial, {kind:'propose-route', revision:0, route:[0, 2, 2]}, false, service);
  const confirmed = await nextRoom(proposal, {kind:'confirm', revision:1}, true, service);
  const room = restoreRoom(serialiseRoom(confirmed), new Set([icon]));
  const path = ['0,1','1,1','1,0','1,-1'];
  for (const visibilityMode of ['current', 'remembered']) {
    const frames = [...guestTravelFrames({...room, visibilityMode}, '1')];
    assert.deepEqual(frames.map(frame => key(frame.room.state.position)), path);
    assert.deepEqual(frames.map(frame => roomView(frame.room, false).pois.some(point => point.label === artifact.label)),
      [false, false, false, true]);
    assert.equal(frames.at(-1).final, true);
  }
  assert.equal(guestTravelFrames(room, null), null);
  assert.equal(guestTravelFrames(room, '2'), null);
  assert.equal(guestTravelFrames(room, '1', room.travelMemory.startedAt + 10_001), null);
  const changed = await nextRoom(room, {kind:'set-visibility-mode', mode:'remembered', revision:2}, true, service);
  const resumed = restoreRoom(serialiseRoom(changed), new Set([icon]));
  assert.deepEqual([...guestTravelFrames(resumed, '1')].map(frame => key(frame.room.state.position)), path);
  const master = roomView(resumed, true);
  assert.equal(master.confirmedTravel.revision, 2);
  assert.equal(master.visibility['poi:4:1,-1'], 'current');
  assert.equal(master.confirmedTravel.visibilityFrames[0]['poi:4:1,-1'], 'unseen');
  const offered = await nextRoom(resumed, {kind:'propose-route', route:[5], revision:3}, false, service);
  const replay = [...guestTravelFrames(restoreRoom(serialiseRoom(offered), new Set([icon])), '1')];
  assert.deepEqual(replay.map(frame => key(frame.room.state.position)), path);
  assert.deepEqual(replay.map(frame => roomView(frame.room, false).proposal), [null, null, null, 5]);

  const secondConfirm = {kind:'confirm', revision:offered.state.revision};
  const duringReplay = {...offered, travelMemory:{...offered.travelMemory, startedAt:Date.now()}};
  assert.ok(roomView(duringReplay, true).confirmWaitMs > 0);
  assert.equal(roomView(duringReplay, false).confirmWaitMs, undefined);
  assert.equal(await nextRoom(duringReplay, secondConfirm, true, service), null);
  assert.deepEqual(duringReplay.state.position, {q:1,r:-1});
  assert.deepEqual(duringReplay.state.proposedRoute, [5]);

  const settled = {...duringReplay, travelMemory:{...offered.travelMemory, startedAt:Date.now()-10_001}};
  assert.equal(roomView(settled, true).confirmWaitMs, undefined);
  const second = await nextRoom(settled, secondConfirm, true, service);
  assert.deepEqual(second.state.position, {q:1,r:0});

  const cancelled = await nextRoom(offered, {kind:'cancel', revision:4}, true, service);
  assert.equal(cancelled.state.proposal, null);
  assert.equal(cancelled.state.confirmedTravel.revision, 2);
  const relocated = await nextRoom(cancelled, route(cancelled), true, service);
  assert.equal(guestTravelFrames(relocated, '1'), null);

  const secured = await nextRoom(offered, {kind:'close-player-access', expectedPlayerPath:offered.playerPath}, true, service);
  assert.equal(guestTravelFrames(secured, '1'), null);
  assert.equal(serialiseRoom(secured).travelMemory, undefined);
});

test('consecutive confirmations keep the earlier arrival and its fog available to a delayed guest', async () => {
  const icon = '/poi/v2/unknown.svg';
  const landmark = {q:0, r:2, icon, fill:'#36594f', label:'Second-route landmark',
    discovery:'passage', visibilityKey:'poi:4:0,2'};
  let room = {...makeRoom(), ...candidateRoom({save, position, routes:[], marks:[], pois:[landmark]}, new Set([icon]))};
  room = await nextRoom(room, {kind:'propose-route', revision:0, route:[0,2,2]}, false, service);
  room = await nextRoom(room, {kind:'confirm', revision:1}, true, service);
  room = await nextRoom(room, {kind:'propose-route', revision:2, route:[5,5,3,5]}, false, service);
  const presentationMs = (room.state.confirmedTravel.steps.length + 2) * travelStepMs;
  const prior = {...room, travelMemory:{...room.travelMemory, startedAt:Date.now()-presentationMs-1}};
  const moved = await nextRoom(prior, {kind:'confirm', revision:3}, true, service);
  const restored = restoreRoom(serialiseRoom(moved), new Set([icon]));
  for (const visibilityMode of ['current', 'remembered']) {
    const replay = {...restored, visibilityMode};
    const first = guestTravelReplay(replay, '1');
    assert.equal(first.routeId, 2);
    const frames = [...first.frames];
    assert.deepEqual(frames.map(frame => key(frame.room.state.position)), ['0,1','1,1','1,0','1,-1']);
    const arrival = roomView(frames.at(-1).room, false);
    assert.equal(arrival.revision, 3);
    assert.equal(arrival.proposal, null);
    assert.ok(!arrival.pois.some(point => point.label === landmark.label));
    const second = guestTravelReplay(replay, String(arrival.revision));
    assert.equal(second.routeId, 4);
    const secondFrames = [...second.frames];
    assert.deepEqual(secondFrames.map(frame => key(frame.room.state.position)), ['1,-1','1,0','1,1','0,1','0,2']);
    assert.ok(roomView(secondFrames.at(-1).room, false).pois.some(point => point.label === landmark.label));
  }
  assert.equal(guestTravelReplay(restored, null), null);
  assert.deepEqual(roomView(restored, false).position, {q:0,r:2});
  const single = await nextRoom({...prior, state:{...prior.state, proposedRoute:[5]}}, {kind:'confirm', revision:3}, true, service);
  const singleRestored = restoreRoom(serialiseRoom(single), new Set([icon]));
  const oldArrival = [...guestTravelReplay(singleRestored, '1').frames].at(-1).room.state;
  assert.deepEqual(oldArrival.position, {q:1,r:-1});
  const oneStep = [...guestTravelReplay(singleRestored, String(oldArrival.revision)).frames];
  assert.deepEqual(oneStep.map(frame => key(frame.room.state.position)), ['1,-1','1,0']);
  assert.equal(roomView(singleRestored, true).confirmWaitMs, undefined);
  assert.equal(roomView(singleRestored, true).confirmedTravel, undefined);

  const offeredThird = await nextRoom(singleRestored, {kind:'propose-route', revision:4, route:[5]}, false, service);
  const third = await nextRoom(offeredThird, {kind:'confirm', revision:5}, true, service);
  assert.deepEqual(['1','3','5'].map(after => [...guestTravelReplay(third, after).frames].at(-1).room.state.position),
    [{q:1,r:-1},{q:1,r:0},{q:1,r:1}], 'multiple fast one-step confirmations keep the earlier arrivals in order');

  const revoked = await nextRoom(restored, {kind:'close-player-access', expectedPlayerPath:restored.playerPath}, true, service);
  assert.equal(guestTravelReplay(revoked, '1'), null);
});

test('manual visibility and POI changes keep the route and apply to every remaining guest frame', async () => {
  const icon = '/poi/v2/unknown.svg';
  const point = {q:1, r:1, icon, fill:'#36594f', label:'Landmark', discovery:'passage',
    visibilityKey:'poi:1:1,1', authorFields:{name:'Master name'}};
  const original = {...makeRoom(), ...candidateRoom({save, position, routes:[], marks:[], pois:[point]}, new Set([icon]))};
  const action = (room, kind, details) => nextRoom(room, {kind, revision:room.state.revision, ...details}, true, service);
  const shown = await action(original, 'set-object-visibility', {targets:[point.visibilityKey], visibility:'show'});
  const noteId = roomView(shown, false).pois[0].noteId;
  const opened = await action(shown, 'set-poi-fields', {noteId, fields:['name'], open:true});
  const proposed = await action(opened, 'propose-route', {route:[0,2]});
  const confirmed = await action(proposed, 'confirm', {});
  const started = [...guestTravelFrames(confirmed, String(proposed.state.revision))];
  assert.equal(roomView(started[0].room, false).pois[0].fields.name, 'Master name');

  const hidden = await action(confirmed, 'set-object-visibility', {targets:['hex:0,0'], visibility:'hide'});
  const closed = await action(hidden, 'set-poi-fields', {noteId, fields:['name'], open:false});
  const reloaded = restoreRoom(serialiseRoom(closed), new Set([icon]));
  assert.equal(roomView(reloaded, true).confirmedTravel.revision, confirmed.state.revision);
  const delayed = [...guestTravelFrames(reloaded, String(proposed.state.revision))];
  const project = frame => roomView(travelFrameView(frame.room, true, reloaded, reloaded.state.revision), false);
  for (const frames of [started, delayed]) {
    const views = frames.map(project);
    assert.deepEqual(views.map(view => key(view.position)), ['0,1', '1,1', '1,0']);
    assert.ok(views.every(view => !view.cells.some(cell => key(cell) === '0,0')));
    assert.ok(views.every(view => view.pois.some(item => item.noteId === noteId && !item.fields)));
  }
});

test('the guest stream reprojections use current permissions when a revision changes during preparation', async () => {
  const frames = [{room:'initial',step:0,final:true}].values();
  let current = {revision:2, visible:true};
  let calls = 0;
  const response = travelResponse(frames, async (_room, _final, snapshot) => {
    if (++calls === 1) current = {revision:3, visible:false};
    return {position:'0,1', ...snapshot};
  }, () => current);
  const output = JSON.parse(await response.text());
  assert.equal(calls, 2);
  assert.deepEqual(output, {step:0,final:true,view:{position:'0,1',revision:3,visible:false}});
});

test('the guest stream stops before sending the next frame when room access changes', async () => {
  const frames = [{room:'initial',step:0,final:false},{room:'future',step:1,final:true}].values();
  let active = true;
  const response = travelResponse(frames, async room => room, () => active ? {revision:2} : null);
  const reader = response.body.getReader();
  const first = await reader.read();
  assert.deepEqual(JSON.parse(new TextDecoder().decode(first.value)), {step:0,final:false,view:'initial'});
  active = false;
  assert.equal((await reader.read()).done, true);
});

test('Travel playback always uses the current compendium, including revocation', () => {
  const frame = {state:{position:{q:0,r:0}}, referenceLibrary:{cards:[{id:'old', readable:true}]}};
  const referenceLibrary = {cards:[{id:'new', readerIds:['a']}]};
  for (const current of [true,false]) {
    assert.equal(travelFrameView(frame,current,{},2).referenceLibrary,undefined);
    assert.deepEqual(travelFrameView(frame,current,{referenceLibrary},3).referenceLibrary,referenceLibrary);
  }
});
