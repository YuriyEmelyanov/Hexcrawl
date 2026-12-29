import {Ridge,TravelSign} from './PartyMarks'
import {useState} from 'react'
import {pace,movementLabel,travelPaceLocked,canChooseDailyPace,type Journey} from './expedition'
import {travelDay,reachablePrefix,type Day} from './crowsDay'
import {terrainNames} from './rendering/terrainNames'
import {VTT_WEATHER} from './vttWeather'
import './crows-journey.css'

type Props={j:Journey,ru:boolean}
type Panel=Props & {busy:boolean,act:(a:Record<string,unknown>)=>void}
const modes=[1,2,3] as const
const label=(n:number,ru:boolean)=>(ru?['Медленно','Обычно','Быстро']:['Slow','Normal','Fast'])[n-1]
const signed=(n:number)=>n>0?'+'+n:n<0?'−'+Math.abs(n):'0'
const plural=(n:number,forms:string[])=>forms[n%100>=11&&n%100<=14?2:n%10===1?0:[2,3,4].includes(n%10)?1:2]
export const hexes=(n:number,ru:boolean)=>n+' '+(ru?plural(n,['гекс','гекса','гексов']):n===1?'hex':'hexes')
export const miles=(n:number,ru:boolean)=>n+' '+(ru?plural(n,['миля','мили','миль']):'mi')

function Trail({j,ru}:Props){
 const result=pace(j),{total,excess}=result.day!,spent=j.day!.spent
 const beyond=j.master&&excess?j.steps-reachablePrefix(j,result.calculated):0
 const end=beyond?spent+j.steps-beyond:total
 const count=Math.max(1,Math.min(10,Math.max(total,spent+j.steps)))
 return <span className="cr-trail" aria-label={(ru?'Пройдено ':'Travelled ')+spent+' / '+total}>
 {Array.from({length:count},(_,i)=><i key={i} className={i<spent?'done':j.master&&i>=end?'beyond':i<spent+j.steps?'planned':''}/>)}
 {total>10&&<small>…</small>}{beyond>0&&<em>+{beyond}</em>}
 </span>
}

export function DayWidget({j,ru}:Props){
 const result=pace(j.master?j:{...j,steps:0,segments:[],routeDelta:undefined}),d=result.day!
 if(result.unknownPace&&!d.ready)return null
 const daily=hexes(d.total,ru)+(ru?'/день':'/day')
 return <span className={'jr-daily'+(d.excess?' cr-alert':'')}>
 {j.day!.manualRange!==null&&<span aria-hidden="true">✎ </span>}
 {j.day!.spent||j.master&&j.steps?<>{ru?'Ост. ':'Left '}{j.master&&j.steps?d.remaining:d.left}/{d.total}<span className="jr-access">{daily}</span></>:daily}
 </span>
}
export function DayTrip({j,ru,setManualRange}:Props&{setManualRange?:()=>void}){
 const result=pace(j),d=result.day!
 const manualRangeButton=(text:string)=>j.master&&setManualRange&&
  <button type="button" className="secondary" data-party-manual-range onClick={setManualRange}>{text}</button>
 if(result.unknownPace&&!d.ready)return <div className="journey-trip cr-trip cr-trip-unknown">
  <span>{ru?'Уточнить скорость пеших героев':'Set speed for heroes on foot'}</span>
  {manualRangeButton(ru?'Задать переход вручную':'Set range manually')}
 </div>
 const spill=j.master&&d.excess?j.steps-reachablePrefix(j,result.calculated):d.excess
 const t=(r:string,en:string)=>ru?r:en
 return <div className={'journey-trip cr-trip'+(j.master&&d.excess?' cr-alert':'')}>
 {hexes(j.steps,ru)} · {miles(j.steps*5,ru)} · {d.excess&&j.master?t('сверх плана ','over by ')+spill:t('по плану останется ','planned left ')+d.remaining}
 {j.master&&d.excess>0&&j.clock&&<small>{j.master?t('Пунктир выходит за дневной переход.','Dashed line exceeds today’s range.'):t('Дневной лимит превышен','Daily limit exceeded')}</small>}
 {d.excess>0&&j.clock&&j.day!.manualRange!==null&&manualRangeButton(t('Изменить дневной лимит','Change daily limit'))}</div>
}
export function DayPanel({j,ru,busy,act,edit}:Panel&{edit:()=>void}){
 const s=pace(j),d=s.day!,day=j.day!
 const paceLocked=travelPaceLocked(j),paceChoice=canChooseDailyPace(j)
 const t=(r:string,en:string)=>ru?r:en
 const h=s.walking[0]
 const source=day.base!==null||s.unknownPace?'':s.mounted?(s.animalLimit?t('животное','animal'):s.rideLimitHero?.name??t('все едут','all riding')):h&&s.slow<h.walk?(s.animalLimit?t('животное','animal'):s.rideLimitHero?.name??t('транспорт','transport')):h?h.name+(h.over?t(' · раны',' · wounds'):''):''
 const terrain=Array.from(new Set(j.segments.map(x=>x.terrain).filter(Boolean))).map(id=>terrainNames[id as keyof typeof terrainNames]?.[ru?'ru':'en']||({lake:t('Озеро','Lake'),sea:t('Море','Sea')}[id]||id))
 const weather=VTT_WEATHER[j.weather as keyof typeof VTT_WEATHER]
 const effects=[
  t('темп ','pace ')+d.mode,
  t('Скорость (Speed) ','Speed ')+d.base+' → '+signed(d.change),
  j.routeDelta!==undefined&&t('маршрут ','route ')+signed(j.routeDelta),
  j.master&&d.road&&t('дорога +1','road +1'),
  j.master&&d.bridge&&t('мост без штрафа','bridge, no penalty'),
  j.master&&d.crossed&&t('переправа −1','crossing −1'),
  j.master&&day.current===1&&t('по течению +1','downstream +1'),
  j.master&&day.current===-1&&!d.crossed&&t('против течения −1','upstream −1'),
  !!d.weather&&weather?.[ru?'ru':'en']+' '+signed(d.weather),
  !!day.guide&&t('проводник ','guide ')+signed(day.guide),
  !!day.terrain&&t('местность ','terrain ')+signed(day.terrain)
 ].filter(Boolean).join(' · ')
 return <section className="cr-panel">
 <button className="cr-heading" disabled={!j.master} onClick={edit} aria-label={t('Настроить переход','Travel settings')}>
 <span className="cr-base">{day.base===null?<TravelSign j={j}/>:<span aria-hidden="true">✎ </span>}<b>{movementLabel(j,ru)}</b>{source&&' · '+source}{j.master?' ›':''}</span>
 <Ridge/></button>
 {s.unknownPace&&!d.ready ? <small>{t('Проверьте скорость и назначенный транспорт или задайте ход вручную.','Check walking speed and assigned transport or set the range manually.')}</small> : <>
 {!j.master&&!paceChoice&&<div>{label(day.mode,ru)} · {hexes(d.total,ru)}</div>}
 {day.manualRange!==null&&j.master&&!paceLocked&&<small>{hexes(d.total,ru)} · {t('Выбор темпа вернёт авторасчёт','Choose a pace to resume automatic range')}</small>}
 {j.master&&paceLocked&&<div className="cr-locked-mode">{label(day.mode,ru)} · {hexes(d.total,ru)} · {t('До конца отдыха','Until rest completes')}</div>}
 {paceChoice&&<div className="cr-modes" data-party-pace-picker>{modes.map(n=>{
 const option=travelDay(j,s.calculated,n)
 return <button key={n} aria-pressed={day.mode===n} title={t('Порог встреч в пути и на отдыхе','Encounter number for travel and rest')} disabled={busy||day.mode===n&&(day.manualRange===null||!j.master)} onClick={()=>act({op:'crow-pace',mode:n})}>
 {label(n,ru)}<small>{hexes(day.manualRange===null?option.total:option.normal,ru)}</small></button>
 })}</div>}
 <details className="cr-info"><summary>
 <Trail j={j} ru={ru}/>
 <span>{j.master&&d.excess?t('Сверх плана +','Over by ')+(j.master?j.steps-reachablePrefix(j,s.calculated):d.excess):j.steps?t('По плану останется ','Planned left ')+hexes(d.remaining,ru):t('Осталось ','Left ')+hexes(d.left,ru)} · {day.manualRange!==null?t('Вручную','Manual'):'EN '+d.en}</span>
 </summary>
 <div>{hexes(d.total,ru)} · {miles(d.miles,ru)} · {t('Пройдено ','Travelled ')}{day.spent}</div>
 {j.steps>0&&<DayTrip j={j} ru={ru}/>}
 {day.manualRange!==null&&<p>{t('Дистанция задана мастером. По правилам ','GM override. Calculated ')}{s.unknownPace&&day.base===null?'—':hexes(d.normal,ru)}</p>}
 {d.ready&&<small className="cr-sum">{effects}</small>}
 {terrain.length>0&&<small>{terrain.join(' → ')}</small>}
 {s.walking.filter(h=>h.over>0).map(h=><small key={h.id}>{h.name} · {t('пешком','walking')} {h.pace} − {h.over} = {h.walk}{s.mounted&&t(' · сейчас едет',' · riding now')}</small>)}
 <small>{t('EN — порог встреч в пути и на отдыхе. Медленный темп даёт преимущество на проверки ролей, быстрый — помеху.','EN is the encounter number for travel and rest. Slow gives an edge on travel role tests, fast gives a bane.')}</small>
 <small>{t('Дорога даёт +1 за весь день по дороге. Мост снимает штраф за переправу. Поправку местности задаёт мастер.','Road +1 requires a whole day on roads. Bridges remove crossing penalties. The GM sets terrain modifiers.')}</small>
 <small>{t('Золотые гексы — план, зелёные — пройденный путь. Цвет транспорта показывает владельца. Места общие.','Gold marks planned steps, green marks completed steps. Mount colors show ownership. Seats are shared.')}</small>
 </details></>}

 </section>
}

export function DayEditor({j,ru,busy,act,rangeFirst=false}:Panel&{rangeFirst?:boolean}){
 const [draft,set]=useState(j.day!)
 const [clock,setClock]=useState(j.clock)
 const t=(r:string,en:string)=>ru?r:en
 const s=pace({...j,day:draft}),d=s.day!
 const update=(patch:Partial<Day>)=>set({...draft,...patch})
 function adjust(key:'base'|'manualRange'|'guide'|'terrain',name:string,min:number,max:number,calc:number|null){
  const value=draft[key]??calc
  const n=value??0
  return <div className="cr-dial">
   <span>{name}{(key==='base'||key==='manualRange')&&<small>{draft[key]===null?t('Авто','Auto'):t('Вручную','Manual')}</small>}</span>
   <button aria-label={name+' −'} disabled={n<=min} onClick={()=>update({[key]:n-1})}>−</button>
   <b>{value===null?'—':min<0?signed(n):n}</b>
   <button aria-label={name+' +'} disabled={n>=max} onClick={()=>update({[key]:n+1})}>+</button>
   <button title={t('Вернуть расчёт','Reset')} aria-label={name+t(' · сброс',' · reset')} disabled={draft[key]===null||(min<0&&!n)} onClick={()=>update({[key]:min<0?0:null})}>↺</button>
  </div>
 }
 const speedKnown=draft.base!==null||s.calculated!==null
 const manualRange=adjust('manualRange',t('Гексов на день','Hexes today'),0,100,speedKnown?d.normal:null)
 const apply=<button className="jr-submit" disabled={busy||(rangeFirst&&!d.ready)}
  onClick={()=>act(rangeFirst?{op:'day',manualRange:draft.manualRange}
    :{op:'day',...draft,...(clock!==j.clock&&{clock})})}>{t('Применить','Apply')}</button>
 return <section className="cr-editor">
 <div className="cr-line">
  <b>{speedKnown?t('Скорость ','Speed ')+d.base:t('Скорость неизвестна','Walking speed unknown')}
   {d.ready&&' → '+hexes(d.total,ru)}</b>
  {d.ready&&<span>{miles(d.miles,ru)}</span>}
 </div>
 {rangeFirst?<>{manualRange}{apply}</>:<>
 {adjust('base',t('Базовая скорость','Base speed'),0,100,s.calculated)}
 <small>{t('По составу ','From party ')}{s.calculated??'—'}{speedKnown&&' · '+t('поправка за скорость ','speed adjustment ')+signed(d.change)}</small>
 {adjust('guide',t('Проводник','Guide'),-1,2,0)}
 {adjust('terrain',t('Местность','Terrain'),-10,10,0)}
 <small>{t('Поправки на день в гексах. Дорога даёт +1, пока весь путь за день проходит по ней.','Daily adjustments in hexes. Road +1 only for a full day on roads.')}</small>
 <h4>{t('Река и течение','River travel')}</h4>
 <div className="cr-modes">{([-1,0,1] as const).map(n=><button key={n} aria-pressed={draft.current===n} onClick={()=>update({current:n})}>{(ru?['Против','По суше','По течению']:['Upstream','Land','Downstream'])[n+1]}</button>)}</div>
 <label><input type="checkbox" checked={draft.boat} onChange={()=>update({boat:!draft.boat})}/>{t('Переправляемся на судне','Cross by boat')}</label>
 {manualRange}
 <small>{t('Вручную заменяет итог. ↺ возвращает расчёт.','Manual replaces the total. ↺ restores calculation.')}</small>
 <label><input type="checkbox" checked={clock} onChange={()=>setClock(!clock)}/>{t('Автоучёт пути и времени','Automatic travel and time')}</label>
 {apply}
 </>}
 </section>
}
