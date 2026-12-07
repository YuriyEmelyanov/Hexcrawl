import {advanceVttCalendar, VTT_TIME_UNITS, vttCalendarMinute, vttDurationMinutes, type VttCalendar, type VttTimeUnit} from './vttCalendar.ts';

export type PublicVttEffect = {id: string; name: string; expired: boolean; indefinite?: true};
export type VttEffectUnit = VttTimeUnit | 'indefinite';
export type VttTimedEffect = PublicVttEffect & {shared: boolean} & (
  {amount: number; unit: VttTimeUnit; endsAt: number} |
  {amount: null; unit: 'indefinite'; endsAt: null}
);

const minMinute = vttCalendarMinute({mode:'date', date:{year:0, month:1, day:1}})!;
const maxMinute = vttCalendarMinute({mode:'date-time', date:{year:10_000, month:12, day:31}, time:'23:59'})!;
const validName = (name: unknown): name is string => typeof name === 'string' && Boolean(name.trim()) && name.length <= 120;

export function readVttTimedEffects(value: unknown): VttTimedEffect[] | undefined {
  if (!Array.isArray(value)) return;
  const effects: VttTimedEffect[] = [];
  const ids = new Set<string>();
  for (const row of value) {
    if (!row || typeof row.id !== 'string' || !/^[\da-f-]{36}$/.test(row.id) || ids.has(row.id) ||
        !validName(row.name) || typeof row.shared !== 'boolean' || typeof row.expired !== 'boolean') return;
    const {id, name, amount, unit, endsAt, shared, expired} = row;
    if (unit === 'indefinite' ? amount !== null || endsAt !== null :
      !Number.isSafeInteger(amount) || amount <= 0 || !VTT_TIME_UNITS.includes(unit) ||
      !Number.isSafeInteger(endsAt) || endsAt < minMinute || endsAt > maxMinute) return;
    ids.add(id);
    effects.push({id, name, amount, unit, endsAt, shared, expired});
  }
  return effects;
}

export function expireVttEffects(effects: VttTimedEffect[], calendar: VttCalendar | undefined): VttTimedEffect[] {
  const now = vttCalendarMinute(calendar);
  if (now === undefined) return effects;
  return effects.map(effect => effect.expired || effect.endsAt === null || effect.endsAt > now ? effect : {...effect, expired:true});
}

export function editVttEffect(effect: VttTimedEffect, calendar: VttCalendar | undefined, name: unknown,
  amount: unknown, unit: unknown): VttTimedEffect | undefined {
  if (!validName(name)) return;
  if (unit === 'indefinite') return {...effect, name:name.trim(), amount:null, unit, endsAt:null};
  if (amount === effect.amount && unit === effect.unit) return {...effect, name:name.trim()};
  if (unit !== 'hours' && unit !== 'days' || calendar?.mode === 'date' && unit !== 'days') return;
  const duration = vttDurationMinutes(amount, unit);
  if (duration === undefined || duration > maxMinute - minMinute) return;
  if (effect.unit === 'indefinite') {
    const endsAt = vttCalendarMinute(advanceVttCalendar(calendar, amount, unit));
    return endsAt === undefined ? undefined : {...effect, name:name.trim(), amount:amount as number, unit, endsAt};
  }
  const changed: VttTimedEffect = {...effect, name:name.trim(), amount:amount as number, unit};
  if (effect.expired) return changed;
  const startedAt = effect.endsAt - vttDurationMinutes(effect.amount, effect.unit)!;
  const endsAt = startedAt + duration;
  if (!Number.isSafeInteger(endsAt) || endsAt < minMinute || endsAt > maxMinute) return;
  const now = vttCalendarMinute(calendar);
  return {...changed, endsAt, expired:now !== undefined && endsAt <= now};
}

export function updateVttEffect(effects: VttTimedEffect[], calendar: VttCalendar | undefined, action: {
  operation?: string; id?: string; name?: unknown; amount?: unknown; unit?: unknown; shared?: unknown;
}): VttTimedEffect[] | undefined {
  if (action.operation === 'add') {
    if (!validName(action.name)) return;
    const base = {id:crypto.randomUUID(), name:action.name.trim(), shared:false, expired:false};
    if (action.unit === 'indefinite') return [...effects, {...base, amount:null, unit:'indefinite', endsAt:null}];
    const endsAt = vttCalendarMinute(advanceVttCalendar(calendar, action.amount, action.unit));
    if (endsAt === undefined) return;
    return [...effects, {...base, amount:action.amount as number, unit:action.unit as VttTimeUnit, endsAt}];
  }
  const effect = effects.find(item => item.id === action.id);
  if (!effect) return;
  if (action.operation === 'remove') return effects.filter(item => item !== effect);
  let next: VttTimedEffect;
  if (action.operation === 'share' && typeof action.shared === 'boolean') {
    next = {...effect, shared:action.shared};
  } else if (action.operation === 'edit') {
    const edited = editVttEffect(effect, calendar, action.name, action.amount, action.unit);
    if (!edited) return;
    next = edited;
  } else if (action.operation === 'restart' && effect.expired) {
    if (effect.unit === 'indefinite') next = {...effect, expired:false};
    else {
      const endsAt = vttCalendarMinute(advanceVttCalendar(calendar, effect.amount, effect.unit));
      if (endsAt === undefined) return;
      next = {...effect, endsAt, expired:false};
    }
  } else return;
  return effects.map(item => item === effect ? next : item);
}

export function projectVttEffects(effects: VttTimedEffect[]): PublicVttEffect[] {
  return effects.filter(effect => effect.shared)
    .sort((a, b) => Number(a.expired) - Number(b.expired) ||
      (a.endsAt ?? Infinity) - (b.endsAt ?? Infinity))
    .map(({id, name, expired, unit}) => ({id, name, expired, ...(unit === 'indefinite' && {indefinite:true as const})}));
}
