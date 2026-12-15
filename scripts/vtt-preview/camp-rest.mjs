import {campCheckIds} from '../../src/campRestPlan.ts';
import {advanceVttCalendar} from '../../src/vttCalendar.ts';
import {syncVttEffects} from '../../src/vttTimedEffects.ts';
import {nextPlaybackRevision} from './room.mjs';

const requestIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const personalRationNames = new Set(['ration','rations','рацион','рационы']);

function validPosition(point) {
  return Number.isSafeInteger(point?.q) && Number.isSafeInteger(point?.r);
}

function samePosition(a,b) {
  return a?.q === b?.q && a?.r === b?.r;
}

function defaultCampPlan() {
  return {shelter:'unknown',watchers:[],watchHours:2,checks:{
    encounter:{enabled:true,audience:'gm'},
    miasma:{enabled:true,audience:'gm'}
  }};
}

function readCampPlan(value) {
  if (!['unknown','sheltered','exposed'].includes(value?.shelter) ||
      !Array.isArray(value.watchers) || value.watchers.length > 1000 ||
      !value.watchers.every(id=>requestIdPattern.test(id)) || new Set(value.watchers).size!==value.watchers.length ||
      !Number.isSafeInteger(value.watchHours) || value.watchHours<1 || value.watchHours>24) return null;
  const checks = {};
  for (const id of campCheckIds) {
    const config = value.checks?.[id];
    if (typeof config?.enabled !== 'boolean' || !['gm','all'].includes(config.audience)) return null;
    checks[id] = {enabled:config.enabled,audience:config.audience};
  }
  return {shelter:value.shelter,watchers:[...value.watchers],watchHours:value.watchHours,checks};
}

export function readCampRest(value) {
  if (value === undefined) return;
  if (!requestIdPattern.test(value?.id) || !validPosition(value.position) ||
      !['proposed','completed','cancelled'].includes(value.phase)) throw Error('Invalid saved camp rest');
  const {id,phase} = value;
  const plan = value.plan === undefined ? defaultCampPlan() : readCampPlan(value.plan);
  if (!plan) throw Error('Invalid saved camp plan');
  const position = {q:value.position.q,r:value.position.r};
  if (phase !== 'completed') return {id,phase,position,plan};
  if (typeof value.time !== 'string' || value.time.length > 35 || !Number.isSafeInteger(value.at) || value.at < 0 ||
      !Array.isArray(value.provisions) || value.provisions.length > 1000 ||
      !value.provisions.every(row => requestIdPattern.test(row?.hero) && typeof row.ate === 'boolean')) {
    throw Error('Invalid saved camp rest result');
  }
  return {id,phase,position,plan,at:value.at,time:value.time,provisions:value.provisions.map(({hero,ate})=>({hero,ate}))};
}

function activeHeroes(room) {
  const away = new Set((room.expedition?.profiles ?? []).filter(hero=>hero.away).map(hero=>hero.id));
  return (room.heroCards ?? []).filter(hero=>!away.has(hero.id));
}

function plannedProvisions(room) {
  if (room.state.mapMode !== 'crows') return [];
  const inventory = room.inventory?.entries ?? [];
  return activeHeroes(room).map(hero=>{
    const ration = inventory.find(item=>item.holder===hero.id && item.quantity>0 &&
      personalRationNames.has(item.name.trim().toLowerCase()));
    return {hero:hero.id, name:hero.name, entryId:ration?.id};
  });
}

export function campRestView(room, controlled) {
  if (!room.state.position) return;
  const camp = room.campRest;
  const current = camp?.phase==='proposed' && !samePosition(room.state.position,camp.position)
    ? undefined : camp;
  const phase = current?.phase ?? 'idle';
  const provisions = plannedProvisions(room);
  const own = controlled && new Set(controlled.map(hero=>hero.id));
  const rations = (own ? provisions.filter(row=>own.has(row.hero)) : provisions)
    .map(({name,entryId})=>({name,planned:Boolean(entryId)}));
  if (own) {
    return {phase,...(phase==='proposed' && rations.length>0 && {rations})};
  }

  const participants = activeHeroes(room).map(({id,name})=>({id,name}));
  const active = new Set(participants.map(hero=>hero.id));
  const plan = current?.plan;
  const calendarMode = room.calendar?.mode ?? 'off';
  return {
    phase,
    id:current?.id,
    position:room.state.position,
    calendarMode,
    ...(calendarMode==='date-time' && {time:room.calendar.time}),
    rations,
    ...(phase==='proposed' && plan && {participants, plan:{...plan,watchers:plan.watchers.filter(id=>active.has(id))}}),
    ...(current?.phase==='completed' && {result:{
      time:current.time,
      spent:current.provisions.filter(hero=>hero.ate).length,
      missing:current.provisions.filter(hero=>!hero.ate).map(row=>
        room.heroCards?.find(hero=>hero.id===row.hero)?.name).filter(Boolean)
    }})
  };
}

export function changeCampRest(room, action, master) {
  const camp = room.campRest;
  const position = room.state.position;
  if (!validPosition(position) || !requestIdPattern.test(action.id)) return null;
  if (action.op === 'propose') {
    if (camp?.id === action.id || camp?.phase==='proposed' && samePosition(position,camp.position)) return room;
    return {...room,campRest:{id:action.id,position,phase:'proposed',plan:defaultCampPlan()},state:nextPlaybackRevision(room.state)};
  }
  if (!master || camp?.id !== action.id) return null;
  if (action.op==='cancel' && camp.phase==='cancelled' || action.op==='confirm' && camp.phase==='completed') return room;
  if (camp.phase!=='proposed' || !samePosition(position,camp.position) || action.revision!==room.state.revision) return null;
  if (action.op==='cancel') {
    return {...room,campRest:{...camp,phase:'cancelled'},state:nextPlaybackRevision(room.state)};
  }

  if (action.op==='plan') {
    const plan = readCampPlan(action.plan);
    if (!plan) return null;
    const active = new Set(activeHeroes(room).map(hero=>hero.id));
    if (plan.watchers.some(id=>!active.has(id))) return null;
    return {...room,campRest:{...camp,plan},state:nextPlaybackRevision(room.state)};
  }

  // This implementation permits the no-check path until the rule modules
  // can provide committed encounter and recovery results.
  if (action.op!=='confirm' || typeof action.nextDate!=='boolean' ||
      (room.state.mapMode==='crows' && campCheckIds.some(id=>camp.plan?.checks[id].enabled))) return null;
  const hours = room.state.mapMode==='crows' ? 6 : action.hours;
  if (!Number.isSafeInteger(hours) || hours<1 || hours>24) return null;
  const calendar = room.calendar;
  const after = calendar?.mode==='date-time' ? advanceVttCalendar(calendar,hours,'hours')
    : calendar?.mode==='date' && action.nextDate ? advanceVttCalendar(calendar,1,'days') : calendar;
  if (calendar && !after) return null;

  const plan = plannedProvisions(room);
  const spend = new Set(plan.map(row=>row.entryId).filter(Boolean));
  const inventory = spend.size ? {...room.inventory,entries:room.inventory.entries.map(row=>
    spend.has(row.id) ? {...row,quantity:row.quantity-1} : row)} : room.inventory;
  const timedEffects = after && room.timedEffects ? syncVttEffects(room.timedEffects,after) : room.timedEffects;
  const time = after?.mode==='date-time' ? after.time : '';
  return {...room,calendar:after,inventory,timedEffects,state:nextPlaybackRevision(room.state),
    campRest:{...camp,phase:'completed',time,at:Date.now(),provisions:plan.map(({hero,entryId})=>({hero,ate:Boolean(entryId)}))}};
}
