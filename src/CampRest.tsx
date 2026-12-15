import {useEffect, useRef, useState, type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import type {Journey} from './expedition';
import './camp-rest.css';

type Props = {
  journey:Journey;
  ru:boolean;
  disabled:boolean;
  send:(action:Record<string,unknown>)=>Promise<boolean|undefined>;
  children:ReactNode;
};

export function CampRest({journey,ru,disabled,send,children}:Props) {
  const camp = journey.campRest;
  const t = (r:string,e:string)=>ru?r:e;
  const [open,setOpen] = useState(false);
  const [problem,setProblem] = useState(false);
  const [hours,setHours] = useState(6);
  const [nextDate,setNextDate] = useState(false);
  const [withoutChecks,setWithoutChecks] = useState(false);
  const [acknowledged,setAcknowledged] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  const restButton = useRef<HTMLButtonElement>(null);
  const proposal = useRef<string>();
  useEffect(()=>{
    if (open && !modal.current?.open) modal.current?.showModal();
    if (!open && modal.current?.open) modal.current.close();
  },[open]);
  if (!camp) return children;

  async function act(campOp:string, id:string, options:Record<string,unknown> = {}) {
    setProblem(false);
    const applied = await send({op:'camp-rest',campOp,id,...options});
    if (!applied) setProblem(true);
    return applied;
  }
  async function start() {
    setOpen(true);
    setProblem(false);
    if (camp?.phase==='proposed' || camp?.phase==='completed' && !acknowledged) return;
    proposal.current ??= crypto.randomUUID();
    if (await act('propose',proposal.current)) {
      proposal.current = undefined;
      setWithoutChecks(false);
      setAcknowledged(false);
    }
  }
  function dismiss() {
    if (camp?.phase==='completed') setAcknowledged(true);
    setOpen(false);
    restButton.current?.focus();
  }
  const rationPlan = camp.rations ?? [];
  const missing = rationPlan.filter(row=>!row.planned).map(row=>row.name);

  return <>
    <div className="camp-rest-stack">
      {children}
      <button ref={restButton} className="camp-rest-open" type="button" disabled={disabled}
        onClick={()=>void start()}>
        {camp.phase==='proposed'?t('Отдых · заявка','Rest · proposal'):t('Отдых','Rest')}
      </button>
    </div>
    {createPortal(<dialog ref={modal} className="jr-dialog camp-rest-dialog" onCancel={dismiss}
      aria-label={t('Отдых','Rest')} lang={ru?'ru':'en'}>
      <div className="jr-body">
        <header><h3>{t('Отдых','Rest')}</h3>
          <button type="button" aria-label={t('Закрыть','Close')} onClick={dismiss}>×</button></header>
        {problem && <p role="status">{t('Данные изменились или действие недоступно. Проверьте заявку.',
          'The proposal changed or this action is unavailable. Check the proposal.')}</p>}
        {camp.phase==='completed' ? <>
          <p role="status">{t('Отдых завершён','Rest completed')}{camp.result?.time && ` · ${camp.result.time}`}</p>
          {camp.result && <p>{t('Рационов списано','Rations spent')} · {camp.result.spent}</p>}
          {Boolean(camp.result?.missing.length) && <p>{t('Без рациона','No ration')} · {camp.result?.missing.join(', ')}</p>}
          <button type="button" onClick={dismiss}>{t('К карте','Back to map')}</button>
        </> : !journey.master ? <p role="status">
          {camp.phase==='proposed' ? t('Мастер видит заявку.','The GM can see the proposal.')
            : t('Ожидаем заявку.','Waiting for the proposal.')}
        </p> : camp.phase==='proposed' && camp.id ? <form onSubmit={event=>{
          event.preventDefault();
          void act('confirm',camp.id!,{hours,nextDate,withoutChecks});
        }}>
          {camp.position && <p>{t('Гекс','Hex')} · {camp.position.q}, {camp.position.r}{camp.time && ` · ${camp.time}`}</p>}
          {journey.day ? <p>{t('Длительность','Duration')} · 6 {t('ч','h')}</p>
            : <label>{t('Часы отдыха','Rest hours')}
              <input type="number" min="1" max="24" required value={hours} onChange={event=>setHours(event.currentTarget.valueAsNumber)}/>
            </label>}
          {camp.calendarMode==='date' && <label><input type="checkbox" checked={nextDate}
            onChange={event=>setNextDate(event.currentTarget.checked)}/>{t('Сменить день','Advance the date')}</label>}
          {camp.calendarMode==='off' && <p>{t('Календарь выключен','Calendar disabled')}</p>}
          {Boolean(rationPlan.length) && <p>{t('Плановый расход','Planned rations')} · {rationPlan.length-missing.length}</p>}
          {Boolean(missing.length) && <p>{t('Нет рациона','No ration')} · {missing.join(', ')}</p>}
          <label><input type="checkbox" checked={withoutChecks} onChange={e=>setWithoutChecks(e.currentTarget.checked)}/>
            {t('Отключить броски этой стоянки','Disable rolls for this rest')}</label>
          <footer>
            <button type="button" disabled={disabled} onClick={async()=>{
              if (await act('cancel',camp.id!)) dismiss();
            }}>{t('Отменить заявку','Cancel proposal')}</button>
            <button className="jr-submit" disabled={disabled||!withoutChecks}>{t('Подтвердить отдых','Confirm rest')}</button>
          </footer>
        </form> : <p>{t('Ожидаем заявку.','Waiting for the proposal.')}</p>}
      </div>
    </dialog>,document.body)}
  </>;
}
