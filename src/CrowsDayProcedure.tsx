import {crowCraftRecipe} from '../scripts/vtt-preview/crow-crafting-recipes.mjs'
import {crowPT3BaseItemById} from '../scripts/vtt-preview/crow-pt3-base-items.mjs'
import {TreasurePanel,TravelerTreasure} from './CrowsTreasure'
import {useEffect,useLayoutEffect,useState,useRef,type ReactNode} from 'react'
import {CrowsCampProvisions,type CampStock} from './CrowsCampProvisions'
import {miasmaPair,miasmaPairs,miasmaDetail,miasmaLabel,hasMiasma,miasmaEdgeCount} from './crowsMiasma'
import {privateGuideOnly} from './crowsNavigation';
import {NavigationRecovery} from './CrowsNavigationControls';
import {travelTasks,taskGroup,roleOrder,procedureEffects,orderedRoles,encounterCategories,type Assignment,type CraftWork,type CraftUnavailable,type RestActivityResult,type DayProcedure,type Encounter,type Task} from './crowsProcedure'
import type {Journey,Hero} from './expedition'
import {localCrowStock,formatRationAmount} from '../scripts/vtt-preview/crow-packing.mjs'
import {unresolvedEncounter,type PartyDecision} from './crowsDailyDecision'
import {VTT_WEATHER,VTT_WEATHER_ICON_VIEWBOX,CROWS_WEATHER_CHOICES,type VttWeatherId} from './vttWeather'
import {VTT_CLIMATE_LABELS,type VttClimate} from './vttCalendar'
import './crows-procedure.css'
type Action=Record<string,unknown>
type Send=(a:Action)=>Promise<boolean|undefined>
export type HexcrawlPage='roles'|'encounters'|'movement'|'visibility'|'camp'|'dungeon'
type Page=HexcrawlPage
export function HexcrawlLocalTabs({pages,page,onSelect,ru,pendingMovement}:{pages:Page[],page:Page,onSelect:(p:Page)=>void,ru:boolean,pendingMovement?:boolean}){
 const labels:Record<Page,[string,string]>={roles:['Роли','Roles'],encounters:['Встречи','Encounters'],movement:['Перемещение','Movement'],visibility:['Видимость','Visibility'],camp:['Лагерь','Camp'],dungeon:['Подземелье','Dungeon']};
 return <nav className="cp-tabs crow-local-tabs hexcrawl-local-tabs" aria-label={ru?'Гекскроул':'Hexcrawl'}>{pages.map(n=><button key={n} type="button" data-hexcrawl-local-tab={n} aria-pressed={page===n} onClick={()=>onSelect(n)}>{labels[n][ru?0:1]}{n==='movement'&&pendingMovement&&<span className="hexcrawl-pending-dot" aria-label={ru?'Ожидает подтверждения':'Awaiting confirmation'}> •</span>}</button>)}</nav>
}
type RestPhase={phase:'draft'|'event'|'miasma';elapsed?:number;canCancel?:boolean}
type RestPlan={key:string;kind:string;hero?:string;conditional?:boolean;enabled:boolean;audience:'master'|'all'}
const groupNames={none:['Без роли','No role'],support:['Помощники','Supporters'],guide:['Проводник','Guide'],scout:['Разведчики','Scouts'],tracker:['Следопыты','Trackers']}
const statNames={mind:['Разум','Mind'],strength:['Сила','Strength'],agility:['Ловкость','Agility']}
export const restResult=(a:Assignment,ru:boolean)=>{
 const tr=(r:string,en:string)=>ru?r:en,t=a.tier
 if(t===undefined)return ''
 switch(a.task){
 case 'supportMiasma':return tr('+1 к следующей проверке Миазмы выбранного союзника','+1 on ally’s next Miasma resistance test')
 case 'supportAll':return (t===1?'−1':t===2?'+1':'+2')+tr(' к тестам выбранных ролей',' to chosen role tests')
 case 'normalRoute':return tr('+1 гекс','+1 hex')
 case 'secretPath':return t===1?tr('Группа заблудилась — тайное решение мастера','Lost — GM adjudicates privately'):t===2?tr('−1 гекс; EN пути −1','−1 hex; travel EN −1'):tr('EN пути −2','Travel EN −2')
 case 'shortcut':return t===1?tr('Группа заблудилась — тайное решение мастера','Lost — GM adjudicates privately'):t===2?tr('+1 гекс; EN пути +1','+1 hex; travel EN +1'):tr('+2 гекса','+2 hexes')
 case 'backOnTrack':return [tr('Остаются потерянными','Still lost'),tr('Ориентируются к концу дня','Oriented by day end'),tr('Ориентируются в начале дня','Oriented at day start')][t-1]
 case 'scoutDanger':return tr('EN пути −1','Travel EN −1')
 case 'scoutPlaces':return tr('Открывай найденные в пройденных гексах POI','Reveal discovered POIs in traversed hexes')
 case 'scoutShelter':return t===1?tr('+1 проверка лагеря','One extra camp check'):t===2?tr('EN пути +1, EN лагеря −1','Travel EN +1, camp EN −1'):tr('Укрытие без Миазмы; 10% обитатели','Miasma-free shelter; 10% occupants')
 case 'treasure':return t===1?tr('+1 проверка встреч','Extra encounter check'):t===2?tr('Малое сокровище, +1 проверка','Minor treasure, extra check'):tr('Малое сокровище','Minor treasure')
 case 'forage':return tr('1 рацион','1 ration')
 case 'hunt':return t===1?tr('+1 проверка встреч','Extra encounter check'):tr('Рационы: ','Rations: ')+(a.food??0)+(t===2?tr(' · EN пути +1',' · travel EN +1'):tr(' · части животных: ',' · animal parts: ')+(a.parts??0))
 case 'track':return t===1?tr('+1 проверка встреч','Extra encounter check'):t===2?tr('След; отклонение на 1 гекс','Sign; detour 1 hex'):tr('Встреча с указанным существом','Encounter chosen creature')
 default:return ''
 }
}
const effectLabel=(n:number,ru:boolean):string=>miasmaLabel(miasmaPair(n),ru)+' · '+miasmaDetail(miasmaPair(n),ru)
const activityLabels:Record<string,[string,string]>={none:['Без занятия','No activity'],craft:['Изготовить предмет','Craft equipment'],watch:['Дежурство','Watch'],goodSleep:['Крепкий сон (+1 временное Усилие)','Good Night’s Rest (+1 temporary Effort)'],repair:['Починить броню или щит','Repair Armor or Shield'],tend:['Уход за ранами союзника','Tend Wounds'],seclude:['Скрыть лагерь (−1 EN)','Seclude camp (−1 EN)'],harvest:['Разделать чудовище','Harvest creature'],manual:['Другое занятие (решает мастер)','Other activity (GM adjudicates)'],heal:['Другое занятие (решает мастер)','Other activity (GM adjudicates)']};
export const restActivityLabel=(activity:string|undefined,ru:boolean)=>activityLabels[activity??'none']?.[ru?0:1]??activityLabels.none[ru?0:1];
export const restActivitySummary=(activity:string|undefined,watchHours:number|undefined,ru:boolean)=>{const a=activity==='watch'?'none':activity;const watch=(watchHours??0)>0?(ru?'Дозор ':'Watch ')+watchHours+(ru?' ч':' h'):'';return watch&&(!a||a==='none')?watch:[restActivityLabel(a,ru),watch].filter(Boolean).join(' · ')};
function ActivityResult({value,ru,j,lock}:{value:RestActivityResult,ru:boolean,j?:Journey,lock?:boolean}){
 const title=activityLabels[value.activity]?.[ru?0:1]??value.activity;
 if(value.activity==='craft'&&value.craft){
  const c=value.craft,item=crowPT3BaseItemById(c.recipe),goal=crowCraftRecipe(c.recipe)?.goal,name=item?.[ru?'ru':'en']??c.recipe;
  const why=c.reason==='skipped'?(ru?'Ремесло пропущено':'Craft skipped'):c.reason==='space'?(ru?'Нет места':'No space'):c.reason==='materials'?(ru?'Не хватает материалов':'Missing materials'):(ru?'Условия изменились':'Prerequisites changed');
  return <>{name} · {value.applied?<>{c.points} {ru?'очков':'points'}{c.made>0&&<> · <strong>{ru?'готово ':'completed '}{c.made}</strong></>}{(c.progress>0||c.made===0)&&' · '+(ru?'прогресс ':'progress ')+c.progress+(goal?'/'+goal:'')}{c.points===0&&' · '+(ru?'нет продвижения':'no progress')}</>:<>{why}{c.progress>0&&' · '+(ru?'прогресс ':'progress ')+c.progress+(goal?'/'+goal:'')}</>}</>;
 }
 if(value.activity==='harvest'){
  const h=value.harvest;
  if(!h)return <>{title} · {value.harvestReason==='space'?(ru?'Нет места и местного схрона; тело сохранено':'No space or local stash; body remains'):(ru?'Нет доступного тела; не применено':'No eligible body; not applied')}</>;
  const base=crowPT3BaseItemById('crow-pt3-item-creature-part-'+h.family);
  const stash=h.stashId&&j?.stores.find(s=>s.id===h.stashId),hasStock=!!stash&&j?.assets.some(a=>a.holder===stash.id&&a.kind==='pack'&&(a.quantity??0)>0);
  const actor=j?.heroes.find(c=>c.id===value.id&&c.editable)??(j?.master?j.heroes.find(c=>c.editable):undefined);
  return <>{h.body} · {h.faces.length}d6: {h.faces.join(' + ')}{h.bonus?' + '+h.bonus:''} = {value.amount} · {base?.[ru?'ru':'en']??h.family}: {h.packed} {ru?'в инвентаре':'carried'}{h.overflow>0&&<> · {h.overflow}{hasStock&&!stash?.remote?(ru?' передано в схрон здесь':' placed in local stash'):(ru?' передано в схрон':' placed in stash')}{hasStock&&actor&&stash&&<> <button type="button" disabled={lock} onClick={()=>window.dispatchEvent(new CustomEvent('crows-open-hero',{detail:{id:actor.id,storeId:stash.id}}))}>{ru?'Открыть схрон':'Open stash'}</button></>}</>}</>;
 }
 return <>{title} · {value.applied?(ru?'выполнено':'completed'):(value.activity==='manual'||value.activity==='heal'?(ru?'решает мастер':'GM adjudicates'):(ru?'не применено':'not applied'))}</>;
}
const craftMaterialGenitive:Record<string,[string,string,string,string]>={iron:['железного слитка','железных слитков','iron bar','iron bars'],'treated-iron':['обработанного железного слитка','обработанных железных слитков','treated iron bar','treated iron bars'],hickory:['бревна гикори','брёвен гикори','hickory log','hickory logs'],creature:['части существа','частей существ','creature part','creature parts'],monster:['части чудовища','частей чудовищ','monster part','monster parts'],animal:['части животного','частей животных','animal part','animal parts'],angel:['части ангела','частей ангелов','angel part','angel parts'],'blood-creature':['части кровавого существа','частей кровавых существ','blood creature part','blood creature parts'],demon:['части демона','частей демонов','demon part','demon parts'],plant:['части растения-чудовища','частей растений-чудовищ','monster plant part','monster plant parts'],undead:['части нежити','частей нежити','undead part','undead parts']};
export function craftBlockerText(c:CraftUnavailable,ru:boolean):string{
 if(c.reason==='resume-missing')return ru?'Незавершённое изделие больше не в переносимых вещах':'Unfinished item is no longer carried';
 if(c.reason==='help-unavailable')return ru?'Выбранный совместный проект больше недоступен':'The selected shared project is no longer available';
 if(c.reason==='expertise')return (ru?'Нужна специализация: ':'Requires expertise: ')+(c.expertise==='alchemy'?(ru?'Алхимия':'Alchemy'):(ru?'Кузнечное дело':'Blacksmithing'));
 if(c.reason==='tool')return (ru?'Нет инструмента: ':'Missing tool: ')+(crowPT3BaseItemById(c.tool)?.[ru?'ru':'en']??c.tool);
 if(c.reason==='stat')return (ru?'Нужно: ':'Requires: ')+statNames[c.stat][ru?0:1]+' '+c.required+' ('+c.actual+'/'+c.required+')';
 if(c.reason==='materials'){
  const forms=craftMaterialGenitive[c.material]??[c.material,c.material,c.material,c.material];
  const singular=ru?c.missing%10===1&&c.missing%100!==11:c.missing===1;
  return (ru?'Не хватает ':'Missing ')+c.missing+' '+forms[(ru?0:2)+(singular?0:1)];
 }
 return ru?'Нет места для изделия':'No space for the item';
}
export function RestActivityEditor({h,roster,ru,lock,campSet,compact=false}:{h:any,roster:Hero[],ru:boolean,lock:boolean,campSet:(field:string,value:unknown,hero?:string)=>Promise<boolean|undefined>,compact?:boolean}){
 const t=(r:string,en:string)=>ru?r:en,activity=h.activity??'none',options=h.hireling?['none','manual']:['none','goodSleep','repair','tend','seclude','craft','harvest','manual'];
 const value=activity==='heal'?'manual':activity==='watch'?'none':activity;const watchHours=h.watchHours??0;
 const blocked=(h.craftUnavailable??[]) as CraftUnavailable[];
 const selectedBlocker=blocked.find(c=>c.key===h.craftChoice);
 return <><label>{t('Занятие на отдыхе','Rest activity')}<select aria-label={t('Занятие на отдыхе · ','Rest activity · ')+h.name} disabled={lock} value={value} onChange={ev=>campSet('activities',ev.target.value,h.id)}>{options.map(key=><option key={key} value={key}>{activityLabels[key][ru?0:1]}</option>)}</select></label>
 {activity==='repair'&&<label>{t('Выберите предмет','Select item')}<select aria-label={t('Починка · ','Repair · ')+h.name} disabled={lock} value={h.activityTarget??''} onChange={ev=>campSet('activityTarget',ev.target.value,h.id)}><option value="">{t('Без выбранного предмета','No item selected')}</option>{(h.repairChoices??[]).map((item:any)=><option key={item.id} value={item.id}>{item.name} · AD {item.current}/{item.max}</option>)}</select>{!(h.repairChoices??[]).length&&<small>{t('Нет доступной повреждённой брони или щита.','No eligible damaged armor or shield.')}</small>}</label>}
 {activity==='tend'&&<label>{t('Другой отдыхающий (не менее 2 ран)','Another resting member (at least 2 wounds)')}<select aria-label={t('Уход за ранами · ','Tend wounds · ')+h.name} disabled={lock} value={h.activityTarget??''} onChange={ev=>campSet('activityTarget',ev.target.value,h.id)}><option value="">{t('Без выбранного союзника','No ally selected')}</option>{roster.filter(x=>x.id!==h.id&&!x.away).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
 {activity==='craft'&&<div className="cp-craft-choice"><label>{t('Ремесло','Crafting')}
  <select aria-label={t('Рецепт · ','Recipe · ')+h.name} data-crow-craft-choice disabled={lock} value={h.craftChoice??''} onChange={ev=>{const key=ev.target.value;if(!key||(h.craftChoices??[]).some((c:any)=>c.key===key))void campSet('craftChoice',key,h.id);}}>
   <option value="">{t('Выберите изделие','Select an item')}</option>
   {(h.craftChoices??[]).map((c:any)=><option key={c.key} value={c.key}>{c.helper?t('Помощь: ','Help: ')+c.helper+' · ':c.points?t('Продолжить: ','Continue: '):''}{c[ru?'ru':'en']} · {c.points}/{c.goal}{c.yield>1?' · ×'+c.yield:''}</option>)}
   {blocked.length>0&&<optgroup label={t('Недоступные рецепты','Unavailable recipes')}>{blocked.map(c=><option disabled key={c.key} value={c.key}>{c.recipe?<>{c.key.startsWith('resume:')?t('Продолжить: ','Continue: '):''}{crowPT3BaseItemById(c.recipe)?.[ru?'ru':'en']??c.recipe} · </>:null}{craftBlockerText(c,ru)}</option>)}</optgroup>}
  </select></label>
  {selectedBlocker?<small className="cp-alert" role="status" data-crow-craft-blocker>{craftBlockerText(selectedBlocker,ru)}</small>:!(h.craftChoices??[]).length?<small>{t('Нет доступных рецептов. Причина указана у каждого изделия в списке.','No eligible recipes. Each item lists its specific reason.')}</small>:
   (h.craftChoices??[]).filter((c:any)=>c.key===h.craftChoice).map((c:any)=><small key={c.key}>{c.quantity>0?c.material[ru?0:1]+' ×'+c.quantity:t('Материалы уже внесены или не требуются','Materials committed or not required')} · {t('цель ','goal ')}{c.goal} · {t('сложность ','complexity ')}{c.complexity}</small>)}
  {h.craftChoice&&!selectedBlocker&&!h.craftChoice.startsWith('help:')&&<span className="cp-row"><label><input type="checkbox" checked={!!h.craftSurplus} disabled={lock} onChange={ev=>campSet('craftSurplus',ev.target.checked,h.id)}/>{t('Излишек очков — на следующие копии','Use surplus points for additional copies')}</label></span>}
  <small>{t('Обычные изделия; особые эффекты талантов, улучшения и зачарование решает мастер.','Standard items; special trait effects, upgrades and enchantments are GM-adjudicated.')}</small>
 </div>}
 {activity==='harvest'&&<label>{t('Выберите тело','Choose body')}<select aria-label={t('Разделка · ','Harvest · ')+h.name} disabled={lock} value={h.activityTarget??''} onChange={ev=>campSet('activityTarget',ev.target.value,h.id)}><option value="">{t('Без выбранного тела','No body selected')}</option>{(h.harvestChoices??[]).map((body:any)=><option key={body.id} value={body.id}>{body.nameI18n?.[ru?'ru':'en']??body.name} · {body.dice}d6</option>)}</select>{!(h.harvestChoices??[]).length&&<small>{t('Нет доступных тел. Мастер может открыть тело для разделки.','No eligible bodies. The GM can disclose a body for harvesting.')}</small>}</label>}
 {activity==='manual'&&<small>{t('Опознание и особые рецепты разрешаются мастером без автоматического изменения запасов.','Identification and special recipes are GM-adjudicated; stocks are not changed automatically.')}</small>}
 {activity!=='goodSleep'&&<div className="cp-row cp-watch" role="group" aria-label={t('Дозор · ','Watch · ')+h.name}>
  <button type="button" aria-pressed={watchHours>0} disabled={lock} onClick={()=>void campSet('watchHours',watchHours?0:2,h.id)}>{t('Дозор','Watch')}{watchHours? ' · '+watchHours+t(' ч',' h'):''}</button>
  {watchHours>0&&<><button type="button" aria-label={t('Уменьшить дозор · ','Decrease watch · ')+h.name} disabled={lock} onClick={()=>void campSet('watchHours',watchHours-1,h.id)}>−</button><button type="button" aria-label={t('Увеличить дозор · ','Increase watch · ')+h.name} disabled={lock||watchHours>=24} onClick={()=>void campSet('watchHours',watchHours+1,h.id)}>+</button></>}
 </div>}
 </>;
}
function CraftWorkRow({w,ru,lock,run}:{w:CraftWork,ru:boolean,lock:boolean,run:Send}){
 const t=(r:string,en:string)=>ru?r:en,base=crowPT3BaseItemById(w.recipe);
 const [edge,setEdge]=useState(0);
 const points=w.rolls.reduce((n,r)=>n+r.points,0);
 const pending=w.pending,more=Boolean(pending&&(w.rolls.length+1<w.quota||pending.crit));
 const resolve=(effort:boolean,stop:boolean)=>run({op:'crow-craft-resolve',hero:w.hero,rollIndex:w.rolls.length,effort,stop});
 return <section className="cp-card" data-crow-craft-work={w.hero}>
  <strong>{w.name} · {base?.[ru?'ru':'en']??w.recipe}</strong>
  <small>{t('Проект: ','Project: ')}{w.points}/{w.goal??'—'} · {t('За отдых: ','This rest: ')}{points} · {t('бросков: ','rolls: ')}{w.rolls.length}/{w.quota}</small>
  {w.done?<p>{w.skipped?t('Ремесло пропущено','Craft skipped'):t('Готово к завершению отдыха','Ready to finish rest')}</p>:pending?<>
   <p role="status" data-crow-craft-result>2d10 · {pending.faces.join(' + ')} → {pending.total} · {pending.doom?t('Рок · 0 очков','Doom · 0 points'):Math.max(1,pending.total)*w.multiplier+t(' очков',' points')}{pending.crit?' · '+t('Крит','Crit'):''}</p>
   <div className="cp-row">
    <button className="cp-primary" disabled={lock} onClick={()=>resolve(false,!more)}>{more?t('Принять и продолжить','Accept, continue'):t('Принять','Accept')}</button>
    {!pending.doom&&(w.effort??0)>0&&<button disabled={lock} onClick={()=>resolve(true,!more)}>{t('+4 за Усилие','+4 for Effort')}{w.multiplier>1?' ×'+w.multiplier:''}</button>}
    {more&&<><button disabled={lock} onClick={()=>resolve(false,true)}>{t('Принять и закончить','Accept, finish')}</button>{!pending.doom&&(w.effort??0)>0&&<button disabled={lock} onClick={()=>resolve(true,true)}>{t('Усилие и закончить','Spend Effort, finish')}</button>}</>}
   </div>
  </>:<div className="cp-row">
   <label>{t('Условия','Conditions')}<select aria-label={t('Преимущество/помеха · ','Edge/bane · ')+w.name} value={edge} disabled={lock} onChange={e=>setEdge(Number(e.target.value))}>
    {[-2,-1,0,1,2].map(n=><option key={n} value={n}>{n<0?t('Помеха ','Bane ')+-n:n>0?t('Преимущество ','Edge ')+n:t('Обычно','Normal')}</option>)}
   </select></label>
   <button className="cp-primary" data-crow-craft-roll disabled={lock} onClick={()=>run({op:'crow-craft-roll',hero:w.hero,rollIndex:w.rolls.length,edge})}>{t('Бросить','Roll')} · {statNames[w.stat][ru?0:1]}</button>
  </div>}
  {!w.done&&<button disabled={lock} onClick={()=>run({op:'crow-craft-skip',hero:w.hero,rollIndex:w.rolls.length})}>{t('Пропустить ремесло','Skip crafting')}</button>}
 </section>
}
function HarvestBodies({rows,ru,lock,run}:{rows:any[],ru:boolean,lock:boolean,run:Send}){
 const t=(r:string,en:string)=>ru?r:en;
 const families=['animal','angel','blood-creature','demon','plant','undead','unique','elemental'];
 if(!rows.length)return null;
 return <section className="cp-card" data-crow-harvest-bodies><strong>{t('Тела для разделки','Bodies for harvesting')}</strong>
  {rows.map(body=><div key={body.id} className="cp-row" data-crow-harvest-body={body.id}><span>{body.nameI18n?.[ru?'ru':'en']??body.name} · {body.dice}d6 {body.sceneName&&' · '+body.sceneName}</span>
   {body.known?<button disabled={lock} onClick={()=>run({op:'crow-harvest-disclose',sceneId:body.scene,corpseId:body.id,family:body.disclosed?'':body.family})}>{body.disclosed?t('Скрыть','Hide'):t('Открыть для разделки','Disclose body')}</button>:<select aria-label={t('Вид частей · ','Part family · ')+body.name} disabled={lock} value={body.disclosed?body.family:''} onChange={ev=>run({op:'crow-harvest-disclose',sceneId:body.scene,corpseId:body.id,family:ev.target.value})}><option value="">{t('Не открыто · выберите вид','Hidden · choose family')}</option>{families.map(f=><option key={f} value={f}>{crowPT3BaseItemById('crow-pt3-item-creature-part-'+f)?.[ru?'ru':'en']??f}</option>)}</select>}
  </div>)}</section>;
}
const rationLabel=(n:number,ru:boolean)=>formatRationAmount(n)+' '+(ru?(n%1?'рациона':n%10===1&&n%100!==11?'рацион':n%10>=2&&n%10<=4&&!(n%100>=12&&n%100<=14)?'рациона':'рационов'):(n===1?'ration':'rations'));
const woundLabel=(n:number,ru:boolean)=>n+' '+(ru?(n%10===1&&n%100!==11?'раны':'ран'):(n===1?'wound':'wounds'));
export function RestFoodSummary({h,ru}:{h:any,ru:boolean}){
 const t=(r:string,en:string)=>ru?r:en,meal=h.meal??{},stock=Number(meal.stock??0)/2,fresh=Number(meal.fresh??0)/2,provided=Number(meal.provided??0)/2,hearty=Number(meal.hearty??0)/2;
 const newStock=h.plannedRations??(h.used??[]).reduce((n:number,d:any)=>n+(d.halfUnits!==undefined?d.halfUnits/2:d.quantity),0);
 const oldStock=Math.max(0,stock-newStock),newFresh=Number(h.food??h.freshRations??fresh),pastFresh=Math.max(0,fresh-newFresh);
 const eligible=h.planEligible??h.ok;
 const healed=h.recoveryWounds??(eligible?new Set([h.wound,h.wound2,...(h.heartyWounds??[])].filter(Boolean)).size:0);
 const parts:string[]=[];
 if(hearty>0)parts.push(hearty<stock?t('Сытный + обычный','Hearty + regular'):t('Сытный','Hearty'));
 if(newStock>0)parts.push('−'+rationLabel(newStock,ru));
 if(oldStock>0)parts.push(t('Уже списано: ','Already consumed: ')+rationLabel(oldStock,ru));
 if(newFresh>0)parts.push(rationLabel(newFresh,ru)+t(' добыто',' foraged'));
 if(pastFresh>0)parts.push(t('Добытая еда уже съедена','Foraged food already eaten')+': '+rationLabel(pastFresh,ru));
 if(provided>0)parts.push(t('Накормили','Provided')+': '+rationLabel(provided,ru));
 if(!h.foodOk)parts.push(h.choice==='none'?t('Без еды','No food'):t('Нужно ','Need ')+rationLabel(h.need??1,ru));
 if(!eligible){if(h.recoveryBreakdown?.hunger)parts.push(t('Снятие ран голода: ','Starvation wounds healed: ')+h.recoveryBreakdown.hunger);parts.push(t('Без восстановления от отдыха','No rest recovery'));}
 else if(healed>0){const auto=h.recoveryBreakdown;parts.push(t('Восстановление ','Healing ')+woundLabel(healed,ru)+(auto&&(auto.hunger||auto.exhaustion)?' ('+[auto.hunger?t('голод ','starvation ')+auto.hunger:'',auto.exhaustion?t('истощение ','exhaustion ')+auto.exhaustion:''].filter(Boolean).join(', ')+')':''));}
 else parts.push(t('Полноценный отдых','Full rest'));
 return <span data-crow-food-summary={h.id}>{parts.join(' · ')}</span>;
}
export function RationRestEditor({h,ru,lock,campSet}:{h:any,ru:boolean,lock:boolean,campSet:(field:string,value:unknown,hero?:string)=>Promise<boolean|undefined>}){
 const t=(r:string,en:string)=>ru?r:en,choices=h.rationChoices??[],wounds=h.heartyWounds??[],ordinary=(h.ordinary??[]).filter((n:number)=>n!==h.wound&&n!==h.wound2);
 return <>
 {h.canFullRation&&<label><input type="checkbox" checked={!!h.fullRation} disabled={lock} onChange={ev=>void campSet('fullRation',ev.target.checked,h.id)}/>{t('Съесть целый рацион','Eat a full ration')}</label>}{choices.length>1&&<label>{t('Рацион','Ration')}<select aria-label={t('Тип рациона · ','Ration type · ')+h.name} disabled={lock} value={h.preference} onChange={ev=>void campSet('rationPreference',ev.target.value,h.id)}><option value="normal">{t('Обычный','Regular')}</option><option value="hearty">{t('Сытный','Hearty')}</option></select></label>}
 {ordinary.length>wounds.length&&wounds.map((w:number,i:number)=><label key={i}>{t('Сытный рацион: дополнительная рана','Hearty ration: extra wound')}<select aria-label={t('Дополнительная рана · ','Extra wound · ')+h.name+' '+(i+1)} disabled={lock||ordinary.length<=wounds.length} value={w} onChange={ev=>void campSet('heartyWounds',wounds.map((n:number,j:number)=>i===j?Number(ev.target.value):n),h.id)}>{ordinary.filter((n:number)=>n===w||!wounds.includes(n)).map((n:number)=><option key={n} value={n}>{t('Ячейка ','Slot ')+n}</option>)}</select></label>)}
 </>;
}
function DungeonRestPerson({h,roster,ru,lock,campSet,master=false,expanded,onToggle}:{h:any,roster:Hero[],ru:boolean,lock:boolean,campSet:(field:string,value:unknown,hero?:string)=>Promise<boolean|undefined>,master?:boolean,expanded?:boolean,onToggle?:()=>void}){
 const t=(r:string,en:string)=>ru?r:en,choice=h.choice??'stock',ordinary=h.ordinary??[];
 const issues=h.magicBlocked?t('Снимите лишние магические предметы','Remove excess magic items'):!(h.foodOk??h.ok)?t('Нет еды','No food'):h.sleep<4?t('Недосып','Short sleep'):'';
 return <section className="cp-dungeon-person" data-camp-person={h.name}>
  {master?<button type="button" className="cp-dungeon-person-toggle" aria-expanded={!!expanded} onClick={onToggle}><strong>{h.name}</strong><span><RestFoodSummary h={h} ru={ru}/> · {restActivitySummary(h.activity,h.watchHours,ru)}{issues&&h.foodOk?' · '+issues:''}</span></button>:<strong>{h.name} · {h.sleep}{t(' ч сна',' h sleep')}{issues?' · '+issues:''}</strong>}
  {!master&&<RestFoodSummary h={h} ru={ru}/>}
  {(!master||expanded)&&<>
   <div className="cp-row cp-rest-choices" role="group" aria-label={t('Питание · ','Food · ')+h.name}>{(['stock','equivalent','none'] as const).map((key,i)=><button type="button" key={key} aria-pressed={choice===key} disabled={lock} onClick={()=>void campSet('food',key,h.id)}>{[t('Запасы','Provisions'),t('Накормили','Provided'),t('Без еды','No food')][i]}</button>)}</div>
   <RationRestEditor h={h} ru={ru} lock={lock} campSet={campSet}/><RestActivityEditor h={h} roster={roster} ru={ru} lock={lock||Boolean(h.magicBlocked)} campSet={campSet} compact/>
   {ordinary.length>1&&h.ok&&<div className="cp-row cp-rest-choices" role="group" aria-label={t('Снять рану · ','Heal wound · ')+h.name}>{ordinary.map((n:number)=><button key={n} type="button" disabled={lock} aria-pressed={h.wound===n} onClick={()=>void campSet('wounds',n,h.id)}>{n}</button>)}</div>}
   {h.healTwo&&h.ok&&ordinary.length>2&&<div className="cp-row cp-rest-choices" role="group" aria-label={t('Вторая рана · ','Second wound · ')+h.name}>{ordinary.filter((n:number)=>n!==h.wound).map((n:number)=><button key={n} type="button" disabled={lock} aria-pressed={h.wound2===n} onClick={()=>void campSet('miasmaWound2',n,h.id)}>{n}</button>)}</div>}
  </>}
 </section>
}
function MiasmaStatus({profile,ru}:{profile:any,ru:boolean}){
 const pairs=miasmaPairs(profile)
 return profile?.miasmaPermanent===1||profile?.miasmaPermanent===true?<p className="cp-alert">{miasmaLabel(7,ru)} · {miasmaDetail(7,ru)}</p>:pairs.length>0?<div><strong>{ru?'Эффекты Миазмы':'Miasma effects'} · {pairs.length}</strong>{pairs.map(pair=><p key={pair}>{miasmaLabel(pair,ru)} · {miasmaDetail(pair,ru)}</p>)}</div>:null
}
function MiasmaDecision({h,rr,roster,ru,lock,resist,run}:{h:any,rr:any,roster:Hero[],ru:boolean,lock:boolean,resist:Record<string,any>,run:Send}){
 const t=(r:string,en:string)=>ru?r:en
 const effective=h.effectiveTier??rr.tier
 const pair=rr.effect?miasmaPair(rr.effect):0
 const [target,setTarget]=useState(rr.target??'')
 const ack=(options:Action={})=>run({op:'crow-resist-ack',hero:h.id,...options})
 const others=roster.filter(x=>x.id!==h.id)
 return <>
 <small>{t('Ступень','Tier')} {rr.tier} · {rr.faces.join('+')} = {rr.total}{effective!==rr.tier&&' → '+effective}</small>
 {effective===3&&<div className="cp-row"><button type="button" disabled={lock} onClick={()=>run({op:'crow-resist-aid',hero:h.id,target:''})}>{t('Снять свою жестокость','Clear own cruelty')}</button><select aria-label={t('Помочь союзнику','Help an ally')} disabled={lock} value="" onChange={ev=>{if(ev.target.value)void run({op:'crow-resist-aid',hero:h.id,target:ev.target.value})}}><option value="">{t('Или помочь союзнику…','Or help an ally…')}</option>{others.filter(x=>resist[x.id]&&resist[x.id].tier<3).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></div>}
 {effective===1&&rr.effect&&<>
  <span className="cp-alert">{t('Эффект Миазмы №','Miasma effect #')}{rr.effect} · {effectLabel(rr.effect,ru)}</span>
  {pair===7?<button disabled={lock||rr.ack&&rr.choice==='npc'} onClick={()=>ack({choice:'npc'})}>{rr.ack&&rr.choice==='npc'?t('Передача NPC подтверждена','NPC transfer confirmed'):t('Подтвердить необратимую передачу мастеру','Confirm permanent NPC transfer to GM')}</button>:
   pair===3?<div className="cp-row">
    {rr.item?<small>{t('Случайный предмет: ','Random item: ')}{h.mundane?.find((x:any)=>x.id===rr.item)?.name??t('Недоступен','Unavailable')}</small>:<button disabled={lock||!h.mundane?.length} onClick={()=>run({op:'crow-resist-item',hero:h.id})}>{t('Случайный обычный предмет','Roll mundane item')}</button>}
    {rr.item&&<button disabled={lock||rr.ack&&rr.choice==='destroy'} onClick={()=>ack({choice:'destroy'})}>{rr.ack&&rr.choice==='destroy'?t('Уничтожение подтверждено','Destruction confirmed'):t('Уничтожить предмет','Destroy item')}</button>}
    <button disabled={lock||rr.ack&&rr.choice==='wound'} onClick={()=>ack({choice:'wound'})}>{rr.ack&&rr.choice==='wound'?t('Рана подтверждена','Wound confirmed'):t('Получить рану вместо предмета','Take a wound instead')}</button>
   </div>:pair===4?<><select aria-label={t('Кому завидует','Jealous of')} disabled={lock} value={target} onChange={e=>setTarget(e.target.value)}><option value="">{t('Выберите другого героя','Choose another hero')}</option>{others.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select><button disabled={lock||!target||rr.ack&&rr.target===target} onClick={()=>ack({target})}>{rr.ack&&rr.target===target?t('Учтено','Acknowledged'):t('Учёл эффект','Acknowledge effect')}</button></>:
   <button disabled={lock||rr.ack} onClick={()=>ack()}>{rr.ack?t('Учтено','Acknowledged'):t('Учёл эффект','Acknowledge effect')}</button>}
 </>}
 </>
}
function MiasmaEvents({damage,ru,lock,run}:{damage:any,ru:boolean,lock:boolean,run:Send}){
 const t=(r:string,en:string)=>ru?r:en
 const [wounds,setWounds]=useState<number[]>([])
 useEffect(()=>setWounds([]),[damage?.hero,damage?.amount,damage?.trigger])
 if(!damage)return null
 return <article className="cp-card">
 <strong>{damage.name} · {damage.amount} {t('пронзающий урон','piercing damage')}</strong><span>{t('Выносливость −','Stamina −')}{damage.stamina} · {t('раны: ','wounds: ')}{damage.needed}</span>
 {damage.lethal&&<span className="cp-alert">{t('Заполняются все ячейки ран: персонаж погибает по правилам.','All wound slots filled: the character dies by the rules.')}</span>}
 {!!damage.needed&&<p>{t('Выберите ячейки ран по решению персонажа или мастера','Choose wound slots with the character or GM')}</p>}
 <div className="cp-row">{damage.needed>0&&damage.empty.map((n:number)=><label key={n}><input type="checkbox" checked={wounds.includes(n)} disabled={lock||!wounds.includes(n)&&wounds.length>=damage.needed} onChange={()=>setWounds(wounds.includes(n)?wounds.filter(x=>x!==n):[...wounds,n])}/>{n}</label>)}</div>
 <div className="cp-row"><button disabled={lock||wounds.length!==damage.needed} onClick={()=>run({op:'crow-miasma-apply',wounds})}>{t('Применить урон','Apply damage')}</button><button disabled={lock} onClick={()=>run({op:'crow-miasma-cancel'})}>{t('Отменить','Cancel')}</button></div>
 </article>
}
function ThisWayToggle({hero,role,ru,lock,run}:{hero:Hero;role?:Assignment;ru:boolean;lock:boolean;run:Send}){
 if(!role||!hero.thisWayEligible||!hero.editable||hero.roleCommitted||taskGroup(role.task)!=='guide')return null;
 return <label className="cp-row"><input type="checkbox" data-crow-this-way={hero.id} checked={!!role.thisWayIntent} disabled={lock} onChange={ev=>run({op:'crow-role-this-way',hero:hero.id,roleRequestId:role.roleRequestId,enabled:ev.target.checked})}/>{ru?'Нам сюда: +1 гекс при подходящей проверке':'This Way: +1 hex on a qualifying check'}</label>;
}
export function RoleChoiceControls({role,ru,lock,run}:{role:Assignment;ru:boolean;lock:boolean;run:Send}){
 const t=(r:string,en:string)=>ru?r:en,choice=role.roleChoice;
 if(role.roleChoiceWaiting)return <small data-crow-role-choice-waiting>{t('Мастер выбирает результат проверки','GM chooses the check result')}</small>;
 if(!choice||choice.selected!==undefined)return null;
 const options=choice.recovery??choice.options;
 return <div data-crow-role-choice={role.hero} className="cp-card"><strong>{t('Выберите результат','Choose result')}</strong><div className="cp-row">{options.map((r,i)=><button type="button" key={i} data-crow-role-choice-index={i} disabled={lock} onClick={()=>run({op:'crow-role-choose',hero:role.hero,choiceId:choice.id,index:i})}>{i+1} · {r.faces.join(' + ')} = {r.total} · {t('Ступень','Tier')} {['','I','II','III'][r.tier]}</button>)}</div></div>;
}
function TrackApproval({role,ru,master,lock,run}:{role:Assignment;ru:boolean;master:boolean;lock:boolean;run:Send}){
 const t=(r:string,en:string)=>ru?r:en;
 if(role.task!=='track')return null;
 if(role.tier!==undefined)return <small>{role.targetText}</small>;
 return <div data-crow-track-approval={role.trackApproval??'pending'} className="cp-row"><small>{role.targetText} · {role.trackApproval==='approved'?t('Цель согласована','Target approved'):role.trackApproval==='rejected'?t('Цель недоступна · выберите другую задачу или существо','Target unavailable · choose another task or creature'):t('Мастер согласует цель','GM approves target')}</small>{master&&role.trackApproval!=='approved'&&<button disabled={lock} onClick={()=>run({op:'crow-track-approval',hero:role.hero,targetText:role.targetText,trackRequestId:role.trackRequestId,decision:'approved'})}>{t('Согласовать цель','Approve target')}</button>}{master&&role.trackApproval!=='rejected'&&<button className="secondary" disabled={lock} onClick={()=>run({op:'crow-track-approval',hero:role.hero,targetText:role.targetText,trackRequestId:role.trackRequestId,decision:'rejected'})}>{t('Отклонить цель','Reject target')}</button>}</div>;
}
function TrackedEncounter({role,j,ru,lock,run}:{role:Assignment;j:Journey;ru:boolean;lock:boolean;run:Send}){
 const t=(r:string,en:string)=>ru?r:en, tier=role.tier===2?2:3, plan=role.trackEncounter, opts=j.trackOptions?.[tier]??[],key=(x:{q:number;r:number})=>x.q+','+x.r;
 const [choice,choose]=useState(''),[timing,setTiming]=useState(plan?.timing??'');
 useEffect(()=>{choose('');setTiming(plan?.timing??'')},[role.hero,j.procedure?.serial,plan?.hex?.q,plan?.hex?.r,plan?.timing]);
 const selected=opts.find(o=>key(o.hex)===choice);
 return <article className="cp-card" data-crow-track-encounter={role.hero}><strong>{j.heroes.find(h=>h.id===role.hero)?.name} · {role.targetText} · {tier===2?'II':'III'}</strong>
 <p>{tier===2?t('След существа. Выберите гекс на один шаг в сторону от пути; игроки решают, идти ли туда.','Creature sign. Choose a hex one step off the route; players decide whether to detour.'):t('Гарантированная встреча. Мастер определяет место и время.','Guaranteed encounter. GM chooses when and where.')}</p>
 {plan?.declined?<small>{t('Отряд не пошёл по следу','Party did not follow the sign')}</small>:plan?.hex&&<p data-crow-track-plan>{t('Гекс','Hex')} {key(plan.hex)}{plan.anchor&&' · '+t('от пути','off route')+' '+key(plan.anchor)}{plan.timing&&' · '+plan.timing}{plan.done?' · '+t('Разыграно','Resolved'):''}</p>}
 {!plan?.done&&<><div className="cp-row"><select aria-label={t('Гекс встречи','Encounter hex')} value={choice} disabled={lock} onChange={e=>choose(e.target.value)}><option value="">{t('Выберите гекс','Choose hex')}</option>{opts.map(o=><option key={key(o.hex)} value={key(o.hex)}>{key(o.hex)}{o.anchor?' · '+t('от','from')+' '+key(o.anchor):''}</option>)}</select><input aria-label={t('Когда / подробности встречи','When / encounter details')} placeholder={t('Когда / подробности','When / details')} maxLength={160} value={timing} onChange={e=>setTiming(e.target.value)}/><button disabled={lock||!selected} onClick={()=>selected&&run({op:'crow-track-plan',hero:role.hero,trackRequestId:role.trackRequestId,planId:plan?.id,hex:selected.hex,timing})}>{t('Запланировать','Plan')}</button></div>
 {!opts.length&&<small>{t('Проложите путь или выберите другое место после перемещения.','Plot a route or choose another location after moving.')}</small>}
 {plan?.hex&&<button disabled={lock||!j.trackPosition||key(plan.hex)!==key(j.trackPosition)} onClick={()=>run({op:'crow-track-done',hero:role.hero,trackRequestId:role.trackRequestId,planId:plan?.id})}>{t('Встреча разыграна на этом гексе','Encounter resolved at this hex')}</button>}
 {tier===2&&<button className="secondary" disabled={lock} onClick={()=>run({op:'crow-track-done',hero:role.hero,trackRequestId:role.trackRequestId,planId:plan?.id,decline:true})}>{t('Отряд не идёт по следу','Party declines detour')}</button>}</>}
 </article>;
}
export function RoleCard({hero,j,role,ru,disabled,send,readOnly,quick=false}:{hero:Hero,j:Journey,role?:Assignment,ru:boolean,disabled:boolean,send:Send,readOnly:boolean,quick?:boolean}){
 const tr=(r:string,en:string)=>ru?r:en
 const [autoSaving,setAutoSaving]=useState(false)
 const [task,setTask]=useState<Task>(role?.task??'none'),[stat,setStat]=useState(role?.stat??''),[targets,setTargets]=useState(role?.targets??[]),[text,setText]=useState(role?.targetText??''),[modifier,setModifier]=useState(role?.modifier??0),[edge,setEdge]=useState(role?.edge??0)
 const stats=j.procedureStats?.find(s=>s.id===hero.id)
 const others=j.heroes.filter(h=>!h.away&&h.id!==hero.id)
 const def=travelTasks[task],legalStats=def.stats as readonly string[];
 const actualPrivateGuide=j.master&&j.procedure&&privateGuideOnly(j.navigation,j.procedure)&&def.group==='guide';
 const best=(next:Task)=>[...travelTasks[next].stats].sort((a,b)=>Number(stats?.[b as keyof typeof stats]??-99)-Number(stats?.[a as keyof typeof stats]??-99))[0]??''
 const limited=task==='supportAll'?3:1
 const needsTarget=['supportMiasma','supportAll'].includes(task)
 const eligibleTargets=task==='supportAll'?others.filter(h=>!h.roleCommitted):others;
 const eligibleTargetKey=eligibleTargets.map(h=>h.id).join(',');
 useEffect(()=>{if(task==='supportAll'&&!readOnly)setTargets(ids=>ids.filter(id=>eligibleTargetKey.split(',').includes(id)))},[task,readOnly,eligibleTargetKey]);
 const invalidTargets=targets.some(id=>!eligibleTargets.some(h=>h.id===id));
 async function choose(t:Task){
  const nextStat=best(t),available=t==='supportAll'?others.filter(h=>!h.roleCommitted):others,nextTargets=['supportMiasma','supportAll'].includes(t)&&available[0]?[available[0].id]:[];
  setTask(t);setStat(nextStat);setTargets(nextTargets);setText('');
  // Selecting a complete ordinary assignment is itself the save. Optional
  // overrides remain editable on reopening; target/text tasks explicitly
  // require their missing choices before committing.
  if(quick&&!['supportMiasma','supportAll','track'].includes(t)){
   setAutoSaving(true);try{await send({op:'crow-role',hero:hero.id,task:t,...(nextStat&&{stat:nextStat}),targets:[],targetText:'',modifier,edge});}finally{setAutoSaving(false)}
  }
 }
 useEffect(()=>{setTask(role?.task??'none');setStat(role?.stat??'');setTargets(role?.targets??[]);setText(role?.targetText??'');setModifier(role?.modifier??0);setEdge(role?.edge??0)},[role?.task,role?.stat,JSON.stringify(role?.targets),role?.targetText,role?.modifier,role?.edge])
 const changed=task!==(role?.task??'none')||stat!==(role?.stat??'')||JSON.stringify(targets)!==JSON.stringify(role?.targets??[])||text!==(role?.targetText??'')||modifier!==(role?.modifier??0)||edge!==(role?.edge??0)
 return <article className="cp-card">
 <strong>{hero.name}</strong>{actualPrivateGuide&&<small className="cp-alert">{tr('Фактическая задача — восстановить ориентировку. Ниже сохранён план игрока.','Actual task: Back on track. The player’s plan is retained below.')}</small>}<MiasmaStatus profile={stats} ru={ru}/>{hasMiasma(stats,4)&&<small>{tr('Объект зависти: ','Jealous target: ')}{j.heroes.find(x=>x.id===stats?.miasmaJealousOf)?.name??tr('Не в отряде','Not in party')}</small>}{j.master&&(hasMiasma(stats,1)||hasMiasma(stats,5)||hasMiasma(stats,4)||!!miasmaEdgeCount(stats))&&<div className="cp-row">
 {hasMiasma(stats,1)&&<button disabled={disabled||Boolean(j.procedure?.miasmaEvent)} onClick={()=>send({op:'crow-miasma-draft',hero:hero.id,trigger:'stress'})}>{tr('Стресс роли/помощи: 1 П','Role/aid stress: 1 P')}</button>}
 {hasMiasma(stats,5)&&<button disabled={disabled||Boolean(j.procedure?.miasmaEvent)} onClick={()=>send({op:'crow-miasma-draft',hero:hero.id,trigger:'laziness'})}>{tr('Вялость: быстрый ход, 1d6 П','Lethargy: faster move, 1d6 P')}</button>}
 {hasMiasma(stats,4)&&<><button disabled={disabled||Boolean(j.procedure?.miasmaEvent)} onClick={()=>send({op:'crow-miasma-draft',hero:hero.id,trigger:'jealousHelp'})}>{tr('Помощь объекту зависти: 1d6 П','Helping jealous target: 1d6 P')}</button><button disabled={disabled} onClick={()=>send({op:'crow-miasma-edge',hero:hero.id})}>{tr('Объект зависти получил урон','Jealous target took damage')}</button></>}
 {!!miasmaEdgeCount(stats)&&<button disabled={disabled} onClick={()=>send({op:'crow-miasma-spend-edge',hero:hero.id})}>{tr('Учесть расход преимущества на ручном тесте','Mark edge spent on manual test')}</button>}
 </div>}{role?.tier===undefined&&hero.roleOutcome!==undefined&&<span className="cp-badge">{hero.roleOutcome==='safe'?tr('Без броска','No roll'):hero.roleOutcome==='hidden'?tr('Проверено · результат у мастера','Checked · GM result'):tr('Ступень','Tier')+' '+['','I','II','III'][hero.roleOutcome]}</span>}{role?.tier!==undefined&&<span className="cp-badge">{role.faces?tr('Ступень','Tier')+' '+role.tier:tr('Без броска','No roll')}</span>}
 {readOnly?<p>{travelTasks[role?.task??'none'][ru?'ru':'en']}</p>:<>
 <select aria-label={tr('Роль · ','Role · ')+hero.name} disabled={disabled} value={task} onChange={e=>choose(e.target.value as Task)}>
 {Object.entries(groupNames).map(([g,n])=><optgroup key={g} label={n[ru?0:1]}>{Object.entries(travelTasks).filter(([,v])=>v.group===g).map(([id,v])=><option key={id} value={id}>{v[ru?'ru':'en']}</option>)}</optgroup>)}</select>
 {!!legalStats.length&&<div className="cp-row"><select aria-label={tr('Характеристика','Characteristic')} value={stat||best(task)} onChange={e=>setStat(e.target.value)}>{legalStats.map(k=><option key={k} value={k}>{statNames[k as keyof typeof statNames][ru?0:1]} · {stats?.[k as keyof typeof stats]??'—'}</option>)}</select>
 {j.master&&<><label>{tr('Поправка','Modifier')}<input type="number" min="-12" max="12" value={modifier} onChange={e=>setModifier(Number(e.target.value))}/></label>
 <select aria-label={tr('Дополнительное преимущество / помеха','Extra edge / bane')} value={edge} onChange={e=>setEdge(Number(e.target.value))}>{[-2,-1,0,1,2].map(n=><option key={n} value={n}>{n<0?tr('Помеха','Bane')+' '+Math.abs(n):n>0?tr('Преимущество','Edge')+' '+n:tr('Без доп. модификатора','No extra modifier')}</option>)}</select></>}</div>}
 {needsTarget&&<div className="cp-targets">{task==='supportAll'&&others.some(h=>h.roleCommitted)&&<small>{tr('Помощь применяется только к ещё не выполненным проверкам.','Help applies only to checks not yet rolled.')}</small>}{eligibleTargets.map(h=><label key={h.id}><input type={limited===1?'radio':'checkbox'} name={'target-'+hero.id} checked={targets.includes(h.id)} disabled={disabled||(limited>1&&targets.length>=limited&&!targets.includes(h.id))} onChange={()=>setTargets(limited===1?[h.id]:targets.includes(h.id)?targets.filter(t=>t!==h.id):[...targets,h.id])}/>{h.name}</label>)}</div>}
 {task==='track'&&<input aria-label={tr('Искомое существо','Creature to track')} maxLength={160} value={text} onChange={e=>setText(e.target.value)} placeholder={tr('Кого выслеживаем?','Which creature?')}/>}
 {changed&&!autoSaving&&<button disabled={disabled||needsTarget&&(!targets.length||invalidTargets)||task==='track'&&!text.trim()} onClick={()=>send({op:'crow-role',hero:hero.id,task,...(legalStats.length&&{stat:stat||best(task)}),targets,targetText:text,modifier,edge})}>{tr('Сохранить роль','Save role')}</button>}
 </>}
 {role&&task==='track'&&!changed&&<TrackApproval role={role} ru={ru} master={j.master} lock={disabled} run={send}/>}
 {!changed&&!readOnly&&<ThisWayToggle hero={hero} role={role} ru={ru} lock={disabled} run={send}/>}
 {role&&<RoleChoiceControls role={role} ru={ru} lock={disabled} run={send}/>}
 {!autoSaving&&!changed&&role?.task&&hero.roleOutcome===undefined&&!role.roleChoice&&!role.roleChoiceWaiting&&!(role.task==='track'&&role.trackApproval!=='approved')&&travelTasks[role.task].stats.length>0&&<button type="button" disabled={disabled||!hero.roleCanRoll} onClick={()=>send({op:'crow-role-roll',hero:hero.id,...(role.roleRequestId&&{roleRequestId:role.roleRequestId}),...(role.task==='track'&&{trackRequestId:role.trackRequestId})})}>{hero.roleCanRoll?tr('Проверить роль','Roll role'):tr('Сначала проверка: ','Waiting for: ')+(hero.roleWaitFor??tr('предыдущая роль','earlier role'))}</button>}
 {role?.task&&hero.roleOutcome===undefined&&!travelTasks[role.task].stats.length&&<small>{(['normalRoute','scoutDanger'].includes(role.task)?tr('Без броска · учтено в плане перехода','No roll · included in travel plan'):tr('Без броска · выполнится при начале движения','No roll · applied when travel starts'))}</small>}
 {role?.tier!==undefined&&!actualPrivateGuide&&<><p>{restResult(role,ru)}</p>{role.faces&&<small>2d10 · {role.faces.join(' + ')} → {role.total}{role.weatherBanes===2?tr(' · двойная помеха: погода',' · double bane: weather'):role.weatherBanes===1?tr(' · помеха: погода',' · bane: weather'):''}</small>}</>}
 {(j.treasureResults??[]).filter(r=>r.source?.startsWith('scout:')&&r.source.endsWith(':'+hero.id)&&r.source.split(':')[1]===String(j.procedure?.serial??j.procedureSerial)).flatMap(r=>r.items.filter(i=>i.recipient===hero.id)).map(i=><small key={i.id} data-crow-role-treasure>{i.roll} · {ru?i.ru:i.en} · {i.status==='packed'?tr('В инвентаре','In inventory'):tr('Ожидает распределения','Awaiting distribution')}</small>)}
 </article>
}
function RoleOverrideRows({roles,roster,ru,lock,run}:{roles:Assignment[],roster:Hero[],ru:boolean,lock:boolean,run:Send}){
 const t=(r:string,en:string)=>ru?r:en,[open,setOpen]=useState(false);
 return <div><button type="button" className="secondary" aria-expanded={open} onClick={()=>setOpen(!open)}>{t('Корректировка результатов','Override results')}</button>{open&&roles.filter(r=>r.tier!==undefined&&r.faces&&!r.claimed&&!r.claimedParts&&!r.trackJourneyStarted&&!r.trackEncounter?.done&&!r.roleChoice).map(r=><div key={r.hero} className="cp-row"><small>{roster.find(h=>h.id===r.hero)?.name}</small>{[1,2,3].map(n=><button key={n} aria-pressed={r.tier===n} disabled={lock} onClick={()=>run({op:'crow-role-override',hero:r.hero,tier:n})}>{n}</button>)}</div>)}</div>;
}
function FlatRoleResult({hero,role,ru,lock,run}:{hero:Hero,role?:Assignment,ru:boolean,lock:boolean,run:Send}){
 const t=(r:string,en:string)=>ru?r:en, [expanded,setExpanded]=useState(false);
 const raw=role?.faces&&role.total!==undefined?`2d10 · ${role.faces.join(' + ')} → ${role.total}${role.weatherBanes===2?t(' · двойная помеха: погода',' · double bane: weather'):role.weatherBanes===1?t(' · помеха: погода',' · bane: weather'):''}`:undefined;
 if(!role||role.task==='none')return <span>—</span>;
 if(role.roleChoiceWaiting||role.roleChoice&&role.roleChoice.selected===undefined)return <RoleChoiceControls role={role} ru={ru} lock={lock} run={run}/>;
 const risky=travelTasks[role.task].stats.length>0;
 if(!risky){const effect=restResult({...role,tier:3},ru);return <span title={role.tier===undefined?(['normalRoute','scoutDanger'].includes(role.task)?t('Без броска · учтено в плане перехода','No roll · included in travel plan'):t('Без броска · выполнится при начале движения','No roll · applied when travel starts')):t('Без броска','No roll')}>{effect||t('Без броска','No roll')}</span>}
 if(hero.roleOutcome==='hidden')return <span>{t('Проверено · результат у мастера','Checked · GM result')}</span>;
 if(role.tier===undefined){if(role.task==='track'&&role.trackApproval!=='approved')return <span>{role.trackApproval==='rejected'?t('Выберите другую цель','Choose another target'):t('Ожидает согласования','Awaiting approval')}</span>;return hero.roleCanRoll?<button type="button" className="cp-roll-role" aria-label={t('Проверить роль · ','Roll role · ')+hero.name} disabled={lock} onClick={()=>run({op:'crow-role-roll',hero:hero.id,...(role.roleRequestId&&{roleRequestId:role.roleRequestId}),...(role.task==='track'&&{trackRequestId:role.trackRequestId})})}>{t('Бросить','Roll')}</button>:<span className="cp-muted">{t('Ожидает: ','Waiting for: ')}{hero.roleWaitFor??t('предыдущая роль','earlier role')}</span>}
 const label=t('Ступень ','Tier ')+(['','I','II','III'][role.tier]??role.tier),effect=restResult(role,ru);
 return raw?<span className="cp-result-detail" data-expanded={expanded||undefined}><button type="button" className="cp-role-result" title={raw} aria-describedby={'crow-dice-'+hero.id} aria-expanded={expanded} onClick={()=>setExpanded(x=>!x)}>{label}{effect&&' · '+effect}</button><span id={'crow-dice-'+hero.id} role="tooltip" className="cp-result-dice">{raw}</span></span>:<span>{label}{effect&&' · '+effect}</span>;
}
export function CrowsDayProcedure({j,ru,disabled,send,initial='roles',legacyNext,openBattle,campStock,mapPanels,dungeonPanel,page:controlledPage,onPageChange}:{j:Journey,ru:boolean,disabled:boolean,send:Send,initial?:Page,legacyNext?:()=>void,openBattle?:()=>void,campStock?:CampStock,mapPanels?:{movement:ReactNode;visibility:ReactNode;pendingMovement:boolean},dungeonPanel?:ReactNode,page?:Page,onPageChange?:(p:Page)=>void}){
 const t=(r:string,en:string)=>ru?r:en
 const [localPage,setLocalPage]=useState<Page>(initial),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[skip,askSkip]=useState(false)
 const [campDetail,setCampDetail]=useState<'conditions'|'checks'|'recovery'|'history'>('recovery')
 const [restEditHero,setRestEditHero]=useState<string|null>(null)
 const selectedPage=controlledPage??localPage,setPage=onPageChange??setLocalPage;
 const page=j.dungeonInside?(['dungeon','camp',...(j.master&&mapPanels?['visibility']:[])].includes(selectedPage)?selectedPage:'dungeon'):selectedPage==='dungeon'?'roles':selectedPage;
 const panelRef=useRef<HTMLElement>(null)
 const partyStatusHost=useRef<HTMLDivElement>(null)
 useEffect(()=>{window.dispatchEvent(new CustomEvent('journey-status-host',{detail:partyStatusHost.current}));return ()=>{window.dispatchEvent(new CustomEvent('journey-status-host',{detail:null}))}},[]);
 const [focusRequest,setFocusRequest]=useState<{page:Page,focus:PartyDecision['kind'],encounterIndex?:number}|null>(null);
 const p=j.procedure,serial=p?.serial??j.procedureSerial??1,roles=p?.roles??j.procedureRoles??[]
 const privateGuide=!!p&&j.master&&privateGuideOnly(j.navigation,p);
 const e=p?procedureEffects(p,j.day?.mode??2,new Set(j.heroes.filter(h=>!h.away).map(h=>h.id)),privateGuide):null,locked=p?Boolean(p.checks.length||p.roles.some(x=>x.tier!==undefined)):Boolean(j.procedureLocked)
 const lock=busy||disabled
 const roster=j.heroes.filter(h=>!h.away&&(j.master||h.editable))
 const preview=j.procedureCamp
 const rest=(j as Journey&{procedureRest?:RestPhase}).procedureRest??(p as (DayProcedure&{rest?:RestPhase})|undefined)?.rest
 const phase=rest?.phase
 const interrupted=(p as (DayProcedure&{interrupted?:{elapsed:number,food:number,feed:number}})|undefined)?.interrupted
 const last=p?.last as (NonNullable<DayProcedure['last']>&{elapsed?:number;missed?:{id:string;name:string}[]})|undefined
 useEffect(()=>{if(phase)setPage('camp');if(phase==='draft'){setCampDetail('recovery');setRestEditHero(null)}},[phase])
 const receiptSerial=last?.serial??j.procedureRestLast?.serial;
 const previousRest=useRef({phase,seenReceipt:receiptSerial??serial-1});
 useLayoutEffect(()=>{
  const previous=previousRest.current;previousRest.current={phase,seenReceipt:Math.max(previous.seenReceipt,receiptSerial??0)};
  // A fast confirm or a reconnect between snapshots can skip the draft in
  // the guest's React render. The authoritative receipt serial, not whether
  // that render happened to contain a phase, identifies a NEW completed rest.
  const completed=receiptSerial!==undefined&&receiptSerial>previous.seenReceipt;
  const paused=previous.phase==='event'&&!!(interrupted||j.procedureRestInterrupted);
  if(phase||(!completed&&!paused))return;
  const root=panelRef.current;
  const result=root?.querySelector<HTMLElement>('[data-crow-rest-receipt],[data-crow-guest-rest-receipt],[data-crow-rest-interrupted],[data-crow-guest-interrupted]');
  const side=result?.closest<HTMLElement>('.side-panel');
  const available=()=>!!(result?.isConnected&&side?.getClientRects().length&&result.getClientRects().length&&!result.closest('[hidden],.is-panel-collapsed'));
  if(!available()||!side||!result)return;
  // The guest host is reordered as the draft closes; wait for its layout and
  // pending workspace scroll restoration, then adjust only the sidebar. A
  // gesture by the reader cancels this one-shot reveal; later updates/reloads
  // do not repeat it or steal keyboard focus or tabs.
  let frame=0,cancelled=false;
  const gestures=['pointerdown','wheel','touchstart','keydown'] as const;
  const cleanup=()=>{for(const kind of gestures)side.removeEventListener(kind,cancel,true);};
  function cancel(){cancelled=true;cancelAnimationFrame(frame);cleanup();}
  for(const kind of gestures)side.addEventListener(kind,cancel,{capture:true,passive:true});
  frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(()=>{
   if(!cancelled&&available()){
    const area=side.getBoundingClientRect(),box=result.getBoundingClientRect();
    const top=Math.max(0,area.top),bottom=Math.min(innerHeight,area.bottom);
    if(box.top<top||box.bottom>bottom)side.scrollTop+=box.top-top;
   }
   cleanup();
  });});
  return cancel;
 },[phase,receiptSerial]);

 useEffect(()=>{const open=(ev:Event)=>{
  const request=(ev as CustomEvent<Page|{page:Page,focus:PartyDecision['kind'],encounterIndex?:number}>).detail;
  if(typeof request==='string'){setPage(request);setFocusRequest(null)}
  else if(request?.page){setPage(request.page);setFocusRequest(request)}
 };window.addEventListener('crows-day-page',open);return()=>window.removeEventListener('crows-day-page',open)},[])
 useEffect(()=>{
  if(!focusRequest||page!==focusRequest.page)return;
  const frame=requestAnimationFrame(()=>{
   const selector=focusRequest.focus==='encounters'?(focusRequest.encounterIndex!==undefined?'[data-crow-encounter-index="'+focusRequest.encounterIndex+'"]':'[data-crow-pending-check=travel]'):focusRequest.focus==='camp'?'[data-crow-pending-check=camp],[data-crow-pending-check=shelter],[data-crow-camp-event]':focusRequest.focus==='miasma'?'[data-crow-miasma-decision]':'[data-crow-rest-plan-summary]';
   const target=panelRef.current?.querySelector<HTMLElement>(focusRequest.focus==='camp'?'[data-crow-pending-check=camp],[data-crow-pending-check=shelter]':selector)??panelRef.current?.querySelector<HTMLElement>(selector);
   target?.scrollIntoView({block:'start'});target?.focus({preventScroll:true});setFocusRequest(null);
  });return()=>cancelAnimationFrame(frame);
 },[focusRequest,page])

 const battleSize=(c:Encounter)=>roster.length+j.assets.filter(a=>a.typedPet&&roster.some(h=>h.id===a.holder)).length+(c.suggestion?.actors??[]).reduce((sum,a)=>sum+a.n,0)
 const nextRole=p&&orderedRoles(p).find(r=>r.tier===undefined&&roster.some(h=>h.id===r.hero))
 const resolved=!nextRole;const pendingRoleResult=roles.some(r=>r.roleChoice&&r.roleChoice.selected===undefined&&roster.some(h=>h.id===r.hero));const trackingApprovalPending=roles.some(r=>r.task==='track'&&r.tier===undefined&&r.trackApproval!=='approved'&&j.heroes.some(h=>h.id===r.hero&&!h.away))
 const run=async(a:Action)=>{
  if(lock)return false;setBusy(true);setError('');setNotice('');try{const ok=await send({...a,serial});if(ok&&a.op==='crow-role')setNotice(t('Роль сохранена','Role saved'));if(!ok)setError(t('Не сохранено. Проверьте текущий состав, роли и состояние дня.','Not saved. Check current party, roles and day.'));return ok;}catch{setError(t('Операция не завершена. Повторите после обновления состояния.','Operation did not finish. Refresh the state and retry.'));return false;}finally{setBusy(false)}
 }
 const lodgingSelect=(h:any)=>(h.lodgings?.length||h.lodging)?<label>{t('Ночлег','Lodging')}<select disabled={lock} value={h.lodging??''} onChange={ev=>run({op:'crow-camp-set',field:'lodging',hero:h.id,value:ev.target.value,visitId:h.lodgingVisit})}><option value="">{t('Без бронирования','No booking')}</option>{h.lodgings?.map((v:string)=><option key={v} value={v}>{v==='inn'?t('Трактир · 5 зм, еда включена','Inn · 5 gc, meal included'):v==='home'?t('Свой дом · бесплатно','Own home · free'):t('Гильдия · бесплатно','Guild · free')}</option>)}</select>{h.lodgingPaid&&<small>{t('Уже оплачено','Already paid')}</small>}{h.lodgingInvalid&&<small className="cp-alert">{t('Проверьте место ночлега, монеты и укрытие.','Check location, gold and shelter.')}</small>}</label>:null;
 const campSet=(field:string,value:unknown,hero?:string)=>run({op:'crow-camp-set',field,value,...(hero&&{hero})})
 const travelChecks=p?.checks.filter(c=>c.kind==='travel')??[],campChecks=p?.checks.filter(c=>c.kind==='camp')??[],shelterChecks=p?.checks.filter(c=>c.kind==='shelter')??[]
 const checks=(kind:'travel'|'camp'|'shelter',max:number,en:number,enabled=true)=>p&&<section className="cp-section">
 <h4>{kind==='travel'?t('Встречи в пути','Travel encounters'):kind==='shelter'?t('Обитатели укрытия','Shelter occupants'):t('Встречи лагеря','Camp encounters')} · {p.checks.filter(c=>c.kind===kind).length}/{max} · {kind==='shelter'?'10%':Math.min(100,en*10)+'% · EN '+en}</h4>
 {p.checks.map((c,i)=>c.kind===kind&&(kind==='travel'||i===preview?.eventIndex)&&<div className="cp-check" key={i} data-crow-encounter-index={i} data-crow-pending-check={unresolvedEncounter(c)?c.kind:undefined} tabIndex={unresolvedEncounter(c)?-1:undefined}>
 <strong>{c.cancelled?t('Мастер отменил встречу','GM cancelled encounter'):c.skipped?t('Пропущено мастером','Skipped by GM'):c.die>c.en?t('Нет встречи','No encounter'):(c.die===1?t('Сразу','Immediate'):t('Признак → встреча','Sign → encounter'))+' · '+(c.category?encounterCategories[c.category as keyof typeof encounterCategories]?.[ru?0:1]:'')}</strong><small>{c.skipped?'—':'d10 '+c.die+' / '+c.en+' · '+Math.min(100,c.en*10)+'%'}{c.typeRoll?' · d100 '+c.typeRoll:''}</small>
 {c.plannedFrom&&!c.hex&&!c.done&&<small>{t('Запланировано на сегодня. Мастер решает, где и когда произойдёт встреча.','Planned for today. The GM chooses where and when it occurs.')}</small>}{c.hex&&c.plannedFrom&&<small>{t('Место встречи: ','Encounter location: ')}{c.hex.q},{c.hex.r}</small>}{c.suggestion&&<p>{c.suggestion[ru?'ru':'en']}</p>}{c.suggestion?.treasureReward&&<TravelerTreasure j={j} index={i} serial={serial} kind={c.suggestion.treasureReward} ru={ru} disabled={lock} send={run} cancelled={c.cancelled}/>}{!c.done&&c.suggestion?.weatherOptions?.length&&<WeatherEncounterDecision options={c.suggestion.weatherOptions} climates={c.suggestion.weatherClimates} ru={ru} disabled={lock} apply={weather=>run({op:'crow-check-done',index:i,detail:'',weather})}/>}
 {c.weatherApplied&&<small>{c.suggestion?.weatherAuto?t('Погода применена автоматически: ','Weather applied automatically: '):t('Погода принята: ','Weather accepted: ')}{VTT_WEATHER[c.weatherApplied][ru?'ru':'en']}</small>}{!c.done&&!c.battleSceneId&&c.category==='nearby'&&<select aria-label={t('Тип логова','Dungeon family')} defaultValue="" onChange={ev=>{if(ev.target.value)void run({op:'crow-check-suggest',index:i,option:ev.target.value})}}><option value="">{t('Выберите логово','Select lair')}</option>{['angel','blood-creature','demon','plant','undead'].map((id,n)=><option key={id} value={id}>{(ru?['Ангелы','Кровяные','Демоны','Растения','Нежить']:['Angels','Blood','Demons','Plants','Undead'])[n]}</option>)}</select>}{!c.done&&!c.battleSceneId&&c.category==='animal'&&<select aria-label={t('Среда встречи','Encounter habitat')} defaultValue="" onChange={ev=>{if(ev.target.value)void run({op:'crow-check-suggest',index:i,option:ev.target.value})}}><option value="">{t('Другая среда','Other habitat')}</option>{['coast','cold','desert','forest','plains','highlands','swamp'].map((id,n)=><option key={id} value={id}>{(ru?['Побережье','Холод','Пустыня','Лес','Равнина','Высоты','Болото']:['Coast','Cold','Desert','Forest','Plains','Highlands','Swamp'])[n]}</option>)}</select>}{c.battleSceneMissing&&<small>{t('Связанный бой удалён.','Linked battle was deleted.')}</small>}{openBattle&&!c.battleSceneMissing&&(c.battleSceneId||!c.done&&(j.dungeonInside||Boolean(c.suggestion?.actors?.length)))&&<div className="cp-row"><button type="button" disabled={lock||!c.battleSceneId&&battleSize(c)>64} onClick={async()=>{if(await run({op:'crow-check-battle',index:i,ru}))openBattle()}}>{c.battleSceneId?t('Открыть связанный бой','Open linked battle'):t('Подготовить бой','Prepare battle')}</button>{!c.battleSceneId&&<small>{battleSize(c)>64?t('Слишком много участников: ','Too many participants: ')+battleSize(c)+'/64. '+t('Подготовьте бой вручную.','Prepare the battle manually.'):t('Существа и отряд в резерве. Поле видит только мастер.','Creatures and party in reserve. GM-only board.')}</small>}</div>}{c.detail&&<p>{c.detail}</p>}{kind==='travel'&&!c.done&&!c.battleSceneId&&<button type="button" disabled={lock} onClick={()=>run({op:'crow-check-done',index:i,detail:'',cancel:true})}>{t('Отменить встречу','Cancel encounter')}</button>}{!c.done&&!(j.dungeonInside&&c.battleSceneId)&&<EncounterNote disabled={lock} ru={ru} save={(detail,share)=>run(kind==='travel'?{op:'crow-check-done',index:i,detail,...(share&&{share:true})}:{op:'crow-camp-continue',detail,...(share&&{share:true})})} label={kind==='travel'?undefined:t('Продолжить отдых','Continue rest')}/>}</div>)}
 {kind==='travel'&&p.checks.filter(c=>c.kind===kind).length<max&&<div className="cp-row"><button data-crow-travel-roll disabled={lock||!enabled||pendingRoleResult||trackingApprovalPending||p.checks.some(c=>c.kind===kind&&!c.done)} onClick={()=>run({op:'crow-check-all'})}>{t('Бросить','Roll')}</button><button disabled={lock||!enabled||pendingRoleResult||trackingApprovalPending||p.checks.some(c=>c.kind===kind&&!c.done)} onClick={()=>run({op:'crow-check',kindOf:kind,skip:true})}>{t('Пропустить (решение мастера)','Skip (GM decision)')}</button></div>}</section>
 const plan:RestPlan[]=preview?.plan??[]
 const planNames=(check:RestPlan)=>{const [parent,id]=check.key.split(':');const root=parent==='camp'&&j.dungeonInside?t('Встреча в подземелье','Dungeon encounter'):parent==='shelter'?t('Обитатели укрытия','Shelter occupants'):parent==='miasma'?t('Миазма · ','Miasma · ')+(j.heroes.find(h=>h.id===(check.hero??id))?.name??'—'):t('Встреча в лагере','Camp encounter')+(id!==undefined?' '+(Number(id)+1):'');return root+({category:t(' · тип',' · type'),detail:t(' · подробности',' · detail'),effect:t(' · эффект',' · effect')}[check.kind]??'')}
 const missing=(preview?.heroRows??[]).filter((h:any)=>!(h.foodOk??h.ok))
 const shortSleep=(preview?.heroRows??[]).filter((h:any)=>(h.foodOk??h.ok)&&h.sleep!==undefined&&h.sleep<4)
 const excessMagic=(preview?.heroRows??[]).filter((h:any)=>h.magicBlocked)
 const petMissing=(preview?.petRows??[]).filter((h:any)=>!h.ok)
 const debit=(kind:string)=>(preview?.debit??[]).filter((d:any)=>d.kind===kind).reduce((sum:number,d:any)=>sum+(d.kind==='food'&&d.halfUnits!==undefined?d.halfUnits/2:d.quantity),0)
 const request=async()=>{setPage('camp');await run({op:'crow-camp-request'})}
 const planChange=(key:string,patch:Record<string,unknown>)=>run({op:'crow-camp-plan',key,...patch})
 const attestTime=!!preview?.canConfirmWithTimeAttestation&&!p?.camp.afterThreeDT;
 const startAllowed=!!preview?.canConfirm||attestTime
 const pendingActivityChoices=(preview?.heroRows??[]).filter((h:any)=>h.activityPending)
 const eligible=j.master?roster.length>0:roster.some(h=>h.editable)
 const procedurePages:Page[]=j.dungeonInside?['dungeon','camp']:phase?(phase==='draft'&&j.master&&(travelChecks.some(unresolvedEncounter)||!preview?.checksReady)?['encounters','camp']:['camp']):j.master?['roles','encounters','camp']:['roles','camp'];
 const pages:Page[]=j.dungeonInside?['dungeon',...(j.master&&mapPanels?['visibility' as const]:[]),'camp']:mapPanels?[...procedurePages.filter(n=>n!=='camp'),'movement','visibility','camp']:procedurePages;
 useEffect(()=>{if(j.dungeonInside)setPage(phase?'camp':'dungeon')},[j.dungeonInside]);
 const paidInterrupted=p?.dayFood?Object.values(p.dayFood).reduce((n,m)=>n+m.stock/2,0):interrupted?.food??0;
 const freshInterrupted=p?.dayFood?Object.values(p.dayFood).reduce((n,m)=>n+m.fresh/2,0):0;
 const showInterrupt=!phase&&(page==='camp'||page==='roles')&&!!(interrupted||j.procedureRestInterrupted);
 const showReceipt=!phase&&!showInterrupt&&(page==='camp'||page==='roles'&&!j.day?.spent&&!j.procedureLocked);
 return <section ref={panelRef} className="cp-panel cp-inline" data-crows-day-workspace data-crows-day-page={page} data-crows-dungeon-workspace={j.dungeonInside||undefined} aria-label={t('День путешествия','Travel day')}>
 {j.master&&showInterrupt&&interrupted&&<p role="status" className="cp-alert" data-crow-rest-interrupted>{t('Отдых прерван','Rest interrupted')} · {interrupted.elapsed}{t(' мин',' min')} · {t('Расход сохранён','Debits retained')}: {t('рационы','rations')} {formatRationAmount(paidInterrupted)}{freshInterrupted>0?' · '+t('добытая еда','foraged food')+' '+formatRationAmount(freshInterrupted):''}, {t('корм','feed')} {interrupted.feed}{(paidInterrupted>0||freshInterrupted>0)?<> · {t('Еда уже списана, восстановление ещё не произошло','Food already consumed; recovery has not occurred')}</>:<> · {t('Восстановление ещё не произошло','Recovery has not occurred')}</>}</p>}
 {!j.master&&showInterrupt&&j.procedureRestInterrupted&&<div role="status" className="cp-alert" data-crow-guest-interrupted><strong>{t('Отдых прерван','Rest interrupted')} · {j.procedureRestInterrupted.elapsed}{t(' мин',' min')}</strong>{j.procedureRestInterrupted.own.map(h=><span key={h.id}>{h.name} · {h.paid>0?t('Еда уже списана: ','Food already consumed: ')+rationLabel(h.paid,ru)+' · ':''}{t('Восстановление ещё не произошло','Recovery has not occurred')}</span>)}</div>}
 {j.master&&showReceipt&&last&&<div role="status" className="cp-overview" data-crow-rest-receipt><strong>{t('Предыдущий отдых: ','Previous rest: ')}{last.rested}{t(' восстановились',' recovered')}</strong><span>{t('Рационы','Rations')} {formatRationAmount(last.food)} · {t('Корм','Feed')} {last.feed}{last.elapsed!==undefined?' · '+last.elapsed+t(' мин',' min'):''}{Object.values(last.meals??{}).some(m=>m.fresh)?' · '+t('добытая еда','foraged food')+' '+formatRationAmount(Object.values(last.meals??{}).reduce((n,m)=>n+m.fresh/2,0)):''}{Object.values(last.meals??{}).some(m=>m.provided)?' · '+t('получено еды','food provided')+' '+formatRationAmount(Object.values(last.meals??{}).reduce((n,m)=>n+m.provided/2,0)):''}</span>{Object.entries(last.recoveryWounds??{}).filter(([,n])=>n>0).map(([id,n])=><span key={'wounds:'+id}>{j.heroes.find(h=>h.id===id)?.name} · {t('Снято ран: ','Wounds healed: ')}{n}{last.meals?.[id]?.healed?<> · {t('Сытный рацион: снято дополнительно','Hearty ration: extra healed')} {last.meals[id].healed}</>:null}</span>)}{Object.entries(last.meals??{}).filter(([id,m])=>m.healed&&last.recoveryWounds?.[id]===undefined).map(([id,m])=><span key={'old-hearty:'+id}>{j.heroes.find(h=>h.id===id)?.name} · {t('Сытный рацион: снято дополнительно','Hearty ration: extra healed')} {m.healed}</span>)}{last.activities?.filter(a=>a.activity==='craft'||a.activity==='harvest').map(a=><span key={a.activity+':'+a.id} data-crow-rest-activity={a.activity}>{j.heroes.find(h=>h.id===a.id)?.name} · <ActivityResult value={a} ru={ru} j={j} lock={lock}/></span>)}{!!last.missed?.length&&<p className="cp-alert">{t('Без восстановления: ','Did not recover: ')}{last.missed.map(h=>h.name+((h as any).reason==='magic'?' · '+t('перенасыщение магией','magic overload'):(h as any).reason==='sleep'?' · '+t('недосып','short sleep'):(h as any).reason==='food'?' · '+t('нет еды','no food'):'')).join(', ')}</p>}</div>}
 {!j.master&&showReceipt&&j.procedureRestLast&&<div className="cp-overview" data-crow-guest-rest-receipt role="status"><strong>{t('Итог вашего отдыха','Your rest result')}{j.procedureRestLast.elapsed!==undefined?' · '+j.procedureRestLast.elapsed+t(' мин',' min'):''}</strong>{j.procedureRestLast.own.map(h=><span key={h.id} className={h.recovered?'':'cp-alert'}>{h.name} · {h.recovered?t('восстановился','recovered'):h.reason==='magic'?t('перенасыщение магией','magic overload'):h.reason==='sleep'?t('недосып','short sleep'):t('нет еды','no food')} · {t('Рационы','Rations')} {formatRationAmount(h.rations)}{h.meal?.fresh?<> · {t('Добытая еда','Foraged food')}: {formatRationAmount(h.meal.fresh/2)}</>:null}{h.meal?.provided?<> · {t('Накормили','Provided')}: {formatRationAmount(h.meal.provided/2)}</>:null}{h.recoveryWounds?<> · {t('Снято ран: ','Wounds healed: ')}{h.recoveryWounds}</>:null}{h.meal?.healed?<> · {t('Сытный рацион: снято дополнительно','Hearty ration: extra healed')} {h.meal.healed}</>:null}{h.activity&&<> · <ActivityResult value={h.activity} ru={ru} j={j} lock={lock}/></>}{h.miasmaPair&&<> · {t('Миазма','Miasma')}: {miasmaLabel(h.miasmaPair,ru)}</>}</span>)}</div>}
 <div data-party-status-host ref={partyStatusHost}/>
 {<HexcrawlLocalTabs pages={pages} page={page} onSelect={setPage} ru={ru} pendingMovement={mapPanels?.pendingMovement}/>}
 {j.dungeonInside&&page==='dungeon'&&(dungeonPanel??<div className="cp-overview"><strong>{t('Отряд в подземелье','Party in dungeon')}</strong><button type="button" data-dungeon-rest-request={!phase||undefined} disabled={lock||!eligible} onClick={phase?()=>setPage('camp'):request}>{t('Отдых','Rest')}</button></div>)}
 {page!=='roles'&&roles.filter(r=>(r.roleChoice&&r.roleChoice.selected===undefined||r.roleChoiceWaiting)&&roster.some(h=>h.id===r.hero)).map(r=><section key={r.hero} className="cp-section"><strong>{j.heroes.find(h=>h.id===r.hero)?.name}</strong><RoleChoiceControls role={r} ru={ru} lock={lock||phase==='event'||phase==='miasma'} run={run}/></section>)}
 {mapPanels&&page==='movement'&&mapPanels.movement}
 {mapPanels&&page==='visibility'&&mapPanels.visibility}
 {!phase&&eligible&&(j.dungeonInside?page==='camp':!mapPanels||page==='camp'||page==='movement')&&<button type="button" className="cp-primary cp-camp-request" data-dungeon-rest-request={j.dungeonInside||undefined} disabled={lock} onClick={request}>{j.dungeonInside?t('Отдых в подземелье','Dungeon rest'):t('Разбить лагерь','Make camp')}</button>}

 {phase&&page!=='camp'&&<button type="button" className="cp-primary" onClick={()=>setPage('camp')}>{t('Лагерь · ждёт решения','Camp · decision pending')}</button>}
 {error&&<p role="alert" className="cp-alert">{error}</p>}
 {busy?<small aria-live="polite">{t('Отправка…','Sending…')}</small>:notice&&<small aria-live="polite">{notice}</small>}
 {j.master&&page==='camp'&&phase==='draft'&&<HarvestBodies rows={preview?.harvestCandidates??[]} ru={ru} lock={lock} run={run}/>}
 {j.master&&j.dungeonInside&&page==='camp'&&phase==='draft'&&p&&preview&&<>
  <div className="cp-overview" data-crow-rest-plan-summary tabIndex={-1}><strong>{p.camp.hours}{t(' ч отдыха',' h rest')} · {p.camp.sleep}{t(' ч сна',' h sleep')}</strong><span>{t('Рационы','Rations')} −{formatRationAmount(debit('food'))}{debit('feed')>0?' · '+t('Корм','Feed')+' −'+debit('feed'):''}</span>
   <div className="cp-row cp-rest-choices" role="group" aria-label={t('Миазма','Miasma')}>{[false,true].map(value=><button type="button" key={String(value)} data-dungeon-rest-miasma={String(value)} aria-pressed={p.camp.miasma===value} disabled={lock} onClick={()=>void campSet('miasma',value)}>{value?t('В миазме','In Miasma'):t('Вне миазмы','Outside Miasma')}</button>)}</div>
  </div>
  {missing.length>0&&<p data-crow-draft-warning className="cp-alert" role="status">{t('Нет еды: ','No food: ')}{missing.map((h:any)=>h.name).join(', ')}</p>}
  {excessMagic.length>0&&<p data-crow-magic-rest-warning className="cp-alert" role="status">{t('Без отдыха: снимите лишние магические предметы · ','Cannot rest: remove excess magic items · ')}{excessMagic.map((h:any)=>h.name).join(', ')}</p>}
  {shortSleep.length>0&&<p data-crow-draft-warning className="cp-alert" role="status">{t('Недосып: ','Short sleep: ')}{shortSleep.map((h:any)=>h.name).join(', ')}</p>}
  {petMissing.length>0&&<p data-crow-draft-warning className="cp-alert">{t('Нет корма: ','No feed: ')}{petMissing.map((h:any)=>h.name).join(', ')}</p>}
  {!preview.timing&&<p data-crow-draft-warning className="cp-alert">{t('Нужны ≥6 ч отдыха и ≥4 ч сна.','Need ≥6 h rest and ≥4 h sleep.')}</p>}
  {preview.cooldown>0&&!p.camp.afterThreeDT&&<p data-crow-draft-warning className="cp-alert">{t('До следующего отдыха: ','Until next rest: ')}{preview.cooldown}{t(' мин',' min')}</p>}
  {preview.cooldownUnknown&&!p.camp.afterThreeDT&&<p data-crow-draft-warning className="cp-alert">{t('Неизвестно, прошло ли 6 ч / 3 ДТ.','6 h / 3 DT elapsed not known.')}</p>}
  {!!pendingActivityChoices.length&&<p data-crow-draft-warning className="cp-alert" role="status">{t('Ожидается выбор цели занятия: ','Waiting for an activity target: ')}{pendingActivityChoices.map((h:any)=>h.name).join(', ')}</p>}
  {!startAllowed&&!pendingActivityChoices.length&&excessMagic.length!==preview.heroRows.length&&preview.timing&&!preview.cooldown&&!preview.cooldownUnknown&&<p data-crow-draft-warning className="cp-alert">{t('Сначала завершите встречу или бой.','Finish the encounter or battle first.')}</p>}
  <div className="cp-row cp-confirm"><button type="button" className="cp-primary" data-crow-rest-start disabled={lock||!startAllowed} onClick={()=>run({op:'crow-confirm-camp',requestId:crypto.randomUUID(),...(attestTime&&{afterThreeDT:true})})}>{attestTime?t('Отдых · 6 ч / 3 ДТ прошли','Rest · 6 h / 3 DT elapsed'):t('Начать отдых','Start rest')}</button><button type="button" className="secondary" disabled={lock} onClick={()=>run({op:'crow-camp-cancel'})}>{t('Отменить','Cancel')}</button><button type="button" className="secondary" data-camp-detail="conditions" aria-pressed={campDetail==='conditions'} onClick={()=>setCampDetail(campDetail==='conditions'?'recovery':'conditions')}>{t('Условия','Conditions')}</button></div>
  {campDetail==='conditions'&&<section className="cp-camp-detail" data-camp-panel="conditions">
   <div className="cp-row"><label>{t('Отдых, ч','Rest, h')}<input disabled={lock} type="number" min="0" max="24" key={p.camp.hours} defaultValue={p.camp.hours} onBlur={ev=>{const n=Number(ev.target.value);if(n!==p.camp.hours)void campSet('hours',n)}}/></label><label>{t('Сон, ч','Sleep, h')}<input disabled={lock} type="number" min="0" max={p.camp.hours} key={p.camp.sleep} defaultValue={p.camp.sleep} onBlur={ev=>{const n=Number(ev.target.value);if(n!==p.camp.sleep)void campSet('sleep',n)}}/></label><label>{t('Встреча, мин','Encounter, min')}<input data-dungeon-rest-minute type="number" min="0" max={p.camp.hours*60} key={p.camp.dungeonCheckMinute} defaultValue={p.camp.dungeonCheckMinute??p.camp.hours*30} disabled={lock} onBlur={ev=>{const n=Number(ev.target.value);if(n!==p.camp.dungeonCheckMinute)void campSet('dungeonCheckMinute',n)}}/></label></div>
   {!preview.dungeonCooldownTracked&&preview.cooldown>0&&!p.camp.afterThreeDT&&<button type="button" disabled={lock} onClick={()=>void campSet('afterThreeDT',true)}>{t('Прошло три ДТ','Three DTs elapsed')}</button>}
   <div className="cp-row cp-rest-choices" role="group" aria-label={t('Питание отряда','Party food')}>{(['stock','equivalent','none'] as const).map((key,i)=><button key={key} aria-pressed={(p.camp.foodDefault??'stock')===key} disabled={lock} onClick={()=>void campSet('foodDefault',key)}>{[t('Запасы','Provisions'),t('Накормили всех','All fed'),t('Без еды','No food')][i]}</button>)}</div>
  </section>}
  <div className="cp-dungeon-roster">{preview.heroRows.map((h:any)=><DungeonRestPerson key={h.id} h={h} roster={roster} ru={ru} lock={lock} campSet={campSet} master expanded={restEditHero===h.id} onToggle={()=>setRestEditHero(restEditHero===h.id?null:h.id)}/>)}</div>
 </>}
 {j.master&&!j.dungeonInside&&page==='camp'&&phase==='draft'&&p&&preview&&<>
  <div className="cp-overview" data-crow-rest-plan-summary tabIndex={-1}><strong>{p.camp.hours}{t(' ч отдыха',' h rest')} · {p.camp.sleep}{t(' ч сна',' h sleep')}</strong>
  <span>{t('Рационы','Rations')} {formatRationAmount(debit('food'))} · {t('Корм','Feed')} {debit('feed')}{debit('gold')>0&&' · '+t('Ночлег','Lodging')+' '+debit('gold')+t(' зм',' gc')}</span><span>{j.dungeonInside?t('Подземелье','Dungeon'):p.camp.outdoors?t('Дикая местность','Outdoors'):t('Укрытие','Shelter')} · {p.camp.miasma?t('Миазма','Miasma'):t('Вне Миазмы','Outside Miasma')}</span>
  <span>{t('План','Plan')}: {t('встречи','encounters')} {plan.filter(c=>c.enabled&&(c.kind==='camp'||c.kind==='shelter')).length} · {t('Миазма','Miasma')} {plan.filter(c=>c.enabled&&c.kind==='miasma').length}{plan.some(c=>c.enabled&&c.conditional)?' · '+t('условные','conditional')+' '+plan.filter(c=>c.enabled&&c.conditional).length:''}</span><small>{t('Аудитория','Audience')}: {t('мастер','GM')} {plan.filter(c=>c.enabled&&c.audience==='master').length} · {t('общий чат','shared chat')} {plan.filter(c=>c.enabled&&c.audience==='all').length}</small></div>
   {j.dungeonInside?<label>{t('Миазма в месте отдыха','Miasma at rest location')}<select data-dungeon-rest-miasma disabled={lock} value={p.camp.miasmaChosen?String(p.camp.miasma):''} onChange={ev=>{if(ev.target.value)void campSet('miasma',ev.target.value==='true')}}><option value="">{t('Укажите условия','Choose exposure')}</option><option value="true">{t('В Миазме','Exposed')}</option><option value="false">{t('Вне Миазмы','Outside Miasma')}</option></select><small>{t('Миазма не проникает в полностью закрытые каменные или металлические помещения. В остальных случаях решает мастер.','Miasma cannot enter fully enclosed stone or metal interiors. GM determines exposure otherwise.')}</small></label>:<div className="cp-row"><label><input disabled={lock} type="checkbox" checked={p.camp.outdoors} onChange={ev=>campSet('outdoors',ev.target.checked)}/>{t('В дикой местности','Outdoors')}</label><label><input disabled={lock} type="checkbox" checked={p.camp.miasma} onChange={ev=>campSet('miasma',ev.target.checked)}/>{t('В Миазме','In Miasma')}</label></div>}
   <label>{t('Питание отряда','Party food')}<select disabled={lock} value={p.camp.foodDefault??'stock'} onChange={ev=>campSet('foodDefault',ev.target.value)}><option value="stock">{t('Личные запасы','Personal provisions')}</option><option value="equivalent">{t('Накормили / эквивалент','Provided / equivalent')}</option><option value="none">{t('Без еды','No food')}</option></select></label>
  {preview.heroRows.some((h:any)=>h.lodgingInvalid)&&<p className="cp-alert" role="status">{t('Проверьте ночлег: местоположение, деньги и укрытие.','Check lodging: location, funds and shelter.')}</p>}
  {missing.length>0&&<p data-crow-draft-warning className="cp-alert" role="status">{t('Не хватает еды: ','Insufficient food: ')}{missing.map((h:any)=>h.name).join(', ')}. {t('Отдых остальных продолжится.','Other members can still rest.')}</p>}
  {excessMagic.length>0&&<p data-crow-magic-rest-warning className="cp-alert" role="status">{t('Без отдыха: снимите лишние магические предметы · ','Cannot rest: remove excess magic items · ')}{excessMagic.map((h:any)=>h.name).join(', ')}</p>}
  {shortSleep.length>0&&<p data-crow-draft-warning className="cp-alert" role="status">{t('Меньше 4 ч сна (без восстановления): ','Less than 4 h sleep (no recovery): ')}{shortSleep.map((h:any)=>h.name+' · '+h.sleep+t(' ч',' h')).join(', ')}</p>}
  {petMissing.length>0&&<p data-crow-draft-warning className="cp-alert">{t('Не хватает корма: ','Insufficient feed: ')}{petMissing.map((h:any)=>h.name).join(', ')}</p>}
  {!preview.timing&&<p data-crow-draft-warning className="cp-alert">{t('Нужны ≥6 непрерывных часов, из них ≥4 сна.','At least 6 uninterrupted hours, including 4 hours of sleep.')}</p>}
  {!!preview.cooldown&&!(p.camp as any).afterThreeDT&&<p data-crow-draft-warning className="cp-alert" role="status">{t('До следующего полноценного отдыха: ','Until next full rest: ')}{preview.cooldown}{t(' мин',' min')}. {!preview.dungeonCooldownTracked&&<button type="button" className="secondary" disabled={lock} onClick={()=>campSet('afterThreeDT',true)}>{t('Прошло три ДТ','Three DTs elapsed')}</button>}</p>}
  {preview.cooldownUnknown&&!p.camp.afterThreeDT&&<p data-crow-draft-warning className="cp-alert" role="status">{t('Время с прошлого отдыха неизвестно. Нужно ≥6 ч или 3 ДТ.','Time since last rest unknown. Need ≥6 h or 3 DT.')}</p>}
  {!startAllowed&&!preview.checksReady&&<p data-crow-draft-warning className="cp-alert">{t('Сначала завершите дневные встречи.','Finish the travel encounters first.')} <button type="button" className="secondary" onClick={()=>setPage('encounters')}>{t('Встречи','Encounters')}</button></p>}
  {!!pendingActivityChoices.length&&<p data-crow-draft-warning className="cp-alert" role="status">{t('Ожидается выбор цели занятия: ','Waiting for an activity target: ')}{pendingActivityChoices.map((h:any)=>h.name).join(', ')}</p>}
  <div className="cp-row cp-confirm"><button type="button" className="cp-primary" disabled={lock||!startAllowed} onClick={()=>run({op:'crow-confirm-camp',requestId:crypto.randomUUID(),...(attestTime&&{afterThreeDT:true})})}>{attestTime?t('Подтвердить · 6 ч / 3 DT прошло','Confirm · 6 h / 3 DT elapsed'):t('Подтвердить отдых','Confirm rest')}</button><button type="button" className="secondary" disabled={lock} onClick={()=>run({op:'crow-camp-cancel'})}>{t('Отменить','Cancel')}</button></div>
  <nav className="crow-local-tabs cp-camp-tabs" aria-label={t('Подготовка лагеря','Camp preparation')}>
   {(['conditions','checks','recovery'] as const).map(key=><button type="button" data-camp-detail={key} key={key} aria-pressed={campDetail===key} onClick={()=>setCampDetail(key)}>{key==='conditions'?t('Условия и дозор','Conditions and watch'):key==='checks'?t('План проверок','Check plan'):t('Рационы и восстановление','Food and recovery')}</button>)}
  </nav>
  <section className="cp-camp-detail" data-camp-panel="conditions" hidden={campDetail!=='conditions'}>
   {!j.dungeonInside&&<label><input disabled={lock} type="checkbox" checked={p.camp.conceal} onChange={ev=>campSet('conceal',ev.target.checked)}/>{t('Лагерь уже скрыт (решение мастера)','Camp already secluded (GM ruling)')}</label>}
   {!j.dungeonInside&&e?.shelter&&<small>{p.camp.miasmaChosen?t('Укрытие найдено · Миазма задана мастером','Shelter found · Miasma set by GM'):t('Укрытие найдено · вне Миазмы (авто)','Shelter found · outside Miasma (auto)')}</small>}
   <div className="cp-row"><label>{t('Часы отдыха','Rest hours')}<input disabled={lock} type="number" min="0" max="24" key={p.camp.hours} defaultValue={p.camp.hours} onBlur={ev=>{const n=Number(ev.target.value);if(n!==p.camp.hours)void campSet('hours',n)}}/></label><label>{t('Часы сна','Sleep hours')}<input disabled={lock} type="number" min="0" max={p.camp.hours} key={p.camp.sleep} defaultValue={p.camp.sleep} onBlur={ev=>{const n=Number(ev.target.value);if(n!==p.camp.sleep)void campSet('sleep',n)}}/></label></div>
   {j.clock&&j.calendarActive&&!j.time&&<label><input type="checkbox" disabled={lock} checked={(p.camp as any).advanceDate!==false} onChange={ev=>campSet('advanceDate',ev.target.checked)}/>{t('Изменить дату при учёте одной даты','Advance date in date-only mode')}</label>}
   {j.dungeonInside?<label>{t('Момент проверки встречи (мин от начала, решает мастер)','Encounter check timing (minutes after start, GM chooses)')}<input data-dungeon-rest-minute type="number" min="0" max={p.camp.hours*60} key={p.camp.dungeonCheckMinute} defaultValue={p.camp.dungeonCheckMinute??p.camp.hours*30} disabled={lock} onBlur={ev=>{const n=Number(ev.target.value);if(n!==p.camp.dungeonCheckMinute)void campSet('dungeonCheckMinute',n)}}/></label>:<label>{t('Поправка EN лагеря','Camp EN adjustment')} <input type="number" min="-10" max="10" key={p.adjustRest} defaultValue={p.adjustRest} disabled={lock} onBlur={ev=>{const n=Number(ev.target.value);if(n!==p.adjustRest)void run({op:'crow-adjust',field:'adjustRest',value:n})}}/></label>}
   {!!preview.petRows?.length&&<label>{t('Корм питомцев','Pet food')}<select aria-label={t('Корм питомцев','Pet food')} disabled={lock} value={p.camp.feed} onChange={ev=>campSet('feed',ev.target.value)}>{!j.dungeonInside&&<option value="forage">{t('Добывают корм на природе','Forage outdoors')}</option>}<option value="stock">{t('Корм из запасов','Use animal feed')}</option></select></label>}
  </section>
  <section className="cp-camp-detail" data-camp-panel="checks" hidden={campDetail!=='checks'}>
   <p className="cp-muted">{t('Броски произойдут в ходе отдыха. До подтверждения исходов нет.','Rolls happen during rest. No results before confirmation.')}</p>
   <div className="cp-row"><button className="secondary" disabled={lock} onClick={()=>planChange('all',{enabled:true})}>{t('Включить все','Enable all')}</button><button className="secondary" disabled={lock} onClick={()=>planChange('all',{enabled:false})}>{t('Отключить все','Disable all')}</button><button className="secondary" disabled={lock} onClick={()=>planChange('all',{audience:'master'})}>{t('Все мастеру','All to GM')}</button><button className="secondary" disabled={lock} onClick={()=>planChange('all',{audience:'all'})}>{t('Все в общий чат','All to shared chat')}</button></div>
   {plan.map(c=><div className="cp-plan-row" key={c.key}><label><input type="checkbox" disabled={lock||j.dungeonInside&&c.key==='camp:0'} checked={c.enabled} onChange={ev=>planChange(c.key,{enabled:ev.target.checked})}/>{planNames(c)}{c.conditional?' · '+t('по условию','conditional'):''}</label><select aria-label={t('Аудитория · ','Audience · ')+c.key} disabled={lock||!c.enabled} value={c.audience} onChange={ev=>planChange(c.key,{audience:ev.target.value})}><option value="master">{t('Мастер','GM')}</option><option value="all">{t('Мастер и игроки','GM and players')}</option></select></div>)}
  </section>
  <section className="cp-camp-detail" data-camp-panel="recovery" hidden={campDetail!=='recovery'}>

   {preview.heroRows?.map((h:any)=><section className="cp-person cp-camp-detail" key={h.id} data-camp-person={h.name}><div className="cp-food-plan-row"><strong>{h.name}{h.sleep!==undefined?' · '+h.sleep+t(' ч сна',' h sleep'):''}</strong><RestFoodSummary h={h} ru={ru}/></div><MiasmaStatus profile={h} ru={ru}/>{lodgingSelect(h)}
    <label>{t('Питание','Food')}<select aria-label={t('Пища · ','Food · ')+h.name} disabled={lock} value={h.choice} onChange={ev=>campSet('food',ev.target.value,h.id)}><option value="stock">{t('Личные запасы','Personal provisions')}</option><option value="equivalent">{t('Эквивалент еды (вручную)','Equivalent food (manual)')}</option><option value="none">{t('Без еды и отдыха','No food / no rest')}</option></select></label>
    {h.ordinary?.length>1&&h.ok&&<label>{t('Снять обычную рану','Heal a wound')}<select disabled={lock} value={h.wound} onChange={ev=>campSet('wounds',Number(ev.target.value),h.id)}>{h.ordinary.map((n:number)=><option key={n} value={n}>{t('Ячейка ','Slot ')+n}</option>)}</select></label>}
    {h.healTwo&&h.ok&&h.ordinary?.length>2&&<label>{h.tendedBy?t('Вторая рана (уход)','Second wound (tended)'):t('Вторая рана (вялость)','Second wound (lethargy)')}<select disabled={lock} value={h.wound2} onChange={ev=>campSet('miasmaWound2',Number(ev.target.value),h.id)}>{h.ordinary.filter((n:number)=>n!==h.wound).map((n:number)=><option key={n} value={n}>{t('Ячейка ','Slot ')+n}</option>)}</select></label>}
    <RationRestEditor h={h} ru={ru} lock={lock} campSet={campSet}/><RestActivityEditor h={h} roster={roster} ru={ru} lock={lock||Boolean(h.magicBlocked)} campSet={campSet}/>
    {h.activity==='repair'&&!h.repair&&<small className="cp-alert">{t('Починка не запланирована: нужен предмет и подходящий отдых.','Repair not planned: choose an eligible item and rest.')}</small>}
    {h.activity==='tend'&&!h.tendApplied&&<small className="cp-alert">{t('Уход не запланирован: нужен другой отдыхающий с ≥2 ранами, оба должны восстановиться.','Tending not planned: another member with ≥2 wounds; both must recover.')}</small>}

   </section>)}
   {preview.petRows?.map((pet:any)=><p key={pet.id}>{pet.name} · {pet.forage?t('Корм добыт','Foraged'):pet.need+' '+t('корм','feed')}{!pet.ok?' · '+t('Не хватает','Shortage'):''}</p>)}
   {preview.debit?.filter((d:any)=>d.kind!=='food').map((d:any,i:number)=>{const a=j.assets.find(x=>x.id===d.id);return <small key={i}>{j.heroes.find(h=>h.id===d.owner)?.name} · {a?localCrowStock(a,ru):d.kind} −{formatRationAmount(d.kind==='food'&&d.halfUnits!==undefined?d.halfUnits/2:d.quantity)}</small>})}
  </section>
 </>}
{j.master&&page==='camp'&&p?.last?.checks&&<><nav className="crow-local-tabs cp-camp-tabs"><button type="button" aria-pressed={campDetail==='history'} onClick={()=>setCampDetail(campDetail==='history'?'recovery':'history')}>{j.dungeonInside?t('Итоги отдыха','Rest record'):t('Итоги предыдущего дня','Previous day record')}</button></nav><section className="cp-camp-detail" data-crow-previous-history hidden={campDetail!=='history'}><strong>{t('Предыдущий отдых: ','Previous rest: ')}{p.last.rested}{t(' восстановились',' recovered')}</strong><span>{t('Рационы','Rations')} {formatRationAmount(p.last.food)} · {t('Корм','Feed')} {p.last.feed}</span>{p.last.miasma?.map(x=><p key={x.id}>{j.heroes.find(h=>h.id===x.id)?.name} · {effectLabel(x.effect,ru)}</p>)}{p.last.roles?.map(r=><p key={r.hero}>{j.heroes.find(h=>h.id===r.hero)?.name} · {travelTasks[r.task][ru?'ru':'en']} · {restResult(r,ru)}</p>)}{p.last.checks.map((c,i)=><p key={i}>{c.kind==='travel'?t('Путь','Travel'):t('Лагерь','Camp')} · {c.skipped?t('Пропущено','Skipped'):c.die+' / '+c.en} · {c.suggestion?.[ru?'ru':'en']??''} {c.detail??''}</p>)}{p.last.activities?.map(a=><p key={a.id}>{j.heroes.find(h=>h.id===a.id)?.name} · <ActivityResult value={a} ru={ru} j={j} lock={lock}/></p>)}{p.last.wages?.map(w=><p key={w.id}>{j.heroes.find(h=>h.id===w.id)?.name} · {w.amount} gc · {w.payment==='external'?t('Оплачено вне приложения','Paid outside app'):w.manual?t('Ручной расчёт (прежняя запись)','Manual settlement (legacy)'):t('Оплачено','Paid')}</p>)}</section></>}
 {j.master&&p&&(page==='camp'||page==='roles')&&<MiasmaEvents damage={preview?.miasmaDamage} ru={ru} lock={lock} run={run}/>}
 {j.master&&(page==='camp'||page==='roles')&&p?.miasmaLog?.slice(-3).map((x,i)=><small key={i}>{j.heroes.find(h=>h.id===x.hero)?.name} · {x.amount} {t('П урон','P damage')} · {t('выносливость','Stamina')} −{x.stamina} · {t('раны','wounds')} {x.wounds.length}</small>)}
 {page==='roles'&&<>
 {roster.length===0&&<p>{t('Сначала соберите отряд.','Assemble the party first.')}</p>}
 {roster.length>0&&<table className="cp-role-table" data-crow-role-table><thead><tr><th scope="col">{t('Персонаж','Character')}</th><th scope="col">{t('Роль','Role')}</th><th scope="col">{t('Результат','Result')}</th></tr></thead><tbody>{roster.map(h=>{const role=roles.find(r=>r.hero===h.id);const actualGuide=privateGuide&&role&&taskGroup(role.task)==='guide';return <tr key={h.id} data-crow-role-row={h.id}><th scope="row">{h.name}</th><td>{actualGuide?travelTasks.backOnTrack[ru?'ru':'en']:role?travelTasks[role.task][ru?'ru':'en']:t('Без роли','No role')}{role?.task==='track'&&<TrackApproval role={role} ru={ru} master={j.master} lock={lock||!!phase} run={run}/>}</td><td>{role?.roleChoice&&role.roleChoice.selected===undefined?<RoleChoiceControls role={role} ru={ru} lock={lock||phase==='event'||phase==='miasma'} run={run}/>:actualGuide&&j.navigation?.recovery?.serial===serial?<span>{t('Ступень ','Tier ')}{['','I','II','III'][j.navigation.recovery.tier]}</span>:actualGuide&&role?.task==='normalRoute'?<span>{t('Тайная проверка в начале пути','Secret check at journey start')}</span>:<FlatRoleResult hero={h} role={role} ru={ru} lock={lock||phase==='event'||phase==='miasma'} run={run}/>}<ThisWayToggle hero={h} role={role} ru={ru} lock={lock||!!phase} run={run}/></td></tr>})}</tbody></table>}
 {j.master&&p&&<>
 {roles.filter(r=>r.tier!==undefined).flatMap(r=>[
  {kind:'food',remaining:(r.task==='forage'?1:r.food??0)-(r.claimed??0),cap:6,label:t('Рационы','Rations')},
  {kind:'parts',remaining:(r.parts??0)-(r.claimedParts??0),cap:5,label:t('Части животных','Animal parts')}
 ].filter(x=>x.remaining>0).map(x=><div className="cp-row" key={'yield:'+r.hero+':'+x.kind} data-crow-hunt-yield={x.kind}><span>{roster.find(h=>h.id===r.hero)?.name} · {x.label} ×{x.remaining}</span><button disabled={lock} onClick={()=>run({op:'crow-role-claim',hero:r.hero,holder:r.hero,yield:x.kind,quantity:Math.min(x.cap,x.remaining),requestId:crypto.randomUUID()})}>{t('В рюкзак','Pack')} ×{Math.min(x.cap,x.remaining)}</button></div>))}
 {!p.checks.length&&roles.some(r=>(!privateGuide||taskGroup(r.task)!=='guide')&&r.tier!==undefined&&r.faces&&!r.claimed&&!r.claimedParts&&!r.trackJourneyStarted&&!r.trackEncounter?.done&&!r.roleChoice)&&<RoleOverrideRows roles={roles.filter(r=>!privateGuide||taskGroup(r.task)!=='guide')} roster={roster} ru={ru} lock={lock} run={run}/>}
 {e&&roles.some(r=>r.tier!==undefined)&&<div className="cp-summary">{t('Поправка проводника','Guide adjustment')} {e.guide>=0?'+':''}{e.guide} · EN {e.travelEN}/{e.campEN}{e.food>0&&' · '+t('Свежая пища: ','Fresh food: ')+e.food}{e.parts>0&&' · '+t('Части животных: ','Animal parts: ')+e.parts}</div>}
 {!j.dungeonInside&&<NavigationRecovery navigation={j.navigation} serial={serial} spent={j.day?.spent??0} ru={ru} disabled={lock||!!phase} send={run}/>}
 </>}
 </>}
 {(page==='roles'||page==='encounters'||page==='dungeon'||page==='camp'&&j.master&&(j.treasureResults??[]).some(r=>r.items.some(i=>i.status==='pending')))&&<TreasurePanel j={j} ru={ru} disabled={lock} send={run} manual={j.master&&(page==='encounters'||page==='dungeon')}/>}
 {j.master&&page==='camp'&&preview?.trackPending&&<p className="cp-alert">{t('До завершения дня разыграйте выслеживание или решите, что отряд не идёт по следу.','Resolve tracking before ending the day, or adjudicate that the party declines a detour.')}</p>}
 {j.master&&!j.dungeonInside&&p&&['roles','encounters','camp'].includes(page)&&roles.filter(r=>r.task==='track'&&(r.tier??0)>=2&&roster.some(h=>h.id===r.hero)).map(r=><TrackedEncounter key={r.hero} role={r} j={j} ru={ru} lock={lock||phase==='event'||phase==='miasma'} run={run}/>)}
 {page==='encounters'&&p&&e&&<>
 <p>{t('При начале движения дневные встречи проверяются автоматически после ролей. Мастер решает, где и когда они произойдут.','At travel start, daily encounters roll automatically after roles. The GM chooses where and when they occur.')}</p>
 {pendingRoleResult?<small className="cp-alert">{t('Сначала выберите результат ролевой проверки.','Choose the role check result first.')}</small>:trackingApprovalPending?<small className="cp-alert">{t('Сначала согласуйте цель выслеживания во вкладке Роли.','Approve the tracking target in Roles first.')}</small>:!resolved&&<small>{t('Непроверенные роли будут выполнены перед встречей.','Pending roles will resolve before the encounter.')}</small>}
 <div className="cp-row cp-travel-en"><span>{t('Вероятность встречи: ','Encounter probability: ')}{Math.min(100,e.travelEN*10)}% (EN {e.travelEN})</span>{!travelChecks.length&&<span className="cp-en-adjust"><button type="button" aria-label={t('Уменьшить EN пути','Decrease travel EN')} disabled={lock||p.adjustTravel<=-10} onClick={()=>run({op:'crow-adjust',field:'adjustTravel',value:p.adjustTravel-1})}>−</button><small>{t('Поправка ','Adjustment ')}{p.adjustTravel>=0?'+':''}{p.adjustTravel}</small><button type="button" aria-label={t('Увеличить EN пути','Increase travel EN')} disabled={lock||p.adjustTravel>=10} onClick={()=>run({op:'crow-adjust',field:'adjustTravel',value:p.adjustTravel+1})}>+</button></span>}</div>
 {checks('travel',e.travelChecks,e.travelEN,true)}


 </>
 }
 {!j.dungeonInside&&j.master&&p&&e?.places&&(page==='encounters'||page==='camp')&&<section className="cp-section" data-crow-scout-findings>
 <h4>{t('Разведка мест','Scout findings')} · {j.scoutFindings?.length??0}</h4>
 {j.scoutFindings?.length?<><small>{t('Только найденные на пройденном пути и доступные в текущем фрагменте. Выберите, что открыть игрокам.','Found on the confirmed route and reachable in the current fragment. Choose what to disclose to players.')}</small>
 {j.scoutFindings.map(point=><div className="cp-row" key={point.visibilityKey} data-scout-point={point.visibilityKey}><img src={point.icon} alt="" width="24" height="24"/><span>{point.name??point.label??t('Точка интереса','Point of interest')} · {point.q},{point.r}</span><button disabled={lock} onClick={()=>run({op:'crow-scout-reveal',target:point.visibilityKey})}>{t('Открыть игрокам','Reveal to players')}</button></div>)}</>:<small>{t('Нет новых доступных точек. После подтверждения перехода список обновится.','No new available sites. The list updates after a confirmed move.')}</small>}
 </section>}
 {page==='camp'&&<>
 {!phase&&!j.dungeonInside&&<p className="cp-muted">{t('Отдых отряда начинается только после подтверждения мастера.','Party rest begins only once the GM confirms.')}</p>}
 {!j.master&&phase&&<><p role="status" className="cp-overview">{phase==='draft'?(j.dungeonInside?t('Подготовка отдыха','Preparing rest'):t('Заявка на отдых отправлена · решение мастера','Rest requested · awaiting GM')):t('Отряд отдыхает','Party resting')}{rest?.elapsed? ' · '+rest.elapsed+t(' мин',' min'):''}</p>{phase==='draft'&&rest?.canCancel&&<button type="button" className="secondary" disabled={lock} onClick={()=>run({op:'crow-camp-cancel'})}>{t('Отменить заявку','Cancel request')}</button>}</>}
 {!j.master&&j.dungeonInside&&page==='camp'&&phase==='draft'&&!!j.procedureRest?.own?.length&&<div className="cp-dungeon-roster">{j.procedureRest.own.map(h=><DungeonRestPerson key={h.id} h={h} roster={j.heroes.filter(k=>!k.away)} ru={ru} lock={lock} campSet={campSet}/>)}</div>}
 {!j.master&&!j.dungeonInside&&page==='camp'&&phase==='draft'&&!!j.procedureRest?.own?.length&&<div className="cp-overview">
 <span>{t('Ваши герои: ','Your heroes: ')}{j.procedureRest.own.filter(h=>h.foodOk).length}/{j.procedureRest.own.length}{t(' с едой',' fed')}</span>
 {j.procedureRest.own.filter(h=>!h.foodOk||h.sleep<4||h.magicBlocked).map(h=><small className="cp-alert" key={h.id}>{h.name} · {h.magicBlocked?t('Снимите лишние магические предметы','Remove excess magic items'):!h.foodOk?t('нет еды','no food'):t('недосып','short sleep')}</small>)}
 <section className="cp-camp-detail"><strong>{t('Ваш дозор и запасы','Your watch and provisions')}</strong>{j.procedureRest.own.map(h=><div className="cp-plan-row" key={h.id}><strong>{h.name} · {h.sleep}{t(' ч сна',' h sleep')}</strong><RestFoodSummary h={h} ru={ru}/>{lodgingSelect(h)}<RationRestEditor h={h} ru={ru} lock={lock} campSet={campSet}/><RestActivityEditor h={h} roster={j.heroes.filter(k=>!k.away)} ru={ru} lock={lock||Boolean(h.magicBlocked)} campSet={campSet}/></div>)}</section>
 </div>}
 {!j.master&&page==='camp'&&phase==='draft'&&campStock&&<CrowsCampProvisions stock={campStock} j={j} ru={ru} disabled={lock}/>}

 {j.master&&phase==='event'&&p&&e&&<><p className="cp-alert" role="status" data-crow-camp-event tabIndex={-1}>{t('Событие остановило отдых','An event paused rest')} · {rest?.elapsed??0}{t(' мин',' min')}</p>
  {preview?.eventIndex!==undefined&&p.checks[preview.eventIndex]&&checks(p.checks[preview.eventIndex].kind, p.checks.length,p.checks[preview.eventIndex].en)}
  {preview?.canContinue&&(!p.checks[preview?.eventIndex]||p.checks[preview?.eventIndex]?.done)&&<button type="button" className="cp-primary" disabled={lock} onClick={()=>run({op:'crow-camp-continue',detail:''})}>{t('Продолжить отдых','Continue rest')}</button>}
  <button type="button" className="secondary" disabled={lock} onClick={()=>run({op:'crow-interrupt'})}>{t('Прервать отдых','Interrupt rest')}</button></>}
 {page==='camp'&&phase==='miasma'&&(j.master?p?.rest?.crafting!==undefined:j.procedureRest?.craftPending!==undefined)&&<section className="cp-camp-detail" data-crow-crafting-panel>
  <strong>{t('Ремесло · завершение отдыха','Crafting · finishing rest')}</strong>
  {(j.master?(preview?.crafting??[]):(j.procedureRest?.crafting??[])).map((w:CraftWork)=><CraftWorkRow key={w.hero} w={w} ru={ru} lock={lock} run={run}/>)}
  {!j.master&&!(j.procedureRest?.crafting??[]).some(w=>!w.done)&&<p>{t('Ожидайте остальных ремесленников','Waiting for other crafters')}</p>}
 </section>}
 {j.master&&phase==='miasma'&&p&&preview&&!p.rest?.crafting&&<>
  <p className="cp-alert" role="status">{t('Миазма · требуется решение','Miasma · decision required')}</p>
  {(preview.heroRows??[]).filter((h:any)=>(preview.pendingMiasma??[]).includes(h.id)&&p.camp.resist[h.id]).map((h:any)=><article className="cp-card cp-decision" data-crow-miasma-decision tabIndex={-1} key={h.id}><strong>{h.name}</strong><MiasmaDecision h={h} rr={p.camp.resist[h.id]} roster={j.heroes.filter(x=>!preview.heroRows.some((k:any)=>k.id===x.id&&k.hireling))} ru={ru} lock={lock} resist={p.camp.resist} run={run}/></article>)}
 </>}
 {j.master&&(!phase||phase==='draft')&&!!preview?.wagePending?.length&&<WagesPending rows={preview.wagePending} roster={roster} ru={ru} lock={lock} run={run}/>}
 {!j.dungeonInside&&!phase&&legacyNext&&j.master&&<section className="cp-camp-detail"><button type="button" className="secondary" disabled={lock||!!preview?.trackPending} onClick={()=>askSkip(!skip)}>{t('Только следующий день без отдыха','Next day only, no rest recorded')}</button>{skip&&<button type="button" disabled={lock||!!preview?.trackPending} onClick={()=>{legacyNext();askSkip(false)}}>{t('Подтвердить следующий день','Confirm next day')}</button>}</section>}
 </>}

 </section>
}
function WagesPending({rows,roster,ru,lock,run}:{rows:any[];roster:Hero[];ru:boolean;lock:boolean;run:Send}){
 const t=(r:string,en:string)=>ru?r:en
 return <section className="cp-camp-detail"><strong>{t('Жалованье наёмникам','Hireling wages')} · {rows.length}</strong>{rows.map(w=><WageRow key={w.id} row={w} roster={roster} ru={ru} lock={lock} run={run}/>)}</section>
}
function WageRow({row:w,roster,ru,lock,run}:{row:any;roster:Hero[];ru:boolean;lock:boolean;run:Send}){
 const t=(r:string,en:string)=>ru?r:en;
 const payers:{id:string,name:string,available?:number}[]=w.payers??roster.filter(h=>h.id!==w.id);
 const funded=payers.filter(h=>h.available!==undefined&&h.available>=w.amount);
 // A sole funded wallet is a suggestion, never a debit or commitment.
 const preferred=payers.some(h=>h.id===w.payer&&h.available!==undefined&&h.available>=w.amount)?w.payer:funded.length===1?funded[0].id:'';
 const [chosen,setChosen]=useState<string|undefined>();
 const payer=chosen??preferred;
 const funds=payers.find(x=>x.id===payer)?.available;
 const short=payer&&payer!=='external'&&(funds===undefined||funds<w.amount);
 return <div className="cp-plan-row"><strong>{w.name} · {w.amount} gc {w.deferred&&<small>· {t('Не оплачено · отложено','Unpaid · deferred')}</small>}</strong><select disabled={lock} aria-label={t('Плательщик · ','Payer · ')+w.name} value={payer} onChange={ev=>setChosen(ev.target.value)}><option value="">{t('Выберите плательщика','Choose payer')}</option>{payers.map(h=><option key={h.id} value={h.id}>{h.name}{h.available!==undefined?' · '+h.available+' gc':''}</option>)}<option value="external">{t('Оплачено вне приложения','Paid outside app')}</option></select>{short&&<small className="cp-alert">{t('Не хватает монет: ','Missing coins: ')}{funds===undefined?'—':w.amount-funds} gc</small>}<div className="cp-row"><button disabled={lock||!payer||!!short} type="button" onClick={()=>run({op:'crow-wages-pay',hero:w.id,payer})}>{payer==='external'?t('Учесть внешнюю оплату','Record external payment'):t('Подтвердить оплату','Confirm payment')}</button>{!w.deferred&&<button disabled={lock} type="button" onClick={()=>run({op:'crow-wages-pay',hero:w.id,payer:'defer'})}>{t('Отложить · не оплачено','Defer · unpaid')}</button>}</div></div>
}
function WeatherEncounterDecision({options,climates,ru,disabled,apply}:{options:VttWeatherId[],climates?:{climate:VttClimate,weather:VttWeatherId}[],ru:boolean,disabled:boolean,apply:(weather:VttWeatherId)=>Promise<any>}){
 const [override,setOverride]=useState<VttWeatherId|''>('');
 const [otherWeather,setOtherWeather]=useState(false);
 const language=ru?'ru':'en';
 return <div data-crow-weather-encounter><div className="cp-row">
 {climates?<div className="cp-weather-choices">{climates.map(({climate,weather})=><button type="button" className="cp-weather-choice" key={climate} data-crow-apply-weather={weather} data-weather-climate={climate} disabled={disabled} onClick={()=>apply(weather)}>
 <svg viewBox={VTT_WEATHER_ICON_VIEWBOX} fill="currentColor" fillRule="evenodd" aria-hidden="true"><path d={VTT_WEATHER[weather].icon}/></svg>
 <strong>{climate==='spring'?(ru?'Весна / осень':'Spring / autumn'):VTT_CLIMATE_LABELS[climate][language]}</strong><small>{VTT_WEATHER[weather][language]}</small></button>)}</div>:
 options.map(id=><button type="button" disabled={disabled} key={id} data-crow-apply-weather={id} onClick={()=>apply(id)}>{ru?'Применить: ':'Apply: '}{VTT_WEATHER[id][language]}</button>)}
 </div>{!climates&&<><button type="button" className="secondary" aria-pressed={otherWeather} onClick={()=>setOtherWeather(!otherWeather)}>{ru?'Изменить погоду':'Override weather'}</button>{otherWeather&&<div className="cp-row">
 <select aria-label={ru?'Другая погода':'Other weather'} value={override} onChange={event=>setOverride(event.target.value as VttWeatherId|'')}>
 <option value="">{ru?'Выберите погоду':'Choose weather'}</option>
 {CROWS_WEATHER_CHOICES.filter(id=>!options.includes(id)).map(id=><option key={id} value={id}>{VTT_WEATHER[id][language]}</option>)}
 </select><button disabled={disabled||!override} type="button" onClick={()=>override&&apply(override)}>{ru?'Применить':'Apply'}</button>
 </div>}</>}</div>;
}
function EncounterNote({disabled,ru,save,label}:{disabled:boolean,ru:boolean,save:(s:string,share:boolean)=>Promise<any>,label?:string}){
 const [note,set]=useState(''),[editing,setEditing]=useState(false)
 const resolve=label??(ru?'Встреча разыграна':'Encounter resolved')
 return <><button disabled={disabled} onClick={()=>save(note.trim(),false)}>{resolve}</button>
 <button type="button" className="secondary" aria-pressed={editing} onClick={()=>setEditing(!editing)}>{ru?'Записать исход':'Record outcome'}</button>{editing&&<div className="cp-camp-detail">
 <textarea rows={2} maxLength={500} aria-label={ru?'Решение мастера':'GM resolution'} value={note} onChange={e=>set(e.target.value)} placeholder={ru?'Что произошло? Без отправки останется у мастера.':'What happened? Stays private unless shared.'}/>
 <button disabled={disabled||!note.trim()} onClick={()=>save(note.trim(),true)}>{ru?'Завершить и в чат':'Resolve and send to chat'}</button>
 </div>}</>
}
