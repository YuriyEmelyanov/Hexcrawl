import {applyInventoryAction,crowCarriedInventory} from './inventory.mjs';
import {applyRosterAction} from './roster.mjs';
import {splitCrowStock} from './crow-gold-lots.mjs';

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const isId=value=>typeof value==='string'&&uuid.test(value);
const kind='roster-transfer-stash-cargo';

function transferStock(inventory,entry,destination,action,actor,holders,canManage,revision,roster,offset=0) {
  const available=crowCarriedInventory(inventory,roster)?.entries.find(row=>row.id===entry.id)?.quantity;
  if(!(available>=action.quantity))return null;
  if(destination===entry.holder) {
    // Dividing the remaining stash stack for another pet must not change its
    // existing reservation; the new physical part gets the request ID.
    if(inventory.entries.some(row=>row.id===action.requestId))return null;
    const {taken,remaining}=splitCrowStock(entry,action.quantity,offset);
    const entries=inventory.entries.map(row=>row===entry?remaining:row);
    return {...inventory,entries:[...entries,{...taken,id:action.requestId}]};
  }
  const moved=applyInventoryAction(inventory,{kind:'inventory-transfer',entryId:entry.id,holder:destination,
    quantity:action.quantity,requestId:action.requestId,revision},actor,holders,canManage,revision,undefined,true,
    row=>row.id===entry.id?available:row.quantity,()=>false,offset);
  // Only the splayed reservation+stock transaction owns a receipt. A guessed
  // internal inventory command should not share its replay record.
  return moved&&moved!==inventory?{...moved,receipts:inventory.receipts}:null;
}

export function transferCrowStashCargo(room,action,actor,cards,stores) {
  const {requestId,entryId,petId,stashId,direction,quantity,revision}=action;
  if(![requestId,entryId,petId].every(isId)||!(stashId==='shared'||isId(stashId))||
    !['load','unload'].includes(direction)||!Number.isSafeInteger(quantity)||quantity<1||
    Object.keys(action).some(key=>!['kind','requestId','entryId','petId','stashId','direction','quantity','revision'].includes(key)))return null;
  const {inventory,roster}=room;
  if(!inventory||!roster)return null;
  const accessible=new Set(stores.map(store=>store.id));
  const owner=roster.pets?.find(pet=>pet.id===petId);
  const controllable=new Set(cards.map(card=>card.id));
  if(!owner||!controllable.has(owner.heroId)||!accessible.has(stashId)||
    (owner.stashId&&!accessible.has(owner.stashId)))return null;
  const canManage=holder=>controllable.has(holder)||accessible.has(holder);
  const change=JSON.stringify([kind,entryId,petId,stashId,direction,quantity]);
  const receipt=roster.receipts.find(row=>row.id===requestId);
  if(receipt)return receipt.actor===actor&&receipt.change===change?room:null;
  if(room.state.revision!==revision||inventory.receipts.some(row=>row.id===requestId))return null;
  const entry=inventory.entries.find(row=>row.id===entryId);
  if(!entry||entry.quantity<quantity||entry.containedIn||entry.gear?.coinPurse||
      inventory.entries.some(row=>row.containedIn===entry.id))return null;
  const holder=owner.stashId??owner.heroId;
  const existing=roster.cargo?.find(row=>row.entryId===entryId);
  const holders=[...cards,...stores];
  let nextStock=inventory,nextRoster;
  if(direction==='load'){
    if(entry.holder!==stashId||quantity>entry.quantity-(existing?.quantity??0))return null;
    const sameReservation=existing?.petId===petId;
    let loadedId=entry.id;
    if(holder!==stashId||(existing&&!sameReservation)){
      nextStock=transferStock(inventory,entry,holder,action,actor,holders,canManage,revision,roster);
      if(!nextStock)return null;
      if(quantity!==entry.quantity)loadedId=requestId;
    }
    const normalized={kind:'roster-set-cargo',entryId:loadedId,petId,requestId,revision,
      quantity:quantity+(sameReservation?existing.quantity:0),stackSize:entry.gear?.stack??1,slotsPerStack:entry.gear?.width??1};
    const loaded=applyRosterAction(roster,normalized,actor,cards,canManage,revision,nextStock);
    if(!loaded||loaded===roster)return null;
    nextRoster={...loaded,receipts:roster.receipts};
  }else{
    if(entry.holder!==holder||existing?.petId!==petId||quantity>existing.quantity)return null;
    const remaining=existing.quantity-quantity;
    // Unloading may lower the load even from an injured or overloaded pet.
    nextRoster={...roster,cargo:roster.cargo.flatMap(row=>row!==existing?[row]:remaining?[{...row,quantity:remaining}]:[])};
    if(holder!==stashId){
      nextStock=transferStock(inventory,entry,stashId,action,actor,holders,canManage,revision,nextRoster,entry.quantity-existing.quantity);
      if(!nextStock)return null;
    }
  }
  return {...room,inventory:nextStock,roster:{...nextRoster,receipts:[...roster.receipts,{id:requestId,actor,change}]}};
}

const petHolder=pet=>pet.stashId??pet.heroId;
const petAccessible=(pet,cards,stores)=>pet&&cards.some(card=>card.id===pet.heroId)&&
  (!pet.stashId||stores.some(store=>store.id===pet.stashId));
const stockAccess=(cards,stores)=>holder=>cards.some(card=>card.id===holder)||stores.some(store=>store.id===holder);
const transferReply=(room,inventory,roster,receipt)=>({...room,...(inventory&&{inventory}),
  roster:{...roster,receipts:receipt?[...room.roster.receipts,receipt]:room.roster.receipts}});

export function transferCrowPetCargo(room,action,actor,cards,stores) {
  const {requestId,entryId,fromPetId,petId,quantity,revision}=action;
  if(![requestId,entryId,fromPetId,petId].every(isId)||fromPetId===petId||!Number.isSafeInteger(quantity)||quantity<1||
    Object.keys(action).some(key=>!['kind','requestId','entryId','fromPetId','petId','quantity','revision'].includes(key)))return null;
  const {inventory,roster}=room;
  if(!inventory||!roster)return null;
  const from=roster.pets?.find(pet=>pet.id===fromPetId),into=roster.pets?.find(pet=>pet.id===petId);
  if(!petAccessible(from,cards,stores)||!petAccessible(into,cards,stores))return null;
  const change=JSON.stringify([action.kind,entryId,fromPetId,petId,quantity]);
  const receipt=roster.receipts.find(row=>row.id===requestId);
  if(receipt)return receipt.actor===actor&&receipt.change===change?room:null;
  if(room.state.revision!==revision||inventory.receipts.some(row=>row.id===requestId))return null;
  const entry=inventory.entries.find(row=>row.id===entryId);
  const existing=roster.cargo?.find(row=>row.entryId===entryId&&row.petId===fromPetId);
  const canManage=stockAccess(cards,stores), destination=petHolder(into);
  if(!entry||!existing||existing.quantity<quantity||entry.quantity<existing.quantity||
    entry.containedIn||entry.gear?.coinPurse||!canManage(entry.holder)||
    (from.stashId&&entry.holder!==from.stashId))return null;
  const remaining=existing.quantity-quantity;
  const release={...roster,cargo:roster.cargo.flatMap(row=>row!==existing?[row]:remaining?[{...row,quantity:remaining}]:[])};
  let nextStock=inventory,movedId=entry.id;
  if(destination!==entry.holder||remaining>0){
    nextStock=transferStock(inventory,entry,destination,action,actor,[...cards,...stores],canManage,revision,release,entry.quantity-existing.quantity);
    if(!nextStock)return null;
    if(quantity!==entry.quantity)movedId=requestId;
  }
  // Release first so the same authoritative capacity check can reassign an
  // entire stock ID from a stabled pet without placing it into a backpack.
  const next=applyRosterAction(release,{kind:'roster-set-cargo',entryId:movedId,petId,quantity,requestId,revision,
    stackSize:entry.gear?.stack??1,slotsPerStack:entry.gear?.width??1},actor,cards,canManage,revision,nextStock);
  return next&&transferReply(room,nextStock,next,{id:requestId,actor,change});
}

export function moveCrowPetWithCargo(room,action,actor,pet,cards,stores) {
  const {holder,requestId,revision}=action;
  const {roster}=room;
  const canManage=stockAccess(cards,stores);
  if(!petAccessible(pet,cards,stores)||!canManage(holder)||(requestId!==undefined&&!isId(requestId)))return null;
  const change=JSON.stringify(['move-crow-pet',pet.id,holder]);
  const receipt=requestId&&roster.receipts.find(row=>row.id===requestId);
  if(receipt)return receipt.actor===actor&&receipt.change===change?room:null;
  if(revision!==room.state.revision||holder===petHolder(pet)||pet.vehicleId||
    roster.members.some(member=>member.petId===pet.id))return null;

  let inventory=room.inventory;
  let cargo=roster.cargo??[];
  const loads=cargo.filter(row=>row.petId===pet.id);
  for(const load of loads){
    const row=inventory?.entries.find(entry=>entry.id===load.entryId);
    if(!row||row.quantity<load.quantity||row.containedIn||row.gear?.coinPurse||!canManage(row.holder)||
      (pet.stashId&&row.holder!==pet.stashId))return null;
    if(row.holder===holder)continue;
    // Internal split ID is needed only when ordinary stock shares the source
    // row. The original slot and its residual remain anchored where they are.
    const splitId=crypto.randomUUID();
    const released={...roster,cargo:cargo.filter(entry=>entry!==load)};
    inventory=transferStock(inventory,row,holder,{quantity:load.quantity,requestId:splitId},actor,
      [...cards,...stores],canManage,revision,released,row.quantity-load.quantity);
    if(!inventory)return null;
    if(load.quantity!==row.quantity)cargo=cargo.map(entry=>entry===load?{...entry,entryId:splitId}:entry);
  }
  const {stashId:_old,...withoutStash}=pet;
  const nextPet=stores.some(store=>store.id===holder)?{...withoutStash,stashId:holder}:{...withoutStash,heroId:holder};
  const moved={...roster,cargo,pets:roster.pets.map(row=>row===pet?nextPet:row)};
  return transferReply(room,inventory,moved,requestId&&{id:requestId,actor,change});
}
