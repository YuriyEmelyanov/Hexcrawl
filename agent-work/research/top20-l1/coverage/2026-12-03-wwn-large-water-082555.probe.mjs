import assert from 'node:assert/strict';
import { minimumLakeHexes, validateRiverNetwork } from '../src/riverModel/core.ts';

const inputs = [
  { id: 'two-in-zero-out', inflow: [1, 1], outflow: [], area: 2, expectedRiv: true, expectedWwn: 'pass' },
  { id: 'one-in-one-out', inflow: [1], outflow: [1], area: 1, expectedRiv: true, expectedWwn: 'pass' },
  { id: 'zero-in-one-out', inflow: [], outflow: [1], area: 1, expectedRiv: true, expectedWwn: 'missing_inflow' },
  { id: 'two-in-two-out', inflow: [4, 3], outflow: [3, 2], area: 2, expectedRiv: true, expectedWwn: 'too_many_outflows' },
  { id: 'two-in-two-out-small-area', inflow: [4, 3], outflow: [3, 2], area: 1, expectedRiv: false, expectedWwn: 'too_many_outflows' },
];
function result(row) {
  const lake = { id: 'L', kind: 'lake', lakeHexCount: row.area };
  const entries = row.inflow.map((fullness, index) => ({ id: `in${index}`, from: `I${index}`, to: lake.id, regionId: 1, height: 1, fullness }));
  const exits = row.outflow.map((fullness, index) => ({ id: `out${index}`, from: lake.id, to: `S${index}`, regionId: 1, height: 1, fullness }));
  const graph = { nodes: [lake, ...entries.map(({ from }) => ({ id: from, kind: 'open' })), ...exits.map(({ to }) => ({ id: to, kind: 'sea' }))], edges: [...entries, ...exits] };
  const snapshot = JSON.stringify(graph);
  const actual = validateRiverNetwork(graph);
  assert.equal(actual.valid, row.expectedRiv, row.id);
  assert.equal(JSON.stringify(graph), snapshot);
  return { id: row.id, incoming: entries.map(({ id }) => id), outgoing: exits.map(({ id }) => id), actualArea: row.area, minimumAreaByRiv: minimumLakeHexes(row.inflow, row.outflow), rivValid: actual.valid, rivIssues: actual.issues.map(({ rule, code }) => ({ rule, code })), expectationFromWwnSource: row.expectedWwn };
}
console.log(JSON.stringify(inputs.map(result), null, 2));
