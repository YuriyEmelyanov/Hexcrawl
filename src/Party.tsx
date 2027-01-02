import type {CampStock} from './CrowsCampProvisions'
import {Company,TravelSign,Crest,Portrait,RoleTokens,RoleMark,roleLabel,roleOutcome,CampMark,CrueltyMark} from './PartyMarks'
import {crowStoreContents,crowStoreLabel,localCrowStock,displayedRationAmount,formatRationAmount} from '../scripts/vtt-preview/crow-packing.mjs'
import {DayPanel,DayEditor,DayWidget,DayPassage,DayPaceChoices,needsPaceDecisionBeforeCamp,DayTrip,hexes,miles} from './CrowsJourney'
import {CrowsDayProcedure,RoleCard,RestActivityEditor,RationRestEditor,RestFoodSummary,restActivitySummary,restResult} from './CrowsDayProcedure'
import {terrainNames} from './rendering/terrainNames';
import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import {createPortal} from 'react-dom'
import {pace,movementLabel,partyRoleReadiness,palette,kinds,type Journey,type Asset,type Kind,type Hero} from './expedition'
import {privateGuideOnly} from './crowsNavigation';
import {roleOrder,taskGroup,travelTasks,procedureEffects,encounterCategories} from './crowsProcedure'
import {pendingPartyDecisions,unresolvedEncounter,type PartyDecision} from './crowsDailyDecision'
import './party.css'
import {CrowsTransportPanel,activeTransport,ridingLabel,transportName,transportIcon,type RosterSend} from './CrowsTransportPanel'
import type {HeroPlayer,HeroAssignments} from './vttHeroAccess'
import type {RosterView} from './vttRosterPanel.mjs'
type Action=Record<string,unknown>
type Send=(a:Action)=>Promise<boolean|undefined>
type Props={j:Journey,ru:boolean,disabled:boolean,send:Send,create?:(name:string)=>Promise<boolean|undefined>,showWidget?:boolean,openBattle?:()=>void,rosterView?:RosterView,sendRoster?:RosterSend,players?:HeroPlayer[],assignments?:HeroAssignments,addOwnHero?:()=>void,pendingMovement?:boolean}
const icons={
hero:'M15 5a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 1 1 4.8 0M11 8l-5 3-2 5 2 1 2-4 2-1-1 5-5 5h4l4-4 1-3 3 3 1 5h3l-1-7-4-4 1-2 2 3 5 1v-3l-4-1-3-3Z',
horse:'M2 9l2-3 1 2 9 1 3-6 2 1 1-2 1 4 3 4-2 2-4-2-1 5 3 7h-3l-3-6-2 6h-2l1-7H8l-3 7H2l3-9-1-3-3 6H0Z',
cart:'M1 4h3l2 4h16l-3 8H6ZM11 20a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 20a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
boat:'M1 15h22l-5 6H6ZM11 2v11H3ZM13 4l8 9h-8Z',
pet:'M12 10Q16 10 20 18Q21 23 12 21Q3 23 4 18Q8 10 12 10M6 10a2.5 3 0 1 1-5 0 2.5 3 0 1 1 5 0M12 5a2.5 3.5 0 1 1-5 0 2.5 3.5 0 1 1 5 0M18 5a2.5 3.5 0 1 1-5 0 2.5 3.5 0 1 1 5 0M24 10a2.5 3 0 1 1-5 0 2.5 3 0 1 1 5 0',
pack:'M3 8 12 3 21 8V21H3ZM1 9H23V12H1Z'}
function Icon({kind,color}:{kind:keyof typeof icons,color?:string}){return <svg aria-hidden="true" style={{color}} viewBox="0 0 24 24"><path fill="currentColor" d={icons[kind]}/></svg>}
const labels=(ru:boolean)=>ru?{horse:'Лошадь',pet:'Питомец',cart:'Повозка',boat:'Лодка',pack:'Багаж'}:{horse:'Horse',pet:'Pet',cart:'Cart',boat:'Boat',pack:'Pack'}
const unit=(ru:boolean,metric=false)=>metric?(ru?' км/ч':' km/h'):ru?' миль/ч':' mph'
function duration(n:number,ru:boolean){return [n>=60?Math.floor(n/60)+(ru?' ч':' h'):'',n%60?n%60+(ru?' мин':' m'):''].filter(Boolean).join(' ')}
function reason(j:Journey,ru:boolean){
 const {active,walking,auto,mounted,seats,slow}=pace(j)
 if(!active.length)return ru?'Соберите отряд':'Choose your party'
 const first=walking[0]
 if(j.segments.some(r=>r.terrain==='lake'||r.terrain==='sea'))return ru?'Вода · задайте темп':'Water · set pace'
 if(mounted)return ru?'Все едут':'All riding'
 if(slow<first.walk)return ru?'Темп транспорта':'Transport limits pace'
 return first.over?first.name+(ru?' · перегруз':' · overloaded'):seats?(ru?'Пешком':'Walking'):walking.some(h=>h.walk!==auto)?first.name+(ru?' · пешком':' · walking'):(ru?'Пешком':'Walking')
}
export function Trip({j,ru,setManualRange}:{j:Journey,ru:boolean,setManualRange?:()=>void}){
 const s=pace(j)
 if(!j.steps)return null
 if(j.day)return <DayTrip j={j} ru={ru} setManualRange={setManualRange}/>
 return <div className="journey-trip">{miles(Number((s.km/1.609344).toFixed(2)),ru)} · {s.mins?duration(s.mins,ru):ru?'Нет скорости':'No speed'}{s.arrival&&<> → {s.arrival}{s.days?' +'+s.days+(ru?' дн.':' d'):''}</>}{j.master&&<small>{!j.time?(ru?'Время суток выключено':'Clock unavailable'):j.clock?(ru?'Часы изменятся после подтверждения':'Clock advances on confirmation'):(ru?'Только прогноз · часы вручную':'Preview only · clock manual')}</small>}</div>
}
export function openParty(id='',focus?:PartyDecision['kind'],encounterIndex?:number){
 if(id==='procedure'||id==='camp'||id==='encounters'||id==='route'){
  document.querySelector<HTMLButtonElement>('[data-vtt-tab=hexcrawl]')?.click();
  if(id==='route'){
   window.dispatchEvent(new CustomEvent('crows-day-page',{detail:'movement'}));
   requestAnimationFrame(()=>{const target=document.querySelector<HTMLElement>('[data-crow-lost-route]');target?.scrollIntoView({block:'nearest'});target?.focus({preventScroll:true})});
   return;
  }
  const page=id==='camp'||id==='encounters'?id:'roles';
  window.dispatchEvent(new CustomEvent('crows-day-page',{detail:focus?{page,focus,encounterIndex}:page}));return;
 }
 window.dispatchEvent(new CustomEvent('journey-open',{detail:id}))
}
export function PartySettings({j,ru,disabled,send}:Props){
 if(j.dungeonInside)return null;
 return <fieldset className="vtt-calendar-settings vtt-widget-settings-row journey-settings"><legend>{ru?'Отряд':'Party'}</legend>
 <label><input disabled={disabled} type="checkbox" checked={j.visible} onChange={()=>send({op:'settings',visible:!j.visible})}/>{ru?'На карте':'On map'}</label>
 <label title={ru?'Ограничивает дневной путь, продвигает календарь при путешествии и отдыхе.':'Enforces the daily travel limit and advances the calendar during travel and rest.'}><input disabled={disabled} type="checkbox" checked={j.clock} onChange={()=>send({op:'settings',clock:!j.clock})}/>{j.day?(ru?'Автоучёт пути и времени':'Automatic travel and time'):ru?'Автоход времени':'Advance time'}</label>
 </fieldset>
}
function Figure({h}:{h:Hero}){return <span className="jr-figure" style={{color:h.color}}>{h.avatar?<Portrait hero={h}/>:<Icon kind="hero"/>}<span>{h.name}</span></span>}
type WidgetPosition={x:number,y:number}
function readWidgetPosition(key:string):WidgetPosition{
 try{const p=JSON.parse(localStorage.getItem(key)??'null');if(Number.isFinite(p?.x)&&Number.isFinite(p?.y))return p}catch{}
 return {x:0,y:0}
}
function usePartyDrag(key:string,widget:React.RefObject<HTMLElement|null>,compact:boolean,enabled=true){
 const [position,setPosition]=useState(()=>readWidgetPosition(key));
 const current=useRef(position);current.current=position;
 const drag=useRef<null|{id:number,x:number,y:number,start:WidgetPosition,moved:boolean}>(null);
 const suppressClick=useRef(false);
 const clamp=(next:WidgetPosition)=>{
  const el=widget.current;if(!el||!el.offsetWidth)return next;
  const rect=el.getBoundingClientRect(),rendered=el.style.translate.split(' ').map(parseFloat),originX=rect.left-(rendered[0]||0),originY=rect.top-(rendered[1]||0);
  let bottom=innerHeight-8;
  if(compact&&innerWidth<=900){const panel=document.querySelector<HTMLElement>('.vtt-panel-header');if(panel&&panel.getBoundingClientRect().top>originY) bottom=Math.min(bottom,panel.getBoundingClientRect().top-5)}
  const minX=8-originX,maxX=innerWidth-8-rect.width-originX,minY=8-originY,maxY=bottom-rect.height-originY;
  return {x:minX<=maxX?Math.min(maxX,Math.max(minX,next.x)):0,y:minY<=maxY?Math.min(maxY,Math.max(minY,next.y)):0}
 };
 const move=(next:WidgetPosition,save=false)=>{
  const p=clamp(next);current.current=p;setPosition(prev=>prev.x===p.x&&prev.y===p.y?prev:p);
  if(save)try{localStorage.setItem(key,JSON.stringify(p))}catch{}
 };
 useLayoutEffect(()=>{
  if(!enabled)return;
  const fit=()=>{if(current.current.x||current.current.y)move(current.current,true)};
  fit();window.addEventListener('resize',fit);
  const observer=new ResizeObserver(fit);if(widget.current)observer.observe(widget.current);
  return ()=>{window.removeEventListener('resize',fit);observer.disconnect()}
 },[key,enabled]);
 const finish=(e:React.PointerEvent<HTMLElement>)=>{if(drag.current?.id!==e.pointerId)return;const moved=drag.current.moved;drag.current=null;if(moved){move(current.current,true);suppressClick.current=true;}};
 const handlers={
  onPointerDown:(e:React.PointerEvent<HTMLElement>)=>{
   const target=e.target as HTMLElement;
   suppressClick.current=false;
   if(!enabled||e.button!==0||(!compact&&target.closest('button,input,select,a'))||(compact&&!target.closest('[data-party-widget]')))return;
   drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,start:current.current,moved:false};
   // Capture on the actual press target so an ordinary tap still opens the widget.
   target.setPointerCapture(e.pointerId);
  },
  onPointerMove:(e:React.PointerEvent<HTMLElement>)=>{const d=drag.current;if(d?.id!==e.pointerId)return;const dx=e.clientX-d.x,dy=e.clientY-d.y;if(!d.moved&&Math.hypot(dx,dy)<5)return;d.moved=true;e.preventDefault();move({x:d.start.x+dx,y:d.start.y+dy})},
  onPointerUp:finish,onPointerCancel:finish,onLostPointerCapture:finish,
  onClickCapture:(e:React.MouseEvent<HTMLElement>)=>{if(suppressClick.current){suppressClick.current=false;e.preventDefault();e.stopPropagation()}},
  onKeyDown:(e:React.KeyboardEvent<HTMLElement>)=>{if(compact&&!(e.target as HTMLElement).closest('[data-party-widget]')||!compact&&(e.target as HTMLElement).closest('button,input,select,a'))return;const offsets:Record<string,[number,number]>={ArrowUp:[0,-16],ArrowDown:[0,16],ArrowLeft:[-16,0],ArrowRight:[16,0]};const offset=offsets[e.key];if(e.key==='Home'||offset){e.preventDefault();e.stopPropagation();move(offset?{x:current.current.x+offset[0],y:current.current.y+offset[1]}:{x:0,y:0},true)}}
 };
 return {style:{translate:position.x+'px '+position.y+'px'},handlers};
}
function MoveablePartyWidget({master,ru,children}:{master:boolean,ru:boolean,children:ReactNode}){
 const widget=useRef<HTMLDivElement>(null);
 const draggable=usePartyDrag('hexcrawl-party-widget-position-'+(master?'gm':'guest'),widget,true);
 return <div ref={widget} className="jr-widget jr-crows-widget" data-party-draggable style={draggable.style} {...draggable.handlers}>{children}</div>
}
export function Party({j,ru,disabled,send,create,showWidget=true,openBattle,rosterView,sendRoster,players,assignments,addOwnHero,pendingMovement}:Props){
 const t=(r:string,en:string)=>ru?r:en
 const [page,set]=useState<string|null>(null),[from,setFrom]=useState(''),[msg,say]=useState(''),[undo,revert]=useState<Action|null>(null)
 const [manual,override]=useState(false),[kind,type]=useState<Kind>('horse'),[pick,choose]=useState(''),[confirm,ask]=useState(false)
 const [transportFocus,focusTransport]=useState('')
 const [query,search]=useState(''),[roleHero,setRoleHero]=useState(''),[roleBusy,setRoleBusy]=useState(false)
 const dialog=useRef<HTMLDialogElement>(null)
 const dialogDrag=usePartyDrag('hexcrawl-party-dialog-position-'+(j.master?'gm':'guest'),dialog,false,!!j.day&&page!==null)
 const [statusHost,setStatusHost]=useState<HTMLElement|null>(null)
 const [stepBusy,setStepBusy]=useState(false),stepGuard=useRef(false)
 useLayoutEffect(()=>{
  if(!j.day)return;
  const receive=(e:Event)=>setStatusHost((e as CustomEvent<HTMLElement|null>).detail)
  window.addEventListener('journey-status-host',receive)
  setStatusHost(document.querySelector<HTMLElement>('[data-party-status-host]'))
  return ()=>window.removeEventListener('journey-status-host',receive)
 },[!!j.day])

 const navigation=useRef(0)
 const roleOrigin=useRef<string|null>(null)
 const underground=Boolean(j.dungeonInside);
 const hasPendingRoute=!!(pendingMovement||j.steps)
 const s=pace(j), names=labels(ru),hero=j.heroes.find(h=>h.id===page&&h.editable),stash=j.stores.find(a=>a.id===page)
 const sel=j.assets.find(a=>a.id===pick)
 const held=(id:string)=>j.assets.filter(a=>a.holder===id)
 const storeLabel=(store:Journey['stores'][number])=>crowStoreLabel(store,ru)
 const storeContents=(id:string)=>crowStoreContents(j.assets,id)
 const title=(id:string)=>j.heroes.find(a=>a.id===id)?.name??(j.stores.find(a=>a.id===id)?storeLabel(j.stores.find(a=>a.id===id)!):'')
 const go=(id:string|null)=>{navigation.current++;if(id!=='members')search('');set(id);setRoleHero('');focusTransport('');say('');choose('');ask(false);override(!!j.manual);revert(null)}
 const dismiss=()=>{
  if(page==='range'){
   dialog.current?.close()
   requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('[data-party-manual-range]')?.focus())
  }
  go(null)
 }
 const goBack=()=>{
  if(page==='member-action')return go(roleOrigin.current);
  if(page==='range')return dismiss()
  go(sel||page==='add'?from:!j.day&&(hero||stash||page==='create'||page==='store')?'members':'party')
 }
 useEffect(()=>{const open=(e:Event)=>go((e as CustomEvent).detail||'party');window.addEventListener('journey-open',open);return()=>window.removeEventListener('journey-open',open)},[j.manual])
 useEffect(()=>{if(underground&&page&&['member-action','range','settings','create','add-member'].includes(page))go('party')},[underground,page]);
 useEffect(()=>{if(page!==null){dialog.current?.showModal();dialog.current?.scrollTo(0,0)}else dialog.current?.close()},[page,pick])
 async function apply(a:Action,next:string|null='party',back?:Action,note=''){
  if(disabled)return
  const beganAt=navigation.current
  const saved=await send(a)
  // The write belongs to the room, but its follow-up belongs to the view
  // where it started. Never reopen or replace a view the user has left.
  if(beganAt!==navigation.current)return
  if(saved){
   go(next);revert(back||null);say(note)
   if(next===null)requestAnimationFrame(()=>{
    const confirmMove=document.querySelector<HTMLButtonElement>('[data-vtt-confirm]:enabled')
    const target=confirmMove??document.querySelector<HTMLButtonElement>('[data-party-manual-range]')
    target?.focus()
   })
  }
  else say(t('Изменение не сохранено. Проверьте доступ и состояние отряда.','Change not saved. Check access and party state.'))
 }
 const applyStep=async(a:Action)=>{
  if(disabled||stepGuard.current)return
  stepGuard.current=true;setStepBusy(true);say('')
  try{await apply(a,page==='party'?'party':null)}catch{say(t('Действие не сохранено. Проверьте подключение.','Action not saved. Check connection.'))}finally{stepGuard.current=false;setStepBusy(false)}
 }
 const editRole=(id:string)=>{
  roleOrigin.current=page;
  go('member-action');setRoleHero(id);say('');
 }
 const finishRole=()=>go(roleOrigin.current);
 const campRest=j.procedure?.rest??j.procedureRest;
 const drafting=campRest?.phase==='draft';
 const camping=campRest?.phase==='event'||campRest?.phase==='miasma';
 const restMembers:any[]=drafting?(j.master?j.procedureCamp?.heroRows??[]:j.procedureRest?.own??[]):[];
 const restMember=restMembers.find(h=>h.id===roleHero);
 const activityPreparations=restMembers.filter(h=>h.activityPending)
 const restActivities:Record<string,string>=Object.fromEntries(restMembers.map(h=>[h.id,h.activity==='watch'||!h.activity||h.activity==='none'?(h.watchHours?'watch':'none'):h.activity]));
 const restLabel=(id:string)=>{const h=restMembers.find(row=>row.id===id);return restActivitySummary(h?.activity,h?.watchHours,ru)};
 const roleMember=j.heroes.find(h=>h.id===roleHero&&h.editable&&!h.away)
 const roleAssignment=(j.procedure?.roles??j.procedureRoles??[]).find(r=>r.hero===roleHero)
 const roleEffect=(h:Hero)=>{
  if(!j.master&&!h.editable||h.roleOutcome==='hidden')return '';
  const a=(j.procedure?.roles??j.procedureRoles??[]).find(r=>r.hero===h.id);
  if(!a)return '';
  if(j.master&&j.procedure&&privateGuideOnly(j.navigation,j.procedure)&&taskGroup(a.task)==='guide')return j.navigation?.recovery?.serial===j.procedure.serial?t('Ориентировка ','Back on track ')+['','I','II','III'][j.navigation.recovery.tier]:t('Тайная ориентировка','Secret navigation');
  return restResult(a.tier===undefined&&['normalRoute','scoutDanger'].includes(a.task)?{...a,tier:3}:a,ru);
 };
 const rolesLocked=!!(j.day?.spent||roleMember?.roleCommitted||roleAssignment?.tier!==undefined||(j.procedure?j.procedure.checks.length:j.procedureLocked&&!j.procedureRoleOpen))
 const saveRole=async(a:Action)=>{
  if(disabled||roleBusy)return false;const beganAt=navigation.current;setRoleBusy(true);say('');
  try{
   const ok=await send({...a,serial:j.procedure?.serial??j.procedureSerial??1});
   if(beganAt===navigation.current){
    if(ok){if(a.op!=='crow-role-roll'||roleAssignment?.task!=='treasure')finishRole();}
    else say(t('Роль не сохранена. Проверьте текущий состав, роли и день.','Role not saved. Check current party, roles and day.'));
   }
   return ok;
  }catch{if(beganAt===navigation.current)say(t('Роль не сохранена. Проверьте подключение.','Role not saved. Check connection.'));return false;}finally{setRoleBusy(false)}
 }
 const rollNext=async(h:Hero)=>{
  if(disabled||roleBusy||!h.roleCanRoll||!h.editable)return;
  const beganAt=navigation.current;setRoleBusy(true);say('');
  try{
   const assignment=(j.procedure?.roles??j.procedureRoles??[]).find(r=>r.hero===h.id),task=assignment?.task
   const ok=await send({op:'crow-role-roll',hero:h.id,...(assignment?.roleRequestId&&{roleRequestId:assignment.roleRequestId}),...(task==='track'&&{trackRequestId:assignment?.trackRequestId}),serial:j.procedure?.serial??j.procedureSerial??1});
   if(beganAt!==navigation.current)return;
   if(!ok)say(t('Роль не сохранена. Проверьте текущий состав, роли и день.','Role not saved. Check current party, roles and day.'));
   else if(task==='treasure')editRole(h.id);
  }catch{if(beganAt===navigation.current)say(t('Роль не сохранена. Проверьте подключение.','Role not saved. Check connection.'))}finally{setRoleBusy(false)}
 }
 const saveActivity=async(field:string,value:unknown,id?:string)=>{
  if(disabled||roleBusy||!drafting||!id||id!==roleHero)return false;const beganAt=navigation.current;setRoleBusy(true);say('');
  try{
   const ok=await send({op:'crow-camp-set',serial:j.procedure?.serial??j.procedureSerial??1,field,value,hero:id});
   if(beganAt===navigation.current){
    if(ok&&(field==='activityTarget'||field==='craftChoice'||field==='activities'&&!['repair','tend','craft'].includes(String(value))))finishRole();
    else if(!ok)say(t('Занятие не сохранено. Проверьте состояние лагеря.','Activity not saved. Check the camp state.'));
   }
   return ok;
  }catch{if(beganAt===navigation.current)say(t('Занятие не сохранено. Проверьте подключение.','Activity not saved. Check connection.'));return false;}finally{setRoleBusy(false)}
 }
 useEffect(()=>{if(roleHero)requestAnimationFrame(()=>{const editor=dialog.current?.querySelector('[data-party-role-editor]');editor?.scrollIntoView({block:'nearest'});if(activityPreparations.some(h=>h.id===roleHero))editor?.querySelector<HTMLSelectElement>('select:nth-of-type(1)[aria-label^="Починка"],select[aria-label^="Repair ·"],select[aria-label^="Уход за ранами"],select[aria-label^="Tend wounds"],select[data-crow-craft-choice],select[aria-label^="Разделка"],select[aria-label^="Harvest ·"]')?.focus({preventScroll:true})})},[roleHero])
 const toggle=(h:Hero)=>apply({op:'hero',hero:h.id,fields:{away:!h.away}},j.day?'party':'members',j.day?undefined:{op:'hero',hero:h.id,fields:{away:h.away}},j.day?'':h.name+t(h.away?' в пути':' на базе',h.away?' on the road':' at base'))
 const openItem=(a:Asset)=>{search('');setFrom(page||'party');choose(a.id);ask(false);say('');revert(null)}
 const preview=(before:Journey,after:Journey)=>{
 const a=pace(before),b=pace(after)
 if(a.day&&b.day)return a.day.base!==b.day.base||a.day.total!==b.day.total?
 movementLabel(after,ru)+' · '+a.day.total+' → '+hexes(b.day.total,ru)+t('/день','/day'):t('Темп прежний','Same pace')
 return a.speed!==b.speed?a.speed+' → '+b.speed+unit(ru,j.metric)+(b.mins?' · '+duration(b.mins,ru):''):j.manual?t('Ручной темп','Manual pace'):t('Темп прежний','Same pace')
 }
 const transport=rosterView&&j.day?activeTransport(rosterView,j):[]
 const transportHint=(id:string)=>!rosterView?'':[transportName(rosterView,id,ru),...rosterView.members.filter(a=>a.petId===id||a.vehicleId===id).map(a=>j.heroes.find(h=>h.id===a.heroId)?.name),...rosterView.cargo.filter(a=>a.petId===id||a.vehicleId===id).map(a=>{const row=rosterView.cargoStock.find(s=>s.id===a.entryId);return row?localCrowStock(row,ru)+' ×'+formatRationAmount(displayedRationAmount({quantity:a.quantity,rationUnits:row.rationUnits?.slice(-a.quantity)})):''})].filter(Boolean).join(' · ')
 const transportOpen=(id:string)=>{if(page!=='party')go('party');focusTransport(id)}
 useEffect(()=>{if(transportFocus)requestAnimationFrame(()=>dialog.current?.querySelector('[data-vtt-roster] .jr-transport-edit')?.scrollIntoView({block:'nearest'}))},[transportFocus]);
 const hasOwners=(id:string)=>{const a=assignments?.[id];return Array.isArray(a)?a.length>0:!!a}
 const canActFor=(id:string)=>!!j.heroes.find(h=>h.id===id&&h.editable)&&(j.master?!hasOwners(id):true)
 const {unsetRoles,eligibleRoleCount,hasAllRoles}=partyRoleReadiness(s.active)
 const roleToAssign=unsetRoles.find(h=>canActFor(h.id))
 const showRolePrompt=!!(j.day&&!j.day.spent&&!hasPendingRoute&&!underground&&!camping&&!drafting&&unsetRoles.length)
 const assignedRoles=(j.procedure?.roles??j.procedureRoles??[]).filter(r=>s.active.some(h=>h.id===r.hero&&(j.master||h.editable))&&travelTasks[r.task]?.stats.length>0)
 const pendingChecks=assignedRoles.filter(r=>r.tier===undefined&&!s.active.find(h=>h.id===r.hero)?.roleCommitted)
 const pendingRoleHeroes=s.active.filter(h=>h.roleChoicePending||!h.roleCommitted&&(h.roleCheckPending||pendingChecks.some(r=>r.hero===h.id)))
 const roleGroupNames:Record<string,string>={support:t('Помощники','Supporters'),guide:t('Проводник','Guide'),scout:t('Разведчик','Scout'),tracker:t('Следопыты','Trackers')}
 const visibleCheckGroups=roleOrder.filter(g=>j.master?assignedRoles.some(r=>taskGroup(r.task)===g):s.active.some(h=>h.roleGroup===g&&g!=='none'&&(h.roleCommitted||pendingRoleHeroes.some(p=>p.id===h.id))))
 const groupChecked=(g:string)=>!pendingRoleHeroes.some(h=>h.roleGroup===g)
 const waitingForGmNpc=!j.master&&pendingRoleHeroes.some(h=>h.roleRequired===false&&(!h.roleGroup||h.roleGroup==='none'))
 const waitingTrack=pendingChecks.find(r=>r.task==='track'&&r.trackApproval!=='approved');
 const waitingChoice=s.active.find(h=>h.roleChoicePending&&(j.master||h.editable));
 const nextCheck=s.active.find(h=>h.roleCanRoll&&pendingRoleHeroes.some(p=>p.id===h.id))
 const checkPrompt=!!(j.day&&!j.day.spent&&!hasPendingRoute&&!underground&&!camping&&!drafting&&hasAllRoles&&pendingRoleHeroes.length)

 const unassignedPlayers=j.master&&j.day?players?.filter(player=>!j.heroes.some(h=>{const assigned=assignments?.[h.id];return (Array.isArray(assigned)?assigned:[assigned]).includes(player.id)}))??[]:[]
 const navigateCharacters=(playerId?:string)=>{dismiss();document.querySelector<HTMLButtonElement>('[data-vtt-tab=characters]')?.click();requestAnimationFrame(()=>playerId?window.dispatchEvent(new CustomEvent('journey-assign-player',{detail:playerId})):addOwnHero?.())}
 const many=j.heroes.length>5
 const matching=(h:Hero)=>j.day&&page==='party'||!many||h.name.toLowerCase().includes(query.trim().toLowerCase())
 const findHero=many&&<input className="jr-search" type="search" aria-label={t('Найти по имени','Find by name')} placeholder={t('Найти по имени','Find by name')} value={query} onChange={event=>search(event.target.value)}/>
 const group=(away:boolean)=><section className={'jr-group'+(many?' jr-many':'')+(away?' jr-base':'')+(j.day?' jr-crows-group':'')} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const h=j.heroes.find(h=>h.id===e.dataTransfer.getData('text/plain')&&h.editable);if(!underground&&h&&h.away!==away)toggle(h)}}>
 {(away||!j.day)&&<h4>{away?t('На базе','At base'):t('В пути','On the road')}{!j.day&&' · '+j.heroes.filter(h=>h.away===away).length}</h4>}
 <div className="jr-line">{j.heroes.filter(h=>h.away===away&&matching(h)).map(h=><div key={h.id} className="jr-token" draggable={!underground&&h.editable} onDragStart={e=>e.dataTransfer.setData('text/plain',h.id)}>
 <button disabled={!h.editable} title={h.name} onClick={()=>go(h.id)}>{many?<>{h.avatar?<Portrait hero={h}/>:<Crest kind="hero" color={h.color}/>}<span>{h.name}</span></>:<Figure h={h}/>}</button>
 {j.day&&<CrueltyMark stats={j.procedureStats?.find(x=>x.id===h.id)} ru={ru}/>}
 {j.day&&!underground&&!away&&!camping&&(drafting?Object.prototype.hasOwnProperty.call(restActivities,h.id):true)&&<button type="button" className="jr-roster-role" data-role-next={checkPrompt&&nextCheck?.id===h.id||undefined} disabled={disabled||!h.editable} title={drafting?restLabel(h.id):roleLabel(h,ru)+(roleOutcome(h,ru)?' · '+roleOutcome(h,ru):'')} aria-label={h.name+' · '+(drafting?restLabel(h.id):roleLabel(h,ru)+(roleOutcome(h,ru)?' · '+roleOutcome(h,ru):''))} onClick={()=>editRole(h.id)}>{drafting?<CampMark/>:<RoleMark hero={h}/>}<span>{drafting?restLabel(h.id):roleLabel(h,ru)+(roleEffect(h)?'':roleOutcome(h,ru)?' · '+roleOutcome(h,ru):'')}{!drafting&&roleEffect(h)&&<small data-party-role-effect>{roleEffect(h)}</small>}</span></button>}
 {j.day&&!rosterView&&held(h.id).some(a=>a.kind==='pack')&&<small>{t('Вещи','Gear')} · {held(h.id).filter(a=>a.kind==='pack').length}</small>}
 {j.day&&!underground&&!away&&!drafting&&!camping&&!drafting&&rosterView&&(transport.length>0||j.crowTravel?.assignments.some(a=>a.mode!=='foot'))&&<button type="button" className="jr-member-travel" disabled={!h.editable||disabled||(camping||drafting)||!transport.length} onClick={()=>focusTransport(transportFocus===h.id?'':h.id)} aria-label={h.name+' · '+ridingLabel(rosterView,h,ru,j)}>{ridingLabel(rosterView,h,ru,j)}</button>}
 {!j.day&&!underground&&h.editable&&<button title={j.day?t(away?'В отряд':'На базу',away?'In the party':'At base'):t(away?'Взять в путь':'Оставить на базе',away?'Take':'Leave')} className={j.day?'jr-party-shift':'jr-shift'} disabled={disabled||camping||drafting} aria-label={h.name+t(away?(j.day?' в отряд':' в путь'):' на базу',away?' take':' leave')} onClick={()=>toggle(h)}>{away?'↑':'↓'}</button>}</div>)}
 {!underground&&!away&&(create||j.day&&j.heroes.some(h=>h.away&&h.editable))&&<button className={'jr-plus'+(j.day?' jr-crows-plus':'')} title={t('Добавить героя','Add hero')} aria-label={j.day?t('Добавить героя','Add hero'):undefined} onClick={()=>go(j.day?'add-member':'create')}>＋{!j.day&&<small>{t('Герой','Hero')}</small>}</button>}
 {!j.day&&!underground&&!j.heroes.some(h=>h.away===away)&&away&&<small>{t('Перетащите сюда или ↓','Drag a hero here or press ↓')}</small>}</div></section>
 const stashLinks=(<details className="jr-caches"><summary>{t('Схроны','Stashes')} · {j.stores.length}</summary><div className="jr-line">{j.stores.map(a=><button className="jr-store" key={a.id} onClick={()=>go(a.id)}><Icon kind="pack" color={j.heroes.find(h=>h.id===a.owner)?.color}/>{a.home?<span>{storeLabel(a)} · {storeContents(a.id).length}</span>:<>{storeLabel(a)}<small>{a.owner?title(a.owner):t('Для всех','Shared')} · {held(a.id).length}</small></>}</button>)}<button className="jr-plus" onClick={()=>go('store')}>＋<small>{t('Схрон','Stash')}</small></button></div></details>)
 const pool=s.assets.filter(a=>a.kind!=='pack')
 const carriedPets=pool.filter(x=>x.kind==='pet'&&!transport.some(carrier=>carrier.id===x.id));
 const reserve=j.assets.filter(a=>a.kind==='horse'&&!a.legacy&&j.stores.some(b=>b.id===a.holder))
 const strip=(assets:Asset[])=><span className="jr-pool">{assets.slice(0,7).map(a=><span key={a.id} title={localCrowStock(a,ru)+' · '+title(a.holder)}><Icon kind={a.kind} color={j.heroes.find(h=>h.id===a.holder)?.color}/></span>)}{assets.length>7?'+'+(assets.length-7):''}</span>
 const paceText=j.manual?t('Задал мастер','GM override'):reason(j,ru)
 const terrain=[...new Map(j.segments.map(s=>[s.terrain,s])).values()]
 const terrainLabel=(name:string)=>terrainNames[name as keyof typeof terrainNames]?.[ru?'ru':'en']||({lake:t('Озеро','Lake'),sea:t('Море','Sea')}[name]||name)
 const moved=(a:Asset,id:string)=>({...j,assets:j.assets.map(x=>x.id===a.id?{...x,holder:id}:x),heroes:j.heroes.map(h=>({...h,gear:h.gear+(a.quantity||0)*(h.id===id?1:h.id===a.holder?-1:0)}))})
 const roster=s.active.map(h=>h.name).join(', ')
 const campStatus=campRest?.phase==='event'?t('Пауза · событие','Paused · event'):drafting?t('Заявка на отдых','Rest requested'):t('Завершение','Finishing');
 const decisions=underground?[]:pendingPartyDecisions(j);
 const unresolvedAssignment=unassignedPlayers.length>0||!!addOwnHero
 const readyForRoute=!!(j.day&&s.active.length&&!underground&&!camping&&!drafting&&(hasAllRoles&&!pendingRoleHeroes.length||j.day.spent>0)&&!unresolvedAssignment&&s.day?.ready&&(s.day.left>0||j.movementAvailable)&&!j.movementExhausted)
 const encounterStage=!!(readyForRoute&&j.master&&j.procedure&&!hasPendingRoute&&!j.day?.spent&&j.procedure.checks.filter(c=>c.kind==='travel').length<procedureEffects(j.procedure,j.day!.mode).travelChecks&&!decisions.some(d=>d.kind==='encounters'))
 const routeStage=readyForRoute&&!encounterStage&&!decisions.length&&!hasPendingRoute&&!j.procedure?.interrupted
 const confirmStage=!!(j.day&&hasPendingRoute&&!underground&&!camping&&!drafting&&!decisions.length&&!encounterStage&&!unresolvedAssignment)
 const interruptedRest=!!(j.master&&j.procedureCamp?.lastInterrupted&&!campRest)
 const paceDecisionBeforeCamp=!hasPendingRoute&&needsPaceDecisionBeforeCamp(j)
 const campStage=!!(j.day&&s.active.length&&!hasPendingRoute&&!underground&&!camping&&!drafting&&!decisions.length&&!unresolvedAssignment&&s.day?.ready&&(s.day.left<=0&&!j.movementAvailable||j.movementExhausted)&&!interruptedRest&&!paceDecisionBeforeCamp)

 const decisionLabel=(d:PartyDecision)=>({encounters:t('Встречи требуют решения','Encounters need a decision'),camp:t('Событие лагеря','Camp event'),miasma:t('Решение по Миазме','Miasma decision'), 'rest-request':t('Заявка на лагерь','Rest request'),route:t('Потеря пути','Lost way')}[d.kind])+(d.count!==undefined?' · '+d.count:'');
 const decide=(d:PartyDecision)=>{
  dialog.current?.close();go(null);
  openParty(d.kind==='encounters'?'encounters':d.kind==='route'?'route':'camp',d.kind);
 }
 const stepRow=(label:ReactNode,button?:string,run?:()=>void,accessible?:string)=> <div className="jr-next-step" data-party-context-camp={label===t('Разбейте лагерь','Make camp')||undefined} data-party-context-encounter-roll={label===t('Мастер определяет случайные встречи','GM determines random encounters')&&button===t('Бросить','Roll')&&!!run||undefined}><span>{label}</span>{button&&run&&<button type="button" className="jr-next-action" disabled={disabled||roleBusy||stepBusy} aria-label={accessible??button} onClick={run}>{button}</button>}</div>
 const restCheck=j.procedureCamp?.eventIndex===undefined?undefined:j.procedure?.checks[j.procedureCamp.eventIndex]
 const canContinueRest=!!(j.master&&j.procedureCamp?.canContinue&&(!restCheck||restCheck.done))
 const decideText=(d:PartyDecision)=>d.kind==='camp'&&canContinueRest?t('Продолжите отдых','Continue the rest'):d.kind==='miasma'?t('Завершите отдых и определите последствия миазмы','Finish rest and determine miasma consequences'):d.kind==='encounters'||d.kind==='camp'?t('Мастер определяет случайные встречи','GM determines random encounters')+(d.count!==undefined?' · '+d.count:''):decisionLabel(d)
 const decisionSummary=(expanded=false,panel=false)=>decisions.filter(d=>d.kind!=='encounters').length>0&&<div className={'jr-decisions'+(expanded?' jr-decisions-expanded':'')} data-party-decisions={panel?undefined:expanded?'expanded':'widget'} data-party-panel-decisions={panel||undefined}>{decisions.filter(d=>d.kind!=='encounters').map(d=>expanded?<div key={d.kind} className="jr-decision-row" data-party-decision={panel?undefined:d.kind} data-party-panel-decision={panel?d.kind:undefined}>{stepRow(decideText(d),d.kind==='camp'&&canContinueRest?t('Продолжить','Continue'):t('Открыть','Open'),()=>d.kind==='camp'&&canContinueRest?void applyStep({op:'crow-camp-continue',detail:'',serial:j.procedure?.serial??j.procedureSerial??1}):decide(d),d.kind==='camp'&&canContinueRest?t('Продолжите отдых','Continue the rest'):decisionLabel(d))}</div>:<button type="button" className="jr-decision" data-party-decision={d.kind} key={d.kind} aria-label={decisionLabel(d)} title={decisionLabel(d)} onClick={()=>decide(d)}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 2 22 12 12 22 2 12Z" fill="none" stroke="currentColor" strokeWidth="2"/><path d="M12 6v7m0 3v2" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/></svg>{d.count!==undefined?<span>{d.count}</span>:null}</button>)}</div>

 const encounterRows=(expanded=false,panel=false)=>{
  if(!j.master||!j.procedure||underground)return null;
  const p=j.procedure, checks=p.checks.map((check,index)=>({check,index})).filter(({check})=>check.kind==='travel');
  const hits=checks.filter(({check})=>!check.skipped&&!check.cancelled&&check.die>0&&check.die<=check.en);
  const max=procedureEffects(p,j.day?.mode??2).travelChecks;
  if(!checks.length||camping||drafting)return null;
  if(!hits.length)return checks.length>=max?<small className="jr-no-encounters" data-party-no-encounters>{t('Нет встреч','No encounters')}</small>:null;
  return <div className={'jr-encounters'+(expanded?' jr-encounters-expanded':'')} data-party-encounters>{hits.map(({check,index})=>{
   const name=check.category==='monster'?t('Чудовище','Monster'):encounterCategories[check.category as keyof typeof encounterCategories]?.[ru?0:1]??t('Встреча','Encounter');
   const pending=unresolvedEncounter(check);
   return <div className="jr-encounter-row" key={index} data-party-decision={panel?undefined:pending?'encounters':undefined} data-party-panel-decision={panel&&pending?'encounters':undefined}>{(expanded||!pending)&&<span>{name}{!pending?' ✓':''}</span>}{pending&&<button type="button" className="jr-next-action" disabled={disabled} aria-label={t('Разыграть встречу · ','Resolve encounter · ')+name} onClick={()=>{dismiss();openParty('encounters','encounters',index)}}>{expanded?t('Разыграть','Resolve'):name}</button>}</div>
  })}</div>
 }
 const mapRoute=(confirm=false)=>{
  dismiss();openParty('route')
  requestAnimationFrame(()=>{
    const target=document.querySelector<HTMLButtonElement>(confirm?'[data-vtt-confirm]':'[data-vtt-movement],#movement')
    if(target&&!target.disabled){if(confirm||target.getAttribute('aria-pressed')!=='true')target.click();if(!confirm)target.focus({preventScroll:true})}
  })
 }
 const ownActive=j.master?!s.active.some(h=>hasOwners(h.id)):s.active.some(h=>h.editable)

 const restActivityToAssign=restMembers.find(h=>restActivities[h.id]==='none'&&canActFor(h.id))
 const motionMark=camping||drafting?<CampMark/>:!underground&&s.active.length>0?<TravelSign j={j}/>:null
 const renderNextSteps=(panel=false)=> <div className="jr-context-steps" data-party-next-steps>
 {j.day&&encounterRows(true,panel)}{j.day&&decisionSummary(true,panel)}{j.day&&campRest?.phase==='miasma'&&(j.master?j.procedure?.rest?.crafting!==undefined:j.procedureRest?.craftPending!==undefined)&&stepRow(t('Завершите ремесло','Finish crafting'),t('Открыть','Open'),()=>{dismiss();openParty('camp')})}{j.day&&!j.master&&campRest?.phase==='miasma'&&j.procedureRest?.craftPending===undefined&&stepRow(t('Мастер определяет последствия миазмы','GM determines miasma consequences'))}{j.day&&!j.master&&campRest?.phase==='event'&&stepRow(t('Ожидайте продолжения отдыха','Wait for the rest to continue'))}
 {j.day&&<>{!underground&&unassignedPlayers.map(player=><div key={player.id}>{stepRow(t('Назначьте персонажа игроку','Assign character to player')+' · '+player.name,t('Назначить','Assign'),()=>navigateCharacters(player.id),t('Назначьте персонажа игроку','Assign character to player')+' · '+player.name)}</div>)}
 {!underground&&addOwnHero&&stepRow(t('Добавьте персонажа','Add a character'),t('Добавить','Add'),()=>navigateCharacters(),t('Добавьте персонажа','Add a character'))}
 {showRolePrompt&&!unresolvedAssignment&&!campStage&&!paceDecisionBeforeCamp&&stepRow(t('Назначьте роли','Assign roles')+' · '+t('Не назначено ','Unassigned ')+unsetRoles.length+t(' из ',' of ')+eligibleRoleCount,roleToAssign?t('Назначить','Assign'):undefined,roleToAssign?()=>editRole(roleToAssign.id):undefined,t('Назначьте роли','Assign roles'))}
 {checkPrompt&&!unresolvedAssignment&&!campStage&&!paceDecisionBeforeCamp&&<div className="jr-check-order" data-party-check-order>
 {waitingChoice&&stepRow((!j.master&&waitingChoice.roleGroup==='guide'?t('Мастер выбирает результат проверки','GM chooses the check result'):t('Выберите результат проверки','Choose check result'))+' · '+waitingChoice.name,(j.master||waitingChoice.roleGroup!=='guide')?t('Открыть','Open'):undefined,(j.master||waitingChoice.roleGroup!=='guide')?()=>editRole(waitingChoice.id):undefined)}
 {waitingTrack&&stepRow(waitingTrack.trackApproval==='rejected'?t('Выберите другую цель выслеживания','Choose another tracking target'):t('Мастер согласует цель выслеживания','GM approves tracking target'),j.master?t('Открыть','Open'):waitingTrack.trackApproval==='rejected'?t('Выбрать','Choose'):undefined,j.master?()=>{dismiss();openParty('roles')}:waitingTrack.trackApproval==='rejected'?()=>editRole(waitingTrack.hero):undefined)}
 {stepRow(<>{visibleCheckGroups.length>0&&<><small>{t('Пройдите проверки в порядке','Make checks in order')}</small><span>{visibleCheckGroups.map((g,i)=><span key={g}>{i>0&&' → '}<b className={groupChecked(g)?'jr-check-done':nextCheck?.roleGroup===g?'jr-check-next':''}>{roleGroupNames[g]}{groupChecked(g)&&' ✓'}</b></span>)}</span></>}{waitingForGmNpc&&<small>{t('Мастер завершает проверки','GM finishes checks')}</small>}</>,nextCheck&&canActFor(nextCheck.id)?t('Бросить','Roll'):undefined,nextCheck&&canActFor(nextCheck.id)?()=>void rollNext(nextCheck):undefined,nextCheck?t('Проверить роль · ','Roll role · ')+nextCheck.name:undefined)}
 </div>}
 {encounterStage&&stepRow(t('Мастер определяет случайные встречи','GM determines random encounters'),t('Бросить','Roll'),()=>void applyStep({op:'crow-check-all',serial:j.procedure?.serial??j.procedureSerial??1}))}
 {routeStage&&stepRow(t('Проложите путь','Plot a route'),ownActive?t('На карте','On map'):undefined,ownActive?()=>mapRoute():undefined)}
 {confirmStage&&stepRow(t('Мастер подтверждает путь','GM confirms the route'),j.master?t('Подтвердить','Confirm'):undefined,j.master?()=>mapRoute(true):undefined)}
 {campStage&&stepRow(t('Разбейте лагерь','Make camp'),ownActive?t('Разбить','Set camp'):undefined,ownActive?()=>void applyStep({op:'crow-camp-request',serial:j.procedure?.serial??j.procedureSerial??1}):undefined,t('Разбить лагерь','Make camp'))}
 {drafting&&!underground&&activityPreparations.map(h=><div key={h.id}>{stepRow(h.name+' · '+(h.activity==='repair'?t('Выберите предмет для починки','Select item to repair'):h.activity==='craft'?t('Выберите рецепт','Select recipe'):h.activity==='harvest'?t('Выберите тело для разделки','Select body to harvest'):t('Выберите союзника для ухода','Select ally to tend')),canActFor(h.id)?h.activity==='repair'?t('Починить','Repair'):h.activity==='craft'?t('Рецепт','Recipe'):h.activity==='harvest'?t('Разделка','Harvest'):t('Уход','Tend'):undefined,canActFor(h.id)?()=>editRole(h.id):undefined,h.activity==='repair'?t('Починить · ','Repair · ')+h.name:h.activity==='craft'?t('Рецепт · ','Recipe · ')+h.name:h.activity==='harvest'?t('Разделка · ','Harvest · ')+h.name:t('Уход · ','Tend · ')+h.name)}</div>)}
 {drafting&&!underground&&!activityPreparations.length&&restMembers.some(h=>restActivities[h.id]==='none')&&stepRow(t('Определите занятия на отдыхе','Choose rest activities'),restActivityToAssign?t('Выбрать','Choose'):undefined,restActivityToAssign?()=>editRole(restActivityToAssign.id):undefined)}
{drafting&&!underground&&j.master&&j.procedureCamp?.canConfirm&&!activityPreparations.length&&stepRow(t('Завершите отдых','Finish rest'),t('Подтвердить','Confirm'),()=>void applyStep({op:'crow-confirm-camp',requestId:crypto.randomUUID(),serial:j.procedure?.serial??j.procedureSerial??1}))}
 {interruptedRest&&stepRow(t('Отдых прерван','Rest interrupted'),t('К отдыху','Rest plan'),()=>{dismiss();openParty('camp')},t('Открыть подготовку отдыха','Open rest plan'))}
 {j.master&&!camping&&!!j.procedureCamp?.wagePending?.length&&stepRow(t('Оплатите наёмников','Pay hirelings'),t('Открыть','Open'),()=>{dismiss();openParty('camp')})}
</>}
 </div>
 const panelStatus=j.day?<div className="jr-panel-travel-status" data-party-panel-status>
  <div className="jr-panel-status-head"><span className="jr-party-motion">{motionMark}<b>{underground?t('Подземелье','Dungeon'):camping||drafting?t('Лагерь','Camp'):movementLabel(j,ru)}</b></span>
   {!underground&&!camping&&!drafting&&<DayPassage j={j} ru={ru} edit={()=>go('settings')}/>}</div>
  {renderNextSteps(true)}
  {!underground&&!camping&&!drafting&&!!s.active.length&&<DayPaceChoices j={j} ru={ru} busy={disabled||stepBusy||roleBusy} act={a=>void applyStep(a)}/>}
  {page===null&&msg&&<small role="status">{msg}</small>}
 </div>:null
 const speedLabel=camping?t('Лагерь','Camp'):drafting?t('План лагеря','Camp plan'):j.day?movementLabel(j,ru):s.speed+unit(ru,j.metric)
 const manualSpeed=j.day?j.day.base!==null:!!j.manual
 const manualDay=j.day&&j.day.manualRange!==null
 const empty=j.heroes.length?t('Все на базе','At base'):t('Собрать отряд','Form party')
 const namesLabel=s.active.length?roster:empty
 const dailyRange=s.day?.ready?(j.movementExhausted||j.movementAvailable?t('План ','Plan '):'')+hexes(s.day.total,ru)+t('/день','/day'):''
 const remaining=j.movementExhausted?t(' · Дневной переход завершён',' · Daily travel finished'):j.movementAvailable?t(' · Путь можно продолжить',' · Travel may continue'):s.day?.ready?t(' · осталось ',' · left ')+s.day.left:''
 const progress=j.day?.spent?t('Пройдено ','Travelled ')+j.day.spent+remaining:''
 const manualLabel=t('Вручную','Manual')
 const details=[t('Отряд','Party'),namesLabel,speedLabel,!camping&&!drafting&&(manualSpeed||manualDay)&&speedLabel!==manualLabel&&manualLabel,camping||drafting?campStatus:dailyRange,!camping&&!drafting&&progress,
   pool.some(a=>a.kind!=='pet'&&a.seats>0)&&!camping&&!drafting&&t('Мест ','Seats ')+s.seats+'/'+s.active.length].filter(Boolean).join(' · ')
 const company=<Company heroes={s.active} gear={pool} ru={ru}/>
 const counted=s.active.length>5||pool.length>5
 const seats=counted?(s.mounted?t('Мест хватает','Seats for all'):t('Не хватает мест · ','Seats short · ')+(s.active.length-s.seats)):t('Мест ','Seats ')+s.seats+'/'+s.active.length
 const firstOwner=s.active.find(h=>h.editable)
 const quick=!j.localStashes&&firstOwner&&!s.mounted&&!manualDay&&reserve.find(a=>a.seats+s.seats>=s.active.length&&pace(moved(a,firstOwner.id)).speed>s.speed)
 const saddle=(a:Asset)=><button className="jr-row jr-gold" key={a.id} onClick={()=>openItem(a)}><Crest kind="horse"/><span>{localCrowStock(a,ru)} · {title(a.holder)} ›{s.active.some(h=>h.editable)&&<small>{preview(j,moved(a,s.active.find(h=>h.editable)!.id))}</small>}</span></button>
 const action=(op:string,data:Action={})=>({op,...data})
 const input=(key:string,label:string,value:number,min=0,max=10000,step=1)=><label>{label}<input type="number" min={min} max={max} step={step} required name={key} defaultValue={value}/></label>
 const widgetMain=underground?<button type="button" className="jr-widget-main" data-party-widget data-party-drag-header data-party-inside onClick={()=>go('party')} aria-label={t('Отряд','Party')+' · '+namesLabel} title={namesLabel}><span className="jr-reading">{t('Отряд','Party')}</span><span className="jr-lane" data-lane="party">{s.active.slice(0,4).map(h=><span className="jr-dungeon-portrait" key={h.id}><Portrait hero={h}/><CrueltyMark stats={j.procedureStats?.find(x=>x.id===h.id)} ru={ru} compact/></span>)}{s.active.length>4&&<span>+{s.active.length-4}</span>}</span><span className="jr-access">{namesLabel}</span></button>:<button type="button" className={j.day?'jr-widget-main':'jr-widget'} data-party-widget data-party-drag-header={j.day?'':undefined} onClick={()=>go(!j.day&&!s.active.length&&!manualSpeed&&!manualDay?'members':'party')} aria-label={details} title={details}>
 {s.active.length===0&&!manualSpeed&&!manualDay?<span className="jr-empty"><Icon kind="hero"/>{empty}</span>:<>
 <span className="jr-reading" data-motion={j.day?speedLabel:undefined} data-party-camp={camping?campRest?.phase:undefined} data-pace-unknown={!camping&&!drafting&&s.unknownPace||undefined}>
 {camping?<CampMark/>:drafting?null:<>{!manualSpeed&&s.active.length>0&&<TravelSign j={j}/>}{manualSpeed&&<span aria-hidden="true">✎ </span>}</>}{speedLabel}
 </span>
 {camping||drafting?<span className="jr-daily">{campStatus}</span>:s.day?<DayWidget j={j} ru={ru}/>:j.steps>0&&s.mins>0?<span>{s.arrival?(s.days?'+'+s.days+' ':'')+'→ '+s.arrival:duration(s.mins,ru)}</span>:null}
 {!j.day&&(s.active.length?company:<span>{empty}</span>)}

 <span className="jr-access">{namesLabel} {!camping&&!drafting&&progress} {!camping&&!drafting&&manualDay&&t('Вручную','Manual')}</span>
 </>}</button>
 return <>
 {panelStatus&&statusHost?.isConnected&&createPortal(panelStatus,statusHost)}
 {showWidget&&j.visible&&(j.day?<MoveablePartyWidget master={j.master} ru={ru}>{widgetMain}{encounterRows()}{decisionSummary()}{!underground&&s.active.length>0&&<RoleTokens heroes={s.active} ru={ru} disabled={disabled} camping={camping} restActivities={drafting?restActivities:undefined} restLabel={restLabel} roleEffect={roleEffect} stats={j.procedureStats} edit={editRole} overflow={()=>go('party')}/>} {!underground&&!camping&&!drafting&&rosterView&&transport.length>0?<span className="jr-lane jr-transport-widget" data-lane="gear">{transport.slice(0,3).map(x=><button type="button" key={x.id} title={transportHint(x.id)} aria-label={transportHint(x.id)} onClick={()=>transportOpen(x.id)}><Crest kind={transportIcon(rosterView,x.id)}/>{rosterView.members.some(a=>a.petId===x.id||a.vehicleId===x.id)&&<span className="jr-widget-riders">{rosterView.members.filter(a=>a.petId===x.id||a.vehicleId===x.id).map(a=>{const h=j.heroes.find(h=>h.id===a.heroId);return h?<Portrait hero={h} key={h.id}/>:null})}</span>}{rosterView.cargo.some(a=>a.petId===x.id||a.vehicleId===x.id)&&<span aria-label={t('Есть груз','Carries cargo')}>·◆</span>}</button>)}{carriedPets.slice(0,Math.max(1,3-transport.length)).map(x=><span key={x.id} title={x.name}><Crest kind="pet" color={s.active.find(h=>h.id===x.holder)?.color}/></span>)}{transport.length>3&&<button onClick={()=>transportOpen('')}>+{transport.length-3}</button>}{carriedPets.length>Math.max(1,3-transport.length)&&<span>+{carriedPets.length-Math.max(1,3-transport.length)}</span>}</span>:!underground&&!camping&&!drafting&&!!pool.length&&<span className="jr-lane" data-lane="gear">{pool.slice(0,4).map(x=><span key={x.id} title={x.name}><Crest kind={x.kind} color={s.active.find(h=>h.id===x.holder)?.color}/></span>)}{pool.length>4&&<span>+{pool.length-4}</span>}</span>}</MoveablePartyWidget>:widgetMain)}
 {createPortal(<dialog className="jr-dialog" data-party-expanded={j.day&&page==='party'&&!sel?String(s.active.length):undefined} ref={dialog} style={j.day?{...dialogDrag.style,...(page==='party'&&!sel&&{width:'min('+Math.max(500,Math.min(1080,110*Math.min(s.active.length+1,9)+42))+'px, calc(100vw - 20px))'})}:undefined} lang={ru?'ru':'en'} onCancel={e=>{e.preventDefault();dismiss()}} onClick={e=>{if(e.target===dialog.current)dismiss()}} aria-label={t('Отряд','Party')}>
 <div key={(page||'')+pick} className="jr-body">
 <header className={j.day&&page==='party'&&!sel?'jr-party-header':undefined} {...(j.day?dialogDrag.handlers:{})}>{(page!=='party'||sel)&&<button aria-label={t('Назад','Back')} onClick={goBack}>←</button>}<h3 {...(j.day?{tabIndex:0,title:t('Перетащите за заголовок; стрелки — переместить, Home — вернуть','Drag title; arrow keys to move, Home to reset'),'data-party-dialog-title':''}:{})}>{j.day&&page==='party'&&!sel&&!underground&&s.active.length>0&&<span className="jr-party-motion" title={camping||drafting?t('Лагерь','Camp'):movementLabel(j,ru)}>{motionMark}</span>}{(sel&&localCrowStock(sel,ru))||hero?.name||(page==='member-action'&&!underground&&roleMember?.name)||(stash&&(stash.home?storeLabel(stash)+' · '+storeContents(stash.id).length:storeLabel(stash)))||({party:t('Отряд','Party'),members:t('Состав','Members'),'add-member':t('Добавить героя','Add hero'),procedure:t('День путешествия','Travel day'),camp:t('Лагерь','Camp'),range:t('Дневной переход','Daily travel'),settings:j.day?t('Дневной переход','Daily travel'):t('Скорость и время','Speed and time'),create:t('Новый герой','New hero'),store:t('Новый схрон','New stash'),add:t('Взять с собой','Add to sheet')}[page||'']||'')}</h3>{j.day&&page==='party'&&!sel&&!underground&&!camping&&!drafting&&<DayPassage j={j} ru={ru} edit={()=>go('settings')}/>}<button aria-label={t('Закрыть','Close')} onClick={dismiss}>×</button></header>
 {msg&&<div className="jr-note" role="status">{msg}{undo&&<button onClick={()=>apply(undo,page||'party')}>{t('Отменить','Undo')}</button>}</div>}
 {sel?<><p>{title(sel.holder)} · {names[sel.kind]}</p><h4>{t('Куда переместить','Move to')}</h4>{findHero}
 {Array.from(new Set(j.heroes.filter(h=>matching(h)&&h.editable&&h.id!==sel.holder).map(h=>h.away?t('На базе','At base'):preview(j,moved(sel,h.id))))).map(outcome=><section key={outcome}><p className="jr-outcome">{outcome}</p><div className="jr-line">{j.heroes.filter(h=>matching(h)&&h.editable&&h.id!==sel.holder&&(h.away?t('На базе','At base'):preview(j,moved(sel,h.id)))===outcome).map(h=><button key={h.id} className={many?"jr-destination jr-long":"jr-destination"} disabled={disabled} onClick={()=>apply(action('move',{asset:sel.id,holder:h.id}),j.localStashes&&j.stores.some(s=>s.id===from)?from:'party',action('move',{asset:sel.id,holder:sel.holder}),localCrowStock(sel,ru)+' → '+h.name)}><Figure h={h}/></button>)}</div></section>)}
 {(!j.localStashes||j.stores.some(h=>h.id===from))&&j.stores.some(h=>h.id!==sel.holder)&&<><h4>{t('Оставить в схроне','Leave in stash')} · {preview(j,moved(sel,'shared'))}</h4>
 <div className="jr-line">{j.stores.filter(h=>h.id!==sel.holder).map(h=><button key={h.id} className="jr-store" disabled={disabled} onClick={()=>apply(action('move',{asset:sel.id,holder:h.id}),j.localStashes&&j.stores.some(s=>s.id===from)?from:'party',action('move',{asset:sel.id,holder:sel.holder}),localCrowStock(sel,ru)+' → '+storeLabel(h))}><Icon kind="pack"/>{storeLabel(h)}</button>)}</div></>}
 {!sel.quantity&&!sel.typedPet&&<button className="jr-sub" onClick={()=>confirm?apply(action('remove',{asset:sel.id}),from):ask(true)}>{confirm?t('Да, удалить навсегда','Confirm deletion'):t('Удалить','Delete')}</button>}</>:
 page==='member-action'&&!underground&&roleMember?<section data-party-role-editor className="cp-panel jr-role-editor">
 {drafting&&restMember?<><RestFoodSummary h={restMember} ru={ru}/><RationRestEditor h={restMember} ru={ru} lock={disabled||roleBusy} campSet={saveActivity}/><RestActivityEditor h={restMember} roster={j.heroes.filter(h=>!h.away)} ru={ru} lock={disabled||roleBusy} campSet={saveActivity} compact/></>:!drafting&&!camping?<RoleCard key={roleMember.id} hero={roleMember} j={j} role={roleAssignment} ru={ru} disabled={disabled||roleBusy} readOnly={rolesLocked} send={saveRole} quick/>:null}
 </section>:page==='party'?<>
 {j.day&&renderNextSteps()}
 {j.day&&<>{group(false)}{!underground&&rosterView&&sendRoster&&!camping&&!drafting&&transport.length>0&&<CrowsTransportPanel roster={rosterView} j={j} ru={ru} disabled={disabled} send={sendRoster} focus={transportFocus} select={focusTransport}/>}{!j.localStashes&&stashLinks}</>}
 {j.day?(underground?null:camping||drafting?<p className="jr-camp-status">{camping&&<CampMark/>}{camping?t('Лагерь','Camp'):t('План лагеря','Camp plan')} · {campStatus}</p>:s.active.length||manualSpeed||manualDay?<DayPanel j={j} ru={ru} busy={disabled} act={a=>apply(a,a.op==='crow-pace'&&j.master?null:'party')}/>:null):<>
 <button title={t('Скорость и время','Speed and time')} className="jr-speed" disabled={!j.master} onClick={()=>go('settings')}><b>{s.speed}{unit(ru,j.metric)}</b> {paceText} {j.master?' ›':''}</button>
 <Trip j={j} ru={ru}/>
 {j.master&&j.clock&&!s.speed&&<p>{t('Для хода задайте скорость или выключите автоход времени.','Set a speed or turn off automatic time.')}</p>}
 {j.master&&!!j.steps&&<button className="jr-terrain" onClick={()=>go('settings')}>{terrain.map(row=>terrainLabel(row.terrain)+(row.factor!==1&&!j.manual?' ×'+row.factor:'')).join(' · ')} ›</button>}
 {j.clock&&j.time&&!j.steps&&<p>◷ {j.time} · {t('Часы идут при подтверждении','Time advances on confirmation')}</p>}
 {j.manual>0&&<p>{t('Расчёт','Calculated')} · {s.auto}{unit(ru,j.metric)} · {reason(j,ru)}</p>}
 {s.walking.filter(h=>h.over>0).map(h=><p key={h.id}>{h.name} · {h.load+h.gear}/{h.limit} · {t('пешком','walking')} {h.pace} − {h.over} = {h.walk}{unit(ru,j.metric)}{s.mounted&&t(' · сейчас едет',' · riding now')}</p>)}
 </>}
 {!j.day&&<button className="jr-members" data-members onClick={()=>go('members')}>
 <span><b>{t('Состав','Members')}{!counted&&' · '+s.active.length}</b><small>{s.active.length?seats:t('Собрать отряд','Form party')}</small></span>
 {s.active.length>0&&company}<span>›</span></button>}
 {quick&&saddle(quick)}
 </>:page==='add-member'&&j.day&&!underground?<>
 {j.heroes.some(h=>h.away&&h.editable)&&<div className="jr-add-member-list" data-party-base-picker>{j.heroes.filter(h=>h.away&&h.editable).map(h=><div className="jr-base-picker-row" key={h.id}><button type="button" className="jr-row jr-gold" aria-label={h.name} onClick={()=>go(h.id)}><Portrait hero={h}/>{h.name}</button><button type="button" className="jr-next-action" aria-label={h.name+t(' в отряд',' take')} disabled={disabled||camping||drafting} onClick={()=>toggle(h)}>{t('В отряд','Join')}</button></div>)}</div>}
 {create&&<button type="button" className="jr-row jr-gold" onClick={()=>go('create')}>＋ {t('Новый герой','New hero')}</button>}
 </>:page==='members'?<>
 {findHero}
 {many&&query&&!j.heroes.some(matching)&&<p>{t('Совпадений нет','No matches')}</p>}
 {s.active.length>s.seats&&s.seats>0&&<small>{t('Не хватает мест','Seats short')} · {s.active.length-s.seats}. {(manualSpeed?t('Скорость задана вручную.','Manual speed.'):t('Идём по скорости пешего.','Walking speed applies.'))}</small>}
 {group(false)}
 {!!pool.length&&<div className="jr-caravan">{strip(pool)}<span>{t('Мест ','Seats ')}{s.seats}/{s.active.length}</span></div>}
 {!j.day&&pool.length>0&&<small>{t('Цвет указывает на лист владельца. Места общие.','Color shows the owner. Seats are pooled.')}</small>}
 {pool.some(a=>a.kind==='boat'||a.legacy)&&<p>{j.day?t('Для переправы отметьте судно в условиях пути.','Select boat crossing in travel settings.'):t('Водный путь и упряжь требуют ручного темпа.','Use manual speed for boats and harnesses.')}</p>}
 {!j.localStashes&&!s.mounted&&!!s.active.length&&reserve.slice(0,2).map(saddle)}
 {group(true)}
 {!j.localStashes&&stashLinks}
 </>:null}


 {!sel&&page==='settings'&&j.master&&j.day&&!underground&&!camping&&<DayEditor key={String(j.clock)} j={j} ru={ru} busy={disabled} act={a=>apply(a)}/>}
 {!sel&&page==='range'&&j.master&&j.day&&!underground&&!camping&&<DayEditor j={j} ru={ru} busy={disabled} rangeFirst act={a=>apply(a,null)}/>}
 {!sel&&page==='settings'&&j.master&&!j.day&&<form onSubmit={e=>{e.preventDefault();const d=new FormData(e.currentTarget);apply(action('settings',{manual:manual?Number(d.get('speed')):0,km:Number(d.get('km'))*1.609344,clock:d.has('clock'),costs:manual?undefined:terrain.map((row,i)=>({terrain:row.terrain,factor:Number(d.get('factor'+i))}))}))}}>
 <p>{t('Расчёт','Calculated')} · {s.auto}{unit(ru,j.metric)} · {reason(j,ru)}</p>
 <div className="jr-line">{[false,true].map(m=><button type="button" aria-pressed={manual===m} key={String(m)} onClick={()=>override(m)}>{m?t('Вручную','Manual'):t('Авто','Auto')}</button>)}</div>
 {manual&&input('speed',t('Скорость,','Speed,')+unit(ru,j.metric),j.manual||s.auto||5,0.1,200,0.1)}
 {input('km',t('Миль в гексе','Miles per hex'),Number((j.km/1.609344).toFixed(2)),0.01,310,0.01)}
 <small>{t('Стандартный гекс — 6 миль. Темп по суше. Погоду учитывайте вручную.','Standard hex — 6 miles. Land travel. Adjust manually for weather.')}</small>
 {!manual&&!!terrain.length&&<><h4>{t('Время на местности','Terrain time')}</h4><small>{t('×2 — вдвое дольше. Сохраняется для этой местности в игре.','×2 doubles time. Saved for this terrain in the game.')}</small>{terrain.map((row,i)=><div key={row.terrain}>{input('factor'+i,terrainLabel(row.terrain)+' ×',row.factor,0.1,10,0.1)}</div>)}</>}
 <label><input type="checkbox" name="clock"  defaultChecked={j.clock}/>{t('Двигать часы при подтверждении хода','Advance time when confirming')}</label>
 {!j.time&&<small>{t('Сначала включите время суток в календаре','Enable time in the calendar first')}</small>}
 <button className="jr-submit">{t('Применить','Apply')}</button></form>}
 {!sel&&(hero||stash)&&<>
 {hero&&<>{j.day&&!underground&&!camping&&!drafting&&<button type="button" className="jr-row jr-gold" data-party-member-shift aria-label={hero.name+t(hero.away?' в отряд':' на базу',hero.away?' take':' leave')} disabled={disabled} onClick={()=>toggle(hero)}>{hero.away?t('Взять в отряд','Join party'):t('На базу','Send to base')}</button>}{!j.day&&<button className="jr-row jr-gold" onClick={()=>toggle(hero)}><Icon kind="hero" color={hero.color}/>{hero.away?t('Взять в отряд','Join party'):t('Оставить на базе','Leave at base')}<small>{preview(j,{...j,heroes:j.heroes.map(h=>h===hero?{...h,away:!hero.away}:h)})}</small></button>}
 {!underground&&<details className="jr-palette"><summary><Icon kind="hero" color={hero.color}/>{t("Цвет героя","Hero color")}</summary><div className="jr-line">{palette.map((c,i)=><button key={c} className="jr-color" aria-pressed={hero.color===c} aria-label={t('Цвет героя — ','Hero color — ')+heroColors[i][ru?0:1]} style={{color:c}} onClick={()=>apply(action('hero',{hero:hero.id,fields:{color:c}}),hero.id)}><Icon kind="hero"/></button>)}</div></details>}</>}
 {stash?.home&&<>
 <h4>{t('Вещи в доме','Items at home')}</h4>
 {storeContents(stash.id).some(a=>a.kind==='pack')?<ul data-crow-home-summary>{storeContents(stash.id).filter(a=>a.kind==='pack').map(a=><li key={a.id}>{localCrowStock(a,ru)}{a.quantity&&(a.quantity>1||a.rationUnits)?' ×'+formatRationAmount(displayedRationAmount({quantity:a.quantity,rationUnits:a.rationUnits})):''}</li>)}</ul>:<p>{t('Нет вещей','No items')}</p>}
 {j.heroes.some(h=>h.id===stash.owner&&h.editable)&&<button type="button" className="jr-row" onClick={()=>{dismiss();window.dispatchEvent(new CustomEvent('crows-open-hero',{detail:{id:stash.owner,storeId:stash.id}}));}}>{t('Открыть дом в листе героя','Open home on hero sheet')}</button>}
 </>}
 <h4>{stash?.home?t('Питомцы и транспорт','Pets and transport'):t('Транспорт, питомцы и багаж','Transport, pets and baggage')}</h4>
 {held(page!).filter(a=>!j.day||a.kind!=='pack').map(a=><button key={a.id} className="jr-row" data-crow-stored-asset={stash?.home?a.id:undefined} disabled={a.legacy&&!a.typedPet} onClick={()=>openItem(a)}><Icon kind={a.kind} color={hero?.color}/>{localCrowStock(a,ru)}{a.quantity?' ×'+a.quantity:''}<small>{a.legacy?'Crows':a.seats?t('Мест ','Seats ')+a.seats+t(' · скорость ',' · speed ')+a.speed+(j.day?'':unit(ru,j.metric)):names[a.kind]} {a.legacy?'':'›'}</small></button>)}
 <button className="jr-gold" onClick={()=>{setFrom(page!);type('horse');go('add')}}>＋ {t('Добавить','Add')}</button>
 {stash&&j.localStashes&&<details><summary>{t('Оставить транспорт и питомцев здесь','Leave pets and transport here')}</summary>{j.assets.filter(a=>a.kind!=='pack'&&j.heroes.some(h=>h.editable&&h.id===a.holder)&&(!a.legacy||a.typedPet)).map(a=><button key={a.id} className="jr-row" disabled={disabled} onClick={()=>apply(action('move',{asset:a.id,holder:stash.id}),stash.id)}>{localCrowStock(a,ru)} · {title(a.holder)}</button>)}</details>}
 {hero&&j.day&&<button type="button" className="jr-row" onClick={()=>{dismiss();window.dispatchEvent(new CustomEvent('crows-open-hero',{detail:hero.id}));}}>{t('Открыть лист героя','Open hero sheet')}</button>}
 {hero&&j.day&&!underground&&<p>{t('Пеший ход','Walking')} · {hero.unknownPace?t('Уточнить скорость в листе','Set speed on the sheet'):Math.max(0,hero.pace-(hero.wounds??0))}</p>}
 {hero&&!j.day&&<form onSubmit={e=>{e.preventDefault();const d=new FormData(e.currentTarget);apply(action('hero',{hero:hero.id,fields:{pace:Number(d.get('pace')),load:Number(d.get('load')),limit:Number(d.get('limit'))}}))}}>
 <h4>{t('Пеший ход','Walking')}</h4>
 <p>{t('В инвентаре','Inventory')} · {hero.gear} {t('ед. За каждый лишний слот −1','units. Per excess slot −1')+unit(ru,j.metric)}</p>
 {input('pace',t('Темп,','Walking')+unit(ru,j.metric),hero.pace,0.1,200,0.1)}
 {input('limit',t('Лимит слотов','Slot limit'),hero.limit)}
 {input('load',t('Доп. нагрузка','Extra load'),hero.load)}
 <button className="jr-submit">{t('Сохранить','Save')}</button></form>}</>}
 {!sel&&['add','store','create'].includes(page||'')&&<form onSubmit={async e=>{
 e.preventDefault();const d=new FormData(e.currentTarget),name=String(d.get('name')).trim()
 if(!name)return
 if(page==='create'){if(await create?.(name))go(j.day?'party':'members');else say(t('Не удалось создать героя','Could not create hero'))}
 else if(page==='store')apply(action('store',{name,hero:d.get('owner')}))
 else apply(action('add',{name,holder:from,type:kind,speed:Number(d.get('speed')),seats:kind==='horse'?1:Number(d.get('seats'))}),from)
 }}>
 {page==='add'&&<div className="jr-line">{kinds.filter(k=>!j.day||k!=='pack').map(k=><button key={k} type="button" aria-pressed={k===kind} onClick={()=>type(k)}><Icon kind={k}/><small>{names[k]}</small></button>)}</div>}
 <label>{t('Имя','Name')}<input key={kind} name="name" required maxLength={80} defaultValue={page==='add'?names[kind]:''}/></label>
 {page==='store'&&<label>{t('Доступ','Access')}<select name="owner"><option value="">{t('Общий','Shared')}</option>{j.heroes.filter(h=>h.editable).map(h=><option key={h.id} value={h.id}>{h.name}</option>)}</select></label>}
 {page==='add'&&['horse','cart'].includes(kind)&&input('speed',j.day?t('Скорость','Speed'):t('Скорость,','Speed,')+unit(ru,j.metric),kind==='horse'?10:5,j.day?1:0.1,200,j.day?1:0.1)}
 {page==='add'&&kind==='cart'&&input('seats',t('Мест с упряжью','Harnessed seats'),2,1,100)}
 {page==='add'&&kind==='boat'&&<small>{j.day?t('Использование судна отмечает мастер.','The GM declares boat use.'):t('На воде мастер задаёт скорость вручную','Set speed manually on water')}</small>}
 <button disabled={disabled} className="jr-submit">{t('Добавить','Add')}</button></form>}
 </div></dialog>,document.body)}
 </>
}
export function mountPartyGuest(target:HTMLElement,send:Send,language:string){
 const root=createRoot(target)
 const inline=document.createElement('div');inline.className='cp-guest-host';target.parentElement?.after(inline)
 const dayRoot=createRoot(inline)
 const map=document.querySelector('.vtt-map-widgets')
 const shortcut=document.createElement('button')
 shortcut.type='button';shortcut.className='secondary';shortcut.hidden=true
 document.querySelector('#assigned-hero-form')?.after(shortcut)
 type GuestData={expedition:Journey,current?:string,cards?:{id:string}[],canCreateHero?:boolean,pendingMovement?:boolean,disabled:boolean,classicFolio?:boolean;roster?:RosterView;campRows?:CampStock['rows'];campRecipients?:CampStock['recipients']}
 let latest:GuestData|undefined
 const render=(data:GuestData|undefined)=>{
 const ru=language==='ru'
 shortcut.hidden=Boolean(data?.expedition.day||data?.classicFolio)||!data?.current;shortcut.textContent=ru?'Вылазка · транспорт и питомцы':'Expedition · transport and pets'
 if(data?.current)for(const a of data.expedition.assets)if(a.holder===data.current&&a.kind!=='pack')shortcut.textContent+=' · '+localCrowStock(a,ru)
 shortcut.onclick=()=>openParty(data?.current)
 const container=target.parentElement;if(container){if(data?.expedition.procedureRest){if(inline.nextElementSibling!==container)container.before(inline)}else if(container.nextElementSibling!==inline)container.after(inline)}
 dayRoot.render(data?.expedition.day?<CrowsDayProcedure j={data.expedition} ru={ru} disabled={data.disabled} send={a=>send({kind:'expedition',...a})} campStock={data.campRows&&{rows:data.campRows,recipients:data.campRecipients??[],send:a=>send(a)}}/>:null);inline.hidden=!data?.expedition.day
 root.render(data?<><button className="secondary" onClick={()=>openParty()}>{ru?'Отряд':'Party'}</button>{map&&createPortal(<Party disabled={data.disabled} ru={ru} j={data.expedition} send={a=>send({kind:'expedition',...a})} rosterView={data.roster} sendRoster={send} pendingMovement={data.pendingMovement} addOwnHero={data.canCreateHero&&data.cards?.length===0?()=>document.getElementById('create-assigned-hero')?.click():undefined}/>,map)}</>:null)
 }
 // Language is personal client state. Re-render the same React roots with
 // their last authorized projection; keep roles, pending choices and open
 // dialogs intact and do not send a room command on a language change.
 const onLocaleChange=(event:Event)=>{
 const locale=(event as CustomEvent<unknown>).detail
 if((locale!=='ru'&&locale!=='en')||locale===language)return
 language=locale
 render(latest)
 }
 window.addEventListener('vtt-locale-change',onLocaleChange)
 return {update(data?:GuestData){latest=data;render(data)},dispose(){window.removeEventListener('vtt-locale-change',onLocaleChange);root.unmount();dayRoot.unmount();inline.remove();shortcut.remove()}}
}

export {hexes}

const heroColors = [
 ['коралловый','coral'], ['мятный','mint'], ['сиреневый','lilac'], ['золотой','gold'],
 ['голубой','sky blue'], ['розовый','pink'], ['салатовый','lime'], ['песочный','sand']
] as const;
