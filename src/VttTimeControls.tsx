import {useId, useLayoutEffect, useRef, useState} from 'react';
import {advanceVttCalendar, formatVttCalendar, vttCalendarMinute, type VttCalendar, type VttTimeUnit} from './vttCalendar';
import {editVttEffect, type PublicVttEffect, type VttTimedEffect} from './vttTimedEffects';

type Language = 'ru' | 'en';
export type SendTimeCommand = (kind: string, options: Record<string, unknown>) => Promise<boolean | undefined>;
const vocabulary = {
  ru:{advance:'Продвинуть время', amount:'Интервал', unit:'Единица времени', minutes:'Минуты', hours:'Часы', days:'Сутки',
    apply:'Применить', save:'Сохранить', cancel:'Отмена', effect:'Название', effects:'Эффекты', close:'Закрыть эффекты',
    duration:'Длительность', add:'Добавить', edit:'Редактировать', remaining:'Осталось', hourShort:'ч', minuteShort:'мин', expired:'Истёк', active:'Действует', remove:'Удалить', share:'Показать игрокам',
    restart:'Запустить заново', invalid:'Укажите положительный целый интервал в пределах календаря.'},
  en:{advance:'Advance time', amount:'Interval', unit:'Time unit', minutes:'Minutes', hours:'Hours', days:'Days',
    apply:'Apply', save:'Save', cancel:'Cancel', effect:'Name', effects:'Effects', close:'Close effects',
    duration:'Duration', add:'Add', edit:'Edit', remaining:'Remaining', hourShort:'h', minuteShort:'min', expired:'Expired', active:'Active', remove:'Delete', share:'Show players',
    restart:'Restart', invalid:'Enter a positive whole interval within the calendar.'}
};
const allUnits: VttTimeUnit[] = ['minutes', 'hours', 'days'];
const travelUnits: VttTimeUnit[] = ['hours', 'days'];
const dateUnits: VttTimeUnit[] = ['days'];

function DurationFields({label, units, labels, amount, setAmount, unit, setUnit, fixedAmount = false}: {
  label: string; units: VttTimeUnit[]; labels: typeof vocabulary[Language]; amount: string;
  setAmount: (value: string) => void; unit: VttTimeUnit; setUnit: (value: VttTimeUnit) => void; fixedAmount?: boolean;
}) {
  return <div className="vtt-time-duration">
    <label>{label}<input type="number" min="1" step="1" required readOnly={fixedAmount} value={amount}
      onChange={event => setAmount(event.currentTarget.value)}/></label>
    <label>{labels.unit}<select value={unit} onChange={event => setUnit(event.currentTarget.value as VttTimeUnit)}>
      {units.map(value => <option key={value} value={value}>{labels[value]}</option>)}
    </select></label>
  </div>;
}

export function VttAdvanceTime({calendar, language, disabled, send}: {
  calendar: VttCalendar; language: Language; disabled: boolean; send: SendTimeCommand;
}) {
  const labels = vocabulary[language];
  const [interval, setInterval] = useState('1');
  const [unit, setUnit] = useState<VttTimeUnit>('hours');
  const [invalid, setInvalid] = useState(false);
  const units = calendar.mode === 'date' ? dateUnits : allUnits;
  const selectedUnit = calendar.mode === 'date' ? 'days' : unit;
  const next = advanceVttCalendar(calendar, Number(interval), selectedUnit);
  const advance = async (amount: number, timeUnit: VttTimeUnit) => {
    const valid = Boolean(advanceVttCalendar(calendar, amount, timeUnit));
    setInvalid(!valid);
    if (valid) await send('advance-calendar', {amount, unit:timeUnit});
  };
  return <form className="vtt-time-fields" onSubmit={event => {
    event.preventDefault();
    void advance(Number(interval), selectedUnit);
  }}>
    <fieldset disabled={disabled}>
      <legend>{labels.advance}</legend>
      {calendar.mode === 'date-time' && <button type="button" className="secondary"
        onClick={() => void advance(1, 'hours')}>+1 {language === 'ru' ? 'час' : 'hour'}</button>}
      <DurationFields label={labels.amount} units={units} labels={labels} amount={interval}
        setAmount={setInterval} unit={selectedUnit} setUnit={setUnit}/>
      {next && <output>{formatVttCalendar(next)}</output>}
      {invalid && <span role="alert">{labels.invalid}</span>}
      <button type="submit">{labels.apply}</button>
    </fieldset>
  </form>;
}

function effectDeadline(effect: VttTimedEffect) {
  const stamp = new Date(effect.endsAt * 60_000);
  const date = {year:stamp.getUTCFullYear(), month:stamp.getUTCMonth() + 1, day:stamp.getUTCDate()};
  const time = stamp.toISOString().split('T')[1].slice(0, 5);
  return formatVttCalendar(effect.unit === 'days' ? {mode:'date', date} : {mode:'date-time', date, time});
}

function effectRemaining(effect: VttTimedEffect, calendar: VttCalendar | undefined, labels: typeof vocabulary[Language], compact = false) {
  const now = vttCalendarMinute(calendar);
  if (now === undefined) return;
  const minutes = Math.max(0, effect.endsAt - now);
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return [compact ? '' : labels.remaining, hours ? hours + ' ' + labels.hourShort : '', remaining || !hours ? remaining + ' ' + labels.minuteShort : '']
    .filter(Boolean).join(' ');
}

export function VttEffectWidget({effects = [], calendar, language, revision, disabled = false, send}: {
  effects?: PublicVttEffect[]; calendar?: VttCalendar; language: Language; revision?: number; disabled?: boolean; send?: SendTimeCommand;
}) {
  const labels = vocabulary[language];
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const effectList = useRef<HTMLUListElement>(null);
  const listScrollTop = useRef<number>();
  const [open, setOpen] = useState(false);
  const [editor, setEditor] = useState<{effect?: VttTimedEffect; revision?: number}>();
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('1');
  const [unit, setUnit] = useState<VttTimeUnit>('hours');
  const [invalid, setInvalid] = useState(false);
  const ordered = [...effects].sort((a, b) => Number(a.expired) - Number(b.expired) ||
    ('endsAt' in a && 'endsAt' in b ? Number(a.endsAt) - Number(b.endsAt) : 0));
  const active = ordered.filter(effect => !effect.expired);
  const first = active[0];
  const remaining = send && first && 'endsAt' in first
    ? effectRemaining(first as VttTimedEffect, calendar, labels, true) : undefined;
  const canAdd = Boolean(send && calendar && calendar.mode !== 'off');
  const allowedUnits = calendar?.mode === 'date' ? dateUnits : travelUnits;
  const fixedAmount = Boolean(editor?.effect && !allowedUnits.includes(unit));
  const units = fixedAmount ? [unit, ...allowedUnits] : allowedUnits;
  useLayoutEffect(() => {
    if (editor || !effectList.current || listScrollTop.current === undefined) return;
    effectList.current.scrollTop = listScrollTop.current;
    listScrollTop.current = undefined;
  }, [editor]);
  const openForm = (effect?: VttTimedEffect) => {
    listScrollTop.current = effectList.current?.scrollTop;
    setName(effect?.name ?? '');
    setAmount(String(effect?.amount ?? 1));
    setUnit(effect?.unit ?? allowedUnits[0]);
    setInvalid(false);
    setEditor({effect, revision});
  };
  const close = () => {
    listScrollTop.current = undefined;
    setOpen(false);
    setEditor(undefined);
    trigger.current?.focus();
  };
  const leaveForm = () => {
    setEditor(undefined);
    setInvalid(false);
    requestAnimationFrame(() => (addButton.current ?? trigger.current)?.focus({preventScroll:true}));
  };
  if (!send && !effects.length) return null;

  return <div className="vtt-effect-widget" data-vtt-effects onKeyDown={event => {
    if (event.key !== 'Escape' || !open) return;
    event.stopPropagation();
    if (editor) leaveForm();
    else close();
  }}>
    <button ref={trigger} type="button" className="vtt-effect-trigger" aria-label={labels.effects}
      aria-expanded={open} aria-controls={id} onClick={() => open ? close() : setOpen(true)}>
      <span title={first?.name}>{first?.name ?? labels.effects}</span>
      {remaining && <small>{remaining}</small>}
      {active.length > 1 && <small>+{active.length - 1}</small>}
    </button>
    {open && <section className="vtt-effect-popover" id={id} aria-label={labels.effects}>
      <header><strong>{labels.effects} · {effects.length}</strong>
        {canAdd && !editor && <button ref={addButton} type="button" className="secondary" disabled={disabled}
          onClick={() => openForm()}>{labels.add}</button>}
        <button type="button" className="secondary" aria-label={labels.close} onClick={close}>×</button>
      </header>
      {editor && send && <form className="vtt-time-fields" onSubmit={async event => {
        event.preventDefault();
        const duration = Number(amount);
        const valid = editor.effect ? editVttEffect(editor.effect, calendar, name, duration, unit)
          : advanceVttCalendar(calendar, duration, unit);
        setInvalid(!valid);
        if (!valid) return;
        const change = editor.effect ? {operation:'edit', id:editor.effect.id, revision:editor.revision} : {operation:'add'};
        if (await send('set-time-effect', {...change, name, amount:duration, unit})) leaveForm();
      }}>
        <fieldset disabled={disabled}>
          <label>{labels.effect}<input value={name} autoFocus required maxLength={120}
            onChange={event => setName(event.currentTarget.value)}/></label>
          <DurationFields label={labels.duration} units={units} fixedAmount={fixedAmount}
            labels={labels} amount={amount} setAmount={setAmount} unit={unit} setUnit={setUnit}/>
          {invalid && <span role="alert">{labels.invalid}</span>}
          <div className="vtt-effect-actions">
            <button type="button" className="secondary" onClick={leaveForm}>{labels.cancel}</button>
            <button type="submit" disabled={!name.trim()}>{labels.save}</button>
          </div>
        </fieldset>
      </form>}
      {!editor && ordered.length > 0 && <ul ref={effectList} className="vtt-effect-list" tabIndex={0}>
        {ordered.map(effect => {
          const detail = send && 'endsAt' in effect ? effect as VttTimedEffect : undefined;
          return <li key={effect.id}>
            <div className="vtt-effect-row"><span>{effect.name}</span>
              <small>{effect.expired ? labels.expired : detail ? effectDeadline(detail) : labels.active}
                {detail && !effect.expired && <span data-vtt-effect-remaining>{effectRemaining(detail, calendar, labels)}</span>}
              </small>
            </div>
            {detail && send && <div className="vtt-effect-actions">
              <button type="button" className="secondary" disabled={disabled}
                onClick={() => openForm(detail)}>{labels.edit}</button>
              <label><input type="checkbox" checked={detail.shared} disabled={disabled}
                onChange={event => void send('set-time-effect', {operation:'share', id:effect.id, shared:event.currentTarget.checked})}/>{labels.share}</label>
              <button type="button" className="secondary" disabled={disabled}
                onClick={() => void send('set-time-effect', {operation:'remove', id:effect.id})}>{labels.remove}</button>
              {effect.expired && <button type="button" className="secondary"
                disabled={disabled || !advanceVttCalendar(calendar, detail.amount, detail.unit)}
                onClick={() => void send('set-time-effect', {operation:'restart', id:effect.id})}>{labels.restart}</button>}
            </div>}
          </li>;
        })}
      </ul>}
    </section>}
  </div>;
}
