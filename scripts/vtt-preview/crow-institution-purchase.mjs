import {activeCrowVillage} from './crow-institution-visits.mjs';
import {crowsInstitutionMerchandise,crowsInstitutionSaleOffers} from './crow-institution-catalogue.mjs';
import {crowPT3BaseItemById,crowPT3BaseItems} from './crow-pt3-base-items.mjs';
import {crowItemStarterKey} from './crow-item-catalogue.mjs';
import {applyCrowStock,crowCarriedInventory} from './inventory.mjs';
import {appendCrowRestEvent} from './crow-rest-chat.mjs';
import {nextPlaybackRevision} from './room.mjs';

const kind='crow-institution-purchase';
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s);
const cycle=room=>room.calendar?.villageCycleAnchor??null;
// The inventory already stores durable, owner-bound receipts and carries
// them through backup/recovery. Record merchant transactions there as well.
function purchases(room){return (room.inventory?.receipts??[]).flatMap(receipt=>{
 try { const data=JSON.parse(receipt.change); return Array.isArray(data)&&data[0]===kind?[{receipt,data}]:[]; } catch{return [];}
});}
function goldRows(room,id){const rows=crowCarriedInventory(room.inventory,room.roster)?.entries??[];
 return rows.filter(r=>r.holder===id&&r.name==='gc'&&r.quantity>0&&r.containedIn&&rows.some(p=>p.id===r.containedIn&&p.holder===id&&p.quantity===1&&p.gear?.coinPurse));}
export function crowPurchaseOutcome(room,id){const last=purchases(room).filter(x=>x.receipt.source===id).at(-1);return last&&{id:last.receipt.id,outcome:last.data[8]};}
export function crowPurchaseGold(room,id){return goldRows(room,id).reduce((n,r)=>n+r.quantity,0);}
// PT3 Character: Other Villages (+20%); Rules general rounding down.
// A missing home on legacy/imported characters is not a reason to invent one.
export function crowPurchaseForeign(hero,visit){return Boolean(hero?.crow?.villageId&&hero.crow.villageId!==visit.noteId);}
export function crowPurchasePrice(price,quantity,foreign){return Math.floor(price*quantity*(foreign?120:100)/100);}
function stock(room,visit,offer){
 if(offer.mode!=='direct'||offer.price<100)return {remaining:'ordinary'};
 const rows=purchases(room).map(x=>x.data).filter(d=>d[1]===visit.noteId&&d[2]===cycle(room)&&d[3]===offer.type&&d[4]===offer.id);
 const count=rows.filter(d=>d[8]==='bought').reduce((n,d)=>n+d[5],0);
 const chance=count===0?100:Math.max(0,Math.max(10,10*visit.site.prosperity)-10*(count-1));
 return {remaining:rows.some(d=>d[8]==='unavailable')||chance===0?'soldout':chance===100?'ordinary':'roll',chance};
}
export function projectCrowMerchandise(room,visit){return crowsInstitutionMerchandise(visit.site).map(offer=>{
 const base=offer.itemId&&crowPT3BaseItemById(offer.itemId);
 return {...offer,...(offer.mode==='direct'&&{...stock(room,visit,offer),maxQuantity:offer.price>=100?1:Math.min(20,base?.stack===1?10:20)})};
});}
export function buyCrowInstitutionItem(room,a,actor,controlled,{random=Math.random,rejected}={}){
 const fail=code=>{rejected?.(code);return null;};
 if(!uuid(a.requestId)||room.state.mapMode!=='crows'||room.dungeon||room.expedition?.procedure?.rest&&room.expedition.procedure.rest.phase!=='draft')return null;
 const hero=room.heroCards?.find(c=>c.id===a.id&&c.crow&&!c.archived&&!room.expedition?.profiles?.find(p=>p.id===c.id)?.away);
 if(!hero||actor!=='master'&&!controlled.some(c=>c.id===hero.id))return null;
 const existing=room.inventory?.receipts?.find(r=>r.id===a.requestId);
 if(existing){const saved=purchases(room).find(x=>x.receipt===existing)?.data;
  return saved&&existing.actor===actor&&existing.source===hero.id&&saved[1]===a.village&&saved[3]===a.building&&saved[4]===a.offer&&saved[5]===a.quantity&&saved[6]===a.price&&saved[7]===a.villageVisitBasis?room:null;}
 const visit=activeCrowVillage(room);
 if(!visit||a.villageVisitBasis!==visit.id||a.village!==visit.noteId||a.routeBasis!==(room.routeInputRevision??0))return fail('crow-purchase-visit');
 if(a.revision!==room.state.revision)return fail('room-changed');
 const offer=projectCrowMerchandise(room,visit).find(o=>o.mode==='direct'&&o.type===a.building&&o.level===a.level&&o.id===a.offer);
 const item=offer?.itemId&&crowPT3BaseItemById(offer.itemId);
 if(!offer||!item?.stack||!item.slots||!Number.isSafeInteger(offer.price)||offer.price<=0||!Number.isSafeInteger(a.quantity)||a.quantity<1||a.quantity>offer.maxQuantity)return fail('crow-purchase-offer');
 const price=crowPurchasePrice(offer.price,a.quantity,crowPurchaseForeign(hero,visit));
 if(a.price!==price)return fail('crow-purchase-offer');
 if(offer.remaining==='soldout')return fail('crow-purchase-stock');
 const coins=goldRows(room,hero.id);let left=price;const payment=new Map();
 for(const row of coins){const amount=Math.min(left,row.quantity);if(amount)payment.set(row.id,amount);left-=amount;if(!left)break;}
 if(left)return fail('crow-purchase-funds');
 // Preflight placement on a private candidate; payment and stock cannot
 // commit unless the canonical item fits. Gold in pet cargo is unavailable.
 const inventory={...room.inventory,entries:room.inventory.entries.map(row=>payment.has(row.id)?{...row,quantity:row.quantity-payment.get(row.id)}:row)};
 const extra=visit.site.prosperity===10&&((offer.type==='shop'&&offer.level===3&&['crow-pt3-item-ration','crow-pt3-item-torch','crow-pt3-item-oil-flask'].includes(item.id))||(offer.type==='stable'&&offer.level===5&&item.id==='crow-pt3-item-animal-feed'))?Math.floor(a.quantity/3):0;
 let bought={inventory,heroCards:room.heroCards??[]};
 for(let left=a.quantity+extra;left>0;left-=item.stack){
  bought=applyCrowStock(bought.inventory,bought.heroCards,[],{kind:'inventory-add',requestId:left===a.quantity+extra?a.requestId:crypto.randomUUID(),revision:room.state.revision,holder:hero.id,itemId:item.id,quantity:Math.min(left,item.stack)},actor,id=>id===hero.id,room.state.revision,room.referenceLibrary,room.roster);
  if(!bought)return fail('crow-purchase-space');
 }
 let die,available=true;
 if(offer.remaining==='roll'){die=1+Math.floor(random()*100);if(!Number.isInteger(die)||die<1||die>100)return null;available=die<=offer.chance;}
 const receipt={id:a.requestId,actor,source:hero.id,change:JSON.stringify([kind,visit.noteId,cycle(room),offer.type,offer.id,a.quantity,price,visit.id,available?'bought':'unavailable',die??null])};
 const result=available?{...room,heroCards:bought.heroCards,inventory:{...bought.inventory,receipts:bought.inventory.receipts.map(r=>r.id===receipt.id?receipt:r)}}:{...room,inventory:{...room.inventory,receipts:[...room.inventory.receipts,receipt]}};
 const text=available?{ru:hero.name+' · Покупка: '+offer.ru+' ×'+(a.quantity+extra)+' · −'+price+' зм',en:hero.name+' · Purchased: '+offer.en+' ×'+(a.quantity+extra)+' · −'+price+' gc'}:{ru:hero.name+' · Нет в наличии: '+offer.ru,en:hero.name+' · Out of stock: '+offer.en};
 const next=appendCrowRestEvent(result,{kind:die===undefined?'encounter':'roll',visibility:'gm',text,...(die!==undefined&&{rolls:[{formula:'1d100',faces:[die]}]})});
 return {...next,state:nextPlaybackRevision(room.state)};
}

const saleKind='crow-institution-sale';
const canonicalStarter=new Map(crowPT3BaseItems.flatMap(item=>{const key=crowItemStarterKey(item.id);return key?[[key,item.id]]:[];}));
const rowItemId=row=>row?.gear?.itemId??canonicalStarter.get(row?.gear?.catalogue);
export function crowSalePercent(prosperity,foreign){return foreign?20:prosperity===-10?30:prosperity<=-6?40:prosperity<=-2?45:prosperity<=1?50:prosperity<=5?55:prosperity===10?70:60;}
export function crowSalePrice(price,quantity,percent){return Math.floor(price*quantity*percent/100);}
function purses(room,id){const rows=crowCarriedInventory(room.inventory,room.roster)?.entries??[];
 return rows.filter(r=>r.holder===id&&r.quantity===1&&r.gear?.coinPurse).map(p=>({p,coins:rows.filter(r=>r.containedIn===p.id&&r.holder===id&&r.name==='gc'),space:500-rows.filter(r=>r.containedIn===p.id&&r.holder===id&&r.name==='gc').reduce((n,r)=>n+r.quantity,0)}));}
export function projectCrowSales(room,visit,hero){
 const stock=crowCarriedInventory(room.inventory,room.roster)?.entries??[],percent=crowSalePercent(visit.site.prosperity,crowPurchaseForeign(hero,visit));
 const offers=crowsInstitutionSaleOffers(visit.site),out=[];
 for(const row of stock.filter(r=>r.holder===hero.id&&r.quantity>0&&!r.containedIn)){
  const itemId=rowItemId(row);if(!itemId)continue;
  if(row.gear?.coinPurse&&stock.some(r=>r.containedIn===row.id&&r.quantity>0))continue;
  for(const offer of offers.filter(o=>o.itemId===itemId))out.push({...offer,entryId:row.id,maxQuantity:row.quantity,percent,...(offer.mode==='direct'&&{price:offer.price})});
 }
 return out;
}
export function sellCrowInstitutionItem(room,a,actor,controlled,{rejected}={}){
 const fail=code=>{rejected?.(code);return null;};
 if(!uuid(a.requestId)||room.state.mapMode!=='crows'||room.dungeon||room.expedition?.procedure?.rest&&room.expedition.procedure.rest.phase!=='draft')return null;
 const hero=room.heroCards?.find(c=>c.id===a.id&&c.crow&&!c.archived&&!room.expedition?.profiles?.find(p=>p.id===c.id)?.away);
 if(!hero||actor!=='master'&&!controlled.some(c=>c.id===hero.id))return null;
 const existing=room.inventory?.receipts?.find(r=>r.id===a.requestId);
 const key=[saleKind,a.village,a.villageVisitBasis,a.building,a.entryId,a.quantity,a.price];
 if(existing)return existing.actor===actor&&existing.source===hero.id&&existing.change===JSON.stringify(key)?room:null;
 const visit=activeCrowVillage(room);
 if(!visit||a.villageVisitBasis!==visit.id||a.village!==visit.noteId||a.routeBasis!==(room.routeInputRevision??0))return fail('crow-purchase-visit');
 if(a.revision!==room.state.revision)return fail('room-changed');
 const offer=projectCrowSales(room,visit,hero).find(o=>o.type===a.building&&o.level===a.level&&o.entryId===a.entryId&&o.mode==='direct');
 if(!offer||!Number.isSafeInteger(a.quantity)||a.quantity<1||a.quantity>offer.maxQuantity||!Number.isSafeInteger(offer.price))return fail('crow-purchase-offer');
 const amount=crowSalePrice(offer.price,a.quantity,offer.percent);if(amount<=0||a.price!==amount)return fail('crow-purchase-offer');
 // The sold entry is removed first in a private candidate. Purse capacity
 // is validated after removal (an empty purse cannot pay itself).
 const spent=applyCrowStock(room.inventory,room.heroCards??[],[],{kind:'inventory-spend',requestId:a.requestId,revision:room.state.revision,entryId:a.entryId,quantity:a.quantity},actor,id=>id===hero.id,room.state.revision,room.referenceLibrary,room.roster);
 if(!spent)return fail('crow-purchase-offer');
 const targets=purses({...room,...spent},hero.id);if(targets.reduce((n,x)=>n+x.space,0)<amount)return fail('crow-sale-purse');
 let left=amount;const entries=spent.inventory.entries.map(r=>({...r}));
 for(const {p,coins,space} of targets){const credit=Math.min(space,left);if(!credit)continue;
  if(coins.length){const target=entries.find(r=>r.id===coins[0].id);target.quantity+=credit;}
  else entries.push({id:crypto.randomUUID(),holder:hero.id,name:'gc',quantity:credit,containedIn:p.id});
  left-=credit;if(!left)break;
 }
 const inventory={...spent.inventory,entries,receipts:spent.inventory.receipts.map(r=>r.id===a.requestId?{...r,change:JSON.stringify(key)}:r)};
 const next=appendCrowRestEvent({...room,heroCards:spent.heroCards,inventory},{kind:'encounter',visibility:'gm',text:{ru:hero.name+' · Продажа: '+offer.ru+' ×'+a.quantity+' · +'+amount+' зм',en:hero.name+' · Sold: '+offer.en+' ×'+a.quantity+' · +'+amount+' gc'}});
 return {...next,state:nextPlaybackRevision(room.state)};
}
