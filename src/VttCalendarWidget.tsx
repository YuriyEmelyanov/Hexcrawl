import {useRef, useState} from 'react';
import {calendarFromDraft, compactVttCalendar, stepVttCalendarDraft, vttCalendarDraft, VTT_CALENDAR_LABELS,
  type VttCalendar, type VttCalendarDraft} from './vttCalendar';

type Field = Parameters<typeof stepVttCalendarDraft>[1];

function CalendarWheel({label, value, disabled, step}: {
  label: string; value: string; disabled: boolean; step: (increment: number) => void;
}) {
  const origin = useRef<number>();
  return <div className="vtt-calendar-wheel" role="group" aria-label={label}>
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
        const increment = Math.trunc((origin.current - event.clientY) / 20);
        if (!increment) return;
        origin.current -= increment * 20;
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
  const [draft, setDraft] = useState<VttCalendarDraft>();
  const compact = calendar && compactVttCalendar(calendar, language);
  const labels = VTT_CALENDAR_LABELS[language];
  const ru = language === 'ru';
  const date = compact && <><span>{compact.date}</span>{compact.time && <strong>{compact.time}</strong>}</>;
  const fields: Field[] = ['day', 'month', 'year', ...(draft?.mode === 'date-time' ? ['hour', 'minute'] as const : [])];
  if (!save) return compact ? <div className="vtt-calendar-widget" data-vtt-calendar role="status">{date}</div> : null;
  return <div className="vtt-calendar-control">
    {compact ? <button className="vtt-calendar-widget" data-vtt-calendar type="button" disabled={disabled}
      aria-expanded={!!draft} aria-label={[labels.calendar, compact.date, compact.time].filter(Boolean).join(' ')}
      onClick={() => setDraft(draft ? undefined : vttCalendarDraft(calendar))}>{date}</button>
      : <button type="button" className="secondary" disabled={disabled}
        onClick={() => calendar && calendar.mode !== 'off' && calendar.hidden
          ? void save({...calendar, hidden:undefined})
          : setDraft(draft ? undefined : vttCalendarDraft(calendar))}>
        {ru ? 'Показать дату и время' : 'Show date and time'}
      </button>}
    {draft && <div className="vtt-calendar-editor">
      <label>{labels.calendar} <select value={draft.mode} disabled={disabled}
        onChange={event => {
          const mode = event.currentTarget.value === 'date' ? 'date' : 'date-time';
          setDraft(current => current && {...current, mode});
        }}>
        <option value="date-time">{labels['date-time']}</option>
        <option value="date">{labels.date}</option>
      </select></label>
      <div className="vtt-calendar-wheels">
        {fields.map(field => <CalendarWheel key={field} disabled={disabled}
          label={field === 'hour' ? (ru ? 'Часы' : 'Hours') : field === 'minute' ? (ru ? 'Минуты' : 'Minutes') : labels[field]}
          value={field === 'hour' ? draft.time.slice(0, 2) : field === 'minute' ? draft.time.slice(3) : draft[field]}
          step={increment => setDraft(current => current && stepVttCalendarDraft(current, field, increment))}/>)}
      </div>
      <div className="vtt-calendar-editor__actions">
        <button type="button" disabled={disabled} onClick={async () => {
          const next = calendarFromDraft(draft).calendar;
          if (next && await save(next)) setDraft(undefined);
        }}>{ru ? 'Сохранить' : 'Save'}</button>
        {calendar && calendar.mode !== 'off' && !calendar.hidden && <button className="secondary" type="button"
          disabled={disabled} onClick={async () => {
            if (await save({...calendar, hidden:true})) setDraft(undefined);
          }}>{ru ? 'Скрыть' : 'Hide'}</button>}
        <button className="secondary" type="button" onClick={() => setDraft(undefined)}>{ru ? 'Отмена' : 'Cancel'}</button>
      </div>
    </div>}
  </div>;
}
