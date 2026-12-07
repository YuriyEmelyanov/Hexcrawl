export const VTT_CALENDAR_MODES = ['date-time', 'date', 'off'] as const;
export type VttCalendarMode = typeof VTT_CALENDAR_MODES[number];

export const VTT_CALENDAR_PARTS = ['date', 'year', 'time'] as const;
export type VttCalendarPart = typeof VTT_CALENDAR_PARTS[number];

type GameDate = {year: number; month: number; day: number};
export type VttCalendarDisplay = {day?: number; month?: number; year?: number; time?: string};
export type VttCalendar = {mode: 'off'} | {mode: 'date'; date: GameDate; keptTime?: string; hidden?: true; parts?: VttCalendarPart[]} |
  {mode: 'date-time'; date: GameDate; time: string; hidden?: true; parts?: VttCalendarPart[]};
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
  if (value.mode === 'off') return {mode:'off'};
  const date = readGameDate(value.date);
  if (!date) return;
  const parts = value.parts;
  if (parts !== undefined && (!Array.isArray(parts) || parts.some(part => !VTT_CALENDAR_PARTS.includes(part)))) return;
  const display = {...(value.hidden === true && {hidden:true as const}), ...(parts && {parts:[...new Set(parts)]})};
  if (value.mode === 'date') {
    if (value.keptTime !== undefined && !validTime(value.keptTime)) return;
    return {mode:'date', date, ...(value.keptTime && {keptTime:value.keptTime}), ...display};
  }
  if (value.mode === 'date-time' && validTime(value.time)) return {mode:'date-time', date, time:value.time, ...display};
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
    return {mode:'date-time', date:calendar.date, time:calendar.keptTime, parts};
  }
  return {...calendar, parts, hidden:undefined};
}

export function compactVttCalendar(calendar: VttCalendar, language: 'ru' | 'en') {
  return compactVttCalendarDisplay(projectVttCalendar(calendar), language);
}

export function projectVttCalendar(calendar: VttCalendar | undefined): VttCalendarDisplay | undefined {
  if (!calendar || calendar.mode === 'off') return;
  const parts = visibleVttCalendarParts(calendar);
  if (!parts.length) return;
  const {day, month, year} = calendar.date;
  return {
    ...(parts.includes('date') && {day, month}),
    ...(parts.includes('year') && {year}),
    ...(calendar.mode === 'date-time' && parts.includes('time') && {time:calendar.time})
  };
}

export function compactVttCalendarDisplay(display: VttCalendarDisplay | undefined, language: 'ru' | 'en') {
  if (!display) return;
  const {day, month, year, time} = display;
  const stamp = new Date(0);
  if (day !== undefined && month !== undefined) stamp.setUTCFullYear(2000, month - 1, day);
  return {
    date: day !== undefined && month !== undefined
      ? new Intl.DateTimeFormat(language, {day:'numeric', month:'short', timeZone:'UTC'}).format(stamp) : undefined,
    year: year === undefined ? undefined : String(year),
    time: time?.endsWith(':00') ? formatVttHour(Number(time.slice(0, 2))) : time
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
