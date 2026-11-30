import assert from 'node:assert/strict';
import test from 'node:test';
import {routesAt} from '../scripts/vtt-preview/routes.mjs';
import {confirmedMasterView, restoreRoom, roomView} from '../scripts/vtt-preview/room-model.mjs';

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

test('a legacy room restores one ford stroke in the player view and master export', () => {
  const ford = {
    kind: 'road', width: 3, faded: true, solid: true, crossing: [24, 0], points: [[31, 0], [17, 0]]
  };
  const otherApproach = {...ford, points: [[31, 1], [17, 0]]};
  const road = {kind: 'road', width: 3, points: [[0, 0], [12, 0]]};
  const state = {position: {q: 0, r: 0}, proposal: 1, revision: 7, mapMode: 'classic', rotated: false};
  const history = ['0,0', '0,1'];
  const playerPath = '/play/' + 'p'.repeat(22);
  const cells = [{q: 0, r: 0}, {q: 0, r: 1}].map(cell => ({...cell, biome: null, height: 1, water: null}));
  const room = restoreRoom({
    state, cells, history, playerPath, masterKey: 'm'.repeat(32), mapDigest: '0'.repeat(64),
    crossingArtworkVersion: 3,
    routes: [ford, {...ford, points: [...ford.points].reverse()}, otherApproach, road],
    marks: [{kind: 'ford', x: 24, y: 0}], pois: []
  }, new Set());

  assert.deepEqual(confirmedMasterView(room).routes.slice(0, 2), [ford, otherApproach]);
  const player = roomView(room, false);
  assert.deepEqual(player.routes.filter(route => route.crossing), [ford, otherApproach]);
  assert.ok(player.routes.some(route => !route.crossing && route.kind === 'road'));
  assert.equal(player.marks.length, 1);
  assert.deepEqual(room.state, state);
  assert.deepEqual(room.history, history);
  assert.equal(room.playerPath, playerPath);
});
