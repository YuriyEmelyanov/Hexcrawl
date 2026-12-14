import {crowsVehicleCatalog, defaultPassengerSlots, isCrowsVehicleType, passengerCapacity} from '../../src/crowsTransport.ts';

const idPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const isId = value => typeof value === 'string' && idPattern.test(value);
const costIsValid = value => Number.isSafeInteger(value) && value >= 1;
const emptyRoster = {version:1, passengerSlots:defaultPassengerSlots, vehicles:[], members:[], cargo:[], receipts:[]};
export const isRosterAction = action => ['roster-add-vehicle','roster-rename-vehicle','roster-remove-vehicle',
  'roster-set-member','roster-set-passenger-slots','roster-set-cargo'].includes(action.kind);

function memberOf(heroId, mode, vehicleId) {
  if (mode === 'foot' || mode === 'unassigned') return {heroId,mode};
  if ((mode === 'driver' || mode === 'passenger') && isId(vehicleId)) return {heroId,mode,vehicleId};
  return null;
}

function readChange(action) {
  if (!isId(action.requestId)) return null;
  switch (action.kind) {
    case 'roster-add-vehicle': {
      const label = typeof action.label === 'string' ? action.label.trim() : '';
      return isCrowsVehicleType(action.vehicleType) && label.length <= 80
        ? [action.kind, action.vehicleType, label] : null;
    }
    case 'roster-rename-vehicle': {
      const label = typeof action.label === 'string' ? action.label.trim() : null;
      return isId(action.vehicleId) && label !== null && label.length <= 80
        ? [action.kind, action.vehicleId, label] : null;
    }
    case 'roster-remove-vehicle':
      return isId(action.vehicleId) ? [action.kind, action.vehicleId] : null;
    case 'roster-set-member': {
      if (typeof action.heroId !== 'string') return null;
      if (action.mode === null) return [action.kind, action.heroId, null];
      const member = memberOf(action.heroId, action.mode, action.vehicleId);
      return member ? [action.kind, member.heroId, member.mode, member.vehicleId ?? null] : null;
    }
    case 'roster-set-passenger-slots':
      return costIsValid(action.passengerSlots) ? [action.kind, action.passengerSlots] : null;
    case 'roster-set-cargo':
      if (!isId(action.entryId)) return null;
      if (action.vehicleId === null) return [action.kind, action.entryId, null];
      return validCargo(action) ? [action.kind, action.entryId, action.vehicleId,
        action.quantity, action.stackSize, action.slotsPerStack] : null;
    default:
      return null;
  }
}

function validCargo(row) {
  return isId(row?.entryId) && isId(row.vehicleId) && costIsValid(row.quantity) &&
    costIsValid(row.stackSize) && costIsValid(row.slotsPerStack);
}

function cargoWeight(vehicle, cargo, inventory) {
  if (vehicle.cargoSlots === undefined) return undefined;
  let total = BigInt(vehicle.cargoSlots);
  for (const load of cargo ?? []) {
    if (load.vehicleId !== vehicle.id) continue;
    const stock = inventory?.entries.find(row => row.id === load.entryId)?.quantity ?? 0;
    const count = BigInt(Math.min(load.quantity, stock));
    const stack = BigInt(load.stackSize);
    total += ((count + stack - 1n) / stack) * BigInt(load.slotsPerStack);
  }
  return Number(total > BigInt(Number.MAX_SAFE_INTEGER) ? BigInt(Number.MAX_SAFE_INTEGER) : total);
}

function vehicleCapacity(vehicle, roster, inventory) {
  const capacity = passengerCapacity(crowsVehicleCatalog[vehicle.type].slots,
    cargoWeight(vehicle, roster.cargo, inventory), roster.passengerSlots);
  const members = roster.members;
  const aboard = members.filter(member => member.vehicleId === vehicle.id);
  const passengers = aboard.filter(member => member.mode === 'passenger').length;
  return {places:capacity?.places, passengers, cargoFits:capacity?.cargoFits,
    driverOccupied:aboard.some(member => member.mode === 'driver')};
}

export function readStoredRoster(value, cards) {
  if (value === undefined) return undefined;
  if (value?.version !== 1 || (value.passengerSlots !== undefined && !costIsValid(value.passengerSlots)) ||
      !Array.isArray(value.vehicles) || !Array.isArray(value.members) || !Array.isArray(value.receipts)) {
    throw new Error('Invalid saved roster');
  }
  const ids = new Set();
  const vehicles = value.vehicles.map(vehicle => {
    if (!isId(vehicle?.id) || ids.has(vehicle.id) || !isCrowsVehicleType(vehicle.type) ||
        typeof vehicle.label !== 'string' || vehicle.label.length > 80 ||
        (vehicle.cargoSlots !== undefined && (!Number.isSafeInteger(vehicle.cargoSlots) || vehicle.cargoSlots < 0))) {
      throw new Error('Invalid saved roster vehicle');
    }
    ids.add(vehicle.id);
    return {id:vehicle.id, type:vehicle.type, label:vehicle.label,
      ...(vehicle.cargoSlots !== undefined && {cargoSlots:vehicle.cargoSlots})};
  });
  const heroes = new Set(cards.map(card => card.id));
  const membersSeen = new Set();
  const drivers = new Set();
  const members = value.members.map(member => {
    const normalized = member && memberOf(member.heroId, member.mode, member.vehicleId);
    if (!normalized || !heroes.has(member.heroId) || membersSeen.has(member.heroId)) throw new Error('Invalid saved roster member');
    membersSeen.add(member.heroId);
    if (normalized.vehicleId && !ids.has(normalized.vehicleId)) return {heroId:member.heroId, mode:'unassigned'};
    if (normalized.mode === 'driver') {
      if (drivers.has(normalized.vehicleId)) throw new Error('Invalid saved roster driver');
      drivers.add(normalized.vehicleId);
    }
    return normalized;
  });
  const seen = new Set();
  const receipts = value.receipts.map(receipt => {
    if (!isId(receipt?.id) || seen.has(receipt.id) || (receipt.actor !== 'master' && !isId(receipt.actor)) ||
        typeof receipt.change !== 'string') throw new Error('Invalid saved roster receipt');
    seen.add(receipt.id);
    return {id:receipt.id, actor:receipt.actor, change:receipt.change};
  });
  if (value.cargo !== undefined && !Array.isArray(value.cargo)) throw new Error('Invalid saved roster cargo');
  const cargoIds = new Set();
  const cargo = (value.cargo ?? []).map(row => {
    if (!validCargo(row) || !ids.has(row.vehicleId) || cargoIds.has(row.entryId)) throw new Error('Invalid saved cargo allocation');
    cargoIds.add(row.entryId);
    return {entryId:row.entryId,vehicleId:row.vehicleId,quantity:row.quantity,stackSize:row.stackSize,slotsPerStack:row.slotsPerStack};
  });
  return {version:1, passengerSlots:value.passengerSlots ?? defaultPassengerSlots, vehicles, members, cargo, receipts};
}

export function applyRosterAction(roster = emptyRoster, action, actor, cards, canManage, revision, inventory) {
  const change = readChange(action);
  if (!change) return null;
  const [kind, target, mode, vehicleId] = change;
  const master = actor === 'master';
  const cargoEntry = kind === 'roster-set-cargo' ? inventory?.entries.find(row => row.id === target) : undefined;
  if (kind === 'roster-set-member') {
    if (!cards.some(card => card.id === target) || !canManage(target)) return null;
  } else if (kind === 'roster-set-cargo') {
    if (!cargoEntry || !canManage(cargoEntry.holder)) return null;
  } else if (!master) return null;
  const encoded = JSON.stringify(change);
  const previous = roster.receipts.find(receipt => receipt.id === action.requestId);
  if (previous) return previous.actor === actor && previous.change === encoded ? roster : null;
  if (action.revision !== revision) return null;

  const next = {...roster, receipts:[...roster.receipts,{id:action.requestId,actor,change:encoded}]};
  if (kind === 'roster-add-vehicle') {
    if (roster.vehicles.some(vehicle => vehicle.id === action.requestId)) return null;
    return {...next, vehicles:[...roster.vehicles,{id:action.requestId,type:target,label:mode,cargoSlots:0}]};
  }
  if (kind === 'roster-rename-vehicle' || kind === 'roster-remove-vehicle') {
    if (!roster.vehicles.some(vehicle => vehicle.id === target)) return null;
    if (kind === 'roster-rename-vehicle') {
      return {...next,vehicles:roster.vehicles.map(vehicle => vehicle.id === target ? {...vehicle,label:mode} : vehicle)};
    }
    return {...next,vehicles:roster.vehicles.filter(vehicle => vehicle.id !== target),
      members:roster.members.map(member => member.vehicleId === target ? {heroId:member.heroId,mode:'unassigned'} : member),
      cargo:(roster.cargo ?? []).filter(load => load.vehicleId !== target)};
  }
  if (kind === 'roster-set-passenger-slots') {
    for (const vehicle of roster.vehicles) {
      const before = vehicleCapacity(vehicle, roster, inventory);
      const after = vehicleCapacity(vehicle, {...roster,passengerSlots:target}, inventory);
      if (after.places !== undefined && after.passengers > after.places && after.places < before.places) return null;
    }
    return {...next, passengerSlots:target};
  }
  if (kind === 'roster-set-cargo') {
    const cargo = (roster.cargo ?? []).filter(row => row.entryId !== target);
    if (mode === null) return {...next,cargo};
    const vehicle = roster.vehicles.find(row => row.id === mode);
    const {quantity,stackSize,slotsPerStack} = action;
    if (!vehicle || quantity > cargoEntry.quantity) return null;
    cargo.push({entryId:target,vehicleId:mode,quantity,stackSize,slotsPerStack});
    const before = cargoWeight(vehicle, roster.cargo, inventory);
    const after = cargoWeight(vehicle, cargo, inventory);
    const state = vehicleCapacity(vehicle, {...roster,cargo}, inventory);
    if (after === undefined || (after > before && (!state.cargoFits || state.passengers > state.places))) return null;
    return {...next,cargo};
  }
  const current = roster.members.find(member => member.heroId === target);
  const members = roster.members.filter(member => member !== current);
  if (mode === null) return {...next,members};
  const member = memberOf(target, mode, vehicleId);
  if (member.vehicleId && (current?.vehicleId !== vehicleId || current.mode !== mode)) {
    const vehicle = roster.vehicles.find(entry => entry.id === vehicleId);
    if (!vehicle) return null;
    const capacity = vehicleCapacity(vehicle, {...roster,members}, inventory);
    if (mode === 'driver' && capacity.driverOccupied) return null;
    if (mode === 'passenger' && (!capacity.cargoFits || capacity.places === undefined || capacity.passengers >= capacity.places)) return null;
  }
  return {...next,members:[...members,member]};
}

export function rosterView(roster = emptyRoster, cards, master = false, inventory) {
  const allowed = new Set(cards.map(card => card.id));
  const stock = (inventory?.entries ?? []).filter(row => (master || row.holder === 'shared' || allowed.has(row.holder)) &&
    (row.quantity > 0 || (roster.cargo ?? []).some(load => load.entryId === row.id)));
  const readableStock = new Set(stock.map(row => row.id));
  return {
    ...(master && {passengerSlots:roster.passengerSlots}),
    members:roster.members.filter(member => allowed.has(member.heroId)),
    cargoStock:stock.map(({id,name,quantity})=>({id,name,quantity})),
    cargo:(roster.cargo ?? []).filter(load => readableStock.has(load.entryId)),
    vehicles:roster.vehicles.map(vehicle => {
      const capacity = vehicleCapacity(vehicle, roster, inventory);
      return {id:vehicle.id,type:vehicle.type,label:vehicle.label,driverOccupied:capacity.driverOccupied,
        ...(capacity.places !== undefined && {freeSeats:Math.max(0,capacity.places-capacity.passengers)}),
        ...(master && {cargoSlots:cargoWeight(vehicle, roster.cargo, inventory),passengers:capacity.passengers})};
    })
  };
}
