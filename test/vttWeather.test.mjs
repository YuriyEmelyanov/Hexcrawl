import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {makePlayerArchive} from '../src/vttPlayerArchive.ts';
import {isVttWeatherId, rollVttWeather, VTT_WEATHER_CHOICES} from '../src/vttWeather.ts';
import {applyMasterBackup, candidateRoom, confirmedMasterBackup, nextRoom, reopenedRoom,
  restoreRoom, roomView, serialiseRoom} from '../scripts/vtt-preview/room-model.mjs';

const save = JSON.parse(readFileSync(new URL('./fixtures/classic-six-regions-seed42.json', import.meta.url), 'utf8'));
const paths = new Set();
const digestMap = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const makeRoom = (key = 'M', player = 'p') => ({
  ...candidateRoom({save, position:{q:0,r:1}, routes:[], marks:[], pois:[]}, paths),
  mapDigest:digestMap(['classic',save.map]), masterKey:key.repeat(32), playerPath:'/play/' + player.repeat(22), retiredPlayerKeys:[]
});
const weather = (room, details, master = true) => nextRoom(room,
  {kind:'set-weather', revision:room.state.revision, ...details}, master, {digestMap});

test('new VTT weather is empty until the master chooses, and off hides it from every guest', async () => {
  const original = makeRoom();
  const another = makeRoom('N','q');
  assert.deepEqual(roomView(original, true).weather, {enabled:true, current:null});
  assert.ok(!Object.hasOwn(roomView(original, false), 'weather'));
  assert.equal(await weather(original, {operation:'choose', weather:'rain'}, false), null);
  assert.equal(await weather(original, {operation:'choose', weather:'not-weather'}), null);
  const rain = await weather(original, {operation:'choose', weather:'rain'});
  assert.equal(roomView(rain, false).weather, 'rain');
  assert.equal(await weather(rain, {operation:'roll', revision:0}), null);
  assert.ok(!JSON.stringify(makePlayerArchive(roomView(rain, false), [])).includes('"weather"'));
  assert.ok(!Object.hasOwn(roomView(another, false), 'weather'));
  assert.deepEqual(rain.authorSave, original.authorSave);
  assert.deepEqual(rain.state.position, original.state.position);
  assert.deepEqual(rain.mapMemory, original.mapMemory);

  const off = await weather(rain, {operation:'enable', enabled:false});
  assert.deepEqual(roomView(off, true).weather, {enabled:false,current:'rain'});
  assert.ok(!Object.hasOwn(roomView(off, false), 'weather'));
  assert.equal(await weather(off, {operation:'roll'}), null);
  const reopened = restoreRoom(serialiseRoom(off), paths);
  const on = await weather(reopened, {operation:'enable', enabled:true});
  assert.equal(roomView(on, false).weather, 'rain');
  const rolled = await weather(on, {operation:'roll'});
  assert.ok(isVttWeatherId(roomView(rolled, false).weather));
  const route = await nextRoom(rolled, {kind:'propose-route', route:[2], revision:rolled.state.revision}, false, {digestMap});
  const arrival = await nextRoom(route, {kind:'confirm', revision:route.state.revision}, true, {digestMap});
  assert.deepEqual(arrival.state.position, {q:0,r:0});
  assert.deepEqual(arrival.weather, rolled.weather);
});

test('weather reopens legacy rooms and restores explicit weather from either master backup policy', async () => {
  const {weather: _unset, ...legacy} = makeRoom();
  const opened = restoreRoom(serialiseRoom(legacy), paths);
  assert.ok(!Object.hasOwn(roomView(opened, true), 'weather'));
  assert.ok(!Object.hasOwn(reopenedRoom(opened, makeRoom()), 'weather'));

  const initial = makeRoom();
  const rain = await weather(initial, {operation:'choose', weather:'rain'});
  const backup = await confirmedMasterBackup(rain, digestMap);
  const legacyBackup = await confirmedMasterBackup(legacy, digestMap);
  const off = await weather(rain, {operation:'enable', enabled:false});
  for (const policy of ['replace-all', 'keep-newer']) {
    const restore = snapshot => applyMasterBackup(off,
      {snapshot, save, policy, expectedRevision:off.state.revision}, digestMap, paths);
    const restored = (await restore(backup)).room;
    assert.equal(roomView(restored, false).weather, 'rain');
    assert.deepEqual((await restore(legacyBackup)).room.weather, {enabled:false, current:'rain'});
  }
  assert.throws(() => restoreRoom({...serialiseRoom(off),weather:{enabled:true,current:'invalid'}}, paths), /saved VTT room/);
});

test('eight weather choices occupy equal roll intervals and repeated outcomes are allowed', () => {
  for (const [index, id] of VTT_WEATHER_CHOICES.entries()) {
    const min = index / 8;
    const max = min + 1/8;
    assert.equal(rollVttWeather(() => min), id);
    assert.equal(rollVttWeather(() => max - Number.EPSILON), id);
  }
  assert.equal(rollVttWeather(() => .53), rollVttWeather(() => .53));
});
