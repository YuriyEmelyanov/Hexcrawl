import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {advanceVttCalendar, calendarFromDraft, compactVttCalendar, formatVttCalendar, projectVttCalendar, randomVttCalendarDraft, readVttCalendar, sameVttCalendar, stepVttCalendarDraft, toggleVttCalendarPart, vttCalendarDraft} from '../src/vttCalendar.ts';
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

test('calendar compare uses the actual complete basis, independent of serialized field order', () => {
  const basis={...clock,parts:['date'],climate:'spring',villageCycleAnchor:0,villageCycleOffset:2};
  assert.equal(sameVttCalendar(basis,{villageCycleOffset:2,climate:'spring',date:{day:17,month:4,year:1482},
    villageCycleAnchor:0,parts:['date'],time:'08:35',mode:'date-time'}),true);
  assert.equal(sameVttCalendar(basis,{...basis,time:'08:36'}),false);
  assert.equal(sameVttCalendar(basis,{...basis,date:{...clock.date,day:18}}),false);
  assert.equal(sameVttCalendar(basis,{...basis,parts:['time']}),false);
  assert.equal(sameVttCalendar(basis,{...basis,villageCycleOffset:3}),false);
  assert.equal(sameVttCalendar(basis,{...basis,climate:'winter'}),false);
});

test('the master places the party and the calendar atomically, with only the active value projected to guests', async () => {
  const room = makeRoom();
  const place = {kind:'place-party', position, calendar:clock};
  assert.equal(roomView(room, false).calendarDisplay, undefined);
  assert.equal(roomView(room, true).position, null);
  assert.equal(await action(room, place, false), null);
  assert.equal(await action(room, {...place, calendar:{...clock, time:'24:00'}}), null);
  const chosen = await action(room, place);
  assert.deepEqual(roomView(chosen, false).position, position);
  assert.deepEqual(roomView(chosen, false).calendarDisplay, projectVttCalendar(clock));
  assert.equal(await action(chosen, place), null);
  const moved = await action(chosen, {kind:'relocate-party', position:{q:1,r:-1}, calendar:{mode:'off'}});
  assert.deepEqual(roomView(moved, false).calendarDisplay, projectVttCalendar(clock));
  assert.deepEqual(roomView(restoreRoom(serialiseRoom(moved), poiPaths), true).calendar, clock);
  assert.equal(currentMasterDocument(moved).save.calendar, undefined);
  assert.equal(makePlayerArchive(roomView(moved,false), []).map.calendar, undefined);
  for (const mode of ['date', 'off']) {
    const other = await action(makeRoom(), {...place, calendar:{...clock, mode}});
    const stored = mode === 'date' ? {mode, date:clock.date} : {mode};
    assert.deepEqual(confirmedRoomSnapshot(other).calendar, stored);
    assert.deepEqual(roomView(other, false).calendarDisplay, projectVttCalendar(stored));
  }
  assert.deepEqual(roomView(moved, false).calendarDisplay, projectVttCalendar(clock));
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
  assert.equal(stepVttCalendarDraft(draft, 'hour', 1).time, '00:59');
  assert.equal(stepVttCalendarDraft(draft, 'minute', 1).time, '23:00');
  assert.equal(compactVttCalendar({...clock, time:'21:35'}, 'ru').time, '21:35');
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
  assert.equal(roomView(hidden, false).calendarDisplay, undefined);
  const loaded = restoreRoom(serialiseRoom(hidden), poiPaths);
  assert.deepEqual(roomView(loaded, true).calendar, replacement);
  const shown = await action(loaded, {kind:'set-calendar', calendar:{...clock, time:'21:00'}});
  assert.equal(roomView(shown, false).calendarDisplay.time, '21:00');
});

test('calendar advancement carries whole intervals through year zero, leap days and month boundaries', () => {
  for (const [year, month, day, nextDate] of [
    [0, 2, 28, {year:0, month:2, day:29}],
    [100, 2, 28, {year:100, month:3, day:1}],
    [327, 12, 31, {year:328, month:1, day:1}]
  ]) {
    const start = {...clock, date:{year, month, day}, time:'23:30', parts:[]};
    assert.deepEqual(advanceVttCalendar(start, 1, 'hours'), {...start, date:nextDate, time:'00:30'});
    assert.equal(projectVttCalendar(advanceVttCalendar(start, 1, 'hours')), undefined);
  }
  const dateOnly = {mode:'date', date:{year:2000, month:2, day:28}};
  assert.equal(advanceVttCalendar(dateOnly, 24, 'hours'), undefined);
  assert.deepEqual(advanceVttCalendar(dateOnly, 2, 'days').date, {year:2000, month:3, day:1});
  const limit = {...clock, date:{year:10_000, month:12, day:31}, time:'23:59'};
  assert.equal(advanceVttCalendar(limit, 1, 'minutes'), undefined);
  for (const bad of [0, -1, 1.5, '1', Infinity]) assert.equal(advanceVttCalendar(clock, bad, 'hours'), undefined);
});

test('rewinding a hidden clock restores active effects and keeps private effects private', async () => {
  const midnight = {...clock, date:{year:327, month:1, day:31}, time:'23:30', parts:[]};
  const setup = await action(makeRoom(), {kind:'place-party', position, calendar:midnight});
  const add = {kind:'set-time-effect', operation:'add', name:'Light', amount:45, unit:'minutes'};
  assert.equal(await action(setup, add, false), null);
  const one = await action(setup, add);
  const two = await action(one, {...add, name:'Secret'});
  const [light, secret] = two.timedEffects;
  const shared = await action(two, {kind:'set-time-effect', operation:'share', id:light.id, shared:true});
  const advance = {kind:'advance-calendar', amount:1, unit:'hours', revision:shared.state.revision};
  assert.equal(await action(shared, advance, false), null);
  const expired = await action(shared, advance);
  assert.equal(await action(expired, advance), null);
  assert.deepEqual(expired.calendar, {...midnight, date:{year:327, month:2, day:1}, time:'00:30'});
  const guest = roomView(expired, false);
  assert.equal(guest.calendarDisplay, undefined);
  assert.equal(guest.calendar, undefined);
  assert.deepEqual(guest.timedEffects, [{id:light.id, name:'Light', expired:true}]);
  assert.ok(!JSON.stringify(guest).includes(secret.id));
  assert.equal(makePlayerArchive(guest, []).map.timedEffects, undefined);
  const rewound = await action(expired, {kind:'set-calendar', calendar:{...expired.calendar, time:'00:00', parts:['time']}});
  assert.deepEqual(roomView(rewound, false).calendarDisplay, {time:'00:00'});
  const loaded = restoreRoom(serialiseRoom(rewound), poiPaths);
  assert.deepEqual(loaded.timedEffects, shared.timedEffects);
  assert.deepEqual(roomView(loaded, false).timedEffects, [{id:light.id, name:'Light', expired:false}]);
  const beforeStart = await action(loaded, {kind:'set-calendar', calendar:{...midnight, time:'23:29'}});
  assert.deepEqual(roomView(beforeStart, false).timedEffects, [{id:light.id, name:'Light', expired:false, pending:true}]);
  const atStart = await action(beforeStart, {kind:'advance-calendar', amount:1, unit:'minutes'});
  assert.deepEqual(atStart.timedEffects, shared.timedEffects);
  const atDeadline = await action(atStart, {kind:'advance-calendar', amount:45, unit:'minutes'});
  assert.deepEqual(atDeadline.timedEffects, expired.timedEffects);

  const legacySnapshot = serialiseRoom(expired);
  legacySnapshot.timedEffects = legacySnapshot.timedEffects.map(({startsAt, ...legacy}) => legacy);
  const legacyRoom = restoreRoom(legacySnapshot, poiPaths);
  const legacyRewind = await action(legacyRoom, {kind:'set-calendar', calendar:rewound.calendar});
  assert.ok(legacyRewind.timedEffects.every(effect => !effect.expired && !effect.pending));

  const privateAgain = await action(loaded, {kind:'set-time-effect', operation:'share', id:light.id, shared:false});
  assert.equal(roomView(privateAgain, false).timedEffects, undefined);
});

test('master backups round-trip timed effects and older map backups preserve live effects', async () => {
  const room = await action(makeRoom(), {kind:'place-party', position, calendar:clock});
  const {backupSeal: _newSeal, timedEffects: _newField, ...old} = await confirmedMasterBackup(room, digestMap);
  const oldSnapshot = {...old, backupSeal:digestMap(['vtt-master-backup-v1', room.masterKey, old])};
  const live = await action(room, {kind:'set-time-effect', operation:'add', name:'Light', amount:1, unit:'hours'});
  const saved = await confirmedMasterBackup(live, digestMap);
  const changed = await action(live, {kind:'advance-calendar', amount:1, unit:'days'});
  const edited = editedRoom(changed, makeRoom(), changed.state.revision, 'b'.repeat(36));
  assert.deepEqual(edited.timedEffects, changed.timedEffects);
  for (const policy of ['keep-newer', 'replace-all']) {
    const restore = snapshot => applyMasterBackup(edited,
      {snapshot, save:map, expectedRevision:edited.state.revision, policy}, digestMap, poiPaths);
    assert.deepEqual((await restore(saved)).room.timedEffects, live.timedEffects);
    assert.deepEqual((await restore(oldSnapshot)).room.timedEffects, live.timedEffects);
  }
});

test('display controls cannot initialize absent clocks or dates', () => {
  for (const calendar of [undefined, {mode:'off'}]) {
    for (const part of ['date', 'year', 'time']) assert.equal(toggleVttCalendarPart(calendar, part), undefined);
  }
  const dateOnly = {mode:'date', date:clock.date};
  assert.equal(toggleVttCalendarPart(dateOnly, 'time'), undefined);
  assert.deepEqual(toggleVttCalendarPart(dateOnly, 'year'), {...dateOnly, parts:['date', 'year'], hidden:undefined});
});

test('date-only mode keeps the previous clock for daily advances and re-enabling time', async () => {
  const room = await action(makeRoom(), {kind:'place-party', position, calendar:clock});
  const effect = await action(room, {kind:'set-time-effect', operation:'add', name:'Light', amount:2, unit:'hours'});
  const dateOnly = await action(effect, {kind:'set-calendar', calendar:{mode:'date', date:clock.date}});
  assert.deepEqual(roomView(dateOnly, false).calendarDisplay, {day:17, month:4});
  assert.equal(await action(dateOnly, {kind:'advance-calendar', amount:1, unit:'hours'}), null);
  const later = await action(dateOnly, {kind:'advance-calendar', amount:1, unit:'days'});
  assert.equal(later.timedEffects[0].expired, true);
  const stored = restoreRoom(serialiseRoom(later), poiPaths);
  const restored = await action(stored, {kind:'set-calendar', calendar:toggleVttCalendarPart(stored.calendar, 'time')});
  assert.equal(restored.calendar.time, clock.time);
  assert.equal(restored.calendar.date.day, 18);
});

test('editing an effect keeps its identity, starting point, sharing and completed status', async () => {
  const time = {...clock, time:'12:00'};
  const placed = await action(makeRoom(), {kind:'place-party', position, calendar:time});
  const add = {kind:'set-time-effect', operation:'add', name:'Light', amount:2, unit:'hours'};
  const room = await action(placed, add);
  const [effect] = room.timedEffects;
  const shared = await action(room, {kind:'set-time-effect', operation:'share', id:effect.id, shared:true});
  const ticked = await action(shared, {kind:'advance-calendar', amount:15, unit:'minutes'});
  const edit = {kind:'set-time-effect', operation:'edit', id:effect.id, name:'Lantern', amount:3, unit:'hours'};
  assert.equal(await action(ticked, edit, false), null);
  assert.equal(await action(ticked, {...edit, revision:shared.state.revision}), null);
  assert.equal(await action(ticked, {...edit, amount:0}), null);
  const edited = await action(ticked, edit);
  assert.deepEqual(edited.timedEffects[0], {
    ...effect, name:'Lantern', amount:3, endsAt:effect.endsAt + 60, shared:true
  });
  assert.deepEqual(roomView(edited, false).timedEffects, [{id:effect.id, name:'Lantern', expired:false}]);
  const later = await action(edited, {kind:'advance-calendar', amount:1, unit:'hours'});
  const expired = await action(later, {...edit, amount:1});
  assert.equal(expired.timedEffects[0].expired, true);
  const deadline = expired.timedEffects[0].endsAt;
  const archived = await action(expired, {...edit, amount:2, unit:'days'});
  assert.equal(archived.timedEffects[0].endsAt, deadline);
  assert.equal(archived.timedEffects[0].expired, true);
  const earlier = await action(archived, {kind:'set-calendar', calendar:{...time, time:'12:45'}});
  assert.equal(earlier.timedEffects[0].expired, false);
  assert.equal(earlier.timedEffects[0].pending, undefined);
  const resumed = restoreRoom(serialiseRoom(archived), poiPaths);
  const restarted = await action(resumed, {kind:'set-time-effect', operation:'restart', id:effect.id});
  assert.equal(restarted.timedEffects[0].endsAt, deadline + 15 + 2 * 1440);
  assert.equal(restarted.timedEffects[0].expired, false);
  for (const candidate of [resumed, restarted]) {
    const remove = {kind:'set-time-effect', operation:'remove', id:effect.id};
    assert.equal(await action(candidate, remove, false), null);
    const removed = await action(candidate, remove);
    assert.deepEqual(roomView(removed, false).timedEffects ?? [], []);
    assert.deepEqual(restoreRoom(serialiseRoom(removed), poiPaths).timedEffects ?? [], []);
  }
  const legacy = await action(placed, {...add, amount:45, unit:'minutes'});
  const [old] = legacy.timedEffects;
  const renamed = await action(legacy, {...edit, id:old.id, amount:45, unit:'minutes'});
  assert.deepEqual(renamed.timedEffects[0], {...old, name:'Lantern'});
  assert.equal(await action(legacy, {...edit, id:old.id, amount:46, unit:'minutes'}), null);
});

test('indefinite effects survive time advances, restore and sharing, and can receive a deadline', async () => {
  const placed = await action(makeRoom(), {kind:'place-party', position, calendar:clock});
  const room = await action(placed, {kind:'set-time-effect', operation:'add', name:'Marked', unit:'indefinite'});
  const [{id}] = room.timedEffects;
  const shared = await action(room, {kind:'set-time-effect', operation:'share', id, shared:true});
  const advanced = await action(restoreRoom(serialiseRoom(shared), poiPaths), {kind:'advance-calendar', amount:30, unit:'days'});
  assert.equal(advanced.timedEffects[0].endsAt, null);
  const beforeStart = await action(advanced, {kind:'set-calendar', calendar:{...clock, time:'08:34'}});
  assert.deepEqual(roomView(beforeStart, false).timedEffects,
    [{id, name:'Marked', expired:false, pending:true, indefinite:true}]);
  assert.deepEqual(roomView(advanced, false).timedEffects, [{id, name:'Marked', expired:false, indefinite:true}]);
  const timed = await action(advanced, {kind:'set-time-effect', operation:'edit', id, name:'Marked', amount:2, unit:'hours'});
  const expired = await action(timed, {kind:'advance-calendar', amount:2, unit:'hours'});
  assert.equal(expired.timedEffects[0].expired, true);
});

test('explicit calendar climate is preserved on advance and hidden with a hidden calendar',async()=>{
 const {readVttCalendar,advanceVttCalendar,projectVttCalendar,compactVttCalendar}=await import('../src/vttCalendar.ts');
 const calendar=readVttCalendar({mode:'date-time',date:{year:100,month:1,day:1},time:'12:00',climate:'spring'});
 assert.equal(calendar.climate,'spring');assert.equal(advanceVttCalendar(calendar,24,'hours').climate,'spring');
 assert.equal(compactVttCalendar(calendar,'ru').climate,'Весна');
 assert.equal(projectVttCalendar({...calendar,parts:[]}),undefined);
 assert.equal(readVttCalendar({...calendar,climate:'invalid'}),undefined);
});
