import {advanceVttCalendar, VTT_TIME_UNITS, vttCalendarMinute, type VttCalendar, type VttTimeUnit} from './vttCalendar.ts';

export type PublicVttEffect = {id: string; name: string; expired: boolean};
export type VttTimedEffect = PublicVttEffect & {
  amount: number;
  unit: VttTimeUnit;
  endsAt: number;
  shared: boolean;
};

const minMinute = vttCalendarMinute({mode:'date', date:{year:0, month:1, day:1}})!;
const maxMinute = vttCalendarMinute({mode:'date-time', date:{year:10_000, month:12, day:31}, time:'23:59'})!;
const validName = (name: unknown): name is string => typeof name === 'string' && Boolean(name.trim()) && name.length <= 120;

export function readVttTimedEffects(value: unknown): VttTimedEffect[] | undefined {
  if (!Array.isArray(value)) return;
  const effects: VttTimedEffect[] = [];
  const ids = new Set<string>();
  for (const row of value) {
    if (!row || typeof row.id !== 'string' || !/^[\da-f-]{36}$/.test(row.id) || ids.has(row.id) ||
        !validName(row.name) || !Number.isSafeInteger(row.amount) || row.amount <= 0 ||
        !VTT_TIME_UNITS.includes(row.unit) || !Number.isSafeInteger(row.endsAt) ||
        row.endsAt < minMinute || row.endsAt > maxMinute ||
        typeof row.shared !== 'boolean' || typeof row.expired !== 'boolean') return;
    const {id, name, amount, unit, endsAt, shared, expired} = row;
    ids.add(id);
    effects.push({id, name, amount, unit, endsAt, shared, expired});
  }
  return effects;
}

export function expireVttEffects(effects: VttTimedEffect[], calendar: VttCalendar | undefined): VttTimedEffect[] {
  const now = vttCalendarMinute(calendar);
  if (now === undefined) return effects;
  return effects.map(effect => effect.expired || effect.endsAt > now ? effect : {...effect, expired:true});
}

export function updateVttEffect(effects: VttTimedEffect[], calendar: VttCalendar | undefined, action: {
  operation?: string; id?: string; name?: unknown; amount?: unknown; unit?: unknown; shared?: unknown;
}): VttTimedEffect[] | undefined {
  if (action.operation === 'add') {
    if (!validName(action.name)) return;
    const endsAt = vttCalendarMinute(advanceVttCalendar(calendar, action.amount, action.unit));
    if (endsAt === undefined) return;
    return [...effects, {id:crypto.randomUUID(), name:action.name.trim(), amount:action.amount as number,
      unit:action.unit as VttTimeUnit, endsAt, shared:false, expired:false}];
  }
  const effect = effects.find(item => item.id === action.id);
  if (!effect) return;
  let next: VttTimedEffect;
  if (action.operation === 'share' && typeof action.shared === 'boolean') {
    next = {...effect, shared:action.shared};
  } else if (action.operation === 'restart' && effect.expired) {
    const endsAt = vttCalendarMinute(advanceVttCalendar(calendar, effect.amount, effect.unit));
    if (endsAt === undefined) return;
    next = {...effect, endsAt, expired:false};
  } else return;
  return effects.map(item => item === effect ? next : item);
}

export function projectVttEffects(effects: VttTimedEffect[]): PublicVttEffect[] {
  return effects.filter(effect => effect.shared).map(({id, name, expired}) => ({id, name, expired}));
}
