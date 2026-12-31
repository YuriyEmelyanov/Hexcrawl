export const VTT_CALENDAR_MODES = ['date-time', 'date', 'off'] as const;
export type VttCalendarMode = typeof VTT_CALENDAR_MODES[number];

export const VTT_CALENDAR_PARTS = ['date', 'year', 'time'] as const;
export type VttCalendarPart = typeof VTT_CALENDAR_PARTS[number];

type GameDate = {year: number; month: number; day: number};
export const VTT_CLIMATES=['winter','spring','autumn','summer','desert'] as const;
export type VttClimate=typeof VTT_CLIMATES[number];
export const VTT_CLIMATE_LABELS={winter:{ru:'Зима',en:'Winter'},spring:{ru:'Весна',en:'Spring'},autumn:{ru:'Осень',en:'Autumn'},summer:{ru:'Лето / тропики',en:'Summer / tropical'},desert:{ru:'Пустыня',en:'Desert'}} as const;
export const isVttClimate=(value:unknown):value is VttClimate=>VTT_CLIMATES.some(x=>x===value);
export const VILLAGE_CYCLE_GROWTH=['already','none','spending'] as const;
export type VillageCycleGrowth=typeof VILLAGE_CYCLE_GROWTH[number];
export type VillageCycleResult={home:string;day:number;growth:VillageCycleGrowth;previous:number;prosperity:number;die:number;event:number;detail:{ru:string;en:string};resultProsperity:number};
export type VttCalendarDisplay = {day?: number; month?: number; year?: number; time?: string; climate?:VttClimate};
export type VttCalendar = ({mode: 'off'} | {mode: 'date'; date: GameDate; keptTime?: string; hidden?: true; parts?: VttCalendarPart[]} |
  {mode: 'date-time'; date: GameDate; time: string; hidden?: true; parts?: VttCalendarPart[]}) & {climate?:VttClimate; villageCycleAnchor?:number; villageCycleOffset?:number; villageCycleLast?:VillageCycleResult};
export type VttCalendarDraft = {mode: VttCalendarMode; year: string; month: string; day: string; time: string};

export const VTT_CALENDAR_LABELS = {
  ru:{calendar:'Дата и время', 'date-time':'Дата и время', date:'Только дата', off:'Без даты и времени',
    day:'День', month:'Месяц', year:'Год', time:'Время', defer:'Отложить',
    invalidDate:'Укажите допустимую дату в году от 0 до 10 000.', invalidTime:'Укажите время от 00:00 до 23:59.'},
  en:{calendar:'Date and time', 'date-time':'Date and time', date:'Date only', off:'No date or time',
    day:'Day', month:'Month', year:'Year', time:'Time', defer:'Set later',
    invalidDate:'Enter a valid date in a year from 0 to 10,000.', invalidTime:'Enter a time from 00:00 to 23:59.'}
};

const months = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const leap = (year: number) => year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
const monthLength = (year: number, month: number) => month === 2 && leap(year) ? 29 : months[month - 1];
const twoDigits = (number: number) => String(number).padStart(2, '0');
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

function readGameDate(value: unknown): GameDate | undefined {
  if (!record(value)) return;
  const {year, month, day} = value;
  if (typeof year !== 'number' || !Number.isInteger(year) || year < 0 || year > 10_000 ||
      typeof month !== 'number' || !Number.isInteger(month) || month < 1 || month > 12 ||
      typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > monthLength(year, month)) return;
  return {year, month, day};
}

const validTime = (time: unknown): time is string => typeof time === 'string' && time.length === 5 &&
  /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);

export function readVttCalendar(value: unknown): VttCalendar | undefined {
  if (!record(value)) return;
  if(value.climate!==undefined&&!isVttClimate(value.climate))return;
  const climate=value.climate===undefined?{}:{climate:value.climate as VttClimate};
  if(value.villageCycleAnchor!==undefined&&!validVillageCycleAnchor(value.villageCycleAnchor))return;
  if(value.villageCycleOffset!==undefined&&(!Number.isSafeInteger(value.villageCycleOffset)||Math.abs(value.villageCycleOffset as number)>3661000||value.villageCycleAnchor===undefined))return;
  const last=value.villageCycleLast===undefined?undefined:readVillageCycleResult(value.villageCycleLast);
  if(value.villageCycleLast!==undefined&&(!last||value.villageCycleAnchor===undefined))return;
  const cycle={...(value.villageCycleAnchor!==undefined&&{villageCycleAnchor:value.villageCycleAnchor as number}),...(value.villageCycleOffset!==undefined&&{villageCycleOffset:value.villageCycleOffset as number}),...(last&&{villageCycleLast:last})};
  if (value.mode === 'off') return {mode:'off',...climate,...cycle};
  const date = readGameDate(value.date);
  if (!date) return;
  const parts = value.parts;
  if (parts !== undefined && (!Array.isArray(parts) || parts.some(part => !VTT_CALENDAR_PARTS.includes(part)))) return;
  const display = {...(value.hidden === true && {hidden:true as const}), ...(parts && {parts:[...new Set(parts)]}),...climate,...cycle};
  if (value.mode === 'date') {
    if (value.keptTime !== undefined && !validTime(value.keptTime)) return;
    return {mode:'date', date, ...(value.keptTime && {keptTime:value.keptTime}), ...display};
  }
  if (value.mode === 'date-time' && validTime(value.time)) return {mode:'date-time', date, time:value.time, ...display};
}

// Use the normalized authoritative calendar, not the room revision, as
// the conflict boundary for an explicit edit. Chat and hero updates may
// advance the room revision without changing what the GM is editing.
export function sameVttCalendar(a: VttCalendar | undefined, b: VttCalendar | undefined): boolean {
  return JSON.stringify(readVttCalendar(a)) === JSON.stringify(readVttCalendar(b));
}

export function randomVttCalendarDraft(random = Math.random): VttCalendarDraft {
  const year = Math.floor(random() * 10_001);
  let day = 1 + Math.floor(random() * (leap(year) ? 366 : 365));
  let month = 1;
  while (day > monthLength(year, month)) {
    day -= monthLength(year, month);
    month++;
  }
  const time = twoDigits(Math.floor(random() * 24)) + ':00';
  return {mode:'date-time', year:String(year), month:twoDigits(month), day:twoDigits(day), time};
}

export function initialVttCalendar(): VttCalendar {
  const {year, month, day, time} = randomVttCalendarDraft();
  return {mode:'date-time', date:{year:Number(year), month:Number(month), day:Number(day)}, time, parts:['date']};
}

export function calendarFromDraft(draft: VttCalendarDraft): {calendar?: VttCalendar; error?: 'invalidDate' | 'invalidTime'} {
  if (draft.mode === 'off') return {calendar:{mode:'off'}};
  const numbers = [draft.year, draft.month, draft.day];
  if (!numbers.every(value => /^\d+$/.test(value))) return {error:'invalidDate'};
  const [year, month, day] = numbers.map(Number);
  const date = readGameDate({year, month, day});
  if (!date) return {error:'invalidDate'};
  if (draft.mode === 'date') return {calendar:{mode:'date', date}};
  return validTime(draft.time) ? {calendar:{mode:'date-time', date, time:draft.time}} : {error:'invalidTime'};
}

export function formatVttCalendar(calendar: VttCalendar): string {
  if (calendar.mode === 'off') return '';
  const {day, month, year} = calendar.date;
  const date = [twoDigits(day), twoDigits(month), String(year).padStart(4, '0')].join('.');
  return calendar.mode === 'date-time' ? date + ' · ' + calendar.time : date;
}

export function visibleVttCalendarParts(calendar: VttCalendar | undefined): VttCalendarPart[] {
  if (!calendar || calendar.mode === 'off' || calendar.hidden) return [];
  return (calendar.parts ?? (calendar.mode === 'date-time' ? ['date', 'time'] : ['date']))
    .filter(part => part !== 'time' || calendar.mode === 'date-time') as VttCalendarPart[];
}

export function canToggleVttCalendarPart(calendar: VttCalendar | undefined, part: VttCalendarPart): boolean {
  return Boolean(calendar && calendar.mode !== 'off' &&
    (part !== 'time' || calendar.mode === 'date-time' || calendar.keptTime));
}

export function toggleVttCalendarPart(calendar: VttCalendar | undefined, part: VttCalendarPart): VttCalendar | undefined {
  if (!calendar || calendar.mode === 'off' || !canToggleVttCalendarPart(calendar, part)) return;
  const visible = visibleVttCalendarParts(calendar);
  const parts = visible.includes(part) ? visible.filter(value => value !== part) : [...visible, part];
  if (calendar.mode === 'date' && part === 'time' && calendar.keptTime) {
    return {mode:'date-time', date:calendar.date, time:calendar.keptTime, parts,...(calendar.climate&&{climate:calendar.climate}),...(calendar.villageCycleAnchor!==undefined&&{villageCycleAnchor:calendar.villageCycleAnchor}),...(calendar.villageCycleOffset!==undefined&&{villageCycleOffset:calendar.villageCycleOffset}),...(calendar.villageCycleLast&&{villageCycleLast:calendar.villageCycleLast})};
  }
  return {...calendar, parts, hidden:undefined};
}

export function compactVttCalendar(calendar: VttCalendar, language: 'ru' | 'en') {
  return compactVttCalendarDisplay(projectVttCalendar(calendar), language);
}

export function projectVttCalendar(calendar: VttCalendar | undefined): VttCalendarDisplay | undefined {
  if (!calendar) return;
  if(calendar.mode==='off')return;
  const parts = visibleVttCalendarParts(calendar);
  if (!parts.length) return;
  const {day, month, year} = calendar.date;
  return {
    ...(parts.includes('date') && {day, month}),
    ...(parts.includes('year') && {year}),
    ...(calendar.mode === 'date-time' && parts.includes('time') && {time:calendar.time}),
    ...(calendar.climate&&{climate:calendar.climate})
  };
}

export function compactVttCalendarDisplay(display: VttCalendarDisplay | undefined, language: 'ru' | 'en') {
  if (!display) return;
  const {day, month, year, time,climate} = display;
  const stamp = new Date(0);
  if (day !== undefined && month !== undefined) stamp.setUTCFullYear(2000, month - 1, day);
  return {
    date: day !== undefined && month !== undefined
      ? new Intl.DateTimeFormat(language, {day:'numeric', month:'short', timeZone:'UTC'}).format(stamp) : undefined,
    year: year === undefined ? undefined : String(year),
    time: time?.endsWith(':00') ? formatVttHour(Number(time.slice(0, 2))) : time,
    ...(climate&&{climate:VTT_CLIMATE_LABELS[climate]?.[language]})
  };
}

export const VTT_TIME_UNITS = ['minutes', 'hours', 'days'] as const;
export type VttTimeUnit = typeof VTT_TIME_UNITS[number];
const minutesPerUnit: Record<VttTimeUnit, number> = {minutes:1, hours:60, days:1440};

export function vttDurationMinutes(amount: unknown, unit: unknown): number | undefined {
  if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount <= 0 ||
      !VTT_TIME_UNITS.includes(unit as VttTimeUnit)) return;
  const minutes = amount * minutesPerUnit[unit as VttTimeUnit];
  return Number.isSafeInteger(minutes) ? minutes : undefined;
}

export function vttCalendarMinute(calendar: VttCalendar | undefined): number | undefined {
  if (!calendar || calendar.mode === 'off') return;
  const stamp = new Date(0);
  const {year, month, day} = calendar.date;
  stamp.setUTCFullYear(year, month - 1, day);
  const time = calendar.mode === 'date-time' ? calendar.time : calendar.keptTime ?? '00:00';
  const [hour, minute] = time.split(':').map(Number);
  stamp.setUTCHours(hour, minute);
  return stamp.getTime() / 60_000;
}

// Crows village cycles use elapsed calendar days, not real-time hours or
// a calendar jump. Store the anchor with the private authoritative calendar.
export const VILLAGE_CYCLE_DAYS=20;
export function vttCalendarDay(calendar:VttCalendar|undefined):number|undefined {
  const minute=vttCalendarMinute(calendar);
  return minute===undefined?undefined:Math.floor(minute/1440);
}
function validVillageCycleAnchor(value:unknown):value is number {
  return typeof value==='number'&&Number.isSafeInteger(value)&&
    value>=vttCalendarDay({mode:'date',date:{year:0,month:1,day:1}})!&&
    value<=vttCalendarDay({mode:'date',date:{year:10000,month:12,day:31}})!;
}
export function readVillageCycleResult(value:unknown):VillageCycleResult|undefined {
  if(!record(value))return;
  const {home,day,growth,previous,prosperity,die,event,detail,resultProsperity}=value;
  const int=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=min&&v<=max;
  if(typeof home!=='string'||!home.length||home.length>256||!validVillageCycleAnchor(day)||
    !VILLAGE_CYCLE_GROWTH.includes(growth as VillageCycleGrowth)||
    !int(previous,-10,10)||!int(prosperity,-10,10)||!int(resultProsperity,-10,10)||
    !int(die,1,10)||!int(event,-9,20)||event!==die+prosperity||
    !record(detail)||typeof detail.ru!=='string'||typeof detail.en!=='string'||
    detail.ru.length>2000||detail.en.length>2000)return;
  return {home,day,growth:growth as VillageCycleGrowth,previous,prosperity,die,event,detail:{ru:detail.ru,en:detail.en},resultProsperity};
}
export function anchorVttVillageCycle(calendar:VttCalendar|undefined):VttCalendar|undefined {
  if(!calendar||calendar.villageCycleAnchor!==undefined)return calendar;
  const day=vttCalendarDay(calendar);
  return day===undefined?calendar:{...calendar,villageCycleAnchor:day};
}
export function preserveVttVillageCycle(calendar:VttCalendar,prior:VttCalendar|undefined):VttCalendar {
  const {villageCycleAnchor:_incoming,villageCycleLast:_last,villageCycleOffset:_offset,...rest}=calendar;
  return prior?.villageCycleAnchor===undefined?rest:{...rest,villageCycleAnchor:prior.villageCycleAnchor,...(prior.villageCycleOffset!==undefined&&{villageCycleOffset:prior.villageCycleOffset}),...(prior.villageCycleLast&&{villageCycleLast:prior.villageCycleLast})};
}
export function villageCycleProgress(calendar:VttCalendar|undefined){
  const day=vttCalendarDay(calendar);
  if(day===undefined||calendar?.villageCycleAnchor===undefined)return undefined;
  const elapsed=Math.max(0,day-calendar.villageCycleAnchor+(calendar.villageCycleOffset??0));
  return {elapsed,progress:Math.min(VILLAGE_CYCLE_DAYS,elapsed),due:elapsed>=VILLAGE_CYCLE_DAYS,overdue:Math.max(0,elapsed-VILLAGE_CYCLE_DAYS)};
}
// Manual progress is separate from the date and cycle identity. A correction
// must not reset institution stock/claims keyed to the cycle's anchor.
export function adjustVttVillageCycle(calendar:VttCalendar|undefined,delta:unknown):VttCalendar|undefined {
  const day=vttCalendarDay(calendar),progress=villageCycleProgress(calendar);
  if(!calendar||calendar.villageCycleAnchor===undefined||day===undefined||!progress||(delta!==1&&delta!==-1))return;
  const target=progress.elapsed+delta;if(target<0)return;
  const offset=target-(day-calendar.villageCycleAnchor);
  if(!Number.isSafeInteger(offset)||Math.abs(offset)>3661000)return;
  return {...calendar,villageCycleOffset:offset};
}
export function completeVttVillageCycle(calendar:VttCalendar|undefined):VttCalendar|undefined {
  if(!calendar||calendar.villageCycleAnchor===undefined||!villageCycleProgress(calendar)?.due)return;
  if(!validVillageCycleAnchor(calendar.villageCycleAnchor+VILLAGE_CYCLE_DAYS))return;
  return {...calendar,villageCycleAnchor:calendar.villageCycleAnchor+VILLAGE_CYCLE_DAYS};
}

export function advanceVttCalendar(calendar: VttCalendar | undefined, amount: unknown, unit: unknown): VttCalendar | undefined {
  const duration = vttDurationMinutes(amount, unit);
  if (!calendar || calendar.mode === 'off' || duration === undefined || (calendar.mode === 'date' && unit !== 'days')) return;
  const minute = vttCalendarMinute(calendar)! + duration;
  const stamp = new Date(minute * 60_000);
  const date = readGameDate({year:stamp.getUTCFullYear(), month:stamp.getUTCMonth() + 1, day:stamp.getUTCDate()});
  if (!date) return;
  return calendar.mode === 'date' ? {...calendar, date}
    : {...calendar, date, time:twoDigits(stamp.getUTCHours()) + ':' + twoDigits(stamp.getUTCMinutes())};
}

export function vttCalendarDraft(calendar: VttCalendar | undefined): VttCalendarDraft {
  if (!calendar || calendar.mode === 'off') return randomVttCalendarDraft();
  const {year, month, day} = calendar.date;
  return {mode:calendar.mode, year:String(year), month:twoDigits(month), day:twoDigits(day),
    time:calendar.mode === 'date-time' ? calendar.time : calendar.keptTime ?? '12:00'};
}

export function stepVttCalendarDraft(draft: VttCalendarDraft, field: 'day' | 'month' | 'year' | 'hour' | 'minute', increment: number): VttCalendarDraft {
  const {year, month, day} = {year:Number(draft.year), month:Number(draft.month), day:Number(draft.day)};
  if (field === 'hour' || field === 'minute') {
    const [hour, minute] = draft.time.split(':').map(Number);
    const wrap = (value: number, size: number) => ((value % size) + size) % size;
    return {...draft, time:twoDigits(field === 'hour' ? wrap(hour + increment, 24) : hour) + ':' +
      twoDigits(field === 'minute' ? wrap(minute + increment, 60) : minute)};
  }
  const stamp = new Date(0);
  stamp.setUTCFullYear(year, month - 1, field === 'day' ? day + increment : 1);
  if (field === 'month') stamp.setUTCMonth(stamp.getUTCMonth() + increment);
  if (field === 'year') stamp.setUTCFullYear(stamp.getUTCFullYear() + increment);
  const nextYear = stamp.getUTCFullYear(), nextMonth = stamp.getUTCMonth() + 1;
  if (nextYear < 0 || nextYear > 10_000) return draft;
  return {...draft, year:String(nextYear), month:twoDigits(nextMonth),
    day:twoDigits(field === 'day' ? stamp.getUTCDate() : Math.min(day, monthLength(nextYear, nextMonth)))};
}

export function formatVttHour(hour: number) {
  return `${hour % 12 || 12} ${hour < 12 ? 'am' : 'pm'}`;
}
