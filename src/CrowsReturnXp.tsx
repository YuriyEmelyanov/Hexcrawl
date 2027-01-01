import {useEffect,useState} from 'react';
import {returnXpFormula,returnXpNumber} from './crowsReturnXpFormula';
type Holder={kind:'hero'|'stash';name:string};
export type CrowReturnXpView={visitId:string;heroes:{id:string;name:string}[];playerCount:number;rows:{id:string;name:string;nameEn?:string;quantity:number;unitCents:number|null;selected:boolean;source:'treasure'|'dungeon'|'manual';consumed:number;holders?:(Holder&{quantity:number})[];recordedHolder?:Holder}[];defaultTotalCents:number};
type Choice={include?:boolean;unitCents:number};
type Decision={id:string;include:boolean;unitCents:number;reviewed?:true};
type Row=CrowReturnXpView['rows'][number];
const initialChoice=(r:Row):Choice=>({include:r.selected?true:undefined,unitCents:r.unitCents??0});
export function CrowsReturnXp({view,language,busy,onConfirm}:{view:CrowReturnXpView;language:'ru'|'en';busy:boolean;onConfirm:(rows:Decision[])=>void}){
 const ru=language==='ru';const [open,setOpen]=useState(false),[edited,setEdited]=useState<{key:string;rows:Record<string,Choice>}>();
 // The decisions refer to this exact delivered batch. A changed quantity,
 // value or provenance cannot inherit an old confirmation for the same ID.
 const key=JSON.stringify([view.visitId,view.rows.map(r=>[r.id,r.quantity,r.unitCents,r.selected,r.source,r.consumed,r.holders,r.recordedHolder])]);
 useEffect(()=>{setOpen(false);setEdited(undefined);},[key]);
 const choices=edited?.key===key?edited.rows:{};
 const get=(r:Row)=>choices[r.id]??initialChoice(r);
 const change=(r:Row,patch:Partial<Choice>)=>setEdited(prev=>{const rows=prev?.key===key?prev.rows:{};return {key,rows:{...rows,[r.id]:{...(rows[r.id]??initialChoice(r)),...patch}}}});
 const total=view.rows.reduce((s,r)=>s+(get(r).include===true?get(r).unitCents*r.quantity:0),0),award=Math.floor(total/100/view.playerCount);
 const unresolved=view.rows.filter(r=>get(r).include===undefined).length;
 const formula=returnXpFormula(total,view.playerCount,award,language);
 const blocked=busy||unresolved>0||!Number.isSafeInteger(award)||view.rows.some(r=>get(r).include===true&&(!Number.isSafeInteger(get(r).unitCents)||get(r).unitCents<0));
 const confirm=()=>{if(blocked)return;onConfirm(view.rows.map(r=>({id:r.id,include:get(r).include===true,unitCents:get(r).unitCents,...(!r.selected&&{reviewed:true as const})})))};
 return <section className="crow-return-xp cp-ink-card" data-crow-return-xp>
  <div className="crow-return-xp-head"><strong>{ru?'Опыт за вылазку':'Expedition XP'}</strong><span className="crow-return-xp-formula" data-crow-return-xp-formula aria-live="polite">{formula.total} ÷ {formula.divisor} = <strong>{formula.result}</strong> {formula.each}{formula.rounded}</span></div>
  <div className="crow-return-xp-actions"><button type="button" className="secondary" aria-expanded={open} onClick={()=>setOpen(!open)}>{ru?'Добыча':'Finds'} · {view.rows.length}{unresolved? <span data-crow-return-xp-unresolved>{` (${ru?'уточнить':'review'} ${unresolved})`}</span>:''}</button><button type="button" data-crow-return-xp-confirm disabled={blocked} onClick={confirm}>{ru?'Начислить XP':'Award XP'}</button></div>
  {open&&<><p>{ru?'Игроков: ':'Players: '}{view.playerCount} · {view.heroes.map(h=>h.name).join(', ')}</p><p>{ru?'Не учитываются купленные и изготовленные вещи, имущество союзников/невинных, питомцы и части чудовищ.':'Exclude purchased and crafted goods, property taken from allies or innocents, pets and monster parts.'}</p><div className="crow-return-xp-rows">{view.rows.map(r=>{
   const c=get(r),name=ru?r.name:r.nameEn??r.name;
   const holderName=(h:Holder)=>h.kind==='stash'?(ru?'Схрон: ':'Stash: ')+h.name:h.name;
   const recorded=r.recordedHolder;
   const showRecorded=recorded&&!r.holders?.some(h=>h.kind===recorded.kind&&h.name===recorded.name);
   const context=[...(r.holders?.length?[(ru?'Сейчас: ':'Now: ')+r.holders.map(h=>holderName(h)+' ×'+returnXpNumber(h.quantity,language)).join(', ')]:[]),...(showRecorded?[(ru?'Добавлено: ':'Added to: ')+holderName(recorded)]:[])];
   const details=<span>{name} ×{returnXpNumber(r.quantity,language)}{r.consumed>0&&<small> · {ru?'израсходовано/продано':'consumed/sold'} ×{returnXpNumber(r.consumed,language)}</small>}{!r.selected&&<small> · {r.source==='manual'?(ru?'уточнить происхождение':'check source'):(ru?'уточнить стоимость':'check value')}</small>}{!r.selected&&context.length>0&&<small className="crow-return-xp-holder" data-crow-return-xp-holder>{context.join(' · ')}</small>}</span>;
   return <div key={r.id} className="crow-return-xp-row" data-crow-return-xp-row={r.id} data-crow-return-xp-review={!r.selected||undefined}>
    {r.selected?<label><input type="checkbox" checked={c.include===true} onChange={e=>change(r,{include:e.target.checked})}/>{details}</label>:details}
    <label>{ru?'зм/шт.':'gc/item'} <input type="number" min="0" step="0.01" value={c.unitCents/100} onChange={e=>change(r,{unitCents:Math.round(Number(e.target.value)*100)})}/></label>
    {!r.selected&&<div className="crow-return-xp-review" role="group" aria-label={(ru?'Находка · ':'Find · ')+name+(context.length?' · '+context.join(' · '):'')}>
     <button type="button" className="secondary" data-crow-return-xp-include aria-pressed={c.include===true} onClick={()=>change(r,{include:true})}>{ru?'Засчитать':'Include'}</button>
     <button type="button" className="secondary" data-crow-return-xp-exclude aria-pressed={c.include===false} onClick={()=>change(r,{include:false})}>{ru?'Не засчитывать':'Exclude'}</button>
    </div>}
   </div>;})}</div><small>{ru?'Опыт округляется вниз до целого. Бонусы развития после отдыха. Старые находки без истории автоматически не начисляются.':'XP rounds down to a whole point. Advancement after rest. Legacy finds without history are not awarded automatically.'}</small></>}
 </section>;
}
