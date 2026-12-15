import {useEffect, useRef, useState, type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import type {Journey} from './expedition';
import {campCheckIds, type CampPlan, type CampShelter} from './campRestPlan';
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
  const plan = camp.plan;
  const enabled = plan ? campCheckIds.filter(id=>plan.checks[id].enabled).length : 0;
  const checkName = {
    encounter:t('Встреча в лагере','Camp encounter'),
    miasma:t('Миазма, если применима','Miasma if applicable')
  };
  function editPlan(change:Partial<CampPlan>) {
    if (camp?.id && plan && !disabled) void act('plan',camp.id,{plan:{...plan,...change}});
  }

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
        </> : !journey.master ? <>
          <p role="status">{camp.phase==='proposed' ? t('Мастер видит заявку.','The GM can see the proposal.')
            : t('Ожидаем заявку.','Waiting for the proposal.')}</p>
          {missing.length>0 && <p>{t('Нет рациона','No ration')} · {missing.join(', ')}</p>}
        </> : camp.phase==='proposed' && camp.id ? <form onSubmit={event=>{
          event.preventDefault();
          void act('confirm',camp.id!,{hours,nextDate});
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
          {plan && <>
            <label>{t('Укрытие','Shelter')}
              <select aria-label={t('Укрытие','Shelter')} value={plan.shelter} disabled={disabled}
                onChange={e=>editPlan({shelter:e.currentTarget.value as CampShelter})}>
                <option value="unknown">{t('Не указано','Unspecified')}</option>
                <option value="sheltered">{t('Под укрытием','Sheltered')}</option>
                <option value="exposed">{t('На открытом месте','Exposed')}</option>
              </select>
            </label>
            <details>
              <summary>{t('Дозор','Watch')} · {plan.watchers.length || t('без дозора','no watch')}</summary>
              {Boolean(camp.participants?.length) && <label>{t('Часы дозора','Watch hours')}
                <select value={plan.watchHours} disabled={disabled}
                  onChange={e=>editPlan({watchHours:Number(e.currentTarget.value)})}>
                  {Array.from({length:journey.day?6:24},(_,i)=><option key={i+1}>{i+1}</option>)}
                </select>
              </label>}
              {camp.participants?.map(hero=><label key={hero.id}>
                <input type="checkbox" checked={plan.watchers.includes(hero.id)} disabled={disabled}
                  onChange={e=>editPlan({watchers:e.currentTarget.checked?[...plan.watchers,hero.id]
                    :plan.watchers.filter(id=>id!==hero.id)})}/>
                {hero.name}
              </label>)}
              {journey.day && plan.watchers.length>0 && 6-plan.watchHours<4 &&
                <p role="status">{t('Дозорные спят меньше четырёх часов.','Watchers get less than four hours of sleep.')}</p>}
            </details>
            {journey.day && <details>
              <summary>{t('Проверки','Checks')} · {enabled ? `${enabled}/${campCheckIds.length}` : t('отключены','disabled')}</summary>
              <p>{t('Броски только после подтверждения.','Rolls happen only after confirmation.')}</p>
              {campCheckIds.map(id=>{
                const check = plan.checks[id];
                return <div key={id} className="camp-check">
                  <small>{id==='encounter'?t('Во время отдыха','During rest'):t('По завершении','On completion')}</small>
                  <label><input type="checkbox" checked={check.enabled} disabled={disabled}
                    onChange={e=>editPlan({checks:{...plan.checks,[id]:{...check,enabled:e.currentTarget.checked}}})}/>
                    {checkName[id]}
                  </label>
                  <select value={check.audience} aria-label={t('Видимость: ','Visibility: ')+checkName[id]}
                    disabled={disabled||!check.enabled}
                    onChange={e=>editPlan({checks:{...plan.checks,[id]:{...check,audience:e.currentTarget.value==='all'?'all':'gm'}}})}>
                    <option value="gm">{t('Мастеру','GM only')}</option>
                    <option value="all">{t('Всем','Everyone')}</option>
                  </select>
                </div>;
              })}
              <button type="button" disabled={disabled} onClick={()=>{
                const value = enabled===0;
                editPlan({checks:{encounter:{...plan.checks.encounter,enabled:value},
                  miasma:{...plan.checks.miasma,enabled:value}}});
              }}>{enabled?t('Отключить все','Disable all'):t('Включить все','Enable all')}</button>
            </details>}
            {journey.day && enabled>0 && <small>{t('Проверки пока недоступны в этой сборке.',
              'Checks are not available in this build yet.')}</small>}
          </>}
          <footer>
            <button type="button" disabled={disabled} onClick={async()=>{
              if (await act('cancel',camp.id!)) dismiss();
            }}>{t('Отменить заявку','Cancel proposal')}</button>
            <button className="jr-submit" disabled={disabled||Boolean(journey.day&&enabled>0)}>{t('Подтвердить отдых','Confirm rest')}</button>
          </footer>
        </form> : <p>{t('Ожидаем заявку.','Waiting for the proposal.')}</p>}
      </div>
    </dialog>,document.body)}
  </>;
}
