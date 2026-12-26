import {projectVttCalendar, readVttCalendar, preserveVttVillageCycle} from '../../src/vttCalendar.ts';

const pointId = /^(?:[\da-f-]{36}|legacy:poi:[\w,.:-]{1,140})$/;
const coord = ({q,r}) => `${q},${r}`;
const text = (value, limit) => typeof value === 'string' && value.length <= limit && value.trim() ? value : undefined;

export function readHistoryContext(value) {
  const parsedCalendar = readVttCalendar(value?.calendar);
  // History needs only event date/time and display parts, not a copy of the
  // authoritative village-cycle anchor/result on every ordinary roll.
  const calendar=parsedCalendar&&preserveVttVillageCycle(parsedCalendar,undefined);
  const name = text(value?.actor?.name,32);
  const role = ['master','player','system'].includes(value?.actor?.role) ? value.actor.role : undefined;
  const actor = role && {role,...(name && {name}),
    ...(Number.isSafeInteger(value.actor.number) && value.actor.number > 0 && value.actor.number <= 10000 && {number:value.actor.number})};
  const places = (Array.isArray(value?.places) ? value.places : []).slice(0,200).flatMap(place => {
    if (!Number.isSafeInteger(place?.q) || !Number.isSafeInteger(place.r)) return [];
    const names = (Array.isArray(place.names) ? place.names : []).slice(0,20)
      .filter(item => typeof item?.id === 'string' && pointId.test(item.id) && text(item.name,160))
      .map(({id,name,localized}) => {
        const ru = text(localized?.ru,160);
        const en = text(localized?.en,160);
        return {id,name,...(ru && en && {localized:{ru,en}})};
      });
    return [{q:place.q,r:place.r,guest:place.guest === true,names}];
  });
  return {...(calendar && calendar.mode !== 'off' && {calendar}), ...(actor && {actor}),...(places.length && {places})};
}

// Player numbering travels with the event. Chat profile names are local
// presentation data, even in a master-only recovery file.
export function historyEntryForBackup(entry) {
  const actor = entry.context?.actor;
  if (!actor) return entry;
  const {role, number} = actor;
  return {...entry, context:{...entry.context, actor:{role, ...(number !== undefined && {number})}}};
}

export function dateOfHistory(calendar, master, current) {
  if (!calendar || calendar.mode === 'off' || !projectVttCalendar(calendar)?.day) return '';
  const allowed = master ? {day:calendar.date.day,month:calendar.date.month,year:calendar.date.year} : projectVttCalendar(calendar);
  if (!allowed?.day || !allowed.month || (!master && !projectVttCalendar(current)?.day)) return '';
  const day = [allowed.day,allowed.month].map(n => String(n).padStart(2,'0')).join('.');
  return allowed.year !== undefined && (master || projectVttCalendar(current)?.year !== undefined)
    ? `${day}.${String(allowed.year).padStart(4,'0')}` : day;
}

function actorLabels(actor) {
  if (actor?.role === 'master') return ['Ведущий','GM'];
  if (actor?.role === 'system') return ['Отряд','Party'];
  return ['Игрок','Player'].map(label => actor?.number ? `${label} ${actor.number}` : label);
}

export function historyPage(rows, before, kind, field, query, limit = 30) {
  const pattern = query.trim().normalize('NFC').toLowerCase();
  const contains = value => value.normalize('NFC').toLowerCase().includes(pattern);
  const matching = rows.filter(row => {
    if (kind !== 'all' && row.kind !== kind) return false;
    if (!pattern) return true;
    const matches = key => field === 'any' || field === key;
    if (matches('date') && row.date && contains(row.date)) return true;
    const opponent=row.opponentAction;
    if(matches('actor')&&opponent&&Object.values(opponent.actor).some(contains))return true;
    if(field==='any'&&row.restEvent&&Object.values(row.restEvent.text).some(contains))return true;
    if(field==='any'&&opponent&&[...Object.values(opponent.action),...Object.values(opponent.effect)].some(contains))return true;
    if (matches('actor') && row.actor && (row.actor.name ? contains(row.actor.name) : actorLabels(row.actor).some(contains))) return true;
    if (field === 'any' && (row.rolls?.some(roll => contains(roll.formula)) ||
        row.reference && (contains(row.reference.formula) || row.reference.text && contains(row.reference.text)))) return true;
    const coordinates = pattern.replace(/\s/g,'').replace(/^\((.*)\)$/,'$1');
    return matches('place') && row.places.some(place => (coordinates && coord(place).includes(coordinates)) ||
      place.names.some(contains) || place.aliases?.some(contains));
  });
  matching.sort((a,b) => (b.at ?? -1) - (a.at ?? -1) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
  const cursor = before === null ? -1 : matching.findIndex(row => row.id === before);
  if (before !== null && cursor < 0) return {rows:[],before:null};
  const page = matching.slice(cursor + 1,cursor + 1 + limit);
  return {rows:page.map(row => ({...row,places:row.places.map(({aliases: _aliases, ...place}) => place)})),
    before:cursor + 1 + limit < matching.length ? page.at(-1).id : null};
}

export function historyPlaceSuggestions(rows) {
  const places = new Set();
  for (const row of rows) {
    for (const place of row.places) {
      for (const name of place.names) {
        places.add(name);
        if (places.size === 5) return [...places];
      }
    }
  }
  return [...places];
}
