import {useEffect, useId, useRef, useState} from 'react';
import {calendarFromDraft, compactVttCalendar, compactVttCalendarDisplay, stepVttCalendarDraft, vttCalendarDraft, visibleVttCalendarParts, VTT_CALENDAR_LABELS, VTT_CALENDAR_MODES,
  type VttCalendar, type VttCalendarDisplay, type VttCalendarDraft, type VttCalendarMode} from './vttCalendar';

import {VttAdvanceTime, type SendTimeCommand} from './VttTimeControls';

type Field = 'day' | 'month' | 'year' | 'hour' | 'minute';
const fieldMax = {year:10000, hour:23, minute:59, month:12, day:31};
const fieldMin = {year:0, hour:0, minute:0, month:1, day:1};

const validEntry = (field: Field, entry: string) =>
  /^\d+$/.test(entry) && Number(entry) >= fieldMin[field] && Number(entry) <= fieldMax[field];

function wheelValue(draft: VttCalendarDraft, field: Field): string {
  if (field === 'hour') return draft.time.slice(0, 2);
  if (field === 'minute') return draft.time.slice(3);
  return draft[field];
}

function CalendarWheel({label, value, entry, error, disabled, step, change}: {
  label: string; value: string; entry?: string; error?: string; disabled: boolean;
  step: (increment: number) => void; change: (value: string) => void;
}) {
  const errorId = useId();
  const origin = useRef<number>();
  const wheel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = wheel.current;
    const onWheel = (event: WheelEvent) => {
      if (disabled || !event.deltaY) return;
      event.preventDefault();
      step(event.deltaY < 0 ? 1 : -1);
    };
    element?.addEventListener('wheel', onWheel, {passive:false});
    return () => element?.removeEventListener('wheel', onWheel);
  }, [step, disabled]);
  return <div ref={wheel} className="vtt-calendar-wheel" role="group" aria-label={label}>
    <button type="button" disabled={disabled} aria-label={label + ' ▲'} onClick={() => step(1)}>▲</button>
    <div className="vtt-calendar-wheel__value" tabIndex={disabled ? -1 : 0} aria-label={label + ' ' + value}
      onKeyDown={event => {
        if (disabled || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
        event.preventDefault();
        step(event.key === 'ArrowUp' ? 1 : -1);
      }}
      onPointerDown={event => {
        if (disabled || event.button !== 0) return;
        origin.current = event.clientY;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={event => {
        if (origin.current === undefined) return;
        const increment = Math.trunc((origin.current - event.clientY) / 22);
        if (!increment) return;
        origin.current -= increment * 22;
        step(increment);
      }}
      onLostPointerCapture={() => { origin.current = undefined; }}>
      {value}
    </div>
    <button type="button" disabled={disabled} aria-label={label + ' ▼'} onClick={() => step(-1)}>▼</button>
    <input className="vtt-calendar-entry" type="text" inputMode="numeric" aria-label={label} disabled={disabled}
      value={entry ?? ''} placeholder={value} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined}
      onChange={event => change(event.currentTarget.value)}/>
    {error && <span id={errorId} role="status">{error}</span>}
  </div>;
}

export function VttCalendarWidget({calendar, display, revision, language, disabled, positioned, save, advance}: {
  calendar?: VttCalendar; display?: VttCalendarDisplay; language: 'ru' | 'en'; disabled: boolean;
  revision?:number; positioned:boolean; advance?: SendTimeCommand; save?: (calendar: VttCalendar, revision?: number) => Promise<boolean | undefined>;
}) {
  const [editor, setEditor] = useState<{part:'date' | 'year' | 'hour'; draft:VttCalendarDraft;
    entries:Partial<Record<Field,string>>; revision?:number}>();
  const [advanceOpen, setAdvanceOpen] = useState(false);
  const labels = VTT_CALENDAR_LABELS[language];
  const ru = language === 'ru';
  const compact = display ? compactVttCalendarDisplay(display, language) : calendar && compactVttCalendar(calendar, language);
  const draft = editor?.draft;
  const invalidEntry = (field: Field) => {
    const entry = editor?.entries[field];
    return entry !== undefined && !validEntry(field, entry);
  };
  const hasInvalidEntry = Object.keys(editor?.entries ?? {}).some(field => invalidEntry(field as Field));
  const validation = draft && calendarFromDraft(draft);
  const fields: Field[] = editor?.part === 'hour' ? ['hour', 'minute'] : editor?.part === 'year' ? ['year'] : ['day', 'month', 'year'];
  const dismiss = () => {setEditor(undefined); setAdvanceOpen(false);};
  const open = (part: 'date' | 'year' | 'hour') => {
    setAdvanceOpen(false);
    if (editor?.part === part) return dismiss();
    const next = editor?.draft ?? vttCalendarDraft(calendar);
    setEditor({part, draft:part === 'hour' ? {...next, mode:'date-time'} : next,
      entries:{}, revision:editor?.revision ?? revision});
  };
  const changeMode = async (mode: VttCalendarMode) => {
    const next = calendarFromDraft({...vttCalendarDraft(calendar), mode}).calendar;
    if (!next || !save) return;
    if (next.mode === 'off' || !calendar || calendar.mode === 'off' || !visibleVttCalendarParts(calendar).length) {
      await save(next, revision);
      return;
    }
    const parts = visibleVttCalendarParts(calendar);
    if (mode === 'date-time' && calendar.mode === 'date' && !parts.includes('time')) parts.push('time');
    await save({...next, parts}, revision);
  };
  if (!compact && !save) return null;
  if (!save) return <div className="vtt-calendar-widget" data-vtt-calendar role="status">
    {compact?.date && <span>{compact?.date}</span>}{compact?.year && <span>{compact?.year}</span>}
    {compact?.time && <strong>{compact?.time}</strong>}
  </div>;
  return <div className="vtt-calendar-control" onKeyDown={event => { if (event.key === 'Escape') dismiss(); }}>
    <div className="vtt-calendar-widget" data-vtt-calendar>
      {compact?.date && <button type="button" disabled={disabled} aria-label={(ru ? 'Дата' : 'Date') + ': ' + compact?.date}
        aria-expanded={editor?.part === 'date'} onClick={() => open('date')}>{compact?.date}</button>}
      {compact?.year && <button type="button" disabled={disabled} aria-label={labels.year + ': ' + compact?.year}
        aria-expanded={editor?.part === 'year'} onClick={() => open('year')}>{compact?.year}</button>}
      {compact?.time && <button className="vtt-calendar-hour" type="button" disabled={disabled} aria-label={labels.time + ': ' + compact?.time}
        aria-expanded={editor?.part === 'hour'} onClick={() => open('hour')}>{compact?.time}</button>}
      {advance && <button type="button" className="vtt-time-menu-toggle" data-vtt-time-options
        aria-label={ru ? 'Игровое время' : 'Game time'} aria-expanded={advanceOpen} disabled={disabled}
        onClick={() => {setEditor(undefined); setAdvanceOpen(value => !value);}}>
        {compact ? '⋯' : (ru ? 'Время' : 'Time')}
      </button>}
    </div>
    {advanceOpen && advance && <div className="vtt-widget-popover vtt-time-menu">
      <label>{ru ? 'Режим календаря' : 'Calendar mode'}
        <select value={positioned && !compact ? 'off' : calendar?.mode ?? 'off'} disabled={disabled}
          onChange={event => void changeMode(event.currentTarget.value as VttCalendarMode)}>
          {VTT_CALENDAR_MODES.map(mode => <option key={mode} value={mode}>
            {mode === 'off' && positioned ? (ru ? 'Скрыть дату и время' : 'Hide date and time') : labels[mode]}
          </option>)}
        </select>
      </label>
      {!compact?.time && <button type="button" className="secondary"
        onClick={() => open('hour')}>{ru ? 'Установить время' : 'Set time'}</button>}
      {calendar && calendar.mode !== 'off' && <VttAdvanceTime calendar={calendar} language={language} disabled={disabled} send={advance}/>}
    </div>}
    {editor && draft && <form className="vtt-calendar-editor" onSubmit={async event => {
      event.preventDefault();
      const next = validation?.calendar;
      if (!hasInvalidEntry && next && next.mode !== 'off' && await save(
        {...next, parts:calendar && calendar.mode !== 'off' ? (calendar.hidden ? [] : calendar.parts) : undefined}, editor.revision)) dismiss();
    }}>
      <div className="vtt-calendar-wheels">
        {fields.map(field => <CalendarWheel key={field} disabled={disabled} entry={editor.entries[field]}
          error={invalidEntry(field) ? (ru ? `Целое число от ${fieldMin[field]} до ${fieldMax[field]}.`
            : `Whole number from ${fieldMin[field]} to ${fieldMax[field]}.`) : undefined}
          change={value => {
            setEditor(current => {
              if (!current) return;
              const entries = {...current.entries, [field]:value};
              if (!validEntry(field, value)) return {...current, entries};
              const [hours, minutes] = current.draft.time.split(':');
              const nextValue = String(Number(value)).padStart(2, '0');
              const nextDraft = field === 'hour' ? {...current.draft, time:nextValue + ':' + minutes}
                : field === 'minute' ? {...current.draft, time:hours + ':' + nextValue}
                : {...current.draft, [field]:value};
              return {...current, draft:nextDraft, entries};
            });
          }}
          label={field === 'hour' ? labels.time : field === 'minute' ? (ru ? 'Минуты' : 'Minutes') : labels[field]}
          value={wheelValue(draft, field)}
          step={increment => setEditor(current => {
            if (!current) return;
            const next = stepVttCalendarDraft(current.draft, field, increment);
            const entries = {...current.entries};
            for (const affected of fields) {
              const entry = entries[affected];
              const value = wheelValue(next, affected);
              if (entry !== undefined && (affected === field ||
                  (validEntry(affected, entry) && wheelValue(current.draft, affected) !== value))) {
                entries[affected] = value;
              }
            }
            return {...current, entries, draft:next};
          })}/>)}
      </div>
      {!hasInvalidEntry && validation?.error && <span role="status">{labels[validation.error]}</span>}
      <div className="vtt-calendar-editor__actions">
        <button type="submit" disabled={disabled || hasInvalidEntry || !validation?.calendar} aria-label={ru ? 'Сохранить' : 'Save'}>✓</button>
        <button type="button" className="secondary" onClick={dismiss} aria-label={ru ? 'Отмена' : 'Cancel'}>×</button>
      </div>
    </form>}
  </div>;
}
