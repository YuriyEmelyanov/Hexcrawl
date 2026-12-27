import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createGenerationHarness } from './helpers/generation-harness.mjs';

const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/road-entry-zigzags.json', import.meta.url)));
const key = ({ q, r }) => `${q},${r}`;

async function open(document) {
  const harness = createGenerationHarness(42, '', 'en');
  harness.render();
  harness.setWindow({ alert: message => { throw Error(message); }, matchMedia: () => ({ matches: false }) });
  harness.injectFunction('readTextFile', async file => file.text);
  await harness.render().handleImportJson({ target: { files: [{ text: JSON.stringify(document) }], value: 'map' } });
  return harness;
}

const save = harness => JSON.parse(JSON.stringify(harness.render().createSaveData()));
const harness = await open(fixture);
const region = fixture.map.regions[0];
const existing = new Set(region.pointsOfInterest.map(key));
const hex = region.hexes.find(cell => key(cell) !== key(region.centerHex) && !existing.has(key(cell)));
assert.ok(hex);
const address = key(hex);
const recordsAt = document => {
  const record = document.map.regions.find(r => r.id === region.id);
  return { count: record.pointsOfInterest.filter(cell => key(cell) === address).length, kind: record.pointOfInterestKinds[address] };
};

harness.render().setSelectedHex(hex);
harness.render().setSelectedPoiKind('ruins');
assert.deepEqual(recordsAt(save(harness)), { count: 1, kind: 'ruins' });
harness.render().setSelectedPoiKind('lair');
assert.deepEqual(recordsAt(save(harness)), { count: 1, kind: 'lair' });
harness.render().setSelectedHexBiomeOverride('open_hills');
const reopened = save(await open(save(harness)));
assert.deepEqual(recordsAt(reopened), { count: 1, kind: 'lair' });
assert.equal(reopened.map.biomeOverrideByHexKey[address], 'open_hills');

console.log(JSON.stringify({ region_id: region.id, hex: address, first_kind: 'ruins', second_kind: 'lair', reopened_poi_records: 1, reopened_biome: 'open_hills' }));
