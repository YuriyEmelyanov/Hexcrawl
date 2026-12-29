import {useEffect, useId, useLayoutEffect, useRef, useState} from 'react';
import {villageCycleProgress,calendarFromDraft, compactVttCalendar, compactVttCalendarDisplay, stepVttCalendarDraft, vttCalendarDraft, vttCalendarMinute, sameVttCalendar, VTT_CALENDAR_LABELS,VTT_CLIMATES,VTT_CLIMATE_LABELS,
  type VttCalendar, type VttCalendarDisplay, type VttCalendarDraft,type VttClimate,type VillageCycleGrowth} from './vttCalendar';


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

function stepCalendarEditor(draft: VttCalendarDraft, field: Field, increment: number) {
  if (field !== 'hour' && field !== 'minute') return stepVttCalendarDraft(draft, field, increment);
  const [hour, minute] = draft.time.split(':').map(Number);
  const total = hour * 60 + minute + increment * (field === 'hour' ? 60 : 1);
  const days = Math.floor(total / 1440);
  const date = days ? stepVttCalendarDraft(draft, 'day', days) : draft;
  if (days && date === draft) return draft;
  const time = ((total % 1440) + 1440) % 1440;
  const digits = (value: number) => String(value).padStart(2, '0');
  return {...date, time:digits(Math.floor(time / 60)) + ':' + digits(time % 60)};
}

function formatShift(minutes: number, ru: boolean) {
  const magnitude = Math.abs(minutes);
  const parts: string[] = [];
  const days = Math.floor(magnitude / 1440);
  const hours = Math.floor(magnitude % 1440 / 60);
  const remainder = magnitude % 60;
  if (days) parts.push(days + (ru ? ' дн.' : ' d'));
  if (hours || !magnitude) parts.push(hours + (ru ? ' ч' : ' h'));
  if (remainder) parts.push(remainder + (ru ? ' мин' : ' min'));
  return (minutes < 0 ? '−' : '+') + parts.join(' ');
}

function CalendarWheel({label, value, entry, error, disabled, step, change}: {
  label: string; value: string; entry?: string; error?: string; disabled: boolean;
  step: (increment: number) => void; change: (value: string) => void;
}) {
  const inputId = useId();
  const errorId = useId();
  const swipe = useRef<{pointerId: number; y: number}>();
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
  return <div ref={wheel} className="vtt-calendar-wheel" role="group" aria-labelledby={inputId + '-label'}>
    <label htmlFor={inputId} id={inputId + '-label'}>{label}</label>
    <div className="vtt-calendar-stepper">
      <button type="button" disabled={disabled} aria-label={label + ' −'} onClick={() => step(-1)}>−</button>
      <input id={inputId} className="vtt-calendar-entry" type="text" inputMode="numeric" disabled={disabled}
        value={entry ?? value} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined}
        onFocus={event => event.currentTarget.select()}
        onChange={event => change(event.currentTarget.value)}
        onKeyDown={event => {
          if (disabled || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
          event.preventDefault();
          step(event.key === 'ArrowUp' ? 1 : -1);
        }}
        onPointerDown={event => {
          if (!disabled && (event.pointerType === 'touch' || event.pointerType === 'pen')) {
            swipe.current = {pointerId:event.pointerId, y:event.clientY};
          }
        }}
        onPointerMove={event => {
          const start = swipe.current;
          if (!start || start.pointerId !== event.pointerId) return;
          const increment = Math.trunc((start.y - event.clientY) / 22);
          if (!increment) return;
          start.y -= increment * 22;
          step(increment);
        }}
        onPointerUp={() => { swipe.current = undefined; }}
        onPointerCancel={() => { swipe.current = undefined; }}
        onLostPointerCapture={() => { swipe.current = undefined; }}/>
      <button type="button" disabled={disabled} aria-label={label + ' +'} onClick={() => step(1)}>+</button>
    </div>
    {error && <span id={errorId} role="status">{error}</span>}
  </div>;
}

export function VttCalendarWidget({calendar, display, revision, language, disabled, crows=false, classic=false, restLocked=false, save,completeVillageCycle,adjustVillageCycle,villageCycleHome=true}: {
  calendar?: VttCalendar; display?: VttCalendarDisplay; language: 'ru' | 'en'; disabled: boolean;
  revision?:number; crows?:boolean; classic?:boolean; restLocked?:boolean; villageCycleHome?:boolean; completeVillageCycle?:(growth:VillageCycleGrowth)=>Promise<boolean|undefined>; adjustVillageCycle?:(delta:1|-1)=>Promise<boolean|undefined>; save?: (calendar: VttCalendar, revision?: number, basis?: VttCalendar) => Promise<boolean | undefined>;
}) {
  const [editor, setEditor] = useState<{part:'date' | 'year' | 'hour'; draft:VttCalendarDraft;
    entries:Partial<Record<Field,string>>; climate?:VttClimate; revision?:number; basis?:VttCalendar}>();
  const [saveFailed,setSaveFailed]=useState(false);
  const [cycleMenu,setCycleMenu]=useState(false);
  const labels = VTT_CALENDAR_LABELS[language];
  const ru = language === 'ru';
  const compact = display ? compactVttCalendarDisplay(display, language) : calendar && compactVttCalendar(calendar, language);
  const climateEnabled=crows||classic;
  const cycle=save&&crows?villageCycleProgress(calendar):undefined;
  const last=save&&crows?calendar?.villageCycleLast:undefined;
  useEffect(()=>{if(!cycle?.due)setCycleMenu(false);},[cycle?.due]);
  const season=calendar?.climate?VTT_CLIMATE_LABELS[calendar.climate][language]:undefined;
  const draft = editor?.draft;
  const conflict = Boolean(editor&&!sameVttCalendar(editor.basis,calendar));
  const editBlocked = disabled||restLocked||conflict;
  const invalidEntry = (field: Field) => {
    const entry = editor?.entries[field];
    return entry !== undefined && !validEntry(field, entry);
  };
  const hasInvalidEntry = Object.keys(editor?.entries ?? {}).some(field => invalidEntry(field as Field));
  const validation = draft && calendarFromDraft(draft);
  const validatedCalendar = validation?.calendar;
  const nextCalendar = validatedCalendar?.mode === 'date' && calendar?.mode === 'date'
    ? {...validatedCalendar, keptTime:calendar.keptTime} : validatedCalendar;
  const currentMinute = vttCalendarMinute(calendar);
  const nextMinute = vttCalendarMinute(nextCalendar);
  const fields: Field[] = editor?.part === 'hour' ? ['hour', 'minute'] : editor?.part === 'year' ? ['year'] : ['day', 'month'];
  const opener = useRef<HTMLButtonElement | null>(null);
  const restoreFocus = useRef(false);
  useLayoutEffect(() => {
    if (editor || !restoreFocus.current || disabled) return;
    restoreFocus.current = false;
    // Saving temporarily disables the trigger. Restore only after React enables
    // it again, and leave focus alone if the user moved to a different tool.
    if (document.activeElement === document.body) opener.current?.focus({preventScroll:true});
  }, [editor, disabled]);
  const dismiss = () => {
    restoreFocus.current = true;
    setEditor(undefined);
    setSaveFailed(false);
  };
  const open = (part: 'date' | 'year' | 'hour', trigger: HTMLButtonElement) => {
    restoreFocus.current = false;
    setCycleMenu(false);
    setSaveFailed(false);
    opener.current = trigger;
    if (editor?.part === part) return dismiss();
    const next = editor?.draft ?? vttCalendarDraft(calendar);
    setEditor({part, draft:part === 'hour' ? {...next, mode:'date-time'} : next,
      entries:{}, climate:editor?editor.climate:calendar?.climate,revision:editor?.revision ?? revision,basis:editor?editor.basis:calendar});
  };
  if (!compact&&!(save&&(climateEnabled&&season||cycle))) return null;
  if (!save) return <div className="vtt-calendar-widget" data-vtt-calendar role="status">
    {compact?.date && <span>{compact?.date}</span>}{compact?.year && <span>{compact?.year}</span>}
    {compact?.time && <strong>{compact?.time}</strong>}{compact?.climate&&<span data-vtt-climate>{compact.climate}</span>}
  </div>;
  return <div className="vtt-calendar-control" onKeyDown={event => {
    if ((!editor&&!cycleMenu) || event.key !== 'Escape' || event.nativeEvent.isComposing) return;
    if(cycleMenu){setCycleMenu(false);event.preventDefault();event.stopPropagation();return;}
    event.preventDefault();
    event.stopPropagation();
    dismiss();
  }}>
    <div className="vtt-calendar-widget" data-vtt-calendar>
      {compact?.date && <button type="button" disabled={disabled} aria-label={(ru ? 'Дата' : 'Date') + ': ' + compact?.date}
        aria-expanded={editor?.part === 'date'} onClick={event => open('date', event.currentTarget)}>{compact?.date}</button>}
      {compact?.year && <button type="button" disabled={disabled} aria-label={labels.year + ': ' + compact?.year}
        aria-expanded={editor?.part === 'year'} onClick={event => open('year', event.currentTarget)}>{compact?.year}</button>}
      {compact?.time && <button className="vtt-calendar-hour" type="button" disabled={disabled} aria-label={labels.time + ': ' + compact?.time}
        aria-expanded={editor?.part === 'hour'} onClick={event => open('hour', event.currentTarget)}>{compact?.time}</button>}
      {climateEnabled&&season&&<button type="button" className="vtt-calendar-climate" data-vtt-current-climate
        aria-label={(ru?'Сезон: ':'Season: ')+season} disabled={disabled} aria-expanded={editor?.part==='date'} onClick={event=>open('date',event.currentTarget)}>{season}</button>}
      {cycle&&<span data-vtt-village-cycle data-vtt-cycle-due={cycle.due} title={ru?'Цикл деревни — 20 игровых дней':'Village cycle — 20 game days'}>
        <span className="vtt-cycle-label">{ru?'Цикл деревни':'Village cycle'}</span>
        <span className="vtt-cycle-counter">
          {adjustVillageCycle&&cycle.elapsed>0&&<button type="button" data-vtt-cycle-adjust="-1" disabled={disabled||Boolean(editor)||cycleMenu} aria-label={ru?'Убрать день цикла':'Subtract cycle day'} title={ru?'−1 день цикла (не календаря)':'−1 cycle day (not calendar)'} onClick={()=>void adjustVillageCycle(-1)}>−</button>}
          <span data-vtt-cycle-progress role="status">{cycle.progress}/20{cycle.overdue>0?' · +'+cycle.overdue:''}</span>
          {adjustVillageCycle&&<button type="button" data-vtt-cycle-adjust="1" disabled={disabled||Boolean(editor)||cycleMenu} aria-label={ru?'Добавить день цикла':'Add cycle day'} title={ru?'+1 день цикла (не календаря)':'＋1 cycle day (not calendar)'} onClick={()=>void adjustVillageCycle(1)}>+</button>}
        </span>
        {cycle.due&&<span className="vtt-cycle-state">{ru?'готов':'due'}</span>}</span>}
      {cycle?.due&&completeVillageCycle&&<button type="button" data-vtt-complete-village-cycle disabled={disabled||Boolean(editor)||!villageCycleHome} title={!villageCycleHome?(ru?'Нет домашней деревни':'No home village'):undefined}
        aria-expanded={cycleMenu} onClick={()=>setCycleMenu(v=>!v)}>{ru?'Завершить цикл':'Complete cycle'}</button>}
      {last&&<details data-vtt-village-cycle-result>
        <summary>{ru?'Цикл':'Cycle'} · {last.previous}→{last.resultProsperity} · {ru?'событие':'event'} {last.event}</summary>
        <span>{last.detail[language]}</span>
      </details>}
    </div>
    {cycleMenu&&cycle?.due&&completeVillageCycle&&<div className="vtt-calendar-editor" data-vtt-village-growth role="group" aria-label={ru?'Рост процветания':'Prosperity growth'}>
      {([['already','Рост уже учтён','Growth already applied'],['none','Роста не было (−1)','No growth (−1)'],['spending','Расходы ≥10 000 зм (+1)','Spending ≥10,000 gc (+1)']] as const).map(([id,r,e])=>
        <button type="button" key={id} disabled={disabled} onClick={async()=>{if(await completeVillageCycle(id))setCycleMenu(false);}}>{ru?r:e}</button>)}
      <button type="button" className="secondary" onClick={()=>setCycleMenu(false)}>{ru?'Отмена':'Cancel'}</button>
    </div>}
    {editor && draft && <form className="vtt-calendar-editor" onSubmit={async event => {
      event.preventDefault();
      const next = nextCalendar;
      if (editBlocked||hasInvalidEntry||!next||next.mode==='off')return;
      setSaveFailed(false);
      if(await save(
        {...next, ...(editor.climate&&{climate:editor.climate}),parts:calendar && calendar.mode !== 'off' ? (calendar.hidden ? [] : calendar.parts) : undefined}, editor.revision, editor.basis)) dismiss();
      else setSaveFailed(true);
    }}>
      <div className="vtt-calendar-wheels">
        {fields.map(field => <CalendarWheel key={field} disabled={editBlocked} entry={editor.entries[field]}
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
          label={field === 'hour' ? (ru ? 'Часы' : 'Hours') : field === 'minute' ? (ru ? 'Минуты' : 'Minutes') : labels[field]}
          value={wheelValue(draft, field)}
          step={increment => setEditor(current => {
            if (!current) return;
            const next = stepCalendarEditor(current.draft, field, increment);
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
      {restLocked?<span role="status" data-vtt-calendar-rest-lock>{ru?'Завершите или прервите текущий отдых перед изменением даты.':'Finish or interrupt the current rest before editing the date.'}</span>:conflict?<span role="status" data-vtt-calendar-conflict>{ru?'Календарь изменился. Откройте редактирование заново.':'The calendar changed. Reopen the editor.'}</span>:saveFailed&&<span role="status">{ru?'Дата не сохранена. Повторите после обновления состояния.':'Date was not saved. Retry after the state updates.'}</span>}
      <div className="vtt-calendar-editor__footer">
        {climateEnabled&&editor.part==='date'&&<select className="vtt-calendar-climate-select" data-vtt-climate-control
          aria-label={ru?'Сезон / климат':'Season / climate'} title={ru?'Сезон / климат':'Season / climate'} disabled={editBlocked} value={editor.climate??''}
          onChange={event=>{const climate=event.currentTarget.value as VttClimate|'';setEditor(current=>current&&({...current,climate:climate||undefined}));}}>
          <option value="">{ru?'Сезон: —':'Season: —'}</option>{VTT_CLIMATES.map(id=><option key={id} value={id}>{VTT_CLIMATE_LABELS[id][language]}</option>)}
        </select>}
        {!hasInvalidEntry && currentMinute !== undefined && nextMinute !== undefined &&
          <output className="vtt-calendar-destination">{formatShift(nextMinute - currentMinute, ru)}</output>}
        <div className="vtt-calendar-editor__actions">
          <button type="button" className="secondary" onClick={dismiss} aria-label={ru ? 'Отмена' : 'Cancel'}>×</button>
          <button type="submit" disabled={editBlocked || hasInvalidEntry || !validation?.calendar} aria-label={ru ? 'Сохранить' : 'Save'}>✓</button>
        </div>
      </div>
    </form>}
  </div>;
}
