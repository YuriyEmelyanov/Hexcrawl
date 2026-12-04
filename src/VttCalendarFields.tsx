import {VTT_CALENDAR_LABELS, VTT_CALENDAR_MODES, type VttCalendarDraft, type VttCalendarMode} from './vttCalendar';

type CalendarFieldsProps = {
  draft: VttCalendarDraft;
  language: 'ru' | 'en';
  disabled: boolean;
  error?: 'invalidDate' | 'invalidTime';
  onChange: (draft: VttCalendarDraft) => void;
};

export function VttCalendarFields({draft, language, disabled, error, onChange}: CalendarFieldsProps) {
  const labels = VTT_CALENDAR_LABELS[language];
  const dateFields = ['day', 'month', 'year'] as const;
  return <fieldset className="vtt-calendar" disabled={disabled} data-vtt-calendar-draft>
    <legend>{labels.calendar}</legend>
    <div className="vtt-calendar__modes">
      {VTT_CALENDAR_MODES.map(mode => <label key={mode}>
        <input type="radio" name="start-calendar-mode" value={mode} checked={draft.mode === mode}
          onChange={event => onChange({...draft, mode:event.target.value as VttCalendarMode})} />
        {labels[mode]}
      </label>)}
    </div>
    {draft.mode !== 'off' && <div className="vtt-calendar__date">
      {dateFields.map(field => <label key={field}>
        {labels[field]}
        <input type="text" inputMode="numeric" maxLength={field === 'year' ? 5 : 2} value={draft[field]}
          data-vtt-calendar-field={field} aria-invalid={error === 'invalidDate'}
          aria-describedby={error === 'invalidDate' ? 'vtt-calendar-error' : undefined}
          onChange={event => onChange({...draft, [field]:event.target.value})} />
      </label>)}
    </div>}
    {draft.mode === 'date-time' && <label className="vtt-calendar__time">
      {labels.time}
      <input type="time" value={draft.time} data-vtt-calendar-field="time"
        aria-invalid={error === 'invalidTime'}
        aria-describedby={error === 'invalidTime' ? 'vtt-calendar-error' : undefined}
        onChange={event => onChange({...draft, time:event.target.value})} />
    </label>}
    {error && <p id="vtt-calendar-error" role="status">{labels[error]}</p>}
  </fieldset>;
}
