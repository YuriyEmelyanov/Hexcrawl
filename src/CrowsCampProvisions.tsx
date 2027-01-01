import {useRef,useState} from 'react';
import {localCrowStock,displayedRationAmount,formatRationAmount} from '../scripts/vtt-preview/crow-packing.mjs';
import type {Journey} from './expedition';
import type {CrowTradeRecipient} from '../scripts/vtt-preview/crow-trade-ui.mjs';

export type CampStockRow={id:string;holder:string;name:string;quantity:number;rationUnits?:number[];containedIn?:string;gear?:{itemId?:string;catalogue?:string}};
export type CampStockAction={kind:'inventory-transfer';entryId:string;holder:string;quantity:number;recipientPlayerId?:string;requestId:string};
export type CampStock={rows:CampStockRow[];recipients:CrowTradeRecipient[];send:(action:CampStockAction)=>Promise<boolean|undefined>};
const provisions=(s:CampStockRow)=>['crow-pt3-item-ration','crow-pt3-item-hearty-ration','Ration','Hearty ration','Hearty Ration'].includes(s.gear?.itemId??s.gear?.catalogue??'');

// No one sees a foreign stock balance or private food choice. Giving from
// one's carried stock is a normal inventory transaction, not a camp debit.
export function CrowsCampProvisions({stock,j,ru,disabled}:{stock:CampStock;j:Journey;ru:boolean;disabled:boolean}){
 const t=(r:string,en:string)=>ru?r:en;
 const active=j.heroes.filter(h=>!h.away),own=active.filter(h=>h.editable);
 const rows=stock.rows.filter(s=>s.quantity>0&&!s.containedIn&&own.some(h=>h.id===s.holder)&&provisions(s));
 const [source,setSource]=useState(''),[target,setTarget]=useState(''),[qty,setQty]=useState(1),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const pending=useRef<{key:string,requestId:string}>();
 const selected=rows.find(row=>row.id===source)??rows[0];
 const recipients=[...own.map(h=>({id:h.id,playerId:undefined,name:h.name})),...stock.recipients.filter(r=>active.some(h=>h.id===r.id)&&!own.some(h=>h.id===r.id)).map(r=>({id:r.id,playerId:r.playerId,name:r.heroName.startsWith(r.playerName+' · ')?r.heroName:r.playerName+' · '+r.heroName}))].filter(r=>r.id!==selected?.holder);
 if(!selected||!recipients.length)return null;
 const choices=recipients.map(r=>({...r,key:r.id+':'+(r.playerId??'own')}));
 const recipient=choices.find(r=>r.key===target);
 const count=Math.max(1,Math.min(qty,selected.quantity)),locked=disabled||busy;
 async function give(){
  if(locked||!recipient||!selected)return;
  const command={kind:'inventory-transfer' as const,entryId:selected.id,holder:recipient.id,quantity:count,...(recipient.playerId&&{recipientPlayerId:recipient.playerId})};
  const key=JSON.stringify(command),requestId=pending.current?.key===key?pending.current.requestId:crypto.randomUUID();
  pending.current={key,requestId};setBusy(true);setError('');
  try{
   if(await stock.send({...command,requestId})){pending.current=undefined;setTarget('');setQty(1);}
   else setError(t('Не передано. Проверьте запас и свободное место получателя.','Not transferred. Check stock and the recipient’s free space.'));
  }catch{setError(t('Передача не подтверждена.','Transfer not confirmed.'));}finally{setBusy(false);}
 }
 return <div className="cp-plan-row" data-crow-camp-provisions>
  {rows.length>1?<label>{t('Рацион','Ration')}<select aria-label={t('Ваш запас рациона','Your ration stock')} disabled={locked} value={selected.id} onChange={e=>{setSource(e.target.value);setTarget('');setQty(1);}}>{rows.map(s=><option key={s.id} value={s.id}>{own.find(h=>h.id===s.holder)?.name} · {localCrowStock(s,ru)} ×{formatRationAmount(displayedRationAmount(s))}</option>)}</select></label>:<strong>{own.find(h=>h.id===selected.holder)?.name} · {localCrowStock(selected,ru)} ×{formatRationAmount(displayedRationAmount(selected))}</strong>}
  <div className="cp-row">
   <select aria-label={t('Кому дать рацион','Give ration to')} value={recipient?.key??''} disabled={locked} onChange={e=>setTarget(e.target.value)}><option value="">{t('Кому дать рацион','Give ration to')}</option>{choices.map(r=><option key={r.key} value={r.key}>{r.name}</option>)}</select>
   {selected.quantity>1&&<div className="cp-row"><button type="button" aria-label={t('Уменьшить количество','Decrease quantity')} disabled={locked||count<=1} onClick={()=>setQty(count-1)}>−</button><output aria-label={t('Количество рационов','Ration quantity')}>{formatRationAmount(displayedRationAmount({quantity:count,rationUnits:selected.rationUnits?.slice(0,count)}))}</output><button type="button" aria-label={t('Увеличить количество','Increase quantity')} disabled={locked||count>=selected.quantity} onClick={()=>setQty(count+1)}>+</button></div>}
   <button type="button" disabled={locked||!recipient} onClick={()=>void give()}>{t('Передать','Give')}</button>
  </div>
  {error&&<small role="alert" className="cp-alert">{error}</small>}
 </div>;
}
