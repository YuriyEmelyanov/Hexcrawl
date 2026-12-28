import {useRef,useState} from 'react';
import type {Hero,Journey} from './expedition';
import {treasureTables} from '../scripts/vtt-preview/crow-treasure-tables.mjs';
import {crowPT3BaseItemById} from '../scripts/vtt-preview/crow-pt3-base-items.mjs';
export type TreasureFind={id:string;ru:string;en:string;value?:number;status:'pending'|'packed'|'handled';recipient?:string;entryId?:string;table:'minor'|'major';roll:number;adjudicate?:true;choices?:string[];manualRules?:true;enchantment?:true;slots?:number};
export type TreasureResult={id:string;source?:string;kind:'minor'|'major';modifier:number;recipient?:string;items:TreasureFind[];trace:{label:string;formula:string;faces:number[]}[]};
type Send=(action:Record<string,unknown>)=>Promise<boolean|undefined>;
const label=(i:TreasureFind,ru:boolean)=>i[ru?'ru':'en'];
function Recipient({roster,value,onChange,ru,disabled}:{roster:Hero[],value:string,onChange:(value:string)=>void,ru:boolean,disabled:boolean}){
 return <select aria-label={ru?'Получатель добычи':'Treasure recipient'} value={value} onChange={e=>onChange(e.target.value)} disabled={disabled}><option value="">{ru?'Распределить позже':'Distribute later'}</option>{roster.map(h=><option key={h.id} value={h.id}>{h.name}</option>)}</select>;
}
function PendingFind({record,item,roster,ru,disabled,send}:{record:TreasureResult,item:TreasureFind,roster:Hero[],ru:boolean,disabled:boolean,send:Send}){
 const [recipient,setRecipient]=useState(item.recipient??(roster.length===1?roster[0].id:''));const [choice,setChoice]=useState('');const [complexity,setComplexity]=useState('1');
 const hero=roster.find(h=>h.id===item.recipient);
 return <div className="cp-treasure-card" data-crow-treasure-pending={item.id}><strong>{label(item,ru)}</strong><small>{item.adjudicate?(ru?'Требуется решение мастера':'GM decision needed'):item.choices?.length?(ru?'Выберите точную книгу':'Choose the specific spellbook'):hero?(ru?'Не упаковано · нет подходящей ячейки':'Not packed · no fitting slot'):(ru?'Ожидает распределения':'Awaiting distribution')}</small>
 {item.enchantment?<div className="cp-row"><small>{ru?'В PT3 нет таблицы максимальной сложности; выберите предел.':'PT3 omits the maximum complexity table; choose the limit.'}</small><select aria-label={ru?'Сложность зачарования':'Enchantment complexity'} value={complexity} onChange={e=>setComplexity(e.target.value)}>{[1,2,3,4].map(n=><option key={n}>{n}</option>)}</select><Recipient roster={roster} value={recipient} onChange={setRecipient} ru={ru} disabled={disabled}/><button disabled={disabled} onClick={()=>send({op:'crow-treasure-settle',treasureId:record.id,findId:item.id,complexity:Number(complexity),...(recipient&&{recipient})})}>{ru?'Бросить зачарования':'Roll enchantments'}</button></div>:item.adjudicate?<button disabled={disabled} onClick={()=>send({op:'crow-treasure-settle',treasureId:record.id,findId:item.id,handled:true})}>{ru?'Решено мастером':'GM resolved'}</button>:<><div className="cp-row"><Recipient roster={roster} value={recipient} onChange={setRecipient} ru={ru} disabled={disabled}/>{!!item.choices?.length&&<select aria-label={ru?'Книга':'Spellbook'} value={choice} disabled={disabled} onChange={e=>setChoice(e.target.value)}><option value="">{ru?'Выберите':'Choose'}</option>{item.choices.map(id=><option key={id} value={id}>{crowPT3BaseItemById(id)?.[ru?'ru':'en']??id}</option>)}</select>}
 <button disabled={disabled||!recipient||!!item.choices?.length&&!choice} onClick={()=>send({op:'crow-treasure-settle',treasureId:record.id,findId:item.id,recipient,...(choice&&{choice})})}>{ru?'В инвентарь':'Pack'}</button></div></>}
 </div>;
}
export function TreasurePanel({j,ru,disabled,send,manual=false}:{j:Journey,ru:boolean,disabled:boolean,send:Send,manual?:boolean}){
 const roster=j.heroes.filter(h=>!h.away&&(j.master||h.editable)),[chosen,setChosen]=useState(''),[table,setTable]=useState<'minor'|'major'>('minor');
 const recipient=roster.some(h=>h.id===chosen)?chosen:roster.length===1?roster[0].id:'';
 // A failed/uncertain acknowledgement must not mint another request identity
 // on the user's next click with the same intent. A successful new click
 // does intentionally generate a new roll.
 const attempted=useRef<{basis:string,id:string}|null>(null);
 async function manualRoll(kind:'minor'|'major'){
  const basis=JSON.stringify([kind,recipient,j.procedure?.serial??j.procedureSerial??1,j.procedureRestBasis,j.dungeonInside]);
  const id=attempted.current?.basis===basis?attempted.current.id:crypto.randomUUID();
  attempted.current={basis,id};
  const ok=await send({op:'crow-treasure-roll',table:kind,requestId:id,...(recipient&&{recipient})});
  if(ok&&attempted.current?.id===id)attempted.current=null;
 }

 const all=j.treasureResults??[],pending=all.flatMap(r=>r.items.filter(i=>i.status==='pending').map(i=>({r,i}))),recent=all.slice(-4);
 if(!manual&&!pending.length&&!recent.length)return null;
 const t=(r:string,en:string)=>ru?r:en;
 const resultLabel=(r:TreasureResult)=>{
  const tableName=(k:'minor'|'major')=>k==='minor'?t('Малое','Minor'):t('Большое','Major');
  const trace=r.trace.filter(d=>['minor','major'].includes(d.label));
  if(trace.length)return tableName(r.kind)+' · '+trace.map(d=>d.formula+' = '+(d.faces.reduce((s,n)=>s+n,0)+(d===r.trace[0]?r.modifier:0))).join(' → ');
  // Mixed-owner awards project only the final table/result for visible finds.
  // Never synthesize a dice expression from an already-modified result.
  return [...new Set(r.items.map(i=>tableName(i.table)+' · '+i.roll))].join(' / ');
 };
 return <section className="cp-section" data-crow-treasure-panel><h4>{t('Сокровища','Treasures')}</h4>
 {recent.map(r=><div key={r.id} className="cp-treasure-card" data-crow-treasure-result={r.id}><small>{resultLabel(r)}</small>{r.items.filter(i=>i.status!=='pending').map(i=><div key={i.id} data-crow-treasure-packed={i.status==='packed'||undefined}>{label(i,ru)} · {i.status==='packed'?(t('У ','Packed: ')+(roster.find(h=>h.id===i.recipient)?.name??'')):t('Решено','Resolved')}{i.manualRules&&(' · '+t('особые свойства вручную','special rules manual'))}</div>)}</div>)}
 {j.master?pending.map(({r,i})=><PendingFind key={i.id+'-'+i.choices?.length} record={r} item={i} roster={roster} ru={ru} disabled={disabled} send={send}/>):pending.map(({i})=><p key={i.id}>{label(i,ru)} · {t('Ожидает решения мастера','Awaiting GM')}</p>)}
 {manual&&j.master&&<><div className="cp-row"><Recipient roster={roster} ru={ru} disabled={disabled} value={recipient} onChange={setChosen}/>{(['minor','major'] as const).map(kind=><button type="button" key={kind} data-crow-treasure-roll={kind} disabled={disabled} onClick={()=>void manualRoll(kind)}>{kind==='minor'?t('Малое d100','Minor d100'):t('Большое d100','Major d100')}</button>)}</div>
 <details><summary>{t('Таблицы сокровищ','Treasure tables')}</summary><div className="cp-row">{(['minor','major'] as const).map(k=><button type="button" key={k} aria-pressed={table===k} onClick={()=>setTable(k)}>{k==='minor'?t('Малые','Minor'):t('Большие','Major')}</button>)}</div><table className="cp-role-table"><tbody>{treasureTables[table].map((row:string[],i:number)=><tr key={i}><th>{i===100?'101+':i+1}</th><td>{row[ru?0:1]}</td></tr>)}</tbody></table></details></>}
 </section>;
}
export function TravelerTreasure({j,index,serial,kind,ru,disabled,send,cancelled}:{j:Journey,index:number,serial:number,kind:'minor'|'major',ru:boolean,disabled:boolean,send:Send,cancelled?:boolean}){
 const roster=j.heroes.filter(h=>!h.away),[who,setWho]=useState('');const recipient=roster.some(h=>h.id===who)?who:roster.length===1?roster[0].id:'';
 if(cancelled)return null;if(j.treasureResults?.some(r=>r.source===`traveler:${serial}:${index}`))return <small>{ru?'Награда разыграна':'Reward determined'}</small>;
 return <div className="cp-row"><Recipient roster={roster} value={recipient} onChange={setWho} ru={ru} disabled={disabled}/><button type="button" data-crow-traveler-treasure={index} disabled={disabled} onClick={()=>send({op:'crow-treasure-traveler',index,...(recipient&&{recipient})})}>{ru?(kind==='minor'?'Помогли · малое сокровище':'Помогли · большое сокровище'):(kind==='minor'?'Helped · minor treasure':'Helped · major treasure')}</button></div>;
}
