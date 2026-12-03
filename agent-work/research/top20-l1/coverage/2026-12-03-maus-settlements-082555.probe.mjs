import assert from 'node:assert/strict';
import { createGenerationHarness } from './helpers/generation-harness.mjs';
import { regionFixture } from './helpers/region-fixture.mjs';

const plain = (value) => JSON.parse(JSON.stringify(value));
const save = (harness) => {
  const saved = plain(harness.render().createSaveData());
  delete saved.savedAt;
  return saved;
};
const fixtureHarness = () => {
  const harness = createGenerationHarness(42, '', 'en');
  harness.render();
  harness.setWindow({ alert: (message) => { throw Error(message); } });
  harness.injectFunction('readTextFile', async (file) => file.text);
  return harness;
};
const reopen = async (saved) => {
  const harness = fixtureHarness();
  await harness.render().handleImportJson({ target: { files: [{ text: JSON.stringify(saved) }], value: '' } });
  harness.render();
  return harness;
};
const rename = (harness, owner, name) => {
  const target = harness.render().nameTargets.find((candidate) => candidate.poiLocator === owner);
  assert.ok(target);
  harness.render().showNameTarget(target.key);
  harness.render().changeNameDraft(name, harness.render().nameDraft);
  return harness.render().saveNameDraft();
};
const key = ({ q, r }) => `${q},${r}`;

const fine = fixtureHarness();
fine.render().addFallbackTractToMap({ q: 0, r: 0 });
const preview = fine.render().previewOneMile();
assert.ok(preview);
assert.equal(fine.render().applyOneMilePreview(preview), true);
assert.equal(fine.render().switchFineStep(1), true);
const cells = fine.render().fineCells.map((row) => row.cell);
const a = cells.find((c) => key(c) === '0,0');
const b = cells.find((c) => key(c) === '1,0');
assert.ok(a && b);
const pick = (harness, cell) => {
  const app = harness.render();
  assert.equal(app.pickFine(cell, false, app.getDocumentRevision()), true);
};
const edit = (harness, cell, values) => {
  const app = harness.render();
  return app.editOneMileCell(cell, values, app.getDocumentRevision(), 'en');
};
pick(fine, a);
const unchanged = save(fine);
for (const patch of [{ sizeDice: [2, 5] }, { sizeDice: [0, 5] }, { features: ['Shrine'], industries: ['Mining'] }, { inn: { name: 'K' } }, { nameDice: [1, 6] }]) {
  assert.equal(edit(fine, a, patch), false);
  assert.deepEqual(save(fine), unchanged);
}
const aNote = 'Crossroads, 3–5 families';
const bNote = 'Hamlet, inn K. Feature: shrine. Industry: herbs.';
assert.equal(edit(fine, a, { name: 'Swamptown', note: aNote, localPlace: 'interaction' }), true);
pick(fine, b);
assert.equal(edit(fine, b, { name: 'Willowmill', note: bNote, localPlace: 'interaction' }), true);
const fineSaved = save(fine);
const roundtrippedFine = await reopen(fineSaved);
assert.deepEqual(save(roundtrippedFine), fineSaved);
assert.deepEqual(fineSaved.map.physicalGrid.fineCellEdits[key(a)], { name: { en: 'Swamptown' }, note: aNote, localPlace: 'interaction' });
assert.deepEqual(fineSaved.map.physicalGrid.fineCellEdits[key(b)], { name: { en: 'Willowmill' }, note: bNote, localPlace: 'interaction' });
assert.equal(roundtrippedFine.render().switchFineStep(1), true);
pick(roundtrippedFine, a);
assert.equal(edit(roundtrippedFine, a, { name: 'Swamptown East' }), true);
assert.deepEqual(save(roundtrippedFine).map.physicalGrid.fineCellEdits[key(b)], fineSaved.map.physicalGrid.fineCellEdits[key(b)]);

const coarse = await reopen(regionFixture());
coarse.render().setEditMode(true);
coarse.render().setSelectedHex({ q: 3, r: 1 });
coarse.render().setSelectedPoiKind('town');
coarse.render().setSelectedHex({ q: 2, r: 0 });
coarse.render().setSelectedPoiKind('city');
const cat = save(coarse);
assert.equal(cat.map.regions[0].pointOfInterestKinds['2,0'], 'city');
assert.equal(cat.map.regions[1].pointOfInterestKinds['3,1'], 'town');
for (const kind of ['farm_manor', 'crossroads', 'hamlet']) {
  coarse.render().setSelectedPoiKind(kind);
  assert.deepEqual(save(coarse), cat);
}
assert.equal(rename(coarse, 'poi:1:2,0', 'Swamptown'), true);
assert.equal(rename(coarse, 'poi:2:3,1', 'Willowmill'), true);
assert.equal(rename(coarse, 'poi:2:3,1', 'Swamptown'), false);
coarse.render().cancelNameDraft();
coarse.render().setSelectedHex({ q: 2, r: 0 });
coarse.render().changeNotesText('2,0', 'City features: shrine and dock. Industries: mill and mining. Inn K.');
coarse.render().finishNotesGroup();
const coarseSaved = save(coarse);
const roundtrippedCoarse = await reopen(coarseSaved);
assert.deepEqual(save(roundtrippedCoarse), coarseSaved);
assert.equal(coarseSaved.map.toponyms.names['settlement:1:2,0'].en, 'Swamptown');
assert.equal(coarseSaved.map.toponyms.names['settlement:2:3,1'].en, 'Willowmill');
assert.equal(coarseSaved.map.regions[0].pointsOfInterest.length + coarseSaved.map.regions[1].pointsOfInterest.length, 2);
roundtrippedCoarse.render().setEditMode(true);
assert.equal(roundtrippedCoarse.render().startPoiDraft({ kind: 'land', regionId: 1, hexKey: '2,0' }), true);
roundtrippedCoarse.render().changePoiTarget('1', '0');
assert.equal(roundtrippedCoarse.render().finishPoiDraft(), true);
const moved = save(roundtrippedCoarse);
assert.equal(moved.map.toponyms.names['settlement:1:1,0'].en, 'Swamptown');
assert.equal(moved.map.regions[0].pointOfInterestKinds['1,0'], 'city');
assert.equal(moved.map.gmNotesByHexKey['2,0'], coarseSaved.map.gmNotesByHexKey['2,0']);
assert.equal(moved.map.gmNotesByHexKey['1,0'], undefined);
assert.deepEqual(save(await reopen(moved)), moved);
console.log(JSON.stringify({ fine: { addresses: [key(a), key(b)], persisted: fineSaved.map.physicalGrid.fineCellEdits, unsupported_patches_rejected: 5, sibling_unchanged: true }, coarse: { original_owner: 'settlement:1:2,0', moved_owner: 'settlement:1:1,0', name: 'Swamptown', prior_note_hex: '2,0', destination_has_note: false, duplicate_name_rejected: true, sibling: 'Willowmill', authored_poi_count: 2 }, roundtrips: 3 }, null, 2));
