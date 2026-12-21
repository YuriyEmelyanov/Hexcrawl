import {Company,TravelSign,Crest} from './PartyMarks'
import {crowStoreContents,crowStoreLabel,localCrowStock} from '../scripts/vtt-preview/crow-packing.mjs'
import {DayPanel,DayEditor,DayWidget,DayTrip,hexes,miles} from './CrowsJourney'
import {terrainNames} from './rendering/terrainNames';
import {useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {createPortal} from 'react-dom'
import {pace,movementLabel,palette,kinds,type Journey,type Asset,type Kind,type Hero} from './expedition'
import './party.css'
type Action=Record<string,unknown>
type Send=(a:Action)=>Promise<boolean|undefined>
type Props={j:Journey,ru:boolean,disabled:boolean,send:Send,create?:(name:string)=>Promise<boolean|undefined>,showWidget?:boolean}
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
export function openParty(id=''){window.dispatchEvent(new CustomEvent('journey-open',{detail:id}))}
export function PartySettings({j,ru,disabled,send}:Props){
 return <fieldset className="vtt-calendar-settings vtt-widget-settings-row journey-settings"><legend>{ru?'Отряд':'Party'}</legend>
 <label><input disabled={disabled} type="checkbox" checked={j.visible} onChange={()=>send({op:'settings',visible:!j.visible})}/>{ru?'На карте':'On map'}</label>
 <label><input disabled={disabled} type="checkbox" checked={j.clock} onChange={()=>send({op:'settings',clock:!j.clock})}/>{j.day?(ru?'Дневной лимит и календарь':'Daily limit and calendar'):ru?'Автоход времени':'Advance time'}</label>
 </fieldset>
}
function Figure({h}:{h:Hero}){return <span className="jr-figure" style={{color:h.color}}><Icon kind="hero"/><span>{h.name}</span></span>}
export function Party({j,ru,disabled,send,create,showWidget=true}:Props){
 const t=(r:string,en:string)=>ru?r:en
 const [page,set]=useState<string|null>(null),[from,setFrom]=useState(''),[msg,say]=useState(''),[undo,revert]=useState<Action|null>(null)
 const [manual,override]=useState(false),[kind,type]=useState<Kind>('horse'),[pick,choose]=useState(''),[confirm,ask]=useState(false)
 const [query,search]=useState('')
 const dialog=useRef<HTMLDialogElement>(null)
 const navigation=useRef(0)
 const s=pace(j), names=labels(ru),hero=j.heroes.find(h=>h.id===page&&h.editable),stash=j.stores.find(a=>a.id===page)
 const sel=j.assets.find(a=>a.id===pick)
 const held=(id:string)=>j.assets.filter(a=>a.holder===id)
 const storeLabel=(store:Journey['stores'][number])=>crowStoreLabel(store,ru)
 const storeContents=(id:string)=>crowStoreContents(j.assets,id)
 const title=(id:string)=>j.heroes.find(a=>a.id===id)?.name??(j.stores.find(a=>a.id===id)?storeLabel(j.stores.find(a=>a.id===id)!):'')
 const go=(id:string|null)=>{navigation.current++;if(id!=='members')search('');set(id);say('');choose('');ask(false);override(!!j.manual);revert(null)}
 const dismiss=()=>{
  if(page==='range'){
   dialog.current?.close()
   requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('[data-party-manual-range]')?.focus())
  }
  go(null)
 }
 const goBack=()=>{
  if(page==='range')return dismiss()
  go(sel||page==='add'?from:!j.day&&(hero||stash||page==='create'||page==='store')?'members':'party')
 }
 useEffect(()=>{const open=(e:Event)=>go((e as CustomEvent).detail||'party');window.addEventListener('journey-open',open);return()=>window.removeEventListener('journey-open',open)},[j.manual])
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
 const toggle=(h:Hero)=>apply({op:'hero',hero:h.id,fields:{away:!h.away}},j.day?'party':'members',{op:'hero',hero:h.id,fields:{away:h.away}},h.name+t(h.away?' в пути':' на базе',h.away?' on the road':' at base'))
 const openItem=(a:Asset)=>{search('');setFrom(page||'party');choose(a.id);ask(false);say('');revert(null)}
 const preview=(before:Journey,after:Journey)=>{
 const a=pace(before),b=pace(after)
 if(a.day&&b.day)return a.day.base!==b.day.base||a.day.total!==b.day.total?
 movementLabel(after,ru)+' · '+a.day.total+' → '+hexes(b.day.total,ru)+t('/день','/day'):t('Темп прежний','Same pace')
 return a.speed!==b.speed?a.speed+' → '+b.speed+unit(ru,j.metric)+(b.mins?' · '+duration(b.mins,ru):''):j.manual?t('Ручной темп','Manual pace'):t('Темп прежний','Same pace')
 }
 const many=j.heroes.length>5
 const matching=(h:Hero)=>!many||h.name.toLowerCase().includes(query.trim().toLowerCase())
 const findHero=many&&<input className="jr-search" type="search" aria-label={t('Найти по имени','Find by name')} placeholder={t('Найти по имени','Find by name')} value={query} onChange={event=>search(event.target.value)}/>
 const group=(away:boolean)=><section className={'jr-group'+(many?' jr-many':'')+(away?' jr-base':'')} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const h=j.heroes.find(h=>h.id===e.dataTransfer.getData('text/plain')&&h.editable);if(h&&h.away!==away)toggle(h)}}>
 <h4>{away?t('На базе','At base'):j.day?t('В отряде','In the party'):t('В пути','On the road')} · {j.heroes.filter(h=>h.away===away).length}</h4>
 <div className="jr-line">{j.heroes.filter(h=>h.away===away&&matching(h)).map(h=><div key={h.id} className="jr-token" draggable={h.editable} onDragStart={e=>e.dataTransfer.setData('text/plain',h.id)}>
 <button disabled={!h.editable} title={h.name} onClick={()=>go(h.id)}>{many?<><Crest kind="hero" color={h.color}/><span>{h.name}</span></>:<Figure h={h}/>}</button>
 {j.day&&<small>{t('Вещи','Gear')} · {held(h.id).filter(a=>a.kind==='pack').length}
 {held(h.id).filter(a=>a.kind==='pet'||a.kind==='horse').map(a=><span key={a.id}> · {localCrowStock(a,ru)}</span>)}</small>}
 {h.editable&&<button title={j.day?t(away?'В отряд':'На базу',away?'In the party':'At base'):t(away?'Взять в путь':'Оставить на базе',away?'Take':'Leave')} className={j.day?'jr-party-shift':'jr-shift'} disabled={disabled} aria-label={h.name+t(away?(j.day?' в отряд':' в путь'):' на базу',away?' take':' leave')} onClick={()=>toggle(h)}>{j.day?t(away?'В отряд':'На базу',away?'Add to party':'Send to base'):away?'↑':'↓'}</button>}</div>)}
 {!away&&create&&<button className="jr-plus" onClick={()=>go('create')}>＋<small>{t('Герой','Hero')}</small></button>}
 {!j.heroes.some(h=>h.away===away)&&away&&<small>{t('Перетащите сюда или ↓','Drag a hero here or press ↓')}</small>}</div></section>
 const stashLinks=(<details className="jr-caches"><summary>{t('Схроны','Stashes')} · {j.stores.length}</summary><div className="jr-line">{j.stores.map(a=><button className="jr-store" key={a.id} onClick={()=>go(a.id)}><Icon kind="pack" color={j.heroes.find(h=>h.id===a.owner)?.color}/>{a.home?<span>{storeLabel(a)} · {storeContents(a.id).length}</span>:<>{storeLabel(a)}<small>{a.owner?title(a.owner):t('Для всех','Shared')} · {held(a.id).length}</small></>}</button>)}<button className="jr-plus" onClick={()=>go('store')}>＋<small>{t('Схрон','Stash')}</small></button></div></details>)
 const pool=s.assets.filter(a=>a.kind!=='pack')
 const reserve=j.assets.filter(a=>a.kind==='horse'&&!a.legacy&&j.stores.some(b=>b.id===a.holder))
 const strip=(assets:Asset[])=><span className="jr-pool">{assets.slice(0,7).map(a=><span key={a.id} title={localCrowStock(a,ru)+' · '+title(a.holder)}><Icon kind={a.kind} color={j.heroes.find(h=>h.id===a.holder)?.color}/></span>)}{assets.length>7?'+'+(assets.length-7):''}</span>
 const paceText=j.manual?t('Задал мастер','GM override'):reason(j,ru)
 const terrain=[...new Map(j.segments.map(s=>[s.terrain,s])).values()]
 const terrainLabel=(name:string)=>terrainNames[name as keyof typeof terrainNames]?.[ru?'ru':'en']||({lake:t('Озеро','Lake'),sea:t('Море','Sea')}[name]||name)
 const moved=(a:Asset,id:string)=>({...j,assets:j.assets.map(x=>x.id===a.id?{...x,holder:id}:x),heroes:j.heroes.map(h=>({...h,gear:h.gear+(a.quantity||0)*(h.id===id?1:h.id===a.holder?-1:0)}))})
 const roster=s.active.map(h=>h.name).join(', ')
 const speedLabel=j.day?movementLabel(j,ru):s.speed+unit(ru,j.metric)
 const manualSpeed=j.day?j.day.base!==null:!!j.manual
 const manualDay=j.day&&j.day.manualRange!==null
 const empty=j.heroes.length?t('Все на базе','At base'):t('Собрать отряд','Form party')
 const namesLabel=s.active.length?roster:empty
 const dailyRange=s.day?.ready?hexes(s.day.total,ru)+t('/день','/day'):''
 const remaining=s.day?.ready?t(' · осталось ',' · left ')+s.day.left:''
 const progress=j.day?.spent?t('Пройдено ','Travelled ')+j.day.spent+remaining:''
 const manualLabel=t('Вручную','Manual')
 const details=[t('Отряд','Party'),namesLabel,speedLabel,(manualSpeed||manualDay)&&speedLabel!==manualLabel&&manualLabel,dailyRange,progress,
   pool.length&&t('Мест ','Seats ')+s.seats+'/'+s.active.length].filter(Boolean).join(' · ')
 const company=<Company heroes={s.active} gear={pool} ru={ru}/>
 const counted=s.active.length>5||pool.length>5
 const seats=counted?(s.mounted?t('Мест хватает','Seats for all'):t('Не хватает мест · ','Seats short · ')+(s.active.length-s.seats)):t('Мест ','Seats ')+s.seats+'/'+s.active.length
 const firstOwner=s.active.find(h=>h.editable)
 const quick=firstOwner&&!s.mounted&&!manualDay&&reserve.find(a=>a.seats+s.seats>=s.active.length&&pace(moved(a,firstOwner.id)).speed>s.speed)
 const saddle=(a:Asset)=><button className="jr-row jr-gold" key={a.id} onClick={()=>openItem(a)}><Crest kind="horse"/><span>{localCrowStock(a,ru)} · {title(a.holder)} ›{s.active.some(h=>h.editable)&&<small>{preview(j,moved(a,s.active.find(h=>h.editable)!.id))}</small>}</span></button>
 const action=(op:string,data:Action={})=>({op,...data})
 const input=(key:string,label:string,value:number,min=0,max=10000,step=1)=><label>{label}<input type="number" min={min} max={max} step={step} required name={key} defaultValue={value}/></label>
 return <>
 {showWidget&&j.visible&&<button type="button" className="jr-widget" data-party-widget onClick={()=>go(!j.day&&!s.active.length&&!manualSpeed&&!manualDay?'members':'party')} aria-label={details} title={details}>
 {s.active.length===0&&!manualSpeed&&!manualDay?<span className="jr-empty"><Icon kind="hero"/>{empty}</span>:<>
 <span className="jr-reading" data-motion={j.day?speedLabel:undefined} data-pace-unknown={s.unknownPace||undefined}>
 {!manualSpeed&&s.active.length>0&&<TravelSign j={j}/>}{manualSpeed&&<span aria-hidden="true">✎ </span>}{speedLabel}
 </span>
 {s.day?<DayWidget j={j} ru={ru}/>:j.steps>0&&s.mins>0?<span>{s.arrival?(s.days?'+'+s.days+' ':'')+'→ '+s.arrival:duration(s.mins,ru)}</span>:null}
 {s.active.length?company:<span>{empty}</span>}

 <span className="jr-access">{namesLabel} {progress} {manualDay&&t('Вручную','Manual')}</span>
 </>}</button>}
 {createPortal(<dialog className="jr-dialog" ref={dialog} lang={ru?'ru':'en'} onCancel={e=>{e.preventDefault();dismiss()}} onClick={e=>{if(e.target===dialog.current)dismiss()}} aria-label={t('Отряд','Party')}>
 <div key={(page||'')+pick} className="jr-body">
 <header>{(page!=='party'||sel)&&<button aria-label={t('Назад','Back')} onClick={goBack}>←</button>}<h3>{(sel&&localCrowStock(sel,ru))||hero?.name||(stash&&(stash.home?storeLabel(stash)+' · '+storeContents(stash.id).length:storeLabel(stash)))||({party:t('Отряд','Party'),members:t('Состав','Members'),range:t('Дневной переход','Daily travel'),settings:j.day?t('Дневной переход','Daily travel'):t('Скорость и время','Speed and time'),create:t('Новый герой','New hero'),store:t('Новый схрон','New stash'),add:t('Взять с собой','Add to sheet')}[page||'']||'')}</h3><button aria-label={t('Закрыть','Close')} onClick={dismiss}>×</button></header>
 {msg&&<div className="jr-note" role="status">{msg}{undo&&<button onClick={()=>apply(undo,page||'party')}>{t('Отменить','Undo')}</button>}</div>}
 {sel?<><p>{title(sel.holder)} · {names[sel.kind]}</p><h4>{t('Куда переместить','Move to')}</h4>{findHero}
 {Array.from(new Set(j.heroes.filter(h=>matching(h)&&h.editable&&h.id!==sel.holder).map(h=>h.away?t('На базе','At base'):preview(j,moved(sel,h.id))))).map(outcome=><section key={outcome}><p className="jr-outcome">{outcome}</p><div className="jr-line">{j.heroes.filter(h=>matching(h)&&h.editable&&h.id!==sel.holder&&(h.away?t('На базе','At base'):preview(j,moved(sel,h.id)))===outcome).map(h=><button key={h.id} className={many?"jr-destination jr-long":"jr-destination"} disabled={disabled} onClick={()=>apply(action('move',{asset:sel.id,holder:h.id}),'party',action('move',{asset:sel.id,holder:sel.holder}),localCrowStock(sel,ru)+' → '+h.name)}><Figure h={h}/></button>)}</div></section>)}
 {j.stores.some(h=>h.id!==sel.holder)&&<><h4>{t('Оставить в схроне','Leave in stash')} · {preview(j,moved(sel,'shared'))}</h4>
 <div className="jr-line">{j.stores.filter(h=>h.id!==sel.holder).map(h=><button key={h.id} className="jr-store" disabled={disabled} onClick={()=>apply(action('move',{asset:sel.id,holder:h.id}),'party',action('move',{asset:sel.id,holder:sel.holder}),localCrowStock(sel,ru)+' → '+storeLabel(h))}><Icon kind="pack"/>{storeLabel(h)}</button>)}</div></>}
 {!sel.quantity&&!sel.typedPet&&<button className="jr-sub" onClick={()=>confirm?apply(action('remove',{asset:sel.id}),from):ask(true)}>{confirm?t('Да, удалить навсегда','Confirm deletion'):t('Удалить','Delete')}</button>}</>:
 page==='party'?<>

 {j.day&&<>{findHero}{group(false)}{group(true)}{stashLinks}</>}
 {j.day?<DayPanel j={j} ru={ru} busy={disabled} act={a=>apply(a)} edit={()=>go('settings')}/>:<>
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
 {j.day&&j.master&&<div className="cr-end"><button disabled={disabled} onClick={()=>confirm?apply({op:'rest'},'party',undefined,t('Новый день пути','New travel day')):ask(true)}>{confirm?t('Да, начать следующий день','Confirm next day'):t('Завершить день','End travel day')}</button>
 {confirm?<button onClick={()=>ask(false)}>{t('Отмена','Cancel')}</button>:<small>{j.clock&&j.calendarActive?t('Дата +1 день','Date +1 day'):t('Календарь вручную','Manual calendar')}</small>}</div>}
 </>:page==='members'?<>
 {findHero}
 {many&&query&&!j.heroes.some(matching)&&<p>{t('Совпадений нет','No matches')}</p>}
 {s.active.length>s.seats&&s.seats>0&&<small>{t('Не хватает мест','Seats short')} · {s.active.length-s.seats}. {(manualSpeed?t('Скорость задана вручную.','Manual speed.'):t('Идём по скорости пешего.','Walking speed applies.'))}</small>}
 {group(false)}
 {!!pool.length&&<div className="jr-caravan">{strip(pool)}<span>{t('Мест ','Seats ')}{s.seats}/{s.active.length}</span></div>}
 {!j.day&&pool.length>0&&<small>{t('Цвет указывает на лист владельца. Места общие.','Color shows the owner. Seats are pooled.')}</small>}
 {pool.some(a=>a.kind==='boat'||a.legacy)&&<p>{j.day?t('Для переправы отметьте судно в условиях пути.','Select boat crossing in travel settings.'):t('Водный путь и упряжь требуют ручного темпа.','Use manual speed for boats and harnesses.')}</p>}
 {!s.mounted&&!!s.active.length&&reserve.slice(0,2).map(saddle)}
 {group(true)}
 {stashLinks}
 </>:null}

 {!sel&&page==='settings'&&j.master&&j.day&&<DayEditor key={String(j.clock)} j={j} ru={ru} busy={disabled} act={a=>apply(a)}/>}
 {!sel&&page==='range'&&j.master&&j.day&&<DayEditor j={j} ru={ru} busy={disabled} rangeFirst act={a=>apply(a,null)}/>}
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
 {hero&&<>{!j.day&&<button className="jr-row jr-gold" onClick={()=>toggle(hero)}><Icon kind="hero" color={hero.color}/>{hero.away?t('Взять в отряд','Join party'):t('Оставить на базе','Leave at base')}<small>{preview(j,{...j,heroes:j.heroes.map(h=>h===hero?{...h,away:!hero.away}:h)})}</small></button>}
 <details className="jr-palette"><summary><Icon kind="hero" color={hero.color}/>{t("Цвет героя","Hero color")}</summary><div className="jr-line">{palette.map((c,i)=><button key={c} className="jr-color" aria-pressed={hero.color===c} aria-label={t('Цвет героя — ','Hero color — ')+heroColors[i][ru?0:1]} style={{color:c}} onClick={()=>apply(action('hero',{hero:hero.id,fields:{color:c}}),hero.id)}><Icon kind="hero"/></button>)}</div></details></>}
 {stash?.home&&<>
 <h4>{t('Вещи в доме','Items at home')}</h4>
 {storeContents(stash.id).some(a=>a.kind==='pack')?<ul data-crow-home-summary>{storeContents(stash.id).filter(a=>a.kind==='pack').map(a=><li key={a.id}>{localCrowStock(a,ru)}{a.quantity&&a.quantity>1?' ×'+a.quantity:''}</li>)}</ul>:<p>{t('Нет вещей','No items')}</p>}
 {j.heroes.some(h=>h.id===stash.owner&&h.editable)&&<button type="button" className="jr-row" onClick={()=>{dismiss();window.dispatchEvent(new CustomEvent('crows-open-hero',{detail:{id:stash.owner,storeId:stash.id}}));}}>{t('Открыть дом в листе героя','Open home on hero sheet')}</button>}
 </>}
 <h4>{stash?.home?t('Питомцы и транспорт','Pets and transport'):t('Транспорт, питомцы и багаж','Transport, pets and baggage')}</h4>
 {held(page!).filter(a=>!j.day||a.kind!=='pack').map(a=><button key={a.id} className="jr-row" data-crow-stored-asset={stash?.home?a.id:undefined} disabled={a.legacy&&!a.typedPet} onClick={()=>openItem(a)}><Icon kind={a.kind} color={hero?.color}/>{localCrowStock(a,ru)}{a.quantity?' ×'+a.quantity:''}<small>{a.legacy?'Crows':a.seats?t('Мест ','Seats ')+a.seats+t(' · скорость ',' · speed ')+a.speed+(j.day?'':unit(ru,j.metric)):names[a.kind]} {a.legacy?'':'›'}</small></button>)}
 <button className="jr-gold" onClick={()=>{setFrom(page!);type('horse');go('add')}}>＋ {t('Добавить','Add')}</button>
 {hero&&j.day&&<button type="button" className="jr-row" onClick={()=>{dismiss();window.dispatchEvent(new CustomEvent('crows-open-hero',{detail:hero.id}));}}>{t('Открыть лист героя','Open hero sheet')}</button>}
 {hero&&j.day&&<p>{t('Пеший ход','Walking')} · {hero.unknownPace?t('Уточнить скорость в листе','Set speed on the sheet'):Math.max(0,hero.pace-(hero.wounds??0))}</p>}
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
 const map=document.querySelector('.vtt-map-widgets')
 const shortcut=document.createElement('button')
 shortcut.type='button';shortcut.className='secondary';shortcut.hidden=true
 document.querySelector('#assigned-hero-form')?.after(shortcut)
 return {update(data?:{expedition:Journey,current?:string,disabled:boolean,classicFolio?:boolean}){
 const ru=language==='ru'
 shortcut.hidden=Boolean(data?.expedition.day||data?.classicFolio)||!data?.current;shortcut.textContent=ru?'Вылазка · транспорт и питомцы':'Expedition · transport and pets'
 if(data?.current)for(const a of data.expedition.assets)if(a.holder===data.current&&a.kind!=='pack')shortcut.textContent+=' · '+localCrowStock(a,ru)
 shortcut.onclick=()=>openParty(data?.current)
 root.render(data?<><button className="secondary" onClick={()=>openParty()}>{ru?'Отряд':'Party'}</button>{map&&createPortal(<Party disabled={data.disabled} ru={ru} j={data.expedition} send={a=>send({kind:'expedition',...a})}/>,map)}</>:null)
 },dispose(){root.unmount();shortcut.remove()}}
}

export {hexes}

const heroColors = [
 ['коралловый','coral'], ['мятный','mint'], ['сиреневый','lilac'], ['золотой','gold'],
 ['голубой','sky blue'], ['розовый','pink'], ['салатовый','lime'], ['песочный','sand']
] as const;
