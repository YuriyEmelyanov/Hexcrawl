import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {mapCells, visibleAt} from '../scripts/vtt-preview/room.mjs';
import {readRoutes, routesAt} from '../scripts/vtt-preview/routes.mjs';
import {candidateRoom, confirmedRoomSnapshot, confirmedMasterView, editedRoom, nextRoom, reopenedRoom, resolveRoomEdit, restoreRoom, roomMapVersion, roomView, serialiseRoom} from '../scripts/vtt-preview/room-model.mjs';

test('editing an active room updates its map without replacing the turn or invitation', async () => {
  const state = {position: {q: 0, r: 0}, proposal: 1, revision: 7, mapMode: 'classic', rotated: false};
  const cells = new Map(['0,0', '0,1'].map((key, r) =>
    [key, {q: 0, r, biome: null, height: 1, water: null}]));
  const room = {state, cells, history: ['0,0'], masterKey: 'm'.repeat(32),
    playerPath: '/play/' + 'p'.repeat(22), retiredPlayerKeys: [], mapDigest: '0'.repeat(64),
    routes: [], marks: [], pois: new Map(), crossingArtworkVersion: 4};
  const candidate = {...room, mapDigest: '1'.repeat(64), pois: new Map([
    ['0,0', [{q: 0, r: 0, discovery: 'passage', fill: '#111111', icon: null, label: 'New marker'}]],
    ['0,1', [{q: 0, r: 1, discovery: 'secret', fill: '#111111', icon: null, label: 'Secret'}]]
  ])};
  const id = '66e686f7-917b-4bb3-841c-5f5c22726724';
  const recovery = {id, revision:7};
  const next = editedRoom(room, candidate, 7, id);
  assert.deepEqual(next.state, {...state, revision: 8});
  assert.equal(next.playerPath, room.playerPath);
  assert.equal(next.mapDigest, candidate.mapDigest);
  assert.deepEqual(next.history, ['0,0', '0,1']);
  const restored = restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(next))), new Set());
  assert.deepEqual(restored.state, next.state);
  assert.equal(restored.lastEditId, id);
  assert.deepEqual(roomView(next, false).pois.map(point => point.label), ['New marker']);
  assert.equal(roomView(next, false).mapVersion, undefined);
  assert.equal(roomView(next, true).mapVersion, roomMapVersion(next));
  assert.equal(editedRoom(room, candidate, 6), null);
  assert.equal(editedRoom(room, {...candidate, cells: new Map([['0,1', cells.get('0,1')]])}, 7), null);

  const proposed = await nextRoom(restored, {kind:'propose', direction:2}, false, {});
  assert.equal(roomMapVersion(proposed), roomMapVersion(restored), 'guest proposals do not change the map version');
  assert.deepEqual(resolveRoomEdit(proposed, recovery), {room:proposed, applied:true});
  const superseded = editedRoom(next, candidate, 8, 'a909299e-1e7a-495e-b0e6-8479238946e4');
  assert.equal(resolveRoomEdit(superseded, recovery).applied, false);
  const rejected = resolveRoomEdit(room, recovery);
  assert.deepEqual(rejected, {room: {...room, state: {...state, revision: 8}}, applied: false});
  assert.equal(editedRoom(rejected.room, candidate, 7), null, 'a late edit cannot apply after rejection was confirmed');
  assert.deepEqual(resolveRoomEdit(rejected.room, recovery), rejected, 'repeated checks are read-only');
});

test('a stale editor can rotate the same map without restoring hidden artwork', async () => {
  const icon = '/poi/v2/land/village.svg';
  const icons = new Set([icon]);
  const room = restoreRoom({
    cells:[{q:0, r:0, biome:null, height:1, water:null}],
    state:{position:{q:0, r:0}, proposal:null, revision:0, mapMode:'classic', rotated:false},
    history:['0,0'], masterKey:'m'.repeat(32), playerPath:'/play/' + 'p'.repeat(22),
    mapDigest:'0'.repeat(64), crossingArtworkVersion:5, marks:[],
    pois:[{q:0, r:0, label:'Village', icon, fill:'#112233', visibilityKey:'poi:village'}],
    routes:[{kind:'river', width:4, points:[[-20, 0], [20, 0]], visibilityKey:'river:one'}]
  }, icons);
  const hidden = await nextRoom(room, {
    kind:'set-object-visibility', revision:0, visibility:'hide', targets:['poi:village', 'river:one']
  }, true, {});
  const stale = {...room, state:{...room.state, rotated:true}, crossingArtworkVersion:4,
    routes:[{kind:'river', width:4, points:[[-20, 0], [20, 0]]}], pois:new Map()};
  const id = '66e686f7-917b-4bb3-841c-5f5c22726724';
  const rotated = editedRoom(hidden, stale, 1, id);
  const restarted = restoreRoom(serialiseRoom(rotated), icons);
  assert.deepEqual(restarted.state, {...hidden.state, rotated:true, revision:2});
  assert.equal(restarted.lastEditId, id);
  assert.equal(restarted.playerPath, hidden.playerPath);
  assert.equal(restarted.crossingArtworkVersion, 5);
  assert.deepEqual(roomView(restarted, true).visibility, roomView(hidden, true).visibility);
  assert.deepEqual(roomView(restarted, false), {...roomView(hidden, false), rotated:true, revision:2,routeBasis:2});
  assert.equal(editedRoom(hidden, {...stale, mapDigest:'1'.repeat(64)}, 1, id), null);
});

test('a confirmed route observes every stop and rejects stale or invalid routes without moving', async () => {
  const cells = new Map([[0, 0], [1, 0], [2, 0], [3, 0], [1, 1]].map(([q, r]) =>
    [`${q},${r}`, {q, r, biome: null, height: 1, water: null}]));
  const room = {
    cells, state: {position: {q: 0, r: 0}, proposal: null, revision: 1, mapMode: 'classic', rotated: false},
    history: ['0,0'], masterKey: 'm'.repeat(32), playerPath: '/play/' + 'p'.repeat(22),
    mapDigest: '0'.repeat(64), routes: [], marks: [], pois: new Map()
  };
  const propose = await nextRoom(room, {kind: 'propose-route', revision: 1, route: [0, 0, 0]}, false, {});
  const reopened = restoreRoom(serialiseRoom(propose), new Set());
  assert.deepEqual(reopened.state.proposedRoute, [0, 0, 0]);
  assert.deepEqual(roomView(reopened, false).proposedRoute, [0, 0, 0]);
  assert.deepEqual(reopened.history, room.history);
  assert.equal(await nextRoom(reopened, {kind: 'confirm', revision: 2}, false, {}), null);
  assert.equal(await nextRoom(reopened, {kind: 'confirm', revision: 1}, true, {}), null);
  assert.equal(await nextRoom(reopened, {kind: 'propose-route', revision: 1, route: [0]}, false, {}), null);

  const confirmed = await nextRoom(reopened, {kind: 'confirm', revision: 2}, true, {});
  assert.deepEqual(confirmed.state.position, {q: 3, r: 0});
  assert.ok(confirmed.history.includes('1,1'), 'an intermediate-only observation is retained');
  assert.equal(confirmed.state.proposal, null);
  assert.equal(confirmed.state.proposedRoute, undefined);
  const {visibilityFrames, ...receipt} = roomView(confirmed, true).confirmedTravel;
  assert.deepEqual(receipt, {from:{q:0,r:0}, steps:[0,0,0], revision:3});
  assert.equal(visibilityFrames.length, 4);
  assert.equal(visibilityFrames[0]['hex:3,0'], 'unseen');
  assert.equal(visibilityFrames[0]['hex:0,0'], 'current');
  assert.equal(roomView(confirmed, false).confirmedTravel, undefined, 'no undisclosed playback receipt in guest projection');
  assert.equal(confirmedRoomSnapshot(confirmed).confirmedTravel, undefined, 'exports keep only the settled position');
  const relocated = await nextRoom(confirmed, {kind:'relocate-party', position:{q:0,r:0}, revision:3}, true, {});
  assert.equal(roomView(relocated, true).confirmedTravel, undefined, 'relocation does not animate a prior route');
  const changedMap = {...reopened, cells: new Map([...cells].filter(([key]) => key !== '2,0'))};
  assert.equal(await nextRoom(changedMap, {kind: 'confirm', revision: 2}, true, {}), null);
  assert.deepEqual(changedMap.state.position, room.state.position);
  assert.deepEqual(changedMap.history, room.history);
});

test('a clipped trail retains its visible dash pattern without exposing its hidden geometry', () => {
  const trail = {kind: 'trail', width: 2.25, solid: false, points: [[0, -40], [0, 0], [0, 40]]};
  const [visible] = routesAt([trail], {q: 0, r: 0}, []);
  assert.deepEqual(visible.points.map(point => point.map(Math.round)), [[0, -28], [0, 0], [0, 28]]);
  // The fragment starts 12 units into the editor stroke. Pass only the
  // remainder within one dash cycle, never the hidden distance or points.
  assert.ok(Math.abs(visible.dashOffset - 5.93783) < 1e-6);
  assert.equal(visible.distance, undefined);
  const [solid] = routesAt([{...trail, solid: true}], {q: 0, r: 0}, []);
  assert.equal(solid.dashOffset, undefined);
});

test('a legacy room restores the entire ford and keeps unrelated strokes and game state', () => {
  const state = {position: {q: 0, r: 0}, proposal: 1, revision: 7, mapMode: 'classic', rotated: false};
  const history = ['0,0', '0,1'];
  const playerPath = '/play/' + 'p'.repeat(22);
  const cells = [{q: 0, r: 0}, {q: 0, r: 1}].map(cell => ({...cell, biome: null, height: 1, water: null}));
  const marks = [{kind: 'ford', x: 24, y: 0}];
  const adjacent = {kind: 'road', width: 3, points: [[0, 0], [12, 3]]};
  const gap = kind => kind === 'road' ? [17, 31] : [22, 26];
  const approach = (kind, a, b) => ({kind, width: kind === 'road' ? 3 : 2.25,
    solid: kind === 'road', points: [[a, 0], [b, 0]]});
  const ford = (kind, a, b) => ({...approach(kind, a, b), solid: true, faded: true, crossing: [24, 0]});
  const restore = (routes, savedMarks = marks) => restoreRoom({
    state, cells, history, playerPath, masterKey: 'm'.repeat(32), mapDigest: '0'.repeat(64),
    crossingArtworkVersion: 3, routes, marks: savedMarks, pois: []
  }, new Set());
  for (const kind of ['road', 'trail']) {
    const [near, far] = gap(kind);
    const canonical = readRoutes([approach(kind, 0, near), ford(kind, near, far), approach(kind, far, 48), adjacent]);
    const other = kind === 'road' ? 'trail' : 'road';
    for (const [copyKind, duplicatedCenter] of [[kind, true], [kind, false], [other, true]]) {
      // Old editor captures have a shared ford direction for both road copies.
      // A room saved by the previous repair may already have lost the second center.
      const [copyNear, copyFar] = gap(copyKind);
      const routes = [approach(kind, 0, far), ford(kind, far, near), approach(kind, near, 48), adjacent,
        approach(copyKind, 48, copyFar), ...(duplicatedCenter ? [ford(copyKind, copyFar, copyNear)] : []),
        approach(copyKind, copyNear, 0)];
      const room = restore(routes);

      assert.deepEqual(confirmedMasterView(room).routes, canonical);
      const player = roomView(room, false);
      assert.deepEqual(player.routes, routesAt(canonical, state.position, marks));
      assert.equal(player.marks.length, 1);
      assert.deepEqual(room.state, state);
      assert.deepEqual(room.history, history);
      assert.equal(room.playerPath, playerPath);
      if (copyKind !== kind) {
        // Older artwork has no road IDs. Independent paths must keep their geometry.
        assert.deepEqual(confirmedMasterView(restore(routes, [...marks, ...marks])).routes, readRoutes(routes));
        const otherSpan = [...routes.slice(0, 4), approach(copyKind, 49, copyFar),
          ford(copyKind, copyFar, copyNear), approach(copyKind, copyNear, 0)];
        assert.deepEqual(confirmedMasterView(restore(otherSpan)).routes, readRoutes(otherSpan));

        // Three legacy groups for two roads: the reversed copy of the first
        // road inherits its ford direction, while the second road has its own.
        const separateRoad = [approach(kind, 0, near), ford(kind, near, far), approach(kind, far, 48)];
        const coincidentMarks = [...marks, ...marks];
        const overlapping = [...routes, ...separateRoad];
        const expected = [...canonical, ...readRoutes(separateRoad)];
        const restored = restore(overlapping, coincidentMarks);
        assert.deepEqual(confirmedMasterView(restored).routes, expected);
        assert.deepEqual(roomView(restored, false).routes, routesAt(expected, state.position, coincidentMarks));
        assert.deepEqual(confirmedMasterView(restore(expected, coincidentMarks)).routes, expected);

        const reverse = [approach(kind, 48, far), ford(kind, far, near), approach(kind, near, 0)];
        const independent = [...separateRoad, ...reverse];
        assert.deepEqual(confirmedMasterView(restore(independent, coincidentMarks)).routes, readRoutes(independent));
      }
    }
  }
});

test('a mixed visibility update applies atomically and only exposes selected artwork', async () => {
  const state = {position: {q: 0, r: 0}, proposal: null, revision: 0, rotated: false, mapMode: 'classic'};
  const cells = new Map([0, 3, 4].map(q => [
    `${q},0`, {q, r: 0, biome: 'plains', height: 1, water: null}
  ]));
  const icon = '/poi/v2/land/village.svg';
  const point = (q, visibilityKey) => ({q, r: 0, icon, fill: '#112233', label: 'Point ' + q, visibilityKey});
  const stroke = (kind, visibilityKey, x) => ({kind, width: 2, points: [[x, 0], [x + 10, 0]], visibilityKey});
  const room = {state, cells, history: ['0,0'], masterKey: 'm'.repeat(32), playerPath: '/play/' + 'p'.repeat(22),
    mapDigest: '0'.repeat(64), pois: new Map([['3,0', [point(3, 'poi:3')]], ['4,0', [point(4, 'poi:4')]]]),
    routes: [stroke('road', 'road:1', 145), stroke('river', 'river:2', 175), stroke('road', 'road:3', 200)],
    marks: [], crossingArtworkVersion: 5};
  const targets = ['hex:3,0', 'poi:3', 'road:1', 'river:2'];
  const action = {kind: 'set-object-visibility', revision: 0, visibility: 'show', targets};
  assert.equal(await nextRoom(room, action, false, {}), null);
  assert.equal(await nextRoom(room, {...action, targets: [...targets, 'road:9']}, true, {}), null);
  assert.equal(roomView(room, false).cells.length, 1);
  const opened = await nextRoom(room, action, true, {});
  const reopened = restoreRoom(serialiseRoom(opened), new Set([icon]));
  const view = roomView(reopened, false);
  assert.equal(view.revision, 1);
  assert.deepEqual(view.cells.map(cell => cell.q), [0, 3]);
  assert.deepEqual(view.pois.map(point => point.label), ['Point 3']);
  assert.deepEqual(view.routes.map(route => route.kind), ['road', 'river']);
  assert.equal(view.visibility, undefined);
  const status = roomView(reopened, true).visibility;
  assert.equal(status['road:1'], 'current');
  assert.equal(status['river:2'], 'current');
  assert.equal(status['poi:4'], 'unseen');
  assert.ok(!JSON.stringify(view).includes('visibilityKey'));
  const hidden = await nextRoom(reopened, {...action, revision: 1, visibility: 'hide', targets: [...targets, 'hex:0,0']}, true, {});
  assert.equal(roomView(hidden, false).cells.length, 0);
  assert.equal(roomView(hidden, false).pois.length, 0);
  assert.equal(roomView(hidden, false).routes.length, 0);
  assert.deepEqual(roomView(hidden, false).position, state.position);
  assert.equal(roomView(hidden, true).visibility['hex:0,0'], 'hidden');
  assert.equal(roomView(hidden, true).visibility['poi:3'], 'hidden');
});

test('the room remembers only disclosed artwork through a route, map edits, and restart', async () => {
  const icon = '/poi/v2/land/village.svg';
  const makePoint = (label, id) => ({q: 1, r: 0, icon, fill: '#112233', label,
    visibilityKey: 'poi:' + id, discovery: 'passage'});
  const trail = {kind: 'trail', width: 2, points: [[25, 6], [70, 6], [150, 6]], visibilityKey: 'road:trail'};
  const legacy = restoreRoom({
    cells: [0, 1, 2, 3, 4, 8].map(q => ({q, r: 0, biome: 'forest', height: 1, water: null})),
    state: {position: {q: 0, r: 0}, proposal:null, revision:0, mapMode:'classic', rotated:false},
    history: ['0,0', '8,0'], masterKey: 'm'.repeat(32), playerPath: '/play/' + 'p'.repeat(22),
    mapDigest: '0'.repeat(64), crossingArtworkVersion: 5,
    routes: [trail], marks: [], pois: [makePoint('Old village', 'old')]
  }, new Set([icon]));
  const step = (room, kind, options = {}, master = true) =>
    nextRoom(room, {kind, revision: room.state.revision, ...options}, master, {});
  const move = async (room, route) => step(await step(room, 'propose-route', {route}), 'confirm');
  assert.equal(await step(legacy, 'set-visibility-mode', {mode:'remembered'}, false), null);
  assert.equal(roomView(legacy, false).visibilityMode, 'current');
  const travelled = await move(legacy, [0, 0, 0, 0]);
  assert.equal(roomView(travelled, false).pois.length, 0);
  const opened = await step(travelled, 'set-visibility-mode', {mode:'remembered'});
  const olderView = roomView(opened, false);
  assert.deepEqual(olderView.pois.map(point => point.label), ['Old village']);
  const status = roomView(opened, true).visibility;
  assert.equal(status['poi:old'], 'earlier');
  assert.equal(status['hex:4,0'], 'current');
  assert.equal(status['hex:8,0'], 'earlier', 'the master retains sighting history without a guest snapshot');
  assert.ok(olderView.rememberedKeys.includes('1,0'));
  assert.ok(!olderView.cells.some(cell => cell.q === 8), 'historical coordinates alone disclose nothing');
  assert.ok(!JSON.stringify(olderView).includes('visibilityKey'));
  const changed = editedRoom(opened, {...opened, pois: new Map([['1,0', [makePoint('New ruins', 'new')]]]),
    routes: [], mapDigest: '1'.repeat(64)}, opened.state.revision, '3526d771-4654-4c12-ae0c-806fd84218eb');
  assert.deepEqual(roomView(changed, false).pois, olderView.pois);
  assert.deepEqual(roomView(changed, false).routes, olderView.routes);
  const restored = restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(changed))), new Set([icon]));
  assert.equal(restored.playerPath, legacy.playerPath);
  assert.deepEqual(roomView(restored, false), roomView(changed, false));
  const hidden = await step(opened, 'set-object-visibility', {visibility:'hide', targets:['poi:old']});
  const hiddenEdit = editedRoom(hidden, {...hidden, pois: changed.pois, mapDigest:changed.mapDigest},
    hidden.state.revision, '4adf4b9d-a2fa-4a18-9f73-f3c3139db756');
  const reloadedHide = restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(hiddenEdit))), new Set([icon]));
  assert.deepEqual(roomView(reloadedHide, false).pois, [], 'an out-of-view removal cannot reveal the hidden old point or its replacement');
  const returned = await move(restored, [3, 3, 3]);
  assert.deepEqual(roomView(returned, false).pois.map(point => point.label), ['New ruins']);
  const nowOnly = await step(returned, 'set-visibility-mode', {mode:'current'});
  assert.equal(roomView(nowOnly, false).routes.length, 0, 'the revisited hex no longer shows the removed route');
});

test('reobserving a river edge removes the old shared stroke and preserves the off-view continuation', async () => {
  const edgeX = 14 * Math.sqrt(3);
  const edge = [[edgeX, -12], [edgeX, 12]];
  const oldApproach = [-8, -12];
  const room = restoreRoom({
    cells: [0, 1, 2, 3, 4].map(q => ({q, r:0, biome:null, height:1, water:null})),
    state: {position:{q:0, r:0}, proposal:null, revision:0, mapMode:'classic', rotated:false},
    history: ['0,0'], masterKey: 'm'.repeat(32), playerPath: '/play/' + 'p'.repeat(22),
    mapDigest: '0'.repeat(64), crossingArtworkVersion:5,
    routes: [{kind:'river', width:4, points:[oldApproach, ...edge], visibilityKey:'river:shared'}], marks:[], pois:[]
  }, new Set());
  const step = (room, kind, options = {}) =>
    nextRoom(room, {kind, revision:room.state.revision, ...options}, true, {});
  const move = async (room, route) => step(await step(room, 'propose-route', {route}), 'confirm');
  const travelled = await move(room, [0, 0, 0, 0]);
  const opened = await step(travelled, 'set-visibility-mode', {mode:'remembered'});
  const edited = editedRoom(opened, {...opened, routes:[], mapDigest:'1'.repeat(64)}, opened.state.revision,
    '145a7708-52d6-4e30-abed-9d66e014aa6e');
  const remembered = roomView(edited, false).routes;
  assert.ok(remembered.some(route => route.points.some(point => point[1] === 12)), 'the unobserved edit keeps the known edge');
  const revisited = await move(edited, [3, 3, 3]);
  assert.deepEqual(revisited.state.position, {q:1, r:0});
  const [remaining, ...duplicates] = roomView(revisited, false).routes;
  assert.deepEqual(remaining.points, [oldApproach, edge[0]]);
  assert.deepEqual(duplicates, []);
});

test('importing a legacy room binds only the artwork players previously observed to visibility controls', async () => {
  const village = '/poi/v2/land/village.svg';
  const shelter = '/poi/v2/land/shelter.svg';
  const icons = new Set([village, shelter]);
  const point = {q:0, r:0, icon:village, fill:'#112233', label:'Old village', discovery:'passage'};
  const other = {...point, icon:shelter, label:'Shelter'};
  const river = {kind:'river', width:4, points:[[-40, 0], [0, 0], [40, 0]]};
  const mark = {kind:'waterfall', x:0, y:0};
  const road = {kind:'road', width:4, points:[[-10, 8], [10, 8]]};
  const legacy = restoreRoom({
    cells:[0, 1, 2, 3, 4, 8].map(q => ({q, r:0, biome:null, height:1, water:null})),
    state:{position:{q:0, r:0}, proposal:null, revision:0, mapMode:'classic', rotated:false},
    history:['0,0', '8,0'], masterKey:'m'.repeat(32), playerPath:'/play/' + 'p'.repeat(22),
    mapDigest:'0'.repeat(64), crossingArtworkVersion:4,
    routes:[river, road], marks:[mark], pois:[point, other]
  }, icons);
  const step = (room, kind, options = {}) =>
    nextRoom(room, {kind, revision:room.state.revision, ...options}, true, {});
  const restart = room => restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(room))), icons);
  let travelled = legacy;
  for (let i = 0; i < 4; i++) travelled = await step(await step(travelled, 'propose', {direction:0}), 'confirm');
  travelled = await step(restart(travelled), 'set-visibility-mode', {mode:'remembered'});
  const oldView = roomView(travelled, false);
  const latest = {
    ...travelled, crossingArtworkVersion:5,
    pois:new Map([
      ['0,0', [{...point, visibilityKey:'poi:village', label:'New label'}, {...other, visibilityKey:'poi:shelter'}]],
      ['8,0', [{...point, q:8, visibilityKey:'poi:unseen', label:'Unseen village'}]]
    ]),
    routes:[{...travelled.routes[0], visibilityKey:'river:one'}, {...travelled.routes[1], visibilityKey:'road:one'}],
    marks:[{...mark, visibilityKey:'river:one'}]
  };
  const upgraded = reopenedRoom(travelled, latest, false);
  assert.equal(roomView(upgraded, true).visibility['poi:village'], 'earlier');
  assert.equal(roomView(upgraded, true).visibility['river:one'], 'earlier');
  const {pois, routes, marks} = roomView(upgraded, false);
  assert.deepEqual({pois, routes, marks}, {pois:oldView.pois, routes:oldView.routes, marks:oldView.marks});
  assert.equal(upgraded.playerPath, legacy.playerPath);
  assert.deepEqual(upgraded.state.position, travelled.state.position);

  const hidden = restart(await step(upgraded, 'set-object-visibility',
    {visibility:'hide', targets:['poi:village', 'river:one']}));
  const remembered = roomView(hidden, false);
  assert.deepEqual(remembered.pois.map(poi => poi.label), ['Shelter']);
  assert.deepEqual(remembered.routes.map(route => route.kind), ['road']);
  assert.deepEqual(remembered.marks, []);
  const current = roomView(await step(hidden, 'set-visibility-mode', {mode:'current'}), false);
  assert.deepEqual([current.pois, current.routes, current.marks], [[], [], []]);
});

test('hiding one remembered trail at a shared ford preserves only the other trail', async () => {
  const center = 14 * Math.sqrt(3);
  const crossing = [center, 0];
  const edge = [[0, 0], [center - 7, 0], [center + 7, 0], [2 * center, 0]];
  const road = ([start, near, far, end], visibilityKey) => [
    {points:[start, near]}, {points:[near, far], solid:true, faded:true, crossing}, {points:[far, end]}
  ].map(row => ({kind:'trail', width:2.25, visibilityKey, ...row}));
  const routes = [...road(edge, 'road:1'), ...road([...edge].reverse(), 'road:2')];
  const marks = ['road:1', 'road:2'].map(visibilityKey => ({kind:'ford', x:center, y:0, visibilityKey}));
  const stripKey = ({visibilityKey, ...row}) => row;
  const snapshot = {
    cells:[0, 1, 2, 3, 4].map(q => ({q, r:0, biome:null, height:1, water:null})),
    state:{position:{q:0, r:0}, proposal:null, revision:0, mapMode:'classic', rotated:false},
    history:['0,0'], masterKey:'m'.repeat(32), playerPath:'/play/' + 'p'.repeat(22),
    mapDigest:'0'.repeat(64), crossingArtworkVersion:5, routes, marks, pois:[]
  };
  const icons = new Set();
  const step = (room, kind, options = {}) =>
    nextRoom(room, {kind, revision:room.state.revision, ...options}, true, {});
  const walk = async source => {
    let room = restoreRoom(source, icons);
    for (let i = 0; i < 4; i++) room = await step(await step(room, 'propose', {direction:0}), 'confirm');
    return step(restoreRoom(serialiseRoom(room), icons), 'set-visibility-mode', {mode:'remembered'});
  };
  const legacy = await walk({...snapshot, crossingArtworkVersion:4, routes:routes.map(stripKey), marks:marks.map(stripKey)});
  const upgraded = reopenedRoom(legacy, {...legacy, crossingArtworkVersion:5, routes:readRoutes(routes), marks}, false);
  const fresh = await walk(snapshot);
  const guestAfterHide = async room => roomView(restoreRoom(serialiseRoom(await step(room, 'set-object-visibility',
    {visibility:'hide', targets:['road:1']})), icons), false);
  const actual = await guestAfterHide(upgraded);
  const expected = await guestAfterHide(fresh);
  assert.ok(expected.routes.length > 0, 'the other approach remains visible');
  assert.deepEqual(actual.routes, expected.routes);
  assert.deepEqual(actual.marks, expected.marks);
});

test('hiding a resized legacy river removes its remembered stroke and arrow only', async () => {
  const river = (x, width) => ({kind:'river', width, points:[[x, -14], [x, 14]]});
  const arrow = (x, length, arrowSize) => ({kind:'river-arrow', width:1.2, arrowSize,
    points:[[x, -length], [x, length]]});
  const oldRoutes = [river(14, 4), arrow(14, 5, 3), river(-14, 6), arrow(-14, 5, 3)];
  const resizedRoutes = [river(14, 5), arrow(14, 7, 5), ...oldRoutes.slice(2)];
  const icons = new Set();
  const legacy = restoreRoom({
    cells:[0, 1, 2, 3, 4].map(q => ({q, r:0, biome:null, height:1, water:null})),
    state:{position:{q:0, r:0}, proposal:null, revision:0, mapMode:'classic', rotated:false},
    history:['0,0'], masterKey:'m'.repeat(32), playerPath:'/play/' + 'p'.repeat(22),
    mapDigest:'0'.repeat(64), crossingArtworkVersion:4, routes:oldRoutes, marks:[], pois:[]
  }, icons);
  const action = (room, kind, extra = {}) =>
    nextRoom(room, {kind, revision:room.state.revision, ...extra}, true, {});
  const observed = await action(await action(legacy, 'propose-route', {route:[0, 0, 0, 0]}), 'confirm');
  const changed = editedRoom(observed, {...observed, mapDigest:'1'.repeat(64), routes:readRoutes(resizedRoutes)},
    observed.state.revision);
  const upgrade = reopenedRoom(changed, {...changed, crossingArtworkVersion:5,
    routes:readRoutes(resizedRoutes.map((route, i) => ({...route, visibilityKey:i < 2 ? 'river:1' : 'river:2'})))
  }, false);
  const remembered = await action(upgrade, 'set-visibility-mode', {mode:'remembered'});
  const before = roomView(remembered, false).routes;
  assert.equal(before.find(route => route.kind === 'river' && route.points[0][0] === 14).width, 4);
  assert.equal(before.find(route => route.kind === 'river-arrow' && route.points[0][0] === 14).arrowSize, 3);
  const hidden = await action(remembered, 'set-object-visibility', {visibility:'hide', targets:['river:1']});
  const reopened = restoreRoom(serialiseRoom(hidden), icons);
  assert.equal(roomView(reopened, true).visibility['river:1'], 'hidden');
  assert.deepEqual(roomView(reopened, false).routes, before.filter(route => route.points[0][0] === -14));
  assert.equal(roomView(reopened, false).routes.length, 2);
});

test('legacy route overrides survive section upgrade and adjacent sections can change independently', async () => {
  const snapshot = {
    cells: [0, 1, 2, 3].map(q => ({q, r: 0, biome: 'forest', height: 1, water: null})),
    state: {position: {q: 0, r: 0}, proposal: null, revision: 0, mapMode: 'classic', rotated: false},
    masterKey: 'm'.repeat(32), playerPath: '/play/' + 'p'.repeat(22), history: ['0,0'],
    mapDigest: 'a'.repeat(64), crossingArtworkVersion: 5, marks: [], pois: [],
    routes: [
      {kind:'river', width:2, points:[[-20, 0], [26, 0]], visibilityKey:'river:1'},
      {kind:'river', width:2, points:[[26, 0], [85, 0]], visibilityKey:'river:1'},
      {kind:'road', width:2, points:[[-20, 9], [26, 9]], visibilityKey:'road:1'},
      {kind:'road', width:2, points:[[26, 9], [85, 9]], visibilityKey:'road:1'}
    ]
  };
  const icons = new Set();
  const restart = room => restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(room))), icons);
  const old = restoreRoom(snapshot, icons);
  const step = (room, kind, options = {}) =>
    nextRoom(room, {kind, revision: room.state.revision, ...options}, true, {});
  const visibility = (room, mode, targets) =>
    step(room, 'set-object-visibility', {visibility: mode, targets});
  const hidden = await visibility(old, 'hide', ['river:1', 'road:1']);
  const candidate = {...hidden, crossingArtworkVersion: 6,
    routes: readRoutes(snapshot.routes.map((route, index) => ({
      ...route, visibilityKey: route.visibilityKey + (index % 2 ? ':far' : ':near')
    })))};
  const upgraded = restart(reopenedRoom(hidden, candidate, false));
  assert.equal(upgraded.playerPath, snapshot.playerPath);
  assert.deepEqual(roomView(upgraded, false).routes, []);
  assert.equal(roomView(upgraded, true).visibility['river:1:far'], 'hidden');
  assert.equal(roomView(upgraded, true).visibility['road:1:far'], 'hidden');

  const showNear = restart(await visibility(upgraded, 'show', ['river:1:near', 'road:1:near']));
  assert.deepEqual(roomView(showNear, false).routes.map(route => route.points), [
    snapshot.routes[0].points, snapshot.routes[2].points
  ]);
  const showFar = await visibility(showNear, 'show', ['river:1:far', 'road:1:far']);
  const hideNear = restart(await visibility(showFar, 'hide', ['river:1:near', 'road:1:near']));
  assert.deepEqual(roomView(hideNear, false).routes.map(route => route.points), [
    snapshot.routes[1].points, snapshot.routes[3].points
  ]);
  assert.equal(roomView(hideNear, true).visibility['river:1:near'], 'hidden');

  const base = {...old, ...candidate, visibilityOverrides: {}, mapMemory: undefined};
  const auto = restart(reopenedRoom(old, base, false));
  assert.equal(roomView(auto, true).visibility['river:1:near'], 'current');
  assert.equal(roomView(auto, true).visibility['road:1:near'], 'current');
  assert.equal(roomView(auto, true).visibility['river:1:far'], 'unseen');
  assert.equal(roomView(auto, true).visibility['road:1:far'], 'unseen');

  const travelled = await step(await step(old, 'propose-route', {route:[0, 0, 0]}), 'confirm');
  const remembered = await step(travelled, 'set-visibility-mode', {mode:'remembered'});
  const migratedMemory = restart(reopenedRoom(remembered, base, false));
  assert.equal(roomView(migratedMemory, true).visibility['river:1:near'], 'earlier');
  assert.equal(roomView(migratedMemory, true).visibility['river:1:far'], 'earlier');
  assert.equal(roomView(migratedMemory, true).visibility['road:1:far'], 'earlier');
  const hideRemembered = await visibility(migratedMemory, 'hide', ['river:1:near']);
  const rememberedView = roomView(hideRemembered, false);
  assert.ok(rememberedView.routes.some(route => route.kind === 'river' && route.points.flat().includes(85)),
    'the far part remains visible in map memory');
  assert.ok(rememberedView.routes.filter(route => route.kind === 'river').every(route =>
    route.points.every(([x]) => x >= 26)), 'no remembered near stroke leaks after hiding');
  assert.equal(await visibility(auto, 'hide', ['river:1']), null, 'the obsolete whole-route key is no longer a target');
  assert.ok(!JSON.stringify(roomView(auto, false)).includes('visibilityKey'));
});

test('point fields stay private independently of visibility and do not carry over to a replacement', async () => {
  const icon = '/poi/v2/land/village.svg';
  const target = 'poi:village';
  const point = {q:0, r:0, icon, fill:'#112233', visibilityKey:target, discovery:'passage',
    authorFields:{name:'First village', description:'Private landmark '.repeat(300)}};
  const fixture = {state:{position:{q:0,r:0}, proposal:null, revision:0, mapMode:'classic', rotated:false},
    cells:[{q:0,r:0,biome:null,height:1,water:null}], history:['0,0'], masterKey:'m'.repeat(32),
    playerPath:'/play/' + 'p'.repeat(22), mapDigest:'0'.repeat(64), crossingArtworkVersion:6, routes:[], marks:[], pois:[point]};
  const original = restoreRoom(fixture, new Set([icon]));
  const guestPoint = room => roomView(room, false).pois[0];
  const step = (room, kind, rest, master = true) => nextRoom(room, {kind, revision:room.state.revision, ...rest}, master, {});
  const noteId = guestPoint(original).noteId;
  assert.equal(guestPoint(original).fields, undefined);
  const fields = {noteId, fields:['name'], open:true};
  assert.equal(await step(original, 'set-poi-fields', fields, false), null);
  const opened = await step(original, 'set-poi-fields', fields);
  assert.deepEqual(guestPoint(opened).fields, {name:'First village'});
  const expanded = await step(opened, 'set-poi-fields', {...fields, fields:['description']});
  assert.equal(guestPoint(expanded).fields.description, point.authorFields.description);
  const hidden = await step(opened, 'set-object-visibility', {targets:[target], visibility:'hide'});
  const remembered = await step(hidden, 'set-visibility-mode', {mode:'remembered'});
  assert.equal(guestPoint(remembered), undefined);
  const restored = restoreRoom(serialiseRoom(remembered), new Set([icon]));
  const shown = await step(restored, 'set-object-visibility', {targets:[target], visibility:'show'});
  assert.equal(guestPoint(shown).noteId, noteId);
  assert.deepEqual(guestPoint(shown).fields, {name:'First village'});
  const deleted = editedRoom(shown, {...shown, pois:new Map()}, shown.state.revision);
  const recreated = editedRoom(deleted, {...deleted, pois:new Map([['0,0',[point]]])}, deleted.state.revision);
  assert.notEqual(guestPoint(recreated).noteId, noteId);
  assert.equal(guestPoint(recreated).fields, undefined);

  const sameSlot = {...point, sourceId:'80a10b2c-73bd-48ff-9c6a-7cc75058c2cb'};
  const replacedInOneEdit = editedRoom(shown, {...shown, pois:new Map([['0,0',[sameSlot]]])}, shown.state.revision);
  assert.notEqual(guestPoint(replacedInOneEdit).noteId, noteId);
  assert.equal(guestPoint(replacedInOneEdit).fields, undefined);
  assert.equal(replacedInOneEdit.visibilityOverrides[target], undefined, 'new object does not inherit force-show');
  const storedReplacement = restoreRoom(serialiseRoom(replacedInOneEdit), new Set([icon]));
  const replacementId = guestPoint(storedReplacement).noteId;
  assert.equal(guestPoint(storedReplacement).sourceId, undefined, 'the editor placement ID remains private');
  const renamed = {...sameSlot, authorFields:{name:'Renamed village'}};
  const renamedRoom = editedRoom(storedReplacement, {...storedReplacement, pois:new Map([['0,0',[renamed]]])}, storedReplacement.state.revision);
  assert.equal(guestPoint(renamedRoom).noteId, replacementId, 'editing an existing object preserves its identity');
});


const terrainFixture = name => JSON.parse(readFileSync(new URL('./fixtures/' + name, import.meta.url), 'utf8'));
const seed42 = () => terrainFixture('classic-six-regions-seed42.json');

test('terrain blocks both sides of a sight line only within the target height range', () => {
  const classic = mapCells(seed42());
  const mountains = mapCells(terrainFixture('suppressed-road-endpoint.json'));
  const seen = (cells, [q, r], target) => visibleAt(cells, {q, r}).includes(cells.get(target));
  assert.equal(seen(classic, [0, -1], '0,-3'), true, 'a lower hill approach is clear');
  assert.equal(seen(classic, [0, -2], '0,-4'), false, 'an equal-height center blocks');
  assert.equal(seen(classic, [0, -2], '1,-4'), true, 'one boundary side is clear');
  assert.equal(seen(classic, [1, -3], '2,-5'), false, 'both boundary sides are blocked');
  assert.equal(seen(mountains, [-3, 12], '-3,10'), false, 'a higher center blocks');
  assert.equal(seen(mountains, [0, 8], '-3,11'), true, 'a mountain is visible from three hexes');
  assert.equal(seen(mountains, [1, 7], '-3,11'), false, 'a mountain is out of reach from four hexes');
  assert.equal(seen(classic, [1, -3], '2,-4'), true, 'an adjacent target remains visible');
  const sparse = new Map(mountains);
  sparse.delete('-3,11');
  assert.equal(seen(sparse, [-3, 12], '-3,10'), true, 'empty space cannot block terrain');
  const reflected = new Map([...classic.values()].map(({q, r, ...cell}) =>
    [`${r},${q}`, {q:r, r:q, ...cell}]));
  assert.equal(seen(reflected, [-2, 0], '-4,1'), true, 'either boundary side can be the clear one');
  assert.equal(seen(reflected, [-3, 1], '-5,2'), false, 'reflection preserves the closed case');
});

test('terrain sight updates on confirmed steps and keeps hidden terrain snapshots', async () => {
  const position = {q:1, r:-3}, target = '2,-5';
  const initial = {...candidateRoom({save:seed42(), position, routes:[], marks:[], pois:[]}, new Set()),
    masterKey:'m'.repeat(32), playerPath:'/play/' + 'p'.repeat(22), mapDigest:'0'.repeat(64)};
  const act = (room, kind, extra = {}, master = true) =>
    nextRoom(room, {kind, revision:room.state.revision, ...extra}, master, {});
  const guest = room => roomView(room, false);
  const seen = room => guest(room).cells.some(({q, r}) => `${q},${r}` === target);

  assert.equal(seen(initial), false);
  assert.equal(roomView(initial, true).visibility['hex:' + target], 'unseen');
  const proposed = await act(initial, 'propose-route', {route:[1, 4]}, false);
  assert.equal(seen(proposed), false);
  assert.equal(proposed.mapMemory.cells[target], undefined);
  const confirmed = await act(proposed, 'confirm');
  assert.deepEqual(confirmed.state.position, position);
  assert.equal(seen(confirmed), false);
  assert.ok(confirmed.history.includes(target), 'the intermediate stop observed the target');
  const remember = await act(confirmed, 'set-visibility-mode', {mode:'remembered'});
  assert.ok(guest(remember).rememberedKeys.includes(target));
  const restored = restoreRoom(serialiseRoom(remember), new Set());
  assert.deepEqual(guest(restored), guest(remember));

  const changedCells = new Map(restored.cells);
  changedCells.delete(target);
  const edited = editedRoom(restored, {...restored, cells:changedCells, mapDigest:'1'.repeat(64)}, restored.state.revision);
  assert.ok(guest(edited).rememberedKeys.includes(target), 'deletion behind the ridge is unobserved');
  const moved = await act(await act(edited, 'propose-route', {route:[1]}, false), 'confirm');
  assert.equal(seen(moved), false, 'a clear view of the empty site forgets the absent target');

  const fresh = await act(initial, 'set-object-visibility', {targets:['hex:' + target], visibility:'show'});
  assert.equal(seen(fresh), true, 'manual reveal bypasses automatic terrain');
  const hidden = await act(fresh, 'set-object-visibility', {targets:['hex:' + target], visibility:'hide'});
  assert.equal(seen(await act(hidden, 'set-visibility-mode', {mode:'remembered'})), false);
  const auto = await act(hidden, 'set-object-visibility', {targets:['hex:' + target], visibility:'auto'});
  assert.equal(seen(auto), false, 'auto restores terrain concealment');

  const clearCells = new Map(initial.cells);
  const side = '2,-4';
  clearCells.set(side, {...clearCells.get(side), height:1});
  const clear = editedRoom(initial, {...initial, cells:clearCells, mapDigest:'2'.repeat(64)}, initial.state.revision);
  assert.equal(seen(clear), true, 'an accepted edit clearing either side recalculates the current view');
  assert.ok(clear.mapMemory.cells[target], 'the recalculated view is observed without a move');
});

test('GM can read and change the three authored discovery modes, without revealing the rule to guests', async () => {
  const icon='/poi/v2/land/cave.svg', target='poi:poi:1:0,0:cave';
  const point={q:0,r:0,icon,fill:'#112233',visibilityKey:target,discovery:'exploration'};
  const fixture={state:{position:{q:0,r:0},proposal:null,revision:0,mapMode:'classic',rotated:false},
    cells:[{q:0,r:0,biome:'open_plains',height:1,water:null}],history:['0,0'],masterKey:'m'.repeat(32),
    playerPath:'/play/'+'p'.repeat(22),mapDigest:'0'.repeat(64),crossingArtworkVersion:7,routes:[],marks:[],pois:[point]};
  const paths=new Set([icon]), original=restoreRoom(fixture,paths), noteId=roomView(original,true).pois[0].noteId;
  assert.equal(roomView(original,true).pois[0].discovery,'exploration');
  assert.equal(roomView(original,false).pois.length,0);
  const action=(room,discovery,master=true,revision=room.state.revision)=>nextRoom(room,{kind:'set-poi-discovery',noteId,discovery,revision},master,{});
  assert.equal(await action(original,'passage',false),null);
  assert.equal(await action(original,'invalid'),null);
  const secret=await action(original,'interaction');
  assert.equal(roomView(secret,true).pois[0].discovery,'interaction');
  assert.equal(roomView(secret,false).pois.length,0);
  assert.equal(await action(secret,'passage',true,0),null);
  const passage=await action(secret,'passage');
  assert.equal(roomView(passage,true).pois[0].discovery,'passage');
  const publicPoint=roomView(passage,false).pois[0];
  assert.ok(publicPoint);
  assert.equal(Object.hasOwn(publicPoint,'discovery'),false);
  assert.equal(Object.hasOwn(publicPoint,'discoveryEdited'),false);
  const reloaded=restoreRoom(serialiseRoom(passage),paths);
  assert.equal(roomView(reloaded,true).pois[0].discovery,'passage');
  const edited=editedRoom(reloaded,{...original,pois:original.pois},reloaded.state.revision);
  assert.equal(roomView(edited,true).pois[0].discovery,'passage','unrelated map edits preserve GM change');
  const changed=editedRoom(edited,{...original,pois:new Map([['0,0',[{...point,discovery:'landmark'}]]])},edited.state.revision);
  assert.equal(roomView(changed,true).pois[0].discovery,'landmark','explicit map editor change supersedes live override');
});
