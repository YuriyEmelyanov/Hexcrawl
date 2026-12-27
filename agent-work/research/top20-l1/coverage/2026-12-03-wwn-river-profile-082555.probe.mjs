import assert from 'node:assert/strict';
import { directedRiverCycles } from '../src/manualRivers.ts';
import { validateRiverNetwork } from '../src/riverModel/core.ts';

function reach(id, from, to, fullness = 1, height = 1) {
  return { id, from, to, fullness, height, regionId: height };
}
function graph(kinds, reaches) {
  return {
    nodes: Object.entries(kinds).map(([id, kind]) => ({ id, kind })),
    edges: reaches,
  };
}
const plainFork = graph({ A: 'source', F: 'continuation', B: 'sea', C: 'sea' }, [
  reach('AF', 'A', 'F'), reach('FB', 'F', 'B'), reach('FC', 'F', 'C'),
]);
const rejoin = graph({ A: 'source', F: 'continuation', B: 'continuation', C: 'continuation', J: 'confluence', S: 'sea' }, [
  reach('AF', 'A', 'F'), reach('FB', 'F', 'B'), reach('FC', 'F', 'C'),
  reach('BJ', 'B', 'J'), reach('CJ', 'C', 'J'), reach('JS', 'J', 'S', 2),
]);
const independent = graph({ H1: 'source', H2: 'source', J: 'confluence', S: 'sea' }, [
  reach('H1J', 'H1', 'J', 1, 2), reach('H2J', 'H2', 'J', 1, 3), reach('JS', 'J', 'S', 2, 1),
]);
const seaToLand = graph({ M: 'sea', T: 'open' }, [reach('MT', 'M', 'T')]);
const both = graph({ A: 'source', M: 'sea' }, [reach('AM', 'A', 'M', 1, 2)]);
const summary = Object.fromEntries(Object.entries({plainFork, rejoin, independent, seaToLand, both}).map(([name, input]) => {
  const checked = validateRiverNetwork(input);
  return [name, { cycles: directedRiverCycles(input).size, valid: checked.valid, issues: checked.issues.map(({rule, code, nodeId}) => ({rule, code, nodeId})) }];
}));
assert.equal(summary.plainFork.cycles, 0);
assert.equal(summary.rejoin.cycles, 0);
assert.equal(summary.plainFork.valid, false);
assert.equal(summary.rejoin.valid, false);
assert.ok(summary.plainFork.issues.some(i => i.nodeId === 'F' && i.rule === 'RIV-006'));
assert.ok(summary.rejoin.issues.some(i => i.nodeId === 'F' && i.rule === 'RIV-006'));
assert.equal(summary.independent.valid, true);
assert.equal(summary.seaToLand.valid, false);
assert.equal(summary.both.valid, true);
console.log(JSON.stringify(summary, null, 2));
