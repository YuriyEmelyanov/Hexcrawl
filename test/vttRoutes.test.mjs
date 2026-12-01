import assert from 'node:assert/strict';
import test from 'node:test';
import {readRoutes, routesAt} from '../scripts/vtt-preview/routes.mjs';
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

test('a legacy room restores the entire ford and keeps unrelated strokes and game state', () => {
  const state = {position: {q: 0, r: 0}, proposal: 1, revision: 7, mapMode: 'classic', rotated: false};
  const history = ['0,0', '0,1'];
  const playerPath = '/play/' + 'p'.repeat(22);
  const cells = [{q: 0, r: 0}, {q: 0, r: 1}].map(cell => ({...cell, biome: null, height: 1, water: null}));
  const marks = [{kind: 'ford', x: 24, y: 0}];
  const adjacent = {kind: 'road', width: 3, points: [[0, 0], [12, 3]]};
  for (const kind of ['road', 'trail']) {
    const [near, far] = kind === 'road' ? [17, 31] : [22, 26];
    const width = kind === 'road' ? 3 : 2.25;
    const approach = (a, b) => ({kind, width, solid: kind === 'road', points: [[a, 0], [b, 0]]});
    const ford = (a, b) => ({...approach(a, b), solid: true, faded: true, crossing: [24, 0]});
    const canonical = readRoutes([approach(0, near), ford(near, far), approach(far, 48), adjacent]);
    for (const duplicatedCenter of [true, false]) {
      // Old editor captures have a shared ford direction for both road copies.
      // A room saved by the previous repair may already have lost the second center.
      const routes = [approach(0, far), ford(far, near), approach(near, 48), adjacent,
        approach(48, far), ...(duplicatedCenter ? [ford(far, near)] : []), approach(near, 0)];
      const room = restoreRoom({
        state, cells, history, playerPath, masterKey: 'm'.repeat(32), mapDigest: '0'.repeat(64),
        crossingArtworkVersion: 3, routes, marks, pois: []
      }, new Set());

      assert.deepEqual(confirmedMasterView(room).routes, canonical);
      const player = roomView(room, false);
      assert.deepEqual(player.routes, routesAt(canonical, state.position, marks));
      assert.equal(player.marks.length, 1);
      assert.deepEqual(room.state, state);
      assert.deepEqual(room.history, history);
      assert.equal(room.playerPath, playerPath);
    }
  }
});
