import assert from 'node:assert/strict';
import { createGenerationHarness } from './helpers/generation-harness.mjs';
import { regionFixture } from './helpers/region-fixture.mjs';
import { waterComponents } from '../src/manualWater.ts';

const sideLength = 9;
const edge = sideLength - 1;
const cells = Array.from({ length: sideLength * sideLength }, (_, i) => ({ q: i % sideLength, r: Math.floor(i / sideLength) }));
// The fixture has four named sides. A corner is not a contact with two sides.
const interior = (index) => index > 0 && index < edge;
const sides = {
  N: (c) => c.r === 0 && interior(c.q), E: (c) => c.q === edge && interior(c.r),
  W: (c) => c.q === 0 && interior(c.r), S: (c) => c.r === edge && interior(c.q),
};
const key = ({ q, r }) => `${q},${r}`;
const inlandLake = { q: 2, r: 4 };
const isRing = (c) => c.q === 0 || c.q === edge || c.r === 0 || c.r === edge;
const isPeninsulaWater = (c) => c.r === 0 || (c.q === 0 || c.q === edge) && c.r < edge;

function seedFixture() {
  const fixture = regionFixture();
  const r = fixture.map.regions[0];
  fixture.map.regions = [{ ...r, hexes: cells, finalSize: cells.length, targetSize: cells.length,
    centerHex: { q: 4, r: 4 }, anchorHex: { q: 4, r: 5 }, pointsOfInterest: [], pointOfInterestKinds: {} }];
  fixture.map.roads = [];
  fixture.map.rivers = [];
  fixture.map.biomeOverrideByHexKey = {};
  fixture.map.gmNotesByHexKey = {};
  fixture.ui.selectedHex = { q: 4, r: 4 };
  return fixture;
}
function save(h) {
  const data = JSON.parse(JSON.stringify(h.render().createSaveData()));
  delete data.savedAt;
  return data;
}
async function load(data) {
  const h = createGenerationHarness(42, '', 'en');
  h.render();
  h.setWindow({ alert: (message) => { throw Error(message); } });
  h.injectFunction('readTextFile', async (f) => f.text);
  await h.render().handleImportJson({ target: { files: [{ text: JSON.stringify(data) }], value: '' } });
  h.render();
  return h;
}
function authorWater(h, cellsToChange, target) {
  if (cellsToChange.length === 0) return;
  h.render().setEditMode(true);
  h.render().setSelectedHex(cellsToChange[0]);
  assert.equal(h.render().startWaterDraft(target), true);
  const app = h.render();
  assert.equal(app.changeWaterDraft(app.waterDraft, { edit: { target, hexKeys: cellsToChange.map(key) }, options: {}, preview: false }), true);
  const next = h.render();
  const success = next.finishWaterDraft(next.waterDraft);
  assert.equal(success, true, JSON.stringify(h.render().waterPreview ?? h.render().editError));
}
function classify(data) {
  const terrain = data.map.terrainByHexKey;
  const is = (name) => (c) => terrain[key(c)]?.terrainOverride === name;
  const sea = is('sea'), lake = is('lake');
  const contacts = (predicate) => Object.keys(sides).filter((s) => cells.some((c) => sides[s](c) && predicate(c)));
  return {
    oceanSides: contacts(sea), landSides: contacts((c) => !sea(c) && !lake(c)),
    seaCells: cells.filter(sea).length, lakeCells: cells.filter(lake).length,
    dryComponents: waterComponents(cells.filter((c) => !sea(c) && !lake(c)).map(key)).length,
    seaComponents: (data.map.seas ?? []).length,
  };
}
const cases = [
  { id: 'peninsula', form: isPeninsulaWater, includeLake: true, expected: { oceanSides: ['N', 'E', 'W'], landSides: ['S'], seaCells: 23, lakeCells: 1, dryComponents: 1, seaComponents: 1 } },
  { id: 'island', form: isRing, includeLake: false, expected: { oceanSides: ['N', 'E', 'W', 'S'], landSides: [], seaCells: 32, lakeCells: 0, dryComponents: 1, seaComponents: 1 } },
  { id: 'inland', form: () => false, includeLake: false, expected: { oceanSides: [], landSides: ['N', 'E', 'W', 'S'], seaCells: 0, lakeCells: 0, dryComponents: 1, seaComponents: 0 } },
];
const output = [];
for (const scenario of cases) {
  const h = await load(seedFixture());
  authorWater(h, cells.filter(scenario.form), 'sea');
  if (scenario.includeLake) authorWater(h, [inlandLake], 'lake');
  const before = save(h);
  const after = save(await load(before));
  assert.deepEqual(after, before);
  const observed = classify(after);
  assert.deepEqual(observed, scenario.expected, scenario.id);
  output.push({ scenario: scenario.id, observed });
}
console.log(JSON.stringify(output, null, 2));
