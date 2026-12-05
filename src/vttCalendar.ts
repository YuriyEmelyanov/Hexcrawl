export const VTT_CALENDAR_MODES = ['date-time', 'date', 'off'] as const;
export type VttCalendarMode = typeof VTT_CALENDAR_MODES[number];

type GameDate = {year: number; month: number; day: number};
export type VttCalendar = {mode: 'off'} | {mode: 'date'; date: GameDate; hidden?: true} |
  {mode: 'date-time'; date: GameDate; time: string; hidden?: true};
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
  const hidden = value.hidden === true ? {hidden:true as const} : {};
  if (value.mode === 'date') return {mode:'date', date, ...hidden};
  if (value.mode === 'date-time' && validTime(value.time)) return {mode:'date-time', date, time:value.time, ...hidden};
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

export function compactVttCalendar(calendar: VttCalendar, language: 'ru' | 'en') {
  if (calendar.mode === 'off' || calendar.hidden) return;
  const {day, month, year} = calendar.date;
  const stamp = new Date(0);
  stamp.setUTCFullYear(year, month - 1, day);
  return {
    date: new Intl.DateTimeFormat(language, {day:'numeric', month:'short', timeZone:'UTC'}).format(stamp),
    time: calendar.mode === 'date-time' ? formatVttHour(Number(calendar.time.slice(0, 2))) : undefined
  };
}

export function vttCalendarDraft(calendar: VttCalendar | undefined): VttCalendarDraft {
  if (!calendar || calendar.mode === 'off') return randomVttCalendarDraft();
  const {year, month, day} = calendar.date;
  return {mode:calendar.mode, year:String(year), month:twoDigits(month), day:twoDigits(day),
    time:calendar.mode === 'date-time' ? calendar.time : '12:00'};
}

export function stepVttCalendarDraft(draft: VttCalendarDraft, field: 'day' | 'month' | 'year' | 'hour' | 'minute', increment: number): VttCalendarDraft {
  const {year, month, day} = {year:Number(draft.year), month:Number(draft.month), day:Number(draft.day)};
  if (field === 'hour' || field === 'minute') {
    const [hour, minute] = draft.time.split(':').map(Number);
    const wrap = (value: number, size: number) => ((value % size) + size) % size;
    return {...draft, time:twoDigits(field === 'hour' ? wrap(hour + increment, 24) : hour) + ':' +
      twoDigits(field === 'minute' ? wrap(minute + increment, 60) : 0)};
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

export const VTT_HOURS = Array.from({length:24}, (_, hour) => ({
  value:twoDigits(hour) + ':00', label:formatVttHour(hour)
}));
