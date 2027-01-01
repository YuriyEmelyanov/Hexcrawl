import {useEffect,useState} from 'react';
import {navigationDirections,type CrowNavigationView} from './crowsNavigation';
import './crows-journey.css';

type Send=(action:Record<string,unknown>)=>void|Promise<unknown>;

export function NavigationRecovery({navigation:n,serial,spent,ru,disabled,send}:{navigation?:CrowNavigationView;serial:number;spent:number;ru:boolean;disabled:boolean;send:Send}){
 const t=(r:string,en:string)=>ru?r:en;
 if(!n||!n.lost&&n.recovery?.serial!==serial)return null;
 const recovery=n.recovery?.serial===serial?n.recovery:undefined;
 return <section className="cp-card cp-navigation-private" data-crow-navigation-private>
  <strong>{n.lost?t('Отряд заблудился · только мастер','Party lost · GM only'):t('Ориентировка восстановлена · только мастер','Back on track · GM only')}</strong>
  {recovery?<small data-crow-navigation-recovery>{t('Восстановить ориентировку','Back on track')} · {['','I','II','III'][recovery.tier]} · 2d10 {recovery.faces.join(' + ')} → {recovery.total} · {recovery.tier===1?t('Отряд остаётся потерянным','Party remains lost'):recovery.tier===2?t('В конце сегодняшнего пути','At the end of today’s journey'):t('В начале пути','At journey start')}</small>:n.lost&&serial>n.sinceSerial?<small>{t('Задача проводника сегодня — тайная проверка ориентировки (Разум). Игроки видят свой план.','The Guide’s actual task today is a secret Mind check to get back on track. Players see their plan.')}</small>:null}
  {recovery&&!spent&&(n.lost||n.reason==='start')&&<details><summary>{t('Корректировка проверки мастером','GM check correction')}</summary><div className="cp-row">{[1,2,3].map(tier=><button type="button" key={tier} aria-pressed={recovery.tier===tier} disabled={disabled} onClick={()=>send({op:'crow-navigation-override',tier})}>{['','I','II','III'][tier]}</button>)}</div><small>{t('Миазменное преимущество при тайной проверке вместо безопасного плана мастер учитывает вручную.','For the secret check replacing a safe plan, the GM adjudicates any Miasma edge manually.')}</small></details>}
  {n.lost&&<><small>{t('Подтвердите восстановление только после явного события в игре. Сам по себе отдых или появление нового ориентира не снимает состояние.','Confirm recovery only after an in-fiction event. Rest or a newly seen landmark alone does not clear Lost.')}</small>
   <div className="cp-row">{([['map','Нашли карту','Found a map'],['landmark','Узнали место','Recognized place'],['npc','Подсказка NPC','NPC directions'],['gm','Решение мастера','GM ruling']] as const).map(([reason,r,en])=><button type="button" className="secondary" key={reason} disabled={disabled} data-crow-navigation-recover={reason} onClick={()=>send({op:'crow-navigation-recover',reason})}>{t(r,en)}</button>)}</div>
   {recovery?.tier===2&&spent>0&&<button type="button" disabled={disabled} onClick={()=>send({op:'crow-navigation-end'})}>{t('Завершить путь сегодня · восстановиться','End today’s journey · recover')}</button>}
  </>}
 </section>
}

export function LostRouteChoice({navigation:n,requested,ru,disabled,roll,confirm}:{navigation:CrowNavigationView;requested:number[];ru:boolean;disabled:boolean;roll:()=>void;confirm:Send}){
 const t=(r:string,en:string)=>ru?r:en,plan=n.plan,key=(plan?.route??requested).join(',');
 const [override,setOverride]=useState(false),[actual,setActual]=useState<number[]>(plan?.route??requested),[count,setCount]=useState(requested.length);
 useEffect(()=>{setActual(plan?.route??requested);setCount(requested.length);setOverride(false)},[key,requested.join(',')]);
 const labels=ru?['В','СВ','СЗ','З','ЮЗ','ЮВ']:navigationDirections;
 return <section data-crow-lost-route tabIndex={-1} className="cp-card cp-navigation-private">
  <strong>{t('Проводник потерял путь.','Guide lost the way.')}</strong>
  <small>{t('Тайный d6 на каждый уход из гекса. Северный край сетки: 1 = СЗ, далее по часовой стрелке. Игрокам остаётся их маршрут.','Secret d6 for each hex departure. North edge of the grid: 1 = NW, then clockwise. Players retain their proposal.')}</small>
  {plan?<><p data-crow-navigation-plan>{plan.faces.map((f,i)=>f+' → '+labels[plan.route[i]]).join(' · ')}</p>{!plan.valid&&<p role="status" className="cp-alert">{t('Бросок ведёт за пределы карты. Выберите допустимый фактический путь вручную.','The roll leads beyond the map. Adjudicate a valid actual route privately.')}</p>}</>:<button type="button" data-crow-navigation-roll disabled={disabled||requested.length>128} onClick={roll}>{t('Бросить тайные направления','Roll secret directions')}</button>}
  <button type="button" className="secondary" aria-expanded={override} data-crow-lost-override-toggle onClick={()=>setOverride(!override)} disabled={disabled}>{t('Выбрать фактический путь','Adjudicate actual route')}</button>
  {override&&<div className="cp-navigation-override">
   <label>{t('Гексов до остановки','Hexes before stopping')}<select value={count} disabled={disabled} onChange={e=>setCount(Number(e.target.value))}>{Array.from({length:Math.min(128,requested.length)},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></label>
   {actual.slice(0,count).map((d,i)=><label key={i}>{t('Шаг ','Step ')}{i+1}<select aria-label={t('Фактическое направление ','Actual direction ')+(i+1)} disabled={disabled} value={d} onChange={e=>setActual(prev=>prev.map((value,k)=>k===i?Number(e.target.value):value))}>{labels.map((label,k)=><option key={k} value={k}>{label}</option>)}</select></label>)}
   <small>{t('Если встретили узнаваемое место, остановитесь на этом шаге и восстановите ориентировку.','If you reach a recognizable place, stop on that step and resolve orientation.')}</small>
   <button type="button" data-crow-lost-override disabled={disabled||!count||count>128} onClick={()=>confirm({crowLostMode:'override',actualRoute:actual.slice(0,count)})}>{t('Подтвердить фактический путь','Confirm actual route')}</button>
  </div>}
 </section>
}
