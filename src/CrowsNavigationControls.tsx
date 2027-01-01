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
   {recovery?.tier===2&&<small>{t('Ориентировка восстановится по завершении дневного перехода или отдыха.','Orientation is recovered when the day’s journey or rest is completed.')}</small>}
  </>}
 </section>
}

export function LostRouteChoice({navigation:n,requested,ru,disabled,resting,roll,editing,draft,directions,edit,append,undo,reset,cancel}:{navigation:CrowNavigationView;requested:number[];ru:boolean;disabled:boolean;resting:boolean;roll:()=>void;editing:boolean;draft:number[];directions:number[];edit:()=>void;append:(direction:number)=>void;undo:()=>void;reset:()=>void;cancel:()=>void}){
 const t=(r:string,en:string)=>ru?r:en,plan=n.plan;
 const labels=ru?['В','СВ','СЗ','З','ЮЗ','ЮВ']:navigationDirections;
 const names=ru?['восток','северо-восток','северо-запад','запад','юго-запад','юго-восток']:['east','northeast','northwest','west','southwest','southeast'];
 return <section data-crow-lost-route tabIndex={-1} className="cp-card cp-navigation-private">
  <strong>{t('Проводник потерял путь.','Guide lost the way.')}</strong>
  {resting&&<small role="status" data-crow-lost-rest-lock>{t('Выбор пути доступен после завершения или отмены отдыха.','Choose the route after completing or cancelling rest.')}</small>}
  <div className="cp-navigation-legend"><span><i className="cp-nav-requested"/>{t('Путь игроков','Players’ proposal')}</span>{(plan||editing)&&<span><i className="cp-nav-actual"/>{editing?t('Фактический путь','Actual route'):t('Тайный бросок','Secret roll')}</span>}</div>
  {plan?<><p data-crow-navigation-plan>{plan.faces.map((f,i)=>f+' → '+labels[plan.route[i]]).join(' · ')}</p>{!plan.valid&&<p role="status" className="cp-alert">{t('Бросок выходит за карту. Выберите фактический путь на карте.','Roll leaves the map. Choose the actual route on the map.')}</p>}</>:!editing&&<button type="button" data-crow-navigation-roll disabled={disabled||requested.length>128} onClick={roll}>{t('Бросить тайные направления','Roll secret directions')}</button>}
  {!editing?<button type="button" className="secondary" aria-expanded={false} data-crow-lost-override-toggle onClick={edit} disabled={disabled}>{t('Выбрать фактический путь на карте','Choose actual route on map')}</button>:<div className="cp-navigation-override" data-crow-lost-edit>
   <small role="status" data-crow-lost-draft-count>{t('Выбрано ','Selected ')}{draft.length}/{requested.length} · {draft.length>=requested.length?t('Путь выбран','Route selected'):t('Нажмите соседний гекс на карте','Click the next hex on the map')}</small>
   <div className="cp-row"><button type="button" className="secondary" data-crow-lost-undo disabled={disabled||!draft.length} onClick={undo}>{t('Назад на гекс','Undo step')}</button><button type="button" className="secondary" data-crow-lost-reset disabled={disabled||!draft.length} onClick={reset}>{t('Сначала','Start over')}</button><button type="button" className="secondary" data-crow-lost-edit-cancel disabled={disabled} onClick={cancel}>{t('Отменить выбор','Cancel selection')}</button></div>
   <details className="cp-navigation-keyboard"><summary>{t('Выбор направления с клавиатуры','Choose direction with keyboard')}</summary><div className="cp-row">{labels.map((label,i)=><button type="button" className="secondary" key={i} aria-label={t('Шаг на ','Step ')+names[i]} data-crow-lost-direction={i} disabled={disabled||!directions.includes(i)} onClick={()=>append(i)}>{label}</button>)}</div></details>
  </div>}
 </section>
}
