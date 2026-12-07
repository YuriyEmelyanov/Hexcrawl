import {useId, useLayoutEffect, useRef, useState} from 'react';
import {advanceVttCalendar, formatVttCalendar, vttCalendarMinute, type VttCalendar} from './vttCalendar';
import {bindVttEffectResize} from './vttEffectResize';
import {editVttEffect, type PublicVttEffect, type VttTimedEffect, type VttEffectUnit} from './vttTimedEffects';

type Language = 'ru' | 'en';
export type SendTimeCommand = (kind: string, options: Record<string, unknown>) => Promise<boolean | undefined>;
const vocabulary = {
  ru:{unit:'Единица времени', minutes:'Минуты', hours:'Часы', days:'Сутки', indefinite:'Бессрочно',
    save:'Сохранить', cancel:'Отмена', effect:'Название', effects:'Эффекты', archive:'Архив', resize:'Изменить размер окна эффектов', close:'Закрыть эффекты',
    duration:'Длительность', add:'Добавить', edit:'Редактировать', remaining:'Осталось', hourShort:'ч', minuteShort:'мин', expired:'Истёк', pending:'Ещё не действует', active:'Действует', remove:'Удалить', share:'Показать игрокам',
    restart:'Запустить заново', invalid:'Укажите положительный целый интервал в пределах календаря.'},
  en:{unit:'Time unit', minutes:'Minutes', hours:'Hours', days:'Days', indefinite:'Indefinite',
    save:'Save', cancel:'Cancel', effect:'Name', effects:'Effects', archive:'Archive', resize:'Resize effects window', close:'Close effects',
    duration:'Duration', add:'Add', edit:'Edit', remaining:'Remaining', hourShort:'h', minuteShort:'min', expired:'Expired', pending:'Not yet active', active:'Active', remove:'Delete', share:'Show players',
    restart:'Restart', invalid:'Enter a positive whole interval within the calendar.'}
};
const travelUnits: VttEffectUnit[] = ['hours', 'days', 'indefinite'];
const dateUnits: VttEffectUnit[] = ['days', 'indefinite'];

function DurationFields({label, units, labels, amount, setAmount, unit, setUnit, fixedAmount = false}: {
  label: string; units: readonly VttEffectUnit[]; labels: typeof vocabulary[Language]; amount: string;
  setAmount: (value: string) => void; unit: VttEffectUnit; setUnit: (value: VttEffectUnit) => void; fixedAmount?: boolean;
}) {
  return <div className="vtt-time-duration">
    {unit !== 'indefinite' && <label>{label}<input type="number" min="1" step="1" required readOnly={fixedAmount} value={amount}
      onChange={event => setAmount(event.currentTarget.value)}/></label>}
    <label>{labels.unit}<select value={unit} onChange={event => setUnit(event.currentTarget.value as VttEffectUnit)}>
      {units.map(value => <option key={value} value={value}>{labels[value]}</option>)}
    </select></label>
  </div>;
}

function effectDeadline(effect: VttTimedEffect) {
  if (effect.endsAt === null) return;
  const stamp = new Date(effect.endsAt * 60_000);
  const date = {year:stamp.getUTCFullYear(), month:stamp.getUTCMonth() + 1, day:stamp.getUTCDate()};
  const time = stamp.toISOString().split('T')[1].slice(0, 5);
  return formatVttCalendar(effect.unit === 'days' ? {mode:'date', date} : {mode:'date-time', date, time});
}

function effectRemaining(effect: VttTimedEffect, calendar: VttCalendar | undefined, labels: typeof vocabulary[Language]) {
  const now = vttCalendarMinute(calendar);
  if (now === undefined || effect.endsAt === null) return;
  const minutes = Math.max(0, effect.endsAt - now);
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return [labels.remaining, hours ? hours + ' ' + labels.hourShort : '', remaining || !hours ? remaining + ' ' + labels.minuteShort : '']
    .filter(Boolean).join(' ');
}

export function VttEffectWidget({effects = [], calendar, language, revision, disabled = false, send}: {
  effects?: PublicVttEffect[]; calendar?: VttCalendar; language: Language; revision?: number; disabled?: boolean; send?: SendTimeCommand;
}) {
  const labels = vocabulary[language];
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const effectContent = useRef<HTMLDivElement>(null);
  const resizeHandle = useRef<HTMLButtonElement>(null);
  const listScrollTop = useRef<number>();
  const [open, setOpen] = useState(false);
  const [editor, setEditor] = useState<{effect?: VttTimedEffect; revision?: number}>();
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('1');
  const [unit, setUnit] = useState<VttEffectUnit>('hours');
  const [invalid, setInvalid] = useState(false);
  const ordered = [...effects].sort((a, b) => ('endsAt' in a && 'endsAt' in b ? Number(a.endsAt ?? Infinity) - Number(b.endsAt ?? Infinity) : 0));
  const active = ordered.filter(effect => !effect.expired && !effect.pending);
  const archived = ordered.filter(effect => effect.expired || effect.pending);
  const first = active[0];
  const canAdd = Boolean(send);
  const showWidget = canAdd || effects.length > 0;
  const allowedUnits: readonly VttEffectUnit[] = calendar?.mode === 'date' ? dateUnits : calendar?.mode === 'date-time' ? travelUnits : (['indefinite'] as const);
  const fixedAmount = Boolean(editor?.effect && !allowedUnits.includes(unit));
  const units = fixedAmount ? [unit, ...allowedUnits] : allowedUnits;
  useLayoutEffect(() => {
    if (editor || !effectContent.current || listScrollTop.current === undefined) return;
    effectContent.current.scrollTop = listScrollTop.current;
    listScrollTop.current = undefined;
  }, [editor]);
  useLayoutEffect(() => {
    if (open && resizeHandle.current) return bindVttEffectResize(resizeHandle.current);
  }, [open, showWidget]);
  const openForm = (effect?: VttTimedEffect) => {
    listScrollTop.current = effectContent.current?.scrollTop;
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
  const renderEffect = (effect: PublicVttEffect) => {
    const detail = send && 'endsAt' in effect ? effect as VttTimedEffect : undefined;
    return <li key={effect.id}>
      <div className="vtt-effect-row"><span>{effect.name}</span>
        <small>{effect.pending ? labels.pending : effect.expired ? labels.expired : (detail?.unit === 'indefinite' || effect.indefinite) ? labels.indefinite : detail ? effectDeadline(detail) : labels.active}
          {detail && detail.endsAt !== null && !effect.expired && !effect.pending && <span data-vtt-effect-remaining>{effectRemaining(detail, calendar, labels)}</span>}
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
          disabled={disabled || (detail.unit !== 'indefinite' && !advanceVttCalendar(calendar, detail.amount, detail.unit))}
          onClick={() => void send('set-time-effect', {operation:'restart', id:effect.id})}>{labels.restart}</button>}
      </div>}
    </li>;
  };
  if (!showWidget) return null;

  return <div className="vtt-effect-widget" data-vtt-effects onKeyDown={event => {
    if (event.key !== 'Escape' || !open) return;
    event.stopPropagation();
    if (editor) leaveForm();
    else close();
  }}>
    <button ref={trigger} type="button" className="vtt-effect-trigger" aria-label={labels.effects}
      aria-expanded={open} aria-controls={id} onClick={() => open ? close() : setOpen(true)}>
      <span title={first?.name}>{first?.name ?? labels.effects}</span>
      {active.length > 1 && <small>+{active.length - 1}</small>}
    </button>
    {open && <section className="vtt-effect-popover" id={id} aria-label={labels.effects}>
      <header><strong>{labels.effects} · {active.length}</strong>
        {canAdd && !editor && <button ref={addButton} type="button" className="secondary" disabled={disabled}
          onClick={() => openForm()}>{labels.add}</button>}
        <button type="button" className="secondary" aria-label={labels.close} onClick={close}>×</button>
      </header>
      <div className="vtt-effect-content" ref={effectContent} tabIndex={0}>
        <div hidden={Boolean(editor)}>
          {active.length > 0 && <ul className="vtt-effect-list" data-vtt-active-effects>{active.map(renderEffect)}</ul>}
          {archived.length > 0 && <details className="vtt-effect-archive">
            <summary>{labels.archive} · {archived.length}</summary>
            <ul className="vtt-effect-list" data-vtt-archived-effects>{archived.map(renderEffect)}</ul>
          </details>}
        </div>
        {editor && send && <form className="vtt-time-fields" onSubmit={async event => {
          event.preventDefault();
          const duration = unit === 'indefinite' ? null : Number(amount);
          const valid = editor.effect ? editVttEffect(editor.effect, calendar, name, duration, unit)
            : unit === 'indefinite' || advanceVttCalendar(calendar, duration, unit);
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
      </div>
      <footer><button ref={resizeHandle} type="button" className="vtt-effect-resize" title={labels.resize}
        aria-label={labels.resize}></button></footer>
    </section>}
  </div>;
}
