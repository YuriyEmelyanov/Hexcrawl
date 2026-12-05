import {useEffect, useRef, useState} from 'react';
import {calendarFromDraft, compactVttCalendar, formatVttHour, stepVttCalendarDraft, vttCalendarDraft, VTT_CALENDAR_LABELS,
  type VttCalendar, type VttCalendarDraft} from './vttCalendar';

type Field = 'day' | 'month' | 'year' | 'hour';

function CalendarWheel({label, value, disabled, step}: {
  label: string; value: string; disabled: boolean; step: (increment: number) => void;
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
  </div>;
}

export function VttCalendarWidget({calendar, language, disabled, save}: {
  calendar?: VttCalendar; language: 'ru' | 'en'; disabled: boolean;
  save?: (calendar: VttCalendar) => Promise<boolean | undefined>;
}) {
  const [editor, setEditor] = useState<{part:'date' | 'hour'; draft:VttCalendarDraft}>();
  const labels = VTT_CALENDAR_LABELS[language];
  const ru = language === 'ru';
  const compact = calendar && compactVttCalendar(calendar, language);
  const draft = editor?.draft;
  const fields: Field[] = editor?.part === 'hour' ? ['hour'] : ['day', 'month', 'year'];
  const dismiss = () => setEditor(undefined);
  const open = (part: 'date' | 'hour') => {
    if (editor?.part === part) return dismiss();
    const next = editor?.draft ?? vttCalendarDraft(calendar);
    setEditor({part, draft:part === 'hour' ? {...next, mode:'date-time'} : next});
  };
  if (!save) return compact ? <div className="vtt-calendar-widget" data-vtt-calendar role="status">
    <span>{compact.date}</span>{compact.time && <strong>{compact.time}</strong>}
  </div> : null;
  return <div className="vtt-calendar-control" onKeyDown={event => { if (event.key === 'Escape') dismiss(); }}>
    {compact ? <div className="vtt-calendar-widget" data-vtt-calendar>
      <button type="button" disabled={disabled} aria-label={labels.date + ': ' + compact.date} aria-expanded={editor?.part === 'date'}
        onClick={() => open('date')}>{compact.date}</button>
      <button type="button" disabled={disabled} aria-label={compact.time ? labels.time + ': ' + compact.time : labels.time}
        aria-expanded={editor?.part === 'hour'} onClick={() => open('hour')}>{compact.time ?? '···'}</button>
      <button className="vtt-calendar-dismiss" type="button" disabled={disabled} aria-label={ru ? 'Скрыть календарь' : 'Hide calendar'}
        title={ru ? 'Скрыть календарь' : 'Hide calendar'} onClick={async () => {
          if (calendar && calendar.mode !== 'off' && await save({...calendar, hidden:true})) dismiss();
        }}>×</button>
    </div> : <button type="button" className="vtt-calendar-restore secondary" disabled={disabled}
      aria-label={ru ? 'Показать календарь' : 'Show calendar'} title={ru ? 'Показать календарь' : 'Show calendar'}
      onClick={() => calendar && calendar.mode !== 'off' && calendar.hidden
        ? void save({...calendar, hidden:undefined})
        : open('date')}>▦</button>}
    {editor && draft && <form className="vtt-calendar-editor" onSubmit={async event => {
      event.preventDefault();
      const next = calendarFromDraft(draft).calendar;
      if (next && await save(next)) dismiss();
    }}>
      <div className="vtt-calendar-wheels">
        {fields.map(field => <CalendarWheel key={field} disabled={disabled}
          label={field === 'hour' ? labels.time : labels[field]}
          value={field === 'hour' ? formatVttHour(Number(draft.time.slice(0, 2))) : draft[field]}
          step={increment => setEditor(current => current && {...current, draft:stepVttCalendarDraft(current.draft, field, increment)})}/>)}
      </div>
      <div className="vtt-calendar-editor__actions">
        {editor.part === 'hour' && <button className="secondary" type="button" disabled={disabled} onClick={async () => {
          const next = calendarFromDraft({...draft, mode:'date'}).calendar;
          if (next && await save(next)) dismiss();
        }}>{labels.date}</button>}
        <button type="submit" disabled={disabled} aria-label={ru ? 'Сохранить' : 'Save'}>✓</button>
        <button type="button" className="secondary" onClick={dismiss} aria-label={ru ? 'Отмена' : 'Cancel'}>×</button>
      </div>
    </form>}
  </div>;
}
