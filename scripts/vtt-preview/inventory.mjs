import {validCrowCraftProgress,crowCraftRecipe} from './crow-crafting-recipes.mjs';
import {validTreasureFind} from './crow-treasure-room.mjs';
import {readClassicEntry,readClassicSlotMetadata} from './classic-inventory.mjs';
import {crowEquipment} from './crow-equipment.mjs';
import {crowSpellbookRecipe} from './crow-item-activation.mjs';
import {crowAmmoCapacity} from './crow-weapon-recipes.mjs';
import {crowPT3BaseItemById,crowPT3LooseGoldItem} from './crow-pt3-base-items.mjs';
import {isLooseCrowGold,splitCrowStock,projectCrowStock,publicCoinLots,recordLooseGoldSpend,coinLotFingerprint,looseGoldLots} from './crow-gold-lots.mjs';
import {crowItemStarterKey,isCrowManualIcon} from './crow-item-catalogue.mjs';
import {canReadReferencePart} from '../vtt-static/reference-library.mjs';
import {crowAvailablePlaces,crowPlaceField,crowPlacement,crowPlaces,fitCrowStock,setCrowPlace,crowSwapPlacement,crowRationBase,validRationUnits} from './crow-packing.mjs';

const idPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const isId = value => typeof value === 'string' && idPattern.test(value);
const isCardId = value => typeof value === 'string' && value.length > 0 && value === value.trim();
const isQuantity = value => Number.isSafeInteger(value) && value >= 0;
const sharedHolder = 'shared';
const emptyInventory = {version:1, entries:[], receipts:[]};

function nameOf(value) {
  if (typeof value !== 'string') return null;
  const name = value.trim();
  return name && name.length <= 80 ? name : null;
}

function readChange(action) {
  if (!isId(action?.requestId) || action.recipientZone!==undefined) return null;
  if (action.kind === 'inventory-link') {
    if(action.recipientPlayerId!==undefined)return null;
    return isId(action.entryId) && (action.cardId === null || isCardId(action.cardId))
      ? [action.kind, action.entryId, action.cardId] : null;
  }
  if(action.kind==='inventory-set-defense'){
    return isId(action.entryId)&&isQuantity(action.remaining)&&
      Object.keys(action).every(key=>['kind','entryId','remaining','requestId','revision'].includes(key))
      ?[action.kind,action.entryId,action.remaining]:null;
  }
  if(action.kind==='inventory-replenish')return isId(action.entryId)&&action.quantity===1&&
    Object.keys(action).every(key=>['kind','entryId','quantity','requestId','revision'].includes(key))
    ?[action.kind,action.entryId,1]:null;
  const place = action.place;
  const trading=action.recipientPlayerId!==undefined;
  if(trading&&(action.kind!=='inventory-transfer'||place!==undefined||!isId(action.recipientPlayerId)))return null;
  if(action.swapEntryId!==undefined&&(action.kind!=='inventory-place'||!place||
    !isId(action.swapEntryId)||action.swapEntryId===action.entryId))return null;
  if (place !== undefined && !crowPlaceField(place)) return null;
  if (!isQuantity(action.quantity) || action.quantity === 0) return null;
  switch (action.kind) {
    case 'inventory-add': {
      const item=action.itemId!==undefined?crowPT3BaseItemById(action.itemId):undefined;
      if(action.itemId!==undefined&&(!item?.stack||!item?.slots||action.quantity>item.stack||action.iconId!==undefined)||
        action.iconId!==undefined&&!isCrowManualIcon(action.iconId))return null;
      const name = nameOf(item?item.en:action.name);
      return name && typeof action.holder === 'string'
        ? [action.kind, action.holder, name, action.quantity, ...(place ? [place] : []), ...(item?[['item',item.id]]:action.iconId?[['icon',action.iconId]]:[])]
        : null;
    }
    case 'inventory-spend':
      return isId(action.entryId) ? [action.kind, action.entryId, action.quantity] : null;
    case 'inventory-place':
    case 'inventory-transfer':
      return isId(action.entryId) && typeof action.holder === 'string'
        ? [action.kind, action.entryId, action.holder, action.quantity, ...(place ? [place] : []), ...(action.swapEntryId ? [action.swapEntryId] : []),
          ...(trading?[['recipient',action.recipientPlayerId]]:[])]
        : null;
    default:
      return null;
  }
}

export function isInventoryAction(action) {
  return ['inventory-add', 'inventory-spend', 'inventory-transfer', 'inventory-link', 'inventory-place', 'inventory-set-defense','inventory-replenish'].includes(action.kind);
}

function holdersFor(heroCards) {
  return new Set([sharedHolder, ...heroCards.map(({id}) => id)]);
}

const validDungeonFind=d=>d&&isId(d.dungeonId)&&Number.isSafeInteger(d.turn)&&d.turn>=1&&
  (d.greedEligibility===undefined||['first','return','unknown'].includes(d.greedEligibility))&&
  (d.pointId===undefined||(typeof d.pointId==='string'&&d.pointId.length>0&&d.pointId.length<512))&&
  Object.keys(d).every(k=>['dungeonId','turn','greedEligibility','pointId'].includes(k));
const copyDungeonFind=d=>({dungeonId:d.dungeonId,turn:d.turn,...(d.greedEligibility&&{greedEligibility:d.greedEligibility}),...(d.pointId&&{pointId:d.pointId})});
function cleanCoinLot(lot,max=250){
  if(!lot||!Number.isSafeInteger(lot.quantity)||lot.quantity<1||lot.quantity>max||
     Object.keys(lot).some(k=>!['quantity','sourceId','dungeonFind','treasureFind','xpFindId'].includes(k))||
     (lot.dungeonFind!==undefined&&!validDungeonFind(lot.dungeonFind))||
     (lot.treasureFind!==undefined&&!validTreasureFind(lot.treasureFind))||
     (lot.xpFindId!==undefined&&!isId(lot.xpFindId))||(lot.dungeonFind||lot.treasureFind||lot.xpFindId?!isId(lot.sourceId):lot.sourceId!==undefined))
    throw new Error('Invalid loose Crows coin lot');
  return {quantity:lot.quantity,...(lot.sourceId&&{sourceId:lot.sourceId}),...(lot.xpFindId&&{xpFindId:lot.xpFindId}),
   ...(lot.dungeonFind&&{dungeonFind:copyDungeonFind(lot.dungeonFind)}),...(lot.treasureFind&&{treasureFind:lot.treasureFind})};
}
function readCoinLots(entry,gear,classic){
  const lots=entry.coinLots;
  if(lots===undefined)return undefined;
  if(classic||!isLooseCrowGold({...entry,gear})||entry.dungeonFind!==undefined||entry.treasureFind!==undefined||entry.xpFindId!==undefined||
     !Array.isArray(lots)||!lots.length||lots.length>250)throw new Error('Invalid loose Crows coin lots');
  const clean=lots.map(lot=>cleanCoinLot(lot));
  if(clean.reduce((n,l)=>n+l.quantity,0)!==entry.quantity||!clean.some(l=>l.sourceId))throw new Error('Invalid loose Crows coin lot quantity');
  return clean;
}
function readSpentCoinLots(lots,classic){
  if(lots===undefined)return undefined;
  if(classic||!Array.isArray(lots)||!lots.length)throw new Error('Invalid spent Crows coin lots');
  const clean=lots.map(l=>cleanCoinLot(l));
  if(clean.some(l=>!l.sourceId)||new Set(clean.map(l=>l.sourceId)).size!==clean.length)throw new Error('Invalid spent Crows coin source');
  return clean;
}
function validateCoinSources(lots){
  const sources=new Map();
  for(const lot of lots)if(lot.sourceId){
    const fingerprint=coinLotFingerprint(lot),prior=sources.get(lot.sourceId);
    if(prior&&prior.fingerprint!==fingerprint)throw new Error('Conflicting coin lot source');
    const quantity=(prior?.quantity??0)+lot.quantity;
    if(quantity>250)throw new Error('Invalid original coin source quantity');
    sources.set(lot.sourceId,{fingerprint,quantity});
  }
}

export function readStoredInventory(value, heroCards, classic=false) {
  if (value === undefined) return undefined;
  if (value?.version !== 1 || !Array.isArray(value.entries) || !Array.isArray(value.receipts)) {
    throw new Error('Invalid saved inventory');
  }
  const holders = holdersFor(heroCards);
  const entryIds = new Set();
  const entries = value.entries.map(entry => {
    const name = nameOf(entry?.name);
    if (!name || !isId(entry.id) || entryIds.has(entry.id) ||
        !holders.has(entry.holder) || !isQuantity(entry.quantity) ||
        (entry.cardId !== undefined && !isCardId(entry.cardId))) throw new Error('Invalid saved inventory entry');
    const dungeonFind=entry.dungeonFind;
    if(dungeonFind!==undefined&&(classic||!validDungeonFind(dungeonFind)))throw new Error('Invalid dungeon find');
    const treasureFind=entry.treasureFind;
    if(entry.xpFindId!==undefined&&(classic||!isId(entry.xpFindId)))throw Error('Invalid XP finding id');
    if(treasureFind!==undefined&&(classic||!validTreasureFind(treasureFind)))throw Error('Invalid treasure find');
    let gear = entry.gear;
    // Only the explicit old currency catalogue tag is unambiguous. A custom
    // item with a gold-like name, icon or linked card is never reclassified.
    if(!classic&&!entry.containedIn&&!entry.cardId&&name==='gc'&&gear?.catalogue==='gc'&&
       gear.itemId===undefined&&gear.iconId===undefined&&gear.coinPurse===undefined&&
       gear.width===1&&gear.stack===250&&entry.quantity<=250)
      gear={...gear,itemId:crowPT3LooseGoldItem.id};
    if(gear?.itemId===crowPT3LooseGoldItem.id&&(classic||entry.containedIn!==undefined))
      throw new Error('Invalid loose Crows coins');
    if(gear?.craft!==undefined){
      const base=validCrowCraftProgress(gear.craft)&&crowPT3BaseItemById(crowCraftRecipe(gear.craft.recipe).id);
      if(classic||!base||entry.quantity>1||gear.width!==base.slots||gear.stack!==base.stack||
        entry.cardId!==undefined||entry.containedIn!==undefined||gear.itemId!==undefined||
        Object.keys(gear).some(k=>!['width','stack','craft'].includes(k)))throw Error('Invalid unfinished craft');
    }
    if(gear?.itemId!==undefined){
      const base=crowPT3BaseItemById(gear.itemId);
      if(!base?.stack||!base?.slots||gear.stack!==base.stack||gear.width!==base.slots||entry.quantity>base.stack||
        gear.catalogue!==crowItemStarterKey(base.id)||Boolean(gear.coinPurse)!==(base.id==='crow-pt3-item-coin-purse')||gear.iconId!==undefined)
        throw new Error('Invalid public Crows item');
    }
    if(gear?.iconId!==undefined&&(!isCrowManualIcon(gear.iconId)||gear.catalogue!==undefined||gear.coinPurse!==undefined))
      throw new Error('Invalid custom Crows icon');
    if (gear !== undefined && (!gear || !Number.isInteger(gear.width) || gear.width<1 ||
        gear.width>10 || !isQuantity(gear.stack) || gear.stack<1 || gear.stack>500 ||
        (gear.coinPurse !== undefined && gear.coinPurse !== true) ||
        (gear.ammoRemaining!==undefined&&(!Number.isInteger(gear.ammoRemaining)||gear.ammoRemaining<0||
          !crowAmmoCapacity(gear)||gear.ammoRemaining>crowAmmoCapacity(gear))) ||
        (gear.defenseRemaining!==undefined&&(!isQuantity(gear.defenseRemaining)||entry.quantity>1||
          gear.defenseRemaining>(crowEquipment(gear)?.defense??-1))) ||
        (gear.lightDice!==undefined&&(!isQuantity(gear.lightDice)||gear.lightDice>2||gear.itemId!=='crow-pt3-item-lantern'||entry.quantity>1)) ||
        (gear.usageDice !== undefined && (gear.usageDice!==0 || !crowSpellbookRecipe(gear))))) throw new Error('Invalid Crows gear');
    if (entry.containedIn !== undefined && (!isId(entry.containedIn) || entry.name!=='gc'))
      throw new Error('Invalid purse contents');
    const coinLots=readCoinLots(entry,gear,classic);
    if(!validRationUnits({...entry,gear},classic))throw new Error("Invalid ration packets");
    entryIds.add(entry.id);
    return {id:entry.id, holder:entry.holder, name, quantity:entry.quantity, ...(entry.cardId && {cardId:entry.cardId}),
      ...(gear && {gear:{width:gear.width,stack:gear.stack,...(gear.craft&&{craft:{...gear.craft}}),...(gear.itemId&&{itemId:gear.itemId}),...(gear.iconId&&{iconId:gear.iconId}),...(gear.coinPurse && {coinPurse:true}),...(gear.usageDice===0&&{usageDice:0}),...(gear.lightDice!==undefined&&{lightDice:gear.lightDice}),...(gear.ammoRemaining!==undefined&&{ammoRemaining:gear.ammoRemaining}),...(gear.defenseRemaining!==undefined&&{defenseRemaining:gear.defenseRemaining}),...(typeof gear.catalogue==='string'&&gear.catalogue.length<=100&&{catalogue:gear.catalogue})}}),
      ...(entry.containedIn && {containedIn:entry.containedIn}), ...(entry.xpFindId&&{xpFindId:entry.xpFindId}), ...(treasureFind&&{treasureFind}), ...(dungeonFind&&{dungeonFind:copyDungeonFind(dungeonFind)}), ...(coinLots&&{coinLots}), ...(entry.rationUnits?.includes(1)&&{rationUnits:[...entry.rationUnits]}), ...readClassicEntry(entry,classic)};
  });
  for(const entry of entries) if(entry.containedIn) {
    const purse=entries.find(row=>row.id===entry.containedIn && row.holder===entry.holder && row.gear?.coinPurse);
    const total=entries.filter(row=>row.containedIn===entry.containedIn).reduce((n,row)=>n+row.quantity,0);
    if(!purse || (entry.quantity>0 && purse.quantity!==1) || total>500)throw new Error('Invalid purse balance');
  }
  const receiptIds = new Set();
  const receipts = value.receipts.map(receipt => {
    if (!isId(receipt?.id) || receiptIds.has(receipt.id) ||
        (receipt.actor !== 'master' && !isId(receipt.actor)) ||
        !holders.has(receipt.source) && !(classic&&isId(receipt.source)) || typeof receipt.change !== 'string') throw new Error('Invalid saved inventory receipt');
    receiptIds.add(receipt.id);
    const line=receipt.announcement;
    if(line!==undefined&&(!classic||!line||typeof line.text!=='string'||!line.text||line.text.length>300||
      !Number.isSafeInteger(line.at)||line.at<0||line.role!==(receipt.actor==='master'?'master':'player')||
      (line.visibility!==undefined&&(line.visibility!=='gm'||line.role!=='master'))))
      throw Error('Invalid Classic item announcement');
    return {id:receipt.id, actor:receipt.actor, source:receipt.source, change:receipt.change,
      ...(line&&{announcement:{text:line.text,at:line.at,role:line.role,...(line.visibility==='gm'&&{visibility:line.visibility})}})};
  });
  const slots=classic?readClassicSlotMetadata(value.slots,holders,entries):undefined;
  const spentCoinLots=readSpentCoinLots(value.spentCoinLots,classic);
  validateCoinSources([...entries.flatMap(r=>isLooseCrowGold(r)?looseGoldLots(r):[]),...(spentCoinLots??[])]);
  return {version:1, entries, receipts,...(spentCoinLots&&{spentCoinLots}),...(slots&&{slots})};
}

// The point identity is private; even a legacy locator can encode map
// coordinates. Owners see the turn, visit token and eligibility, not the POI.
export function publicDungeonFind(value){
 if(!value)return undefined;const {pointId,...publicFind}=value;return publicFind;
}
export function inventoryRows(inventory, heroCards, library, readerId) {
  const allowed = heroCards && holdersFor(heroCards);
  return (inventory?.entries ?? []).filter(entry => !allowed || allowed.has(entry.holder)).map(({cardId, ...entry}) => {
    if(allowed&&entry.dungeonFind)entry={...entry,dungeonFind:publicDungeonFind(entry.dungeonFind)};
    if(allowed&&entry.xpFindId){const {xpFindId,...publicEntry}=entry;entry=publicEntry;}
    if(allowed&&entry.coinLots)entry={...entry,coinLots:publicCoinLots(entry.coinLots)};
    const card = itemCard(library, cardId);
    if (card && (!allowed || (readerId && canReadReferencePart(card, readerId)))) {
      return {...entry, ...(!allowed && {cardId}), card:{title:card.title, text:card.text, ...(card.crowsEquipment && {crowsEquipment:card.crowsEquipment})}};
    }
    return entry;
  });
}

function itemCard(library, id) {
  return id && library?.cards.find(card => card.id === id && card.type === 'item');
}

export function normalizeCrowEquipment(crow, heroId, inventory, library) {
  const stock = new Map((inventory?.entries ?? []).filter(entry => entry.holder === heroId && entry.quantity > 0)
    .map(entry => [entry.id, entry]));
  const next = {...crow};
  const {anchors} = crowPlacement(crow,[...stock.values()]);
  const packed = new Set([...anchors].filter(([,place])=>place.startsWith('pack:')).map(([id])=>id));
  for (const place of crowPlaces) {
    const field = crowPlaceField(place);
    const id = crow[field];
    if (id !== undefined && anchors.get(id)!==place) delete next[field];
  }
  const worn = Object.entries(crow.wornItems ?? {}).flatMap(([id,quantity]) => {
    const row = stock.get(id);
    if (!row || crowEquipment(row.gear,itemCard(library,row.cardId))?.kind !== 'wearable') return [];
    const amount = Math.min(row.quantity - Number(anchors.has(id)),quantity);
    return amount > 0 ? [[id,amount]] : [];
  });
  if (worn.length) next.wornItems = Object.fromEntries(worn);
  else delete next.wornItems;
  if (crow.armorEntry && (!packed.has(crow.armorEntry) ||
      crowEquipment(stock.get(crow.armorEntry)?.gear,itemCard(library,stock.get(crow.armorEntry)?.cardId))?.kind !== 'armor')) delete next.armorEntry;
  return next;
}

export function canChangeCrowEquipment(crow, previous, heroId, inventory, library, reader) {
  if (JSON.stringify(normalizeCrowEquipment(crow,heroId,inventory,library)) !== JSON.stringify(crow)) return false;
  const canEquip = (id,kind) => {
    const row = inventory?.entries.find(entry => entry.id === id);
    const card = itemCard(library,row?.cardId);
    const readableCard=card&&(!reader||canReadReferencePart(card,reader))?card:undefined;
    return crowEquipment(row?.gear,readableCard)?.kind===kind;
  };
  return (!crow.armorEntry || crow.armorEntry === previous?.armorEntry || canEquip(crow.armorEntry,'armor')) &&
    Object.entries(crow.wornItems ?? {}).every(([id,count]) => count <= (previous?.wornItems?.[id] ?? 0) || canEquip(id,'wearable'));
}

function packedCrowArmor(crow,rows,library,reader) {
  const {occupied,anchors}=crowPlacement(crow,rows);
  for(const [id,place] of anchors){
    if(!place.startsWith('pack:'))continue;
    const row=occupied.get(place)?.row;
    const card=itemCard(library,row?.cardId);
    if(crowEquipment(row?.gear,card&&(!reader||canReadReferencePart(card,reader))?card:undefined)?.kind==='armor')return id;
  }
}
export function autoEquipCrowArmor(crow,rows,library,reader,before,beforeRows=[]) {
  if(crow.armorEntry||crow.armorAutoDecided===1||before?.armorAutoDecided===1||
      before&&packedCrowArmor(before,beforeRows,library))return crow;
  const id=packedCrowArmor(crow,rows,library,reader);
  return id?{...crow,armorEntry:id,armorAutoDecided:1}:crow;
}

export function retainCrowEquipment(cards, inventory, library) {
  let changed = false;
  const updated = cards.map(card => {
    if (!card.crow) return card;
    const crow = normalizeCrowEquipment(card.crow,card.id,inventory,library);
    if (JSON.stringify(crow) === JSON.stringify(card.crow)) return card;
    changed = true;
    return {...card,crow,revision:card.revision+1};
  });
  return changed ? updated : cards;
}

// Keep ownership/receipts on the inventory entry. Roster cargo reserves a
// physical quantity from that entry; only its residual occupies the holder.
export function crowCarriedInventory(inventory,roster) {
  if(!inventory||!roster?.cargo?.length)return inventory;
  const reserved=new Map(roster.cargo.map(row=>[row.entryId,row.quantity]));
  const parents=new Map(inventory.entries.filter(row=>row.gear?.coinPurse).map(row=>[row.id,row]));
  return {...inventory,entries:inventory.entries.map(row=>{
    const purse=parents.get(row.containedIn), atPet=purse&&(reserved.get(purse.id)??0)>=purse.quantity;
    const quantity=atPet?0:Math.max(0,row.quantity-(reserved.get(row.id)??0));
    return projectCrowStock(row,quantity);
  })};
}

export function projectCrowCarriedInventory(inventory,roster) {
  const carried=crowCarriedInventory(inventory,roster);
  if(!carried||carried===inventory)return carried;
  return {...carried,entries:carried.entries.filter((row,i)=>row.quantity>0||inventory.entries[i].quantity===0)};
}

// Reflect a roster change in the sheet in the same commit, not in presentation.
// Existing anchors stay fixed. Only returned stock that needs another place is
// placed; if there is no space, keep both custody and stock unchanged.
export function reconcileCrowCargo(cards,inventory,before,after,library,returnPlace) {
  if(!inventory||before?.cargo===after?.cargo)return cards;
  const previous=crowCarriedInventory(inventory,before);
  const carried=crowCarriedInventory(inventory,after);
  const prior=new Map(previous.entries.map(row=>[row.id,row.quantity]));
  const reduced=new Set(carried.entries.filter(row=>row.quantity<(prior.get(row.id)??0)).map(row=>row.id));
  const affected=new Set(carried.entries.filter(row=>row.quantity!==prior.get(row.id)).map(row=>row.holder));
  const updates=new Map();
  for(const card of cards){
    if(!card.crow||!affected.has(card.id))continue;
    const stock=carried.entries.filter(row=>row.holder===card.id);
    for(const row of stock)if(reduced.has(row.id)&&
       (row.quantity<(card.crow.wornItems?.[row.id]??0) || row.quantity===0&&card.crow.armorEntry===row.id))return null;
    let normalized=normalizeCrowEquipment(card.crow,card.id,carried,library);
    const target=returnPlace&&stock.find(row=>row.id===returnPlace.entryId);
    if(target){
      const anchor=crowPlacement(normalized,stock).anchors.get(target.id);
      if(anchor&&anchor!==returnPlace.place)return null;
      if(!anchor&&!crowAvailablePlaces(normalized,stock,target).includes(returnPlace.place))return null;
      if(!anchor)normalized=setCrowPlace(normalized,target.id,returnPlace.place);
    }
    const {anchors}=crowPlacement(normalized,stock);
    const needs=stock.filter(row=>!row.containedIn&&row.quantity>(prior.get(row.id)??0)&&
      !anchors.has(row.id)&&(normalized.wornItems?.[row.id]??0)<row.quantity);
    const required=new Set(needs.map(row=>row.id));
    const visible=stock.filter(row=>anchors.has(row.id)||required.has(row.id));
    const packed=fitCrowStock(normalized,visible);
    if(!packed)return null;
    // Returning previously reserved cargo can be a first carried suit.
    // Only canonical catalogue suits auto-don here; no custom reference grant.
    const crow=needs.length?autoEquipCrowArmor(packed,stock,undefined,undefined,card.crow,
      previous.entries.filter(row=>row.holder===card.id)):packed;
    if(JSON.stringify(crow)!==JSON.stringify(card.crow)){
      if(card.revision>=Number.MAX_SAFE_INTEGER)return null;
      updates.set(card.id,{...card,crow,revision:card.revision+1});
    }
  }
  return updates.size?cards.map(card=>updates.get(card.id)??card):cards;
}

export function applyInventoryAction(inventory = emptyInventory, action, actor, heroCards, canManage, revision, library, crows=false, available = entry=>entry.quantity, canReceive = ()=>false, goldOffset=0) {
  const change = readChange(action);
  if (!change || (!crows && (action.kind==='inventory-set-defense'||action.kind==='inventory-replenish'||action.kind==='inventory-place' || action.place!==undefined || action.itemId!==undefined || action.iconId!==undefined || action.recipientPlayerId!==undefined))) return null;
  if (action.kind === 'inventory-link' && actor !== 'master') return null;

  const encoded = JSON.stringify(change);
  const receipt = inventory.receipts.find(({id}) => id === action.requestId);
  if (receipt) {
    return receipt.actor === actor && receipt.change === encoded && canManage(receipt.source) ? inventory : null;
  }
  if (action.revision !== revision) return null;

  const holders = holdersFor(heroCards);
  const {kind, quantity, requestId} = action;
  const adding = kind === 'inventory-add';
  const transferring = kind === 'inventory-transfer';
  const placing = kind === 'inventory-place';
  const entry = adding ? undefined : inventory.entries.find(({id}) => id === action.entryId);
  const source = adding ? action.holder : entry?.holder;
  if (!holders.has(source) || !canManage(source)) return null;
  if(entry?.gear?.craft&&kind==='inventory-link')return null;
  if (kind !== 'inventory-link' && entry && available(entry) < quantity) return null;
  if ((transferring || placing) && !holders.has(action.holder)) return null;
  if (crows && entry?.containedIn && kind!=='inventory-spend') return null;
  if (crows && kind==='inventory-spend' && entry.gear?.coinPurse &&
      inventory.entries.some(row=>row.containedIn===entry.id&&row.quantity>0))return null;
  if (transferring && (action.holder === source || (crows&&!(action.recipientPlayerId===undefined
      ? canManage(action.holder) : canReceive(action.holder))))) return null;
  if (placing && (!action.place || action.holder!==source || action.swapEntryId && quantity!==available(entry))) return null;

  let entries = inventory.entries;
  const split=entry&&isQuantity(quantity)&&quantity<=entry.quantity?splitCrowStock(entry,quantity,goldOffset):undefined;
  const placingWhole=placing && quantity===available(entry);
  if(kind==='inventory-replenish'){
    const ration=crowRationBase(entry);
    if(!ration||entry.quantity<1||entry.dungeonFind||entry.treasureFind||entry.xpFindId||available(entry)!==entry.quantity||
      entry.quantity>=ration.stack)return null;
    // A physical carry slot already exists. In particular a single held
    // ration cannot become a two-item hand stack.
    const hero=heroCards.find(c=>c.id===source&&c.crow);
    const stock=inventory.entries.filter(row=>row.holder===source);
    const anchor=hero&&crowPlacement(hero.crow,stock).anchors.get(entry.id);
    if(!anchor||anchor.startsWith('hand:'))return null;
    entries=entries.map(row=>row===entry?{...row,quantity:row.quantity+1,...(row.rationUnits&&{rationUnits:[...row.rationUnits,2]})}:row);
  } else if(kind==='inventory-set-defense'){
    const cap=crowEquipment(entry?.gear)?.defense;
    if(!cap||available(entry)!==1||action.remaining>cap)return null;
    entries=entries.map(row=>row===entry?{...row,gear:{...row.gear,defenseRemaining:action.remaining}}:row);
  } else if (placingWhole) {
    // Placement is committed with the same receipt and room revision as a transfer.
  } else if (crows && transferring && quantity===entry.quantity) {
    entries=entries.map(row=>row===entry||row.containedIn===entry.id?{...row,holder:action.holder}:row);
  } else if (kind === 'inventory-link') {
    if (action.cardId !== null && !itemCard(library, action.cardId)) return null;
    const {cardId:previous, ...unlinked} = entry;
    entries = entries.map(row => row === entry ? {...unlinked, ...(action.cardId && {cardId:action.cardId})} : row);
  } else if (entry) entries = entries.map(row => row === entry ? split.remaining : row);
  if (adding || (placing&&!placingWhole) || (transferring && !(crows && quantity===entry.quantity))) {
    if (entries.some(({id}) => id === requestId)) return null;
    const name = adding ? change[2] : entry.name;
    const sourceLot=split?.taken;
    const base=adding&&action.itemId&&crowPT3BaseItemById(action.itemId);
    const starter=base&&crowItemStarterKey(base.id);
    // Custom icons are appearance only; no rule/type tag follows the icon.
    const gear=base?{width:base.slots,stack:base.stack,itemId:base.id,...(starter&&{catalogue:starter}),
      ...(base.id==='crow-pt3-item-coin-purse'&&{coinPurse:true})}
      :adding&&action.iconId?{width:1,stack:500,iconId:action.iconId}:entry?.gear;
    entries = [...entries, {id:requestId, holder:action.holder, name, quantity,
      ...(entry?.cardId && {cardId:entry.cardId}), ...(sourceLot?.xpFindId&&{xpFindId:sourceLot.xpFindId}), ...(sourceLot?.dungeonFind&&{dungeonFind:sourceLot.dungeonFind}), ...(sourceLot?.treasureFind&&{treasureFind:sourceLot.treasureFind}), ...(sourceLot?.coinLots&&{coinLots:sourceLot.coinLots}), ...(sourceLot?.rationUnits&&{rationUnits:sourceLot.rationUnits}), ...(gear&&{gear})}];
  }
  const spentCoinLots=kind==='inventory-spend'?recordLooseGoldSpend(inventory.spentCoinLots,split.taken):inventory.spentCoinLots;
  return {...inventory,version:1, entries, receipts:[...inventory.receipts, {id:requestId, actor, source, change:encoded}],...(spentCoinLots&&{spentCoinLots})};
}

// Crows item custody and position are updated as one room transition.
export function applyCrowStock(inventory, cards, stores, action, actor, canManage, revision, library, roster, canReceive = ()=>false, rejected) {
  const prior = inventory?.entries.find(row=>row.id===action.entryId);
  const current=crowCarriedInventory(inventory,roster);
  const getAmount=entry=>current?.entries.find(row=>row.id===entry.id)?.quantity??entry.quantity;
  if(action.kind==='inventory-replenish'&&!inventory?.receipts.some(r=>r.id===action.requestId)){
    const target=cards.find(card=>card.id===prior?.holder&&card.crow);
    if(!target||!prior||!crowPlacement(target.crow,current.entries.filter(row=>row.holder===target.id)).anchors.has(prior.id))return null;
  }
  const updated = applyInventoryAction(inventory,action,actor,[...cards,...stores],canManage,revision,library,true,getAmount,canReceive);
  if (!updated) return null;
  if (updated===inventory) return {inventory,heroCards:cards};
  const carried=crowCarriedInventory(updated,roster);
  const moved = ['inventory-add','inventory-place','inventory-transfer'].includes(action.kind);
  if (!moved) return {inventory:updated,heroCards:retainCrowEquipment(cards,carried,library)};
  const id = prior && (action.kind==='inventory-place'?getAmount(prior):prior.quantity)===action.quantity ? prior.id : action.requestId;
  const row=carried.entries.find(row=>row.id===id);
  const target=cards.find(card=>card.id===action.holder&&card.crow);
  if (!target && (action.place||cards.some(card=>card.id===action.holder))) return null;
  if (target) {
    if (row.gear&&row.quantity>row.gear.stack) return null;
    const stock=carried.entries.filter(entry=>entry.holder===target.id);
    const available=crowAvailablePlaces(target.crow,stock,row);
    const place=action.place??available[0];
    const positioned=action.swapEntryId?crowSwapPlacement(target.crow,stock,id,action.swapEntryId,place)
      : place&&available.includes(place)?setCrowPlace(target.crow,id,place):null;
    if(!positioned){
      if(action.recipientPlayerId!==undefined)rejected?.('crow-trade-no-space');
      return null;
    }
    if(target.revision>=Number.MAX_SAFE_INTEGER)return null;
    const next=autoEquipCrowArmor(positioned,stock,library,action.recipientPlayerId??(actor==='master'?undefined:actor),
      target.crow,current?.entries.filter(entry=>entry.holder===target.id));
    cards=cards.map(card=>card===target
      ? {...card,revision:card.revision+1,crow:next}
      : card);
  }
  return {inventory:updated,heroCards:retainCrowEquipment(cards,carried,library)};
}

export function packCrowCards(cards,inventory,library,roster) {
  const carried=crowCarriedInventory(inventory,roster);
  const normalized=retainCrowEquipment(cards,carried,library);
  return normalized.map(card=>{
    if(!card.crow)return card;
    const stock=(carried?.entries??[]).filter(row=>row.holder===card.id);
    const crow=fitCrowStock(card.crow,stock);
    return crow && JSON.stringify(crow)!==JSON.stringify(card.crow) ? {...card,crow} : card;
  });
}
