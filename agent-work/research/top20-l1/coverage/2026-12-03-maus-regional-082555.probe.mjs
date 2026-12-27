import assert from 'node:assert/strict';
import { createGenerationHarness } from './helpers/generation-harness.mjs';

const save = (harness) => {
  const document = JSON.parse(JSON.stringify(harness.render().createSaveData()));
  delete document.savedAt;
  return document;
};
function session() {
  const harness = createGenerationHarness(42, '', 'en');
  harness.render();
  harness.setWindow({ alert: (message) => { throw Error(message); } });
  harness.injectFunction('readTextFile', async (file) => file.text);
  return harness;
}
async function reopen(document) {
  const harness = session();
  await harness.render().handleImportJson({ target: { files: [{ text: JSON.stringify(document) }], value: '' } });
  harness.render();
  return harness;
}
const key = ({ q, r }) => `${q},${r}`;
const pick = (harness, cell, isCandidate = false) => {
  const app = harness.render();
  assert.equal(app.pickFine(cell, isCandidate, app.getDocumentRevision()), true);
};
function edit(harness, cell, values) {
  const app = harness.render();
  return app.editOneMileCell(cell, values, app.getDocumentRevision(), 'en');
}

const map = session();
map.render().addFallbackTractToMap({ q: 0, r: 0 });
const preview = map.render().previewOneMile();
assert.ok(preview);
assert.equal(map.render().applyOneMilePreview(preview), true);
assert.equal(map.render().switchFineStep(1), true);
const initial = map.render().fineCells.map((row) => row.cell);
assert.ok(initial.length >= 25);
const initialKeys = new Set(initial.map(key));
const findHex = (q, r) => initial.find((cell) => cell.q === q && cell.r === r);
const first = findHex(-2, 0);
const center = findHex(0, 0);
const third = findHex(2, 0);
const fourth = findHex(0, -2);
const secret = findHex(0, 2);
assert.ok(first && center && third && fourth && secret);
const fixedKeys = [first, center, third, fourth];
const authored = [
  [first, { name: 'Canal Lock', note: 'A mouse farm guards the canal lock.', localPlace: 'exploration' }],
  [center, { name: 'Friendly Burrow', note: 'Theme: lost keys. Full key: put the brass key under the flag.', localPlace: 'interaction' }],
  [third, { name: 'Mouse Ruins', note: 'Theme: lost builders.', localPlace: 'exploration' }],
  [fourth, { name: 'Known Orchard', note: 'Public landmark.', localPlace: 'interaction' }],
  [secret, { name: 'Secret Nest', note: 'Secret GM note.', localPlace: 'exploration' }]
];
for (const [cell, values] of authored) {
  pick(map, cell);
  assert.equal(edit(map, cell, values), true);
}
const before = save(map);
assert.deepEqual(save(await reopen(before)), before);
assert.deepEqual(Object.keys(before.map.physicalGrid.fineCellEdits).sort(), authored.map(([cell]) => key(cell)).sort());
assert.equal(Object.values(before.map.physicalGrid.fineCellEdits).filter((cell) => cell.note.includes('Full key:')).length, 1);
assert.equal(before.map.physicalGrid.fineCellEdits[key(secret)].note, 'Secret GM note.');
pick(map, first);
for (const patch of [
  { hexTypeRoll: 5, landmarkRoll: 1, detailRoll: 2, detailSubroll: 1 },
  { humanTown: true, mouseSettlement: 'crossroads' },
  { adventureSite: { theme: 'Keys', key: 'Brass key' } },
  { rumorTable: { 3: { text: 'A key fell under the flag', target: key(center) } } },
  { publicForPlayers: false }
]) {
  assert.equal(edit(map, first, patch), false);
  assert.deepEqual(save(map), before);
}

const seen = new Set(map.render().fineCells.map((row) => key(row.cell)));
const boundary = map.render().fineCandidates.find((row) => !seen.has(key(row.cell)));
assert.ok(boundary);
const newAddress = key(boundary.cell);
map.render().setSeedInput('42');
pick(map, boundary.cell, true);
assert.equal(map.render().generationError, null);
const expanded = map.render().fineCells.map((row) => row.cell);
const expandedKeys = new Set(expanded.map(key));
const added = expanded.filter((cell) => !initialKeys.has(key(cell))).length;
assert.ok(added > 1, 'this click expands through a source-scale region, not by exactly one fine hex');
assert.ok(initial.every((cell) => expandedKeys.has(key(cell))));
assert.ok(expandedKeys.has(newAddress));
const placed = expanded.find((cell) => key(cell) === newAddress);
pick(map, placed);
assert.equal(edit(map, placed, { name: 'New Trail Shrine', note: 'The missing caravan stopped here.', localPlace: 'exploration' }), true);
const after = save(map);
assert.equal(after.map.regions.length, before.map.regions.length + 1);
assert.equal(after.map.physicalGrid.fineCellEdits[newAddress].name.en, 'New Trail Shrine');
assert.deepEqual(save(await reopen(after)), after);
for (const [cell] of authored) assert.deepEqual(after.map.physicalGrid.fineCellEdits[key(cell)], before.map.physicalGrid.fineCellEdits[key(cell)]);
console.log(JSON.stringify({ initial_cells: initial.length, fixed_visible_test_addresses: fixedKeys.map(key), hidden_master_address: key(secret), expanded_cells: expanded.length, new_cells: added, new_site: { address: newAddress, name: after.map.physicalGrid.fineCellEdits[newAddress].name.en }, original_authored_records: authored.length, unsupported_patches_rejected: 5, roundtrips: 2, original_records_unchanged: true }, null, 2));
