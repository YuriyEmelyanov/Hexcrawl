import {advanceVttCalendar, VTT_TIME_UNITS, vttCalendarMinute, vttDurationMinutes, type VttCalendar, type VttTimeUnit} from './vttCalendar.ts';

export type PublicVttEffect = {id: string; name: string; expired: boolean; pending?: true; indefinite?: true};
export type VttEffectUnit = VttTimeUnit | 'indefinite';
export type VttTimedEffect = PublicVttEffect & {shared: boolean; startsAt?: number} & (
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
    const {id, name, amount, unit, endsAt, startsAt, shared, expired, pending} = row;
    if (unit === 'indefinite' ? amount !== null || endsAt !== null :
      !Number.isSafeInteger(amount) || amount <= 0 || !VTT_TIME_UNITS.includes(unit) ||
      !Number.isSafeInteger(endsAt) || endsAt < minMinute || endsAt > maxMinute) return;
    if (startsAt !== undefined && (!Number.isSafeInteger(startsAt) || startsAt < minMinute ||
      startsAt > maxMinute || (endsAt !== null && startsAt >= endsAt))) return;
    if (pending !== undefined && (pending !== true || expired)) return;
    ids.add(id);
    effects.push({id, name, amount, unit, endsAt, shared, expired,
      ...(startsAt !== undefined && {startsAt}), ...(pending && {pending})});
  }
  return effects;
}

function effectStart(effect: VttTimedEffect): number | undefined {
  if (effect.startsAt !== undefined || effect.endsAt === null) return effect.startsAt;
  // Older saves stored the duration and deadline but no separate start.
  const duration = vttDurationMinutes(effect.amount, effect.unit);
  if (duration !== undefined && effect.endsAt > minMinute) return Math.max(minMinute, effect.endsAt - duration);
}

function effectAtMinute(effect: VttTimedEffect, now: number | undefined): VttTimedEffect {
  if (now === undefined) return effect;
  const start = effectStart(effect);
  const expired = effect.endsAt === null ? effect.expired : now >= effect.endsAt;
  const pending = !expired && start !== undefined && now < start;
  if (expired === effect.expired && pending === Boolean(effect.pending)) return effect;
  const {pending: _pending, ...rest} = effect;
  return {...rest, expired, ...(pending && {pending:true})};
}

export function syncVttEffects(effects: VttTimedEffect[], calendar: VttCalendar | undefined): VttTimedEffect[] {
  const now = vttCalendarMinute(calendar);
  return now === undefined ? effects : effects.map(effect => effectAtMinute(effect, now));
}

export function editVttEffect(effect: VttTimedEffect, calendar: VttCalendar | undefined, name: unknown,
  amount: unknown, unit: unknown): VttTimedEffect | undefined {
  if (!validName(name)) return;
  const startsAt = effectStart(effect);
  const start = startsAt === undefined ? {} : {startsAt};
  if (unit === 'indefinite') return {...effect, ...start, name:name.trim(), amount:null, unit, endsAt:null};
  if (amount === effect.amount && unit === effect.unit) return {...effect, name:name.trim()};
  if (unit !== 'hours' && unit !== 'days' || calendar?.mode === 'date' && unit !== 'days') return;
  const duration = vttDurationMinutes(amount, unit);
  if (duration === undefined || duration > maxMinute - minMinute) return;
  const now = vttCalendarMinute(calendar);
  if (effect.unit === 'indefinite') {
    const endsAt = vttCalendarMinute(advanceVttCalendar(calendar, amount, unit));
    if (endsAt === undefined || now === undefined) return;
    const started = !effect.expired ? now : startsAt !== undefined && startsAt < now ? startsAt : undefined;
    return effectAtMinute({...effect, startsAt:started, name:name.trim(),
      amount:amount as number, unit, endsAt:effect.expired ? now : endsAt}, now);
  }
  const changed: VttTimedEffect = {...effect, ...start, name:name.trim(), amount:amount as number, unit};
  if (effect.expired) return changed;
  if (startsAt === undefined) return;
  const endsAt = startsAt + duration;
  if (endsAt > maxMinute) return;
  return effectAtMinute({...changed, endsAt}, now);
}

export function updateVttEffect(effects: VttTimedEffect[], calendar: VttCalendar | undefined, action: {
  operation?: string; id?: string; name?: unknown; amount?: unknown; unit?: unknown; shared?: unknown;
}): VttTimedEffect[] | undefined {
  const now = vttCalendarMinute(calendar);
  const start = now === undefined ? {} : {startsAt:now};
  if (action.operation === 'add') {
    if (!validName(action.name)) return;
    const base = {id:crypto.randomUUID(), name:action.name.trim(), shared:false, expired:false, ...start};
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
    if (effect.unit === 'indefinite') next = {...effect, ...start, expired:false};
    else {
      const endsAt = vttCalendarMinute(advanceVttCalendar(calendar, effect.amount, effect.unit));
      if (endsAt === undefined) return;
      next = {...effect, ...start, endsAt, expired:false};
    }
  } else return;
  return effects.map(item => item === effect ? next : item);
}

export function projectVttEffects(effects: VttTimedEffect[]): PublicVttEffect[] {
  return effects.filter(effect => effect.shared)
    .sort((a, b) => Number(a.expired || Boolean(a.pending)) - Number(b.expired || Boolean(b.pending)) ||
      (a.endsAt ?? Infinity) - (b.endsAt ?? Infinity))
    .map(({id, name, expired, pending, unit}) => ({id, name, expired,
      ...(pending && {pending}), ...(unit === 'indefinite' && {indefinite:true as const})}));
}
