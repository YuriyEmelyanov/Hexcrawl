const idPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const isId = value => typeof value === 'string' && idPattern.test(value);
const isQuantity = value => Number.isSafeInteger(value) && value >= 0;
const sharedHolder = 'shared';
const emptyInventory = {version:1, entries:[], receipts:[]};

function nameOf(value) {
  if (typeof value !== 'string') return null;
  const name = value.trim();
  return name && name.length <= 80 ? name : null;
}

function readChange(action) {
  if (!isId(action?.requestId) || !isQuantity(action.quantity) || action.quantity === 0) return null;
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
  return ['inventory-add', 'inventory-spend', 'inventory-transfer'].includes(action.kind);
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
        !holders.has(entry.holder) || !isQuantity(entry.quantity)) throw new Error('Invalid saved inventory entry');
    entryIds.add(entry.id);
    return {id:entry.id, holder:entry.holder, name, quantity:entry.quantity};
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

export function inventoryRows(inventory, heroCards) {
  const allowed = heroCards && holdersFor(heroCards);
  return (inventory?.entries ?? []).filter(entry => !allowed || allowed.has(entry.holder));
}

export function applyInventoryAction(inventory = emptyInventory, action, actor, heroCards, canManage, revision) {
  const change = readChange(action);
  if (!change) return null;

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
  if (entry && entry.quantity < quantity) return null;
  if (transferring && (action.holder === source || !holders.has(action.holder))) return null;

  let entries = inventory.entries;
  if (entry) entries = entries.map(row => row === entry ? {...row, quantity:row.quantity - quantity} : row);
  if (adding || transferring) {
    if (entries.some(({id}) => id === requestId)) return null;
    const name = adding ? change[2] : entry.name;
    entries = [...entries, {id:requestId, holder:action.holder, name, quantity}];
  }
  return {version:1, entries, receipts:[...inventory.receipts, {id:requestId, actor, source, change:encoded}]};
}
