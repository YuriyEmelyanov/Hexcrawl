// A physical loose-gold stack may contain coins of different provenance.
// Amounts are fungible, but a newly paid coin must never become a dungeon find.
// Ordered lots are spent/split from the carried prefix; reserved cargo is the
// suffix. Transfers preserve sourceId and marks even if the entry ID changes.
import {splitRationStock} from './crow-packing.mjs';
import {crowPT3LooseGoldItem} from './crow-pt3-base-items.mjs';
export const looseGoldId=crowPT3LooseGoldItem.id;
export const looseGoldCapacity=crowPT3LooseGoldItem.stack;
export const looseGoldGear=()=>({width:1,stack:looseGoldCapacity,itemId:looseGoldId,catalogue:'gc'});
export const isLooseCrowGold=row=>!row?.containedIn&&row?.gear?.width===1&&row.gear.stack===looseGoldCapacity&&
  row.gear.itemId===looseGoldId&&row.gear.catalogue==='gc'&&row.quantity<=looseGoldCapacity;

export function looseGoldLots(row){
 if(!row.quantity)return [];
 if(row.coinLots)return row.coinLots;
 const {dungeonFind,treasureFind,xpFindId}=row;
 return [{quantity:row.quantity,...(dungeonFind||treasureFind||xpFindId?{sourceId:row.id,...(xpFindId&&{xpFindId}),
  ...(dungeonFind&&{dungeonFind}),...(treasureFind&&{treasureFind})}:{})}];
}
const ordered=object=>object&&Object.fromEntries(Object.keys(object).sort().map(k=>[k,object[k]]));
export const coinLotFingerprint=lot=>JSON.stringify([ordered(lot.dungeonFind),ordered(lot.treasureFind)]);
function sameSource(a,b){
 return a.sourceId===b.sourceId&&a.xpFindId===b.xpFindId&&coinLotFingerprint(a)===coinLotFingerprint(b);
}
function withLots(row,lots){
 const compact=[];
 for(const lot of lots)if(lot.quantity>0){
  const prev=compact.at(-1);
  if(prev&&sameSource(prev,lot))prev.quantity+=lot.quantity;
  else compact.push({...lot});
 }
 const {coinLots:_lots,dungeonFind:_dungeon,treasureFind:_treasure,xpFindId:_xp,...other}=row;
 const quantity=compact.reduce((n,lot)=>n+lot.quantity,0);
 // Plain coins need no extra metadata. Even a single marked lot retains its
 // source ID after a split; the top-level pre-lot format remains readable.
 return {...other,quantity,...(compact.some(l=>l.sourceId)&&{coinLots:compact})};
}
export function splitCrowStock(row,quantity,offset=0){
 if(row.rationUnits)return splitRationStock(row,quantity,offset);
 if(!isLooseCrowGold(row))return {taken:{...row,quantity},remaining:{...row,quantity:row.quantity-quantity}};
 if(!row.coinLots&&!row.dungeonFind&&!row.treasureFind&&!row.xpFindId)return {taken:{...row,quantity},remaining:{...row,quantity:row.quantity-quantity}};
 let cursor=0;const taken=[],remaining=[];
 for(const lot of looseGoldLots(row)){
  const end=cursor+lot.quantity;
  const before=Math.max(0,Math.min(end,offset)-cursor);
  const selected=Math.max(0,Math.min(end,offset+quantity)-Math.max(cursor,offset));
  const after=lot.quantity-before-selected;
  if(before)remaining.push({...lot,quantity:before});
  if(selected)taken.push({...lot,quantity:selected});
  if(after)remaining.push({...lot,quantity:after});
  cursor=end;
 }
 return {taken:withLots(row,taken),remaining:withLots(row,remaining)};
}
export const subtractCrowStock=(row,quantity)=>splitCrowStock(row,quantity).remaining;
export function addLooseCrowGold(row,quantity){
 return withLots(row,[...looseGoldLots(row),{quantity}]);
}
// Exact visible prefix or suffix; use for carried/cargo projection and export.
export function projectCrowStock(row,quantity,offset=0){
 return quantity===row.quantity&&offset===0?row:splitCrowStock(row,quantity,offset).taken;
}
// XP assignment is private, not part of portable physical provenance.
export function publicCoinLots(lots){
 const clean=lots?.map(({xpFindId:_xp,...lot})=>{
  if(!lot.dungeonFind&&!lot.treasureFind)return {quantity:lot.quantity};
  if(!lot.dungeonFind)return lot;
  const {pointId,...find}=lot.dungeonFind;
  return {...lot,dungeonFind:find};
 });
 return clean?.some(l=>l.sourceId)?clean:undefined;
}
export function tagLooseGoldXp(row,id){
 return withLots(row,looseGoldLots(row).map(l=>({...l,sourceId:l.sourceId??row.id,xpFindId:id})));
}
export function settleLooseGoldXp(row,ids,quantity=row.quantity){
 const {taken,remaining}=splitCrowStock(row,quantity);
 const assigned=looseGoldLots(taken).map(l=>{
  if(!ids.has(l.xpFindId))return l;
  const {xpFindId:_xp,...lot}=l;
  return lot.dungeonFind||lot.treasureFind?lot:{quantity:lot.quantity};
 });
 return withLots(row,[...assigned,...looseGoldLots(remaining)]);
}
export function importCoinLots(lots){
 return publicCoinLots(lots)?.map(lot=>lot.dungeonFind?{...lot,dungeonFind:{...lot.dungeonFind,greedEligibility:'unknown'}}:lot);
}

// Retain consumed marked amounts in the master inventory, not on transferable
// stock (which could duplicate history). No XP is awarded or calculated here.
export function recordLooseGoldSpend(previous,taken){
 if(!isLooseCrowGold(taken))return previous;
 const marked=looseGoldLots(taken).filter(l=>l.dungeonFind||l.treasureFind).map(({xpFindId:_xp,...l})=>l);
 if(!marked.length)return previous;
 const next=(previous??[]).map(l=>({...l}));
 for(const lot of marked){
  const existing=next.find(l=>sameSource(l,lot));
  if(existing)existing.quantity+=lot.quantity;
  else next.push({...lot});
 }
 return next;
}
export function spendCrowStock(inventory,totals){
 if(!inventory||!totals.size)return inventory;
 let spent=inventory.spentCoinLots;
 const entries=inventory.entries.map(row=>{
  if(!totals.has(row.id))return row;
  const {taken,remaining}=splitCrowStock(row,totals.get(row.id));
  spent=recordLooseGoldSpend(spent,taken);
  return remaining;
 });
 return {...inventory,entries,...(spent&&{spentCoinLots:spent})};
}
