import {useState} from 'react';
import {advanceVttCalendar, calendarFromDraft, formatVttCalendar, vttCalendarDraft,
  VTT_CALENDAR_LABELS, type VttCalendar, type VttCalendarDraft, type VttTimeUnit} from './vttCalendar';
import type {PublicVttEffect, VttTimedEffect} from './vttTimedEffects';

type Language = 'ru' | 'en';
type SendCommand = (kind: string, options: Record<string, unknown>) => Promise<boolean | undefined>;
const vocabulary = {
  ru:{advance:'Продвинуть время', now:'Игровое время', set:'Установить вручную', amount:'Интервал', unit:'Единица времени',
    minutes:'Минуты', hours:'Часы', days:'Сутки', apply:'Применить', save:'Сохранить', cancel:'Отмена', effect:'Эффект',
    effects:'Эффекты', duration:'Длительность', add:'Добавить эффект', expired:'Истёк', active:'Действует',
    share:'Показать игрокам', restart:'Запустить заново', invalid:'Укажите положительный целый интервал в пределах календаря.'},
  en:{advance:'Advance time', now:'Game time', set:'Set manually', amount:'Interval', unit:'Time unit',
    minutes:'Minutes', hours:'Hours', days:'Days', apply:'Apply', save:'Save', cancel:'Cancel', effect:'Effect',
    effects:'Effects', duration:'Duration', add:'Add effect', expired:'Expired', active:'Active',
    share:'Show players', restart:'Restart', invalid:'Enter a positive whole interval within the calendar.'}
};
const allUnits: VttTimeUnit[] = ['minutes', 'hours', 'days'];

function durationInput(label: string, units: VttTimeUnit[], labels: typeof vocabulary[Language], amount: string,
  setAmount: (value: string) => void, unit: VttTimeUnit, setUnit: (value: VttTimeUnit) => void) {
  return <>
    <label>{label}<input type="number" min="1" step="1" required value={amount}
      onChange={event => setAmount(event.currentTarget.value)}/></label>
    <label>{labels.unit}<select value={unit} onChange={event => setUnit(event.currentTarget.value as VttTimeUnit)}>
      {units.map(value => <option key={value} value={value}>{labels[value]}</option>)}
    </select></label>
  </>;
}

function effectDeadline(effect: VttTimedEffect) {
  const stamp = new Date(effect.endsAt * 60_000);
  const date = {year:stamp.getUTCFullYear(), month:stamp.getUTCMonth() + 1, day:stamp.getUTCDate()};
  const time = stamp.toISOString().split('T')[1].slice(0, 5);
  return formatVttCalendar(effect.unit === 'days' ? {mode:'date', date} : {mode:'date-time', date, time});
}

export function VttPublicEffects({effects, language}: {effects?: PublicVttEffect[]; language: Language}) {
  if (!effects?.length) return null;
  const labels = vocabulary[language];
  return <section className="vtt-time-public" aria-label={labels.effects}>
    <ul>{effects.map(effect => <li key={effect.id}><span>{effect.name}</span>
      <small>{effect.expired ? labels.expired : labels.active}</small></li>)}</ul>
  </section>;
}

export function VttTimeControls({calendar, effects, revision, language, disabled, send}: {
  calendar?: VttCalendar; effects?: VttTimedEffect[]; revision?: number; language: Language; disabled: boolean; send: SendCommand;
}) {
  const labels = vocabulary[language];
  const dates = VTT_CALENDAR_LABELS[language];
  const [interval, setInterval] = useState('1');
  const [intervalUnit, setIntervalUnit] = useState<VttTimeUnit>('hours');
  const [name, setName] = useState('');
  const [duration, setDuration] = useState('1');
  const [durationUnit, setDurationUnit] = useState<VttTimeUnit>('minutes');
  const [manual, setManual] = useState<{draft:VttCalendarDraft; revision?:number}>();
  const [error, setError] = useState<'advance' | 'effect'>();
  const active = calendar && calendar.mode !== 'off' ? calendar : undefined;
  const units = active?.mode === 'date' ? allUnits.slice(-1) : allUnits;
  const advanceUnit = active?.mode === 'date' ? 'days' : intervalUnit;
  const effectUnit = active?.mode === 'date' ? 'days' : durationUnit;
  const next = advanceVttCalendar(active, Number(interval), advanceUnit);
  const draft = manual?.draft;
  const draftResult = draft && calendarFromDraft(draft);
  const advance = async (amount: number, unit: VttTimeUnit) => {
    if (!advanceVttCalendar(active, amount, unit)) return setError('advance');
    setError(undefined);
    await send('advance-calendar', {amount, unit});
  };
  const changeDraft = (part: keyof VttCalendarDraft, value: string) => {
    setManual(current => current && {...current, draft:{...current.draft, [part]:value}});
  };
  return <details className="vtt-time-controls">
    <summary>{labels.now}</summary>
    <div className="vtt-time-controls__heading">
      {active && <time>{formatVttCalendar(active)}</time>}
      <button type="button" className="secondary" disabled={disabled} onClick={() => setManual({
        draft:vttCalendarDraft(calendar), revision
      })}>{labels.set}</button>
    </div>
    {draft && <form onSubmit={async event => {
      event.preventDefault();
      const value = draftResult?.calendar;
      if (!value || value.mode === 'off') return;
      const parts = active && (active.hidden ? [] : active.parts);
      if (await send('set-calendar', {calendar:{...value, parts}, revision:manual.revision})) setManual(undefined);
    }}>
      <fieldset disabled={disabled}>
        {(['day', 'month', 'year'] as const).map(field => <label key={field}>{dates[field]}
          <input type="number" value={draft[field]} required min={field === 'year' ? 0 : 1}
            max={{day:31, month:12, year:10000}[field]} onChange={event => changeDraft(field, event.currentTarget.value)}/>
        </label>)}
        <label>{dates.time}<input type="time" value={draft.mode === 'date-time' ? draft.time : ''}
          onChange={event => {
            const time = event.currentTarget.value;
            setManual(current => current && {...current, draft:{...current.draft, mode:time ? 'date-time' : 'date', time}});
          }}/></label>
        {draftResult?.error && <span role="status">{dates[draftResult.error]}</span>}
        <button type="submit" disabled={!draftResult?.calendar}>{labels.save}</button>
        <button type="button" className="secondary" onClick={() => setManual(undefined)}>{labels.cancel}</button>
      </fieldset>
    </form>}
    {active && <>
      <form onSubmit={event => { event.preventDefault(); void advance(Number(interval), advanceUnit); }}>
        <fieldset disabled={disabled}>
          <legend>{labels.advance}</legend>
          {active.mode === 'date-time' && <button type="button" className="secondary" onClick={() => void advance(1, 'hours')}>+1 {language === 'ru' ? 'час' : 'hour'}</button>}
          {durationInput(labels.amount, units, labels, interval, setInterval, advanceUnit, setIntervalUnit)}
          {next && <output>{formatVttCalendar(next)}</output>}
          {error === 'advance' && <span role="alert">{labels.invalid}</span>}
          <button type="submit">{labels.apply}</button>
        </fieldset>
      </form>
      <form onSubmit={async event => {
        event.preventDefault();
        if (!advanceVttCalendar(active, Number(duration), effectUnit)) return setError('effect');
        setError(undefined);
        if (await send('set-time-effect', {operation:'add', name, amount:Number(duration), unit:effectUnit})) setName('');
      }}>
        <fieldset disabled={disabled}>
          <legend>{labels.effects}</legend>
          <label>{labels.effect}<input value={name} required maxLength={120} onChange={event => setName(event.currentTarget.value)}/></label>
          {durationInput(labels.duration, units, labels, duration, setDuration, effectUnit, setDurationUnit)}
          {error === 'effect' && <span role="alert">{labels.invalid}</span>}
          <button type="submit" disabled={!name.trim()}>{labels.add}</button>
        </fieldset>
      </form>
    </>}
    {Boolean(effects?.length) && <ul className="vtt-time-controls__effects">
      {effects?.map(effect => <li key={effect.id}>
        <strong>{effect.name}</strong> <time>{effectDeadline(effect)}</time>
        <span>{effect.expired ? labels.expired : labels.active}</span>
        <label><input type="checkbox" checked={effect.shared} disabled={disabled}
          onChange={event => void send('set-time-effect', {operation:'share', id:effect.id, shared:event.currentTarget.checked})}/>{labels.share}</label>
        {effect.expired && <button type="button" className="secondary" disabled={disabled || !advanceVttCalendar(active, effect.amount, effect.unit)}
          onClick={() => void send('set-time-effect', {operation:'restart', id:effect.id})}>{labels.restart}</button>}
      </li>)}
    </ul>}
  </details>;
}
