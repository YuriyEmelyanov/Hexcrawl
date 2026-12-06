import {useEffect, useRef, useState} from 'react';
import {calendarFromDraft, compactVttCalendar, compactVttCalendarDisplay, stepVttCalendarDraft, vttCalendarDraft, VTT_CALENDAR_LABELS,
  type VttCalendar, type VttCalendarDisplay, type VttCalendarDraft} from './vttCalendar';

type Field = 'day' | 'month' | 'year' | 'hour' | 'minute';
const fieldMax = {year:10000, hour:23, minute:59, month:12, day:31};

function CalendarWheel({label, value, disabled, step, field, change}: {
  label: string; value: string; disabled: boolean; step: (increment: number) => void; field: Field; change: (value: string) => void;
}) {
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
    <input className="vtt-calendar-entry" type="number" inputMode="numeric"
      aria-label={label} disabled={disabled} min={field === 'month' || field === 'day' ? 1 : 0}
      max={fieldMax[field]} placeholder={value} onChange={event => change(event.currentTarget.value)}/>
  </div>;
}

export function VttCalendarWidget({calendar, display, revision, language, disabled, save}: {
  calendar?: VttCalendar; display?: VttCalendarDisplay; language: 'ru' | 'en'; disabled: boolean;
  revision?:number; save?: (calendar: VttCalendar, revision?: number) => Promise<boolean | undefined>;
}) {
  const [editor, setEditor] = useState<{part:'date' | 'year' | 'hour'; draft:VttCalendarDraft; revision?:number}>();
  const labels = VTT_CALENDAR_LABELS[language];
  const ru = language === 'ru';
  const compact = display ? compactVttCalendarDisplay(display, language) : calendar && compactVttCalendar(calendar, language);
  const draft = editor?.draft;
  const fields: Field[] = editor?.part === 'hour' ? ['hour', 'minute'] : editor?.part === 'year' ? ['year'] : ['day', 'month', 'year'];
  const dismiss = () => setEditor(undefined);
  const open = (part: 'date' | 'year' | 'hour') => {
    if (editor?.part === part) return dismiss();
    const next = editor?.draft ?? vttCalendarDraft(calendar);
    setEditor({part, draft:part === 'hour' ? {...next, mode:'date-time'} : next, revision:editor?.revision ?? revision});
  };
  if (!compact) return null;
  if (!save) return <div className="vtt-calendar-widget" data-vtt-calendar role="status">
    {compact.date && <span>{compact.date}</span>}{compact.year && <span>{compact.year}</span>}
    {compact.time && <strong>{compact.time}</strong>}
  </div>;
  return <div className="vtt-calendar-control" onKeyDown={event => { if (event.key === 'Escape') dismiss(); }}>
    <div className="vtt-calendar-widget" data-vtt-calendar>
      {compact.date && <button type="button" disabled={disabled} aria-label={(ru ? 'Дата' : 'Date') + ': ' + compact.date}
        aria-expanded={editor?.part === 'date'} onClick={() => open('date')}>{compact.date}</button>}
      {compact.year && <button type="button" disabled={disabled} aria-label={labels.year + ': ' + compact.year}
        aria-expanded={editor?.part === 'year'} onClick={() => open('year')}>{compact.year}</button>}
      {compact.time && <button className="vtt-calendar-hour" type="button" disabled={disabled} aria-label={labels.time + ': ' + compact.time}
        aria-expanded={editor?.part === 'hour'} onClick={() => open('hour')}>{compact.time}</button>}
    </div>
    {editor && draft && <form className="vtt-calendar-editor" onSubmit={async event => {
      event.preventDefault();
      const next = calendarFromDraft(draft).calendar;
      if (next && next.mode !== 'off' && await save(
        {...next, parts:calendar && calendar.mode !== 'off' ? calendar.parts : undefined}, editor.revision)) dismiss();
    }}>
      <div className="vtt-calendar-wheels">
        {fields.map(field => <CalendarWheel key={field} field={field} disabled={disabled}
          change={value => {
            if (!/^\d+$/.test(value) || Number(value) > fieldMax[field] ||
                ((field === 'month' || field === 'day') && Number(value) < 1)) return;
            setEditor(current => {
              if (!current) return;
              const [hours, minutes] = current.draft.time.split(':');
              const nextValue = value.padStart(2, '0');
              const nextDraft = field === 'hour' ? {...current.draft, time:nextValue + ':' + minutes}
                : field === 'minute' ? {...current.draft, time:hours + ':' + nextValue}
                : {...current.draft, [field]:value};
              return {...current, draft:nextDraft};
            });
          }}
          label={field === 'hour' ? labels.time : field === 'minute' ? (ru ? 'Минуты' : 'Minutes') : labels[field]}
          value={field === 'hour' ? draft.time.slice(0, 2) : field === 'minute' ? draft.time.slice(3) : draft[field]}
          step={increment => setEditor(current => current && {...current, draft:stepVttCalendarDraft(current.draft, field, increment)})}/>)}
      </div>
      <div className="vtt-calendar-editor__actions">
        <button type="submit" disabled={disabled || !calendarFromDraft(draft).calendar} aria-label={ru ? 'Сохранить' : 'Save'}>✓</button>
        <button type="button" className="secondary" onClick={dismiss} aria-label={ru ? 'Отмена' : 'Cancel'}>×</button>
      </div>
    </form>}
  </div>;
}
