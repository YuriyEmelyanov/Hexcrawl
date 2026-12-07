import {useId, useRef, useState} from 'react';
import {advanceVttCalendar, formatVttCalendar, type VttCalendar, type VttTimeUnit} from './vttCalendar';
import type {PublicVttEffect, VttTimedEffect} from './vttTimedEffects';

type Language = 'ru' | 'en';
export type SendTimeCommand = (kind: string, options: Record<string, unknown>) => Promise<boolean | undefined>;
const vocabulary = {
  ru:{advance:'Продвинуть время', amount:'Интервал', unit:'Единица времени', minutes:'Минуты', hours:'Часы', days:'Сутки',
    apply:'Применить', save:'Сохранить', cancel:'Отмена', effect:'Название', effects:'Эффекты', close:'Закрыть эффекты',
    duration:'Длительность', add:'Добавить', expired:'Истёк', active:'Действует', more:'ещё', share:'Показать игрокам',
    restart:'Запустить заново', invalid:'Укажите положительный целый интервал в пределах календаря.'},
  en:{advance:'Advance time', amount:'Interval', unit:'Time unit', minutes:'Minutes', hours:'Hours', days:'Days',
    apply:'Apply', save:'Save', cancel:'Cancel', effect:'Name', effects:'Effects', close:'Close effects',
    duration:'Duration', add:'Add', expired:'Expired', active:'Active', more:'more', share:'Show players',
    restart:'Restart', invalid:'Enter a positive whole interval within the calendar.'}
};
const allUnits: VttTimeUnit[] = ['minutes', 'hours', 'days'];
const travelUnits: VttTimeUnit[] = ['hours', 'days'];
const dateUnits: VttTimeUnit[] = ['days'];

function DurationFields({label, units, labels, amount, setAmount, unit, setUnit}: {
  label: string; units: VttTimeUnit[]; labels: typeof vocabulary[Language]; amount: string;
  setAmount: (value: string) => void; unit: VttTimeUnit; setUnit: (value: VttTimeUnit) => void;
}) {
  return <div className="vtt-time-duration">
    <label>{label}<input type="number" min="1" step="1" required value={amount}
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

export function VttEffectWidget({effects = [], calendar, language, disabled = false, send}: {
  effects?: PublicVttEffect[]; calendar?: VttCalendar; language: Language; disabled?: boolean; send?: SendTimeCommand;
}) {
  const labels = vocabulary[language];
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('1');
  const [unit, setUnit] = useState<VttTimeUnit>('hours');
  const [invalid, setInvalid] = useState(false);
  const ordered = [...effects].sort((a, b) => Number(a.expired) - Number(b.expired) ||
    ('endsAt' in a && 'endsAt' in b ? Number(a.endsAt) - Number(b.endsAt) : 0));
  const active = ordered.filter(effect => !effect.expired);
  const canAdd = Boolean(send && calendar && calendar.mode !== 'off');
  const selectedUnit = calendar?.mode === 'date' ? 'days' : unit;
  const close = () => {setOpen(false); setAdding(false); trigger.current?.focus();};
  const leaveForm = () => {setAdding(false); setInvalid(false); requestAnimationFrame(() => addButton.current?.focus());};
  if (!send && !effects.length) return null;

  return <div className="vtt-effect-widget" data-vtt-effects onKeyDown={event => {
    if (event.key !== 'Escape' || !open) return;
    event.stopPropagation();
    if (adding) leaveForm();
    else close();
  }}>
    <button ref={trigger} type="button" className="vtt-effect-trigger" aria-label={labels.effects}
      aria-expanded={open} aria-controls={id} onClick={() => open ? close() : setOpen(true)}>
      <span title={active[0]?.name}>{active[0]?.name ?? labels.effects}</span>
      {active.length > 1 && <strong>{labels.more} {active.length - 1}</strong>}
    </button>
    {open && <section className="vtt-effect-popover" id={id} aria-label={labels.effects}>
      <header><strong>{labels.effects} · {effects.length}</strong>
        {canAdd && !adding && <button ref={addButton} type="button" className="secondary" disabled={disabled}
          onClick={() => setAdding(true)}>{labels.add}</button>}
        <button type="button" className="secondary" aria-label={labels.close} onClick={close}>×</button>
      </header>
      {adding && send && <form className="vtt-time-fields" onSubmit={async event => {
        event.preventDefault();
        const duration = Number(amount);
        if (!advanceVttCalendar(calendar, duration, selectedUnit)) return setInvalid(true);
        setInvalid(false);
        if (await send('set-time-effect', {operation:'add', name, amount:duration, unit:selectedUnit})) {
          setName('');
          setAmount('1');
          setUnit('hours');
          leaveForm();
        }
      }}>
        <fieldset disabled={disabled}>
          <label>{labels.effect}<input value={name} autoFocus required maxLength={120}
            onChange={event => setName(event.currentTarget.value)}/></label>
          <DurationFields label={labels.duration} units={calendar?.mode === 'date' ? dateUnits : travelUnits}
            labels={labels} amount={amount} setAmount={setAmount} unit={selectedUnit} setUnit={setUnit}/>
          {invalid && <span role="alert">{labels.invalid}</span>}
          <div className="vtt-effect-actions">
            <button type="button" className="secondary" onClick={leaveForm}>{labels.cancel}</button>
            <button type="submit" disabled={!name.trim()}>{labels.save}</button>
          </div>
        </fieldset>
      </form>}
      {!adding && ordered.length > 0 && <ul className="vtt-effect-list" tabIndex={0}>
        {ordered.map(effect => {
          const detail = send && 'endsAt' in effect ? effect as VttTimedEffect : undefined;
          return <li key={effect.id}>
            <div className="vtt-effect-row"><span>{effect.name}</span>
              <small>{effect.expired ? labels.expired : detail ? effectDeadline(detail) : labels.active}</small>
            </div>
            {detail && send && <div className="vtt-effect-actions">
              <label><input type="checkbox" checked={detail.shared} disabled={disabled}
                onChange={event => void send('set-time-effect', {operation:'share', id:effect.id, shared:event.currentTarget.checked})}/>{labels.share}</label>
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
