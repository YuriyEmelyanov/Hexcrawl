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

export function readCampRest(value) {
  if (value === undefined) return;
  if (!requestIdPattern.test(value?.id) || !validPosition(value.position) ||
      !['proposed','completed','cancelled'].includes(value.phase)) throw Error('Invalid saved camp rest');
  const {id,phase} = value;
  const position = {q:value.position.q,r:value.position.r};
  if (phase !== 'completed') return {id,phase,position};
  if (typeof value.time !== 'string' || value.time.length > 35 || !Number.isSafeInteger(value.at) || value.at < 0 ||
      !Array.isArray(value.provisions) || value.provisions.length > 1000 ||
      !value.provisions.every(row => requestIdPattern.test(row?.hero) && typeof row.ate === 'boolean')) {
    throw Error('Invalid saved camp rest result');
  }
  return {id,phase,position,at:value.at,time:value.time,provisions:value.provisions.map(({hero,ate})=>({hero,ate}))};
}

function plannedProvisions(room) {
  if (room.state.mapMode !== 'crows') return [];
  const away = new Set((room.expedition?.profiles ?? []).filter(hero=>hero.away).map(hero=>hero.id));
  const inventory = room.inventory?.entries ?? [];
  return (room.heroCards ?? []).filter(hero=>!away.has(hero.id)).map(hero=>{
    const ration = inventory.find(item=>item.holder===hero.id && item.quantity>0 &&
      personalRationNames.has(item.name.trim().toLowerCase()));
    return {hero:hero.id, name:hero.name, entryId:ration?.id};
  });
}

export function campRestView(room, master) {
  if (!room.state.position) return;
  const camp = room.campRest;
  const current = camp?.phase==='proposed' && !samePosition(room.state.position,camp.position)
    ? undefined : camp;
  if (!master) return {phase:current?.phase ?? 'idle'};
  const calendarMode = room.calendar?.mode ?? 'off';
  return {
    phase:current?.phase ?? 'idle',
    id:current?.id,
    position:room.state.position,
    calendarMode,
    ...(calendarMode==='date-time' && {time:room.calendar.time}),
    rations:plannedProvisions(room).map(({name,entryId})=>({name,planned:Boolean(entryId)})),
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
    return {...room,campRest:{id:action.id,position,phase:'proposed'},state:nextPlaybackRevision(room.state)};
  }
  if (!master || camp?.id !== action.id) return null;
  if (action.op==='cancel' && camp.phase==='cancelled' || action.op==='confirm' && camp.phase==='completed') return room;
  if (camp.phase!=='proposed' || !samePosition(position,camp.position) || action.revision!==room.state.revision) return null;
  if (action.op==='cancel') {
    return {...room,campRest:{...camp,phase:'cancelled'},state:nextPlaybackRevision(room.state)};
  }

  // This branch checkpoint supports the explicitly disabled-check path. It
  // must not report a successful night when unresolved rules were requested.
  if (action.op!=='confirm' || action.withoutChecks!==true || typeof action.nextDate!=='boolean') return null;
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
