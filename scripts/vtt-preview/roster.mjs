import {crowsVehicleCatalog, defaultPassengerSlots, isCrowsVehicleType, passengerCapacity} from '../../src/crowsTransport.ts';

const idPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const isId = value => typeof value === 'string' && idPattern.test(value);
const costIsValid = value => Number.isSafeInteger(value) && value >= 1;
const emptyRoster = {version:1, passengerSlots:defaultPassengerSlots, vehicles:[], members:[], receipts:[]};
export const isRosterAction = action => ['roster-add-vehicle','roster-set-member','roster-set-passenger-slots'].includes(action.kind);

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
    case 'roster-set-member': {
      if (typeof action.heroId !== 'string') return null;
      if (action.mode === null) return [action.kind, action.heroId, null];
      const member = memberOf(action.heroId, action.mode, action.vehicleId);
      return member ? [action.kind, member.heroId, member.mode, member.vehicleId ?? null] : null;
    }
    case 'roster-set-passenger-slots':
      return costIsValid(action.passengerSlots) ? [action.kind, action.passengerSlots] : null;
    default:
      return null;
  }
}

function vehicleCapacity(vehicle, members, passengerSlots) {
  const capacity = passengerCapacity(crowsVehicleCatalog[vehicle.type].slots, vehicle.cargoSlots, passengerSlots);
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
  return {version:1, passengerSlots:value.passengerSlots ?? defaultPassengerSlots, vehicles, members, receipts};
}

export function applyRosterAction(roster = emptyRoster, action, actor, cards, canManage, revision) {
  const change = readChange(action);
  if (!change) return null;
  const [kind, target, mode, vehicleId] = change;
  const master = actor === 'master';
  if (kind === 'roster-set-member') {
    if (!cards.some(card => card.id === target) || !canManage(target)) return null;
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
  if (kind === 'roster-set-passenger-slots') {
    for (const vehicle of roster.vehicles) {
      const before = vehicleCapacity(vehicle, roster.members, roster.passengerSlots);
      const after = vehicleCapacity(vehicle, roster.members, target);
      if (after.places !== undefined && after.passengers > after.places && after.places < before.places) return null;
    }
    return {...next, passengerSlots:target};
  }
  const current = roster.members.find(member => member.heroId === target);
  const members = roster.members.filter(member => member !== current);
  if (mode === null) return {...next,members};
  const member = memberOf(target, mode, vehicleId);
  if (member.vehicleId && (current?.vehicleId !== vehicleId || current.mode !== mode)) {
    const vehicle = roster.vehicles.find(entry => entry.id === vehicleId);
    if (!vehicle) return null;
    const capacity = vehicleCapacity(vehicle, members, roster.passengerSlots);
    if (mode === 'driver' && capacity.driverOccupied) return null;
    if (mode === 'passenger' && (!capacity.cargoFits || capacity.places === undefined || capacity.passengers >= capacity.places)) return null;
  }
  return {...next,members:[...members,member]};
}

export function rosterView(roster = emptyRoster, cards, master = false) {
  const allowed = new Set(cards.map(card => card.id));
  return {
    ...(master && {passengerSlots:roster.passengerSlots}),
    members:roster.members.filter(member => allowed.has(member.heroId)),
    vehicles:roster.vehicles.map(vehicle => {
      const capacity = vehicleCapacity(vehicle, roster.members, roster.passengerSlots);
      return {id:vehicle.id,type:vehicle.type,label:vehicle.label,driverOccupied:capacity.driverOccupied,
        ...(capacity.places !== undefined && {freeSeats:Math.max(0,capacity.places-capacity.passengers)}),
        ...(master && {cargoSlots:vehicle.cargoSlots,passengers:capacity.passengers})};
    })
  };
}
