// Crows PT3 Character Booklet p.31: a slot holds 250 coins, or a purse
// containing up to 500. Only explicitly typed physical currency and the
// existing authoritative containedIn purse representation count as money.
import {crowPT3LooseGoldItem} from './crow-pt3-base-items.mjs';
import {crowCarriedInventory,retainCrowEquipment} from './inventory.mjs';
import {crowAvailablePlaces,crowPlacement,setCrowPlace} from './crow-packing.mjs';

import {looseGoldId,looseGoldGear,looseGoldCapacity as capacity,isLooseCrowGold,splitCrowStock,spendCrowStock,addLooseCrowGold} from './crow-gold-lots.mjs';
export {looseGoldId,looseGoldGear,isLooseCrowGold};
const purseCapacity=500;

function carried(room,id){
 const stock=(crowCarriedInventory(room.inventory,room.roster)?.entries??[]).filter(r=>r.holder===id);
 const card=room.heroCards?.find(c=>c.id===id&&c.crow&&!c.archived);
 const anchors=card?crowPlacement(card.crow,stock).anchors:new Map();
 const purses=stock.filter(r=>anchors.has(r.id)&&r.quantity===1&&r.gear?.coinPurse===true);
 return {stock,card,anchors,purses};
}
export function crowGoldRows(room,id){
 const {stock,anchors,purses}=carried(room,id), purseIds=new Set(purses.map(p=>p.id));
 // Spending a loose stack first can free an inventory cell for a purchase.
 const loose=stock.filter(r=>r.quantity>0&&anchors.has(r.id)&&isLooseCrowGold(r)).sort((a,b)=>a.quantity-b.quantity);
 return [...loose,...stock.filter(r=>r.quantity>0&&r.name==='gc'&&purseIds.has(r.containedIn))];
}
export const crowGoldBalance=(room,id)=>crowGoldRows(room,id).reduce((n,r)=>n+r.quantity,0);

export function planCrowGoldDebit(room,id,amount){
 if(!Number.isSafeInteger(amount)||amount<0)return null;
 let left=amount;const debit=[];
 for(const row of crowGoldRows(room,id)){
  const quantity=Math.min(left,row.quantity);
  if(quantity)debit.push({id:row.id,owner:id,quantity,kind:'gold'});
  left-=quantity;if(!left)break;
 }
 return left?null:debit;
}
export function applyCrowGoldDebit(inventory,debit){
 if(!debit.length)return inventory;
 const totals=new Map(debit.map(r=>[r.id,r.quantity]));
 return spendCrowStock(inventory,totals);
}
const canCombine=row=>!row.cardId&&!row.dungeonFind&&!row.treasureFind&&!row.xpFindId;

// Returns a complete private candidate or null. No payment is committed
// unless every coin fits, even when the item sold provided the last cell.
export function creditCrowGold(room,id,amount){
 if(!Number.isSafeInteger(amount)||amount<1||!room.inventory)return null;
 const {stock,card,anchors,purses}=carried(room,id);
 if(!card)return null;
 let left=amount,entries=room.inventory.entries.map(r=>({...r})),crow=card.crow;
 for(const p of purses){
  const coins=entries.filter(r=>r.holder===id&&r.containedIn===p.id&&r.name==='gc');
  const credit=Math.min(left,purseCapacity-coins.reduce((n,r)=>n+r.quantity,0));
  if(credit>0){
   const target=coins.find(canCombine);
   if(target)target.quantity+=credit;
   else entries.push({id:crypto.randomUUID(),holder:id,name:'gc',quantity:credit,containedIn:p.id});
   left-=credit;
  }
  if(!left)break;
 }
 // Fill the physically carried prefix, irrespective of how much of the
 // original row is reserved on a pet/vehicle. Preserve the old ID for the
 // reservation and rebind its carried slot to a separate typed row, so
 // cargo/receipt references never point at newly earned coins.
 for(const row of stock){
  if(!left)break;
  const place=anchors.get(row.id);
  if(!row.quantity||!place||place.startsWith('hand:')||!isLooseCrowGold(row))continue;
  const index=entries.findIndex(r=>r.id===row.id),actual=entries[index];
  const credit=Math.min(left,capacity-row.quantity);
  if(credit<=0)continue;
  if(actual.quantity!==row.quantity){
   const reserve=room.roster?.cargo?.find(load=>load.entryId===actual.id);
   if(!reserve||reserve.quantity!==actual.quantity-row.quantity)return null;
   const {taken,remaining}=splitCrowStock(actual,row.quantity);
   const id=crypto.randomUUID();
   entries[index]=remaining;
   entries.push(addLooseCrowGold({...taken,id},credit));
   crow=setCrowPlace(crow,id,place);
  }else entries[index]=addLooseCrowGold(actual,credit);
  left-=credit;
 }
 // Select valid physical cells; the one-coin hand exception is the same
 // existing placement rule as other items. Can also reuse a sold item's slot.
 while(left){
  const current=(crowCarriedInventory({...room.inventory,entries},room.roster)?.entries??[]).filter(r=>r.holder===id);
  const row={id:crypto.randomUUID(),holder:id,name:crowPT3LooseGoldItem.en,quantity:Math.min(left,capacity),gear:looseGoldGear()};
  let place=crowAvailablePlaces(crow,current,row)[0];
  if(!place&&row.quantity>1){
   row.quantity=1;place=crowAvailablePlaces(crow,current,row)[0];
  }
  if(!place)return null;
  crow=setCrowPlace(crow,row.id,place);entries.push(row);left-=row.quantity;
 }
 const inventory={...room.inventory,entries};
 if(crow!==card.crow&&card.revision>=Number.MAX_SAFE_INTEGER)return null;
 const cards=crow===card.crow?room.heroCards:room.heroCards.map(c=>c===card?{...c,crow,revision:c.revision+1}:c);
 return {inventory,heroCards:retainCrowEquipment(cards,crowCarriedInventory(inventory,room.roster),room.referenceLibrary)};
}
