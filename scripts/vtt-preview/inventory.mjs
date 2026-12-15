import {canReadReferencePart} from '../vtt-static/reference-library.mjs';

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
  if (!isId(action?.requestId)) return null;
  if (action.kind === 'inventory-link') {
    return isId(action.entryId) && (action.cardId === null || isCardId(action.cardId))
      ? [action.kind, action.entryId, action.cardId] : null;
  }
  if (!isQuantity(action.quantity) || action.quantity === 0) return null;
  switch (action.kind) {
    case 'inventory-add': {
      const name = nameOf(action.name);
      return name && typeof action.holder === 'string'
        ? [action.kind, action.holder, name, action.quantity]
        : null;
    }
    case 'inventory-spend':
      return isId(action.entryId) ? [action.kind, action.entryId, action.quantity] : null;
    case 'inventory-transfer':
      return isId(action.entryId) && typeof action.holder === 'string'
        ? [action.kind, action.entryId, action.holder, action.quantity]
        : null;
    default:
      return null;
  }
}

export function isInventoryAction(action) {
  return ['inventory-add', 'inventory-spend', 'inventory-transfer', 'inventory-link'].includes(action.kind);
}

function holdersFor(heroCards) {
  return new Set([sharedHolder, ...heroCards.map(({id}) => id)]);
}

export function readStoredInventory(value, heroCards) {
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
    entryIds.add(entry.id);
    return {id:entry.id, holder:entry.holder, name, quantity:entry.quantity, ...(entry.cardId && {cardId:entry.cardId})};
  });
  const receiptIds = new Set();
  const receipts = value.receipts.map(receipt => {
    if (!isId(receipt?.id) || receiptIds.has(receipt.id) ||
        (receipt.actor !== 'master' && !isId(receipt.actor)) ||
        !holders.has(receipt.source) || typeof receipt.change !== 'string') throw new Error('Invalid saved inventory receipt');
    receiptIds.add(receipt.id);
    return {id:receipt.id, actor:receipt.actor, source:receipt.source, change:receipt.change};
  });
  return {version:1, entries, receipts};
}

export function inventoryRows(inventory, heroCards, library, readerId) {
  const allowed = heroCards && holdersFor(heroCards);
  return (inventory?.entries ?? []).filter(entry => !allowed || allowed.has(entry.holder)).map(({cardId, ...entry}) => {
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
  const packed = new Set();
  // An entry represents one packed stack. Old duplicated placements keep
  // the lowest occupied slot, without deleting the wounds or the stock.
  for (let slot = 1; slot <= 10; slot++) {
    const field = 'slotEntry' + slot;
    const id = crow[field];
    if (id === undefined) continue;
    if (stock.has(id) && !packed.has(id)) packed.add(id);
    else delete next[field];
  }
  const worn = Object.entries(crow.wornItems ?? {}).flatMap(([id,quantity]) => {
    const row = stock.get(id);
    if (!row || itemCard(library,row.cardId)?.crowsEquipment !== 'wearable') return [];
    const amount = Math.min(row.quantity - Number(packed.has(id)),quantity);
    return amount > 0 ? [[id,amount]] : [];
  });
  if (worn.length) next.wornItems = Object.fromEntries(worn);
  else delete next.wornItems;
  if (crow.armorEntry && (!packed.has(crow.armorEntry) ||
      itemCard(library,stock.get(crow.armorEntry)?.cardId)?.crowsEquipment !== 'armor')) delete next.armorEntry;
  return next;
}

export function canChangeCrowEquipment(crow, previous, heroId, inventory, library, reader) {
  if (JSON.stringify(normalizeCrowEquipment(crow,heroId,inventory,library)) !== JSON.stringify(crow)) return false;
  const canEquip = id => {
    const row = inventory?.entries.find(entry => entry.id === id);
    const card = itemCard(library,row?.cardId);
    return card && (!reader || canReadReferencePart(card,reader));
  };
  return (!crow.armorEntry || crow.armorEntry === previous?.armorEntry || canEquip(crow.armorEntry)) &&
    Object.entries(crow.wornItems ?? {}).every(([id,count]) => count <= (previous?.wornItems?.[id] ?? 0) || canEquip(id));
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

export function applyInventoryAction(inventory = emptyInventory, action, actor, heroCards, canManage, revision, library) {
  const change = readChange(action);
  if (!change) return null;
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
  const entry = adding ? undefined : inventory.entries.find(({id}) => id === action.entryId);
  const source = adding ? action.holder : entry?.holder;
  if (!holders.has(source) || !canManage(source)) return null;
  if (kind !== 'inventory-link' && entry && entry.quantity < quantity) return null;
  if (transferring && (action.holder === source || !holders.has(action.holder))) return null;

  let entries = inventory.entries;
  if (kind === 'inventory-link') {
    if (action.cardId !== null && !itemCard(library, action.cardId)) return null;
    const {cardId:previous, ...unlinked} = entry;
    entries = entries.map(row => row === entry ? {...unlinked, ...(action.cardId && {cardId:action.cardId})} : row);
  } else if (entry) entries = entries.map(row => row === entry ? {...row, quantity:row.quantity - quantity} : row);
  if (adding || transferring) {
    if (entries.some(({id}) => id === requestId)) return null;
    const name = adding ? change[2] : entry.name;
    entries = [...entries, {id:requestId, holder:action.holder, name, quantity,
      ...(entry?.cardId && {cardId:entry.cardId})}];
  }
  return {version:1, entries, receipts:[...inventory.receipts, {id:requestId, actor, source, change:encoded}]};
}
