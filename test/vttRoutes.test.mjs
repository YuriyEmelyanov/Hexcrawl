import assert from 'node:assert/strict';
import test from 'node:test';
import {routesAt} from '../scripts/vtt-preview/routes.mjs';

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
