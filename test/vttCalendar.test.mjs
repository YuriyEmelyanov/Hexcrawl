import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {calendarFromDraft, compactVttCalendar, formatVttCalendar, randomVttCalendarDraft, readVttCalendar, stepVttCalendarDraft, vttCalendarDraft} from '../src/vttCalendar.ts';
import {makePlayerArchive} from '../src/vttPlayerArchive.ts';
import {
  applyMasterBackup, candidateRoom, confirmedMasterBackup, confirmedRoomSnapshot, currentMasterDocument,
  editedRoom, nextRoom, reopenedRoom, restoreRoom, roomView, serialiseRoom
} from '../scripts/vtt-preview/room-model.mjs';

const map = JSON.parse(readFileSync(new URL('./fixtures/classic-six-regions-seed42.json', import.meta.url)));
const poiPaths = new Set();
const digestMap = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const service = {digestMap};
const position = {q:0, r:1};
const clock = {mode:'date-time', date:{year:1482, month:4, day:17}, time:'08:35'};
const action = (room, fields, master = true) => nextRoom(room, {revision:room.state.revision, ...fields}, master, service);
const makeRoom = () => ({
  ...candidateRoom({save:map, position:null, routes:[], marks:[], pois:[]}, poiPaths),
  mapDigest:digestMap(['classic', map.map]),
  masterKey:'M'.repeat(32), playerPath:'/play/' + 'A'.repeat(22), retiredPlayerKeys:[]
});

test('start calendar rolls a valid day and a whole hour, then validates active date and minute fields', () => {
  assert.deepEqual(randomVttCalendarDraft(() => 0), {mode:'date-time', year:'0', month:'01', day:'01', time:'00:00'});
  assert.deepEqual(randomVttCalendarDraft(() => 1 - Number.EPSILON / 2),
    {mode:'date-time', year:'10000', month:'12', day:'31', time:'23:00'});
  for (const year of [0, 400, 10_000]) {
    const date = {year, month:2, day:29};
    assert.deepEqual(readVttCalendar({mode:'date', date}), {mode:'date', date});
  }
  for (const year of [100, 1900]) {
    assert.equal(readVttCalendar({mode:'date', date:{year, month:2, day:29}}), undefined);
  }
  const draft = {mode:'date-time', year:'1482', month:'4', day:'17', time:'08:35'};
  assert.deepEqual(calendarFromDraft(draft), {calendar:clock});
  assert.equal(formatVttCalendar(clock), '17.04.1482 · 08:35');
  assert.deepEqual(calendarFromDraft({...draft, day:'31'}), {error:'invalidDate'});
  for (const time of ['24:00', '12:60', '']) {
    assert.deepEqual(calendarFromDraft({...draft, time}), {error:'invalidTime'});
    assert.deepEqual(calendarFromDraft({...draft, time, mode:'date'}), {calendar:{mode:'date', date:clock.date}});
  }
  assert.deepEqual(calendarFromDraft({...draft, mode:'off', day:'', time:''}), {calendar:{mode:'off'}});
});

test('the master places the party and the calendar atomically, with only the active value projected to guests', async () => {
  const room = makeRoom();
  const place = {kind:'place-party', position, calendar:clock};
  assert.equal(roomView(room, false).calendar, undefined);
  assert.equal(roomView(room, true).position, null);
  assert.equal(await action(room, place, false), null);
  assert.equal(await action(room, {...place, calendar:{...clock, time:'24:00'}}), null);
  const chosen = await action(room, place);
  assert.deepEqual(roomView(chosen, false).position, position);
  assert.deepEqual(roomView(chosen, false).calendar, clock);
  assert.equal(await action(chosen, place), null);
  const moved = await action(chosen, {kind:'relocate-party', position:{q:1,r:-1}, calendar:{mode:'off'}});
  assert.deepEqual(roomView(moved, false).calendar, clock);
  assert.deepEqual(roomView(restoreRoom(serialiseRoom(moved), poiPaths), true).calendar, clock);
  assert.equal(currentMasterDocument(moved).save.calendar, undefined);
  assert.equal(makePlayerArchive(roomView(moved,false), []).map.calendar, undefined);
  for (const mode of ['date', 'off']) {
    const other = await action(makeRoom(), {...place, calendar:{...clock, mode}});
    const stored = mode === 'date' ? {mode, date:clock.date} : {mode};
    assert.deepEqual(confirmedRoomSnapshot(other).calendar, stored);
    assert.deepEqual(roomView(other, false).calendar, mode === 'date' ? stored : undefined);
  }
  assert.deepEqual(roomView(moved, false).calendar, clock);
});

test('private calendar metadata survives map changes and restores only from a valid master backup', async () => {
  const original = makeRoom();
  const legacy = await confirmedMasterBackup(original, digestMap);
  const started = await action(original, {kind:'place-party', position, calendar:clock});
  const backup = await confirmedMasterBackup(started, digestMap);
  const edited = editedRoom(started, makeRoom(), 1, 'a'.repeat(36));
  assert.deepEqual(reopenedRoom(edited, makeRoom(), true).calendar, clock);
  for (const policy of ['keep-newer', 'replace-all']) {
    const restore = snapshot => applyMasterBackup(edited, {snapshot, save:map, expectedRevision:2, policy}, digestMap, poiPaths);
    assert.deepEqual((await restore(legacy)).room.calendar, clock);
    assert.deepEqual((await restore(backup)).room.calendar, clock);
    const fromOlderClock = {...edited, calendar:{mode:'off'}};
    const recovered = await applyMasterBackup(fromOlderClock, {snapshot:backup, save:map, expectedRevision:2, policy}, digestMap, poiPaths);
    assert.deepEqual(recovered.room.calendar, clock);
    assert.deepEqual(await restore({...backup, calendar:{...clock, time:'12:60'}}), {status:400, code:'invalid-backup'});
  }
  assert.equal(restoreRoom(serialiseRoom(original), poiPaths).calendar, undefined);
});

test('calendar wheels clamp month ends and wrap hours and minutes', () => {
  const draft = vttCalendarDraft({...clock, date:{year:2024, month:1, day:31}, time:'23:59'});
  assert.equal(stepVttCalendarDraft(draft, 'month', 1).day, '29');
  assert.equal(stepVttCalendarDraft(draft, 'day', 1).month, '02');
  assert.equal(stepVttCalendarDraft(draft, 'hour', 1).time, '00:00');
  assert.equal(stepVttCalendarDraft(draft, 'minute', 1).time, '23:00');
  assert.equal(compactVttCalendar({...clock, time:'21:35'}, 'ru').time, '9 pm');
});

test('only the master can change or hide a running calendar, and it can be restored after reload', async () => {
  const original = makeRoom();
  assert.equal(await action(original, {kind:'set-calendar', calendar:clock}), null);
  const started = await action(original, {kind:'place-party', position, calendar:clock});
  const replacement = {...clock, time:'21:00', hidden:true};
  const hide = {kind:'set-calendar', calendar:replacement};
  assert.equal(await action(started, hide, false), null);
  assert.equal(await action(started, {...hide, revision:0}), null);
  const hidden = await action(started, hide);
  assert.equal(roomView(hidden, false).calendar, undefined);
  const loaded = restoreRoom(serialiseRoom(hidden), poiPaths);
  assert.deepEqual(roomView(loaded, true).calendar, replacement);
  const shown = await action(loaded, {kind:'set-calendar', calendar:{...clock, time:'21:00'}});
  assert.equal(roomView(shown, false).calendar.time, '21:00');
});
