import {publicDungeonFind} from './inventory.mjs';
import {crowsPetCatalog, crowsVehicleCatalog, crowsVehicleSpeed, crowsWalkingSpeed, defaultPassengerSlots, isCrowsPetType, crowsPetCanRide,
  isCrowsVehicleType, mountedHeroSlots, passengerCapacity, passengerOverload} from '../../src/crowsTransport.ts';

const idPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const isId = value => typeof value === 'string' && idPattern.test(value);
const costIsValid = value => Number.isSafeInteger(value) && value >= 1;
const emptyRoster = {version:1, passengerSlots:defaultPassengerSlots, vehicles:[], members:[], cargo:[], receipts:[]};
export const isRosterAction = action => ['roster-add-vehicle','roster-rename-vehicle','roster-remove-vehicle',
  'roster-set-member','roster-set-passenger-slots','roster-set-cargo','roster-add-pet','roster-set-harness',
  'roster-set-vehicle-stamina','roster-set-pet-stamina'].includes(action.kind);

function memberOf(heroId, mode, vehicleId, petId) {
  if (mode === 'mount' && isId(petId)) return {heroId,mode,petId};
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
      const member = memberOf(action.heroId, action.mode, action.vehicleId, action.petId);
      return member ? [action.kind, member.heroId, member.mode, member.vehicleId ?? member.petId ?? null] : null;
    }
    case 'roster-add-pet': {
      const label = typeof action.label === 'string' ? action.label.trim() : '';
      return typeof action.heroId === 'string' && isCrowsPetType(action.petType) && label.length <= 80
        ? [action.kind, action.heroId, action.petType, label] : null;
    }
    case 'roster-set-harness':
      return isId(action.petId) && (action.vehicleId === null || isId(action.vehicleId))
        ? [action.kind,action.petId,action.vehicleId] : null;
    case 'roster-set-vehicle-stamina':
    case 'roster-set-pet-stamina': {
      const id = action.kind === 'roster-set-vehicle-stamina' ? action.vehicleId : action.petId;
      return isId(id) && Number.isSafeInteger(action.stamina) && action.stamina >= 0
        ? [action.kind,id,action.stamina] : null;
    }
    case 'roster-set-passenger-slots':
      return costIsValid(action.passengerSlots) ? [action.kind, action.passengerSlots] : null;
    case 'roster-set-cargo':
      if (!isId(action.entryId)) return null;
      if (action.vehicleId === null) return action.place===undefined||typeof action.place==='string'&&/^(?:pack:(?:10|[1-9])|belt:[1-4]|hand:[1-2])$/.test(action.place)
        ? [action.kind, action.entryId, null,...(action.place===undefined?[]:[action.place])] : null;
      if(action.place!==undefined)return null;
      return validCargo(action) ? [action.kind, action.entryId, action.vehicleId ?? action.petId,
        action.quantity, action.stackSize, action.slotsPerStack, ...(action.petId ? ['pet'] : [])] : null;
    default:
      return null;
  }
}

function validCargo(row) {
  const destination = row?.petId === undefined ? isId(row?.vehicleId) : row.vehicleId === undefined && isId(row.petId);
  return isId(row?.entryId) && destination && costIsValid(row.quantity) &&
    costIsValid(row.stackSize) && costIsValid(row.slotsPerStack);
}

function cargoWeight(id, base, cargo, inventory) {
  if (base === undefined) return undefined;
  let total = BigInt(base);
  for (const load of cargo ?? []) {
    if ((load.vehicleId ?? load.petId) !== id) continue;
    const stock = inventory?.entries.find(row => row.id === load.entryId)?.quantity ?? 0;
    const count = BigInt(Math.min(load.quantity, stock));
    const stack = BigInt(load.stackSize);
    total += ((count + stack - 1n) / stack) * BigInt(load.slotsPerStack);
  }
  return total;
}

// Battle seating and overland seating describe the same physical capacity,
// not two separate riders. No roster membership is mutated by battle mounting.
export function battlePetMountCapacity(pet,roster,inventory) {
  if(!pet||pet.vehicleId||pet.stashId||pet.stamina===0)return 0;
  const descriptor=crowsPetCatalog[pet.type];
  if(!descriptor||!crowsPetCanRide(pet.type)||roster.members?.some(m=>m.petId===pet.id&&m.heroId!==pet.heroId))return 0;
  const available=BigInt(descriptor.slots)-cargoWeight(pet.id,0,roster.cargo,inventory);
  return available>0n?Number(available/BigInt(mountedHeroSlots)):0;
}
export function battlePetMountFits(pet,roster,inventory) {
  return battlePetMountCapacity(pet,roster,inventory)>0;
}

function visibleCargoSlots(weight) {
  if (weight === undefined) return undefined;
  return weight > BigInt(Number.MAX_SAFE_INTEGER) ? Number.MAX_SAFE_INTEGER : Number(weight);
}

function vehicleCapacity(vehicle, roster, inventory) {
  const slots = crowsVehicleCatalog[vehicle.type].slots;
  const cargo = cargoWeight(vehicle.id,vehicle.cargoSlots,roster.cargo,inventory);
  const capacity = passengerCapacity(slots,visibleCargoSlots(cargo),roster.passengerSlots);
  const members = roster.members;
  const aboard = members.filter(member => member.vehicleId === vehicle.id);
  const passengers = aboard.filter(member => member.mode === 'passenger').length;
  return {places:capacity?.places, passengers, cargo,
    overload:passengerOverload(slots,cargo,roster.passengerSlots,passengers),
    driverOccupied:aboard.some(member => member.mode === 'driver')};
}

const isDraftVehicle = vehicle => vehicle && 'draftUnits' in crowsVehicleCatalog[vehicle.type];
const itemSlots = (pet, roster) => {
  const descriptor = crowsPetCatalog[pet.type];
  if (pet.vehicleId) return descriptor.draftSlots ?? 0;
  return descriptor.slots - (roster.members.some(member => member.petId === pet.id) ? mountedHeroSlots : 0);
};

function vehicleSpeed(vehicle, roster) {
  const team = (roster.pets ?? []).filter(pet => pet.vehicleId === vehicle.id && pet.stamina > 0);
  return vehicle.stamina === 0 ? undefined : crowsVehicleSpeed(vehicle.type,team.map(pet => crowsPetCatalog[pet.type]));
}

// PT3 Rules booklet p24: travel uses the slowest creature; a rider uses the
// mount/vehicle Speed, not their walking Speed. No private carrier IDs or names
// are needed by public party projections. Unusable assignments need GM review.
export function crowTravelProjection(roster,activeIds,inventory,legacyAssets=[]){
  const active=new Set(activeIds);
  const pets=(roster?.pets??[]).filter(p=>!p.stashId&&active.has(p.heroId));
  const vehicles=roster?.vehicles??[];
  if(!pets.length&&!vehicles.length)return undefined; // old untyped-only campaigns retain their established pooled assets
  const assignments=activeIds.map(id=>{
    const member=roster.members?.find(m=>m.heroId===id);
    if(member?.mode==='mount'){
      const p=pets.find(p=>p.id===member.petId&&p.heroId===id);
      return {id,mode:'mount',speed:p&&!p.vehicleId&&p.stamina>0?crowsPetCatalog[p.type].speed:null};
    }
    if(member?.mode==='driver'||member?.mode==='passenger'){
      const v=vehicles.find(v=>v.id===member.vehicleId);
      return {id,mode:'vehicle',speed:v&&vehicleCapacity(v,roster,inventory).overload===0n?vehicleSpeed(v,{...roster,pets})??null:null};
    }
    return {id,mode:'foot'};
  });
  // Unridden animals still travel with the group and may set its pace.
  const freePets=pets.filter(p=>!assignments.some(a=>a.mode==='mount'&&a.id===p.heroId&&roster.members.some(m=>m.heroId===a.id&&m.petId===p.id)));
  const animalSpeed=freePets.some(p=>p.stamina===0)?null:freePets.length?Math.min(...freePets.map(p=>crowsPetCatalog[p.type].speed)):undefined;
  // Old saves had pooled horses/carts in expedition.assets instead of an
  // assigned modern roster. These physical assets remain available alongside
  // typed riders; exclude any same-ID roster animal or vehicle to avoid counting
  // an already migrated carrier twice. Expose only aggregate capacity/speed.
  const typedIds=new Set([...(roster?.pets??[]),...vehicles].map(a=>a.id));
  const legacy=legacyAssets.filter(a=>active.has(a.holder)&&!typedIds.has(a.id)&&!a.typedPet&&a.seats>0&&(a.kind==='horse'||a.kind==='cart'));
  return {assignments,...(animalSpeed!==undefined&&{animalSpeed}),...(legacy.length&&{legacySeats:legacy.reduce((n,a)=>n+a.seats,0),legacySpeed:Math.min(...legacy.map(a=>a.speed))})};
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
        (vehicle.stamina !== undefined && (!Number.isSafeInteger(vehicle.stamina) || vehicle.stamina < 0 ||
          vehicle.stamina > crowsVehicleCatalog[vehicle.type].stamina)) ||
        (vehicle.cargoSlots !== undefined && (!Number.isSafeInteger(vehicle.cargoSlots) || vehicle.cargoSlots < 0))) {
      throw new Error('Invalid saved roster vehicle');
    }
    ids.add(vehicle.id);
    return {id:vehicle.id, type:vehicle.type, label:vehicle.label,
      ...(vehicle.stamina !== undefined && {stamina:vehicle.stamina}),
      ...(vehicle.cargoSlots !== undefined && {cargoSlots:vehicle.cargoSlots})};
  });
  const heroes = new Set(cards.map(card => card.id));
  if (value.pets !== undefined && !Array.isArray(value.pets)) throw new Error('Invalid saved roster pets');
  const petIds = new Set();
  const pets = (value.pets ?? []).map(pet => {
    if (!isId(pet?.id) || ids.has(pet.id) || petIds.has(pet.id) || !isCrowsPetType(pet.type) || !heroes.has(pet.heroId) ||
        typeof pet.label !== 'string' || pet.label.length > 80 || !Number.isSafeInteger(pet.stamina) ||
        pet.stamina < 0 || pet.stamina > crowsPetCatalog[pet.type].stamina ||
        (pet.vehicleId !== undefined && !isId(pet.vehicleId)) ||
        (pet.stashId!==undefined&&(pet.vehicleId||pet.stashId!=='shared'&&!isId(pet.stashId)))) throw new Error('Invalid saved roster pet');
    const vehicle = vehicles.find(row => row.id === pet.vehicleId);
    if (vehicle && (!isDraftVehicle(vehicle) || !('draftSlots' in crowsPetCatalog[pet.type]))) throw new Error('Invalid saved harness');
    petIds.add(pet.id);
    return {id:pet.id,heroId:pet.heroId,type:pet.type,label:pet.label,stamina:pet.stamina,...(vehicle && {vehicleId:vehicle.id}),...(pet.stashId&&{stashId:pet.stashId})};
  });
  const membersSeen = new Set();
  const drivers = new Set();
  const members = value.members.map(member => {
    const normalized = member && memberOf(member.heroId, member.mode, member.vehicleId, member.petId);
    if (!normalized || !heroes.has(member.heroId) || membersSeen.has(member.heroId)) throw new Error('Invalid saved roster member');
    membersSeen.add(member.heroId);
    if (normalized.vehicleId && !ids.has(normalized.vehicleId)) return {heroId:member.heroId, mode:'unassigned'};
    if (normalized.petId) {
      const pet = pets.find(row => row.id === normalized.petId);
      if (!pet) return {heroId:member.heroId, mode:'unassigned'};
      if (pet.heroId !== member.heroId || pet.stashId || pet.vehicleId || !crowsPetCanRide(pet.type)) {
        throw new Error('Invalid saved rider');
      }
    }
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
    if (!validCargo(row) || !(row.petId ? petIds.has(row.petId) : ids.has(row.vehicleId)) ||
        cargoIds.has(row.entryId)) throw new Error('Invalid saved cargo allocation');
    cargoIds.add(row.entryId);
    return {entryId:row.entryId,...(row.petId ? {petId:row.petId} : {vehicleId:row.vehicleId}),
      quantity:row.quantity,stackSize:row.stackSize,slotsPerStack:row.slotsPerStack};
  });
  return {version:1, passengerSlots:value.passengerSlots ?? defaultPassengerSlots, vehicles, members, cargo, receipts,...(pets.length && {pets})};
}

export function applyRosterAction(roster = emptyRoster, action, actor, cards, canManage, revision, inventory) {
  const change = readChange(action);
  if (!change) return null;
  const [kind, target, mode, vehicleId] = change;
  const master = actor === 'master';
  const cargoEntry = kind === 'roster-set-cargo' ? inventory?.entries.find(row => row.id === target) : undefined;
  if (kind === 'roster-set-member' || kind === 'roster-add-pet') {
    if (!cards.some(card => card.id === target) || !canManage(target)) return null;
  } else if (kind === 'roster-set-pet-stamina') {
    const pet = roster.pets?.find(row => row.id === target);
    if (!pet || !canManage(pet.heroId)) return null;
  } else if (kind === 'roster-set-cargo') {
    if (!cargoEntry || !canManage(cargoEntry.holder)) return null;
  } else if (!master) return null;
  const encoded = JSON.stringify(change);
  const previous = roster.receipts.find(receipt => receipt.id === action.requestId);
  if (previous) return previous.actor === actor && previous.change === encoded ? roster : null;
  const addingPet = kind === 'roster-add-pet';
  // A unique new pet does not replace existing campaign state. Check its
  // current owner above even if an unrelated revision was committed first.
  if (action.revision !== revision &&
      (!addingPet || !Number.isSafeInteger(action.revision) || action.revision < 0 || action.revision > revision)) return null;

  const next = {...roster, receipts:[...roster.receipts,{id:action.requestId,actor,change:encoded}]};
  if (kind === 'roster-add-vehicle') {
    if (roster.vehicles.some(vehicle => vehicle.id === action.requestId) ||
        roster.pets?.some(pet => pet.id === action.requestId)) return null;
    return {...next, vehicles:[...roster.vehicles,{id:action.requestId,type:target,label:mode,cargoSlots:0}]};
  }
  if (kind === 'roster-add-pet') {
    if (roster.pets?.some(row => row.id === action.requestId) || roster.vehicles.some(row => row.id === action.requestId)) return null;
    return {...next,pets:[...(roster.pets ?? []),{id:action.requestId,heroId:target,type:mode,label:vehicleId,
      stamina:crowsPetCatalog[mode].stamina}]};
  }
  if (kind === 'roster-set-harness') {
    const pet = roster.pets?.find(row => row.id === target);
    if (!pet||pet.stashId) return null;
    if (mode !== null) {
      const vehicle = roster.vehicles.find(row => row.id === mode);
      const descriptor = crowsPetCatalog[pet.type];
      if (!isDraftVehicle(vehicle) || !('draftSlots' in descriptor) || pet.stamina === 0 ||
          roster.members.some(member => member.petId === pet.id) || (pet.vehicleId && pet.vehicleId !== mode) ||
          cargoWeight(pet.id,0,roster.cargo,inventory) > descriptor.draftSlots) return null;
    }
    return {...next,pets:roster.pets.map(row => {
      if (row !== pet) return row;
      const {vehicleId:old,...unhitched} = row;
      return mode === null ? unhitched : {...unhitched,vehicleId:mode};
    })};
  }
  if (kind === 'roster-set-vehicle-stamina' || kind === 'roster-set-pet-stamina') {
    const isPet = kind === 'roster-set-pet-stamina';
    const collection = isPet ? 'pets' : 'vehicles';
    const entry = roster[collection]?.find(row => row.id === target);
    const catalog = isPet ? crowsPetCatalog : crowsVehicleCatalog;
    if (!entry || mode > catalog[entry.type].stamina) return null;
    return {...next,[collection]:roster[collection].map(row => row === entry ? {...row,stamina:mode} : row)};
  }
  if (kind === 'roster-rename-vehicle' || kind === 'roster-remove-vehicle') {
    if (!roster.vehicles.some(vehicle => vehicle.id === target)) return null;
    if (kind === 'roster-rename-vehicle') {
      return {...next,vehicles:roster.vehicles.map(vehicle => vehicle.id === target ? {...vehicle,label:mode} : vehicle)};
    }
    return {...next,vehicles:roster.vehicles.filter(vehicle => vehicle.id !== target),
      members:roster.members.map(member => member.vehicleId === target ? {heroId:member.heroId,mode:'unassigned'} : member),
      ...(roster.pets && {pets:roster.pets.map(({vehicleId:assigned,...pet}) =>
        assigned && assigned !== target ? {...pet,vehicleId:assigned} : pet)}),
      cargo:(roster.cargo ?? []).filter(load => load.vehicleId !== target)};
  }
  if (kind === 'roster-set-passenger-slots') {
    for (const vehicle of roster.vehicles) {
      const before = vehicleCapacity(vehicle, roster, inventory);
      const after = vehicleCapacity(vehicle, {...roster,passengerSlots:target}, inventory);
      if (before.overload !== undefined && after.overload > before.overload) return null;
    }
    return {...next, passengerSlots:target};
  }
  if (kind === 'roster-set-cargo') {
    const existing = (roster.cargo ?? []).find(row => row.entryId === target);
    if (existing?.petId && !canManage(roster.pets?.find(row => row.id === existing.petId)?.heroId)) return null;
    const cargo = (roster.cargo ?? []).filter(row => row.entryId !== target);
    if (mode === null) return {...next,cargo};
    const {quantity,stackSize,slotsPerStack} = action;
    const oldPet=roster.pets?.find(row=>row.id===existing?.petId);
    if(oldPet?.stashId&&action.petId!==oldPet.id)return null;
    if (quantity > cargoEntry.quantity) return null;
    if (action.petId) {
      const pet = roster.pets?.find(row => row.id === mode);
      if (!pet || pet.stamina === 0 || !canManage(pet.heroId)) return null;
      if(pet.stashId && cargoEntry.holder!==pet.stashId) return null;
      cargo.push({entryId:target,petId:mode,quantity,stackSize,slotsPerStack});
      const before = cargoWeight(mode,0,roster.cargo,inventory);
      const after = cargoWeight(mode,0,cargo,inventory);
      return after > before && after > itemSlots(pet,roster) ? null : {...next,cargo};
    }
    const vehicle = roster.vehicles.find(row => row.id === mode);
    if (!vehicle || vehicle.stamina === 0) return null;
    cargo.push({entryId:target,vehicleId:mode,quantity,stackSize,slotsPerStack});
    const before = cargoWeight(vehicle.id,vehicle.cargoSlots,roster.cargo,inventory);
    const after = cargoWeight(vehicle.id,vehicle.cargoSlots,cargo,inventory);
    const state = vehicleCapacity(vehicle, {...roster,cargo}, inventory);
    if (after === undefined || (after > before && state.overload !== 0n)) return null;
    return {...next,cargo};
  }
  const current = roster.members.find(member => member.heroId === target);
  const members = roster.members.filter(member => member !== current);
  if (mode === null) return {...next,members};
  const member = memberOf(target,mode,vehicleId,vehicleId);
  if (member.petId && current?.petId !== member.petId) {
    const mount = roster.pets?.find(pet => pet.id === member.petId);
    if (!mount || mount.heroId !== target || mount.vehicleId || mount.stamina === 0 ||
        !crowsPetCanRide(mount.type) ||
        cargoWeight(mount.id,0,roster.cargo,inventory) + BigInt(mountedHeroSlots) > BigInt(itemSlots(mount,{...roster,members}))) return null;
  }
  if (member.vehicleId && (current?.vehicleId !== vehicleId || current.mode !== mode)) {
    const vehicle = roster.vehicles.find(entry => entry.id === vehicleId);
    if (!vehicle || vehicleSpeed(vehicle,roster) === undefined) return null;
    if (vehicleCapacity(vehicle,roster,inventory).overload !== 0n) return null;
    const capacity = vehicleCapacity(vehicle,{...roster,members},inventory);
    if (mode === 'driver' && capacity.driverOccupied) return null;
    if (mode === 'passenger' && capacity.passengers >= capacity.places) return null;
  }
  return {...next,members:[...members,member]};
}

export function rosterView(roster = emptyRoster, cards, master = false, inventory, stores = [{id:'shared'}]) {
  const allowed = new Set(cards.map(card => card.id));
  const visibleStores=new Set(stores.map(s=>s.id));
  const stock = (inventory?.entries ?? []).filter(row => (allowed.has(row.holder) || visibleStores.has(row.holder)) &&
    (row.quantity > 0 || (roster.cargo ?? []).some(load => load.entryId === row.id)));
  const readableStock = new Set(stock.map(row => row.id));
  const cargo = (roster.cargo ?? []).filter(load => readableStock.has(load.entryId) &&
      (!load.petId || roster.pets?.some(pet => pet.id === load.petId && (master || allowed.has(pet.heroId)) && (!pet.stashId||visibleStores.has(pet.stashId)))));
  const visibleLoadIds = new Set(cargo.map(load=>load.entryId));
  return {
    ...(master && {passengerSlots:roster.passengerSlots}),
    petSheets:(roster.pets??[]).filter(pet=>allowed.has(pet.heroId)&&(!pet.stashId||visibleStores.has(pet.stashId))).map(pet=>{
      const {id,heroId,type,label,stamina,stashId,vehicleId}=pet;
      const visibleStash=stashId&&stores.some(store=>store.id===stashId);
      const cargoLoads=(roster.cargo??[]).filter(load=>load.petId===id).flatMap(load=>{
        const entry=inventory?.entries.find(row=>row.id===load.entryId);
        if(!entry||!(master||(!stashId&&readableStock.has(entry.id))||(visibleStash&&entry.holder===stashId)))return [];
        return [{id:entry.id,name:entry.name,quantity:Math.min(load.quantity,entry.quantity),
          ...(entry.gear?.catalogue&&{catalogue:entry.gear.catalogue}),
          ...(entry.gear&&{gear:{...entry.gear}}),...(entry.dungeonFind&&{dungeonFind:master?entry.dungeonFind:publicDungeonFind(entry.dungeonFind)})}];
      });
      return {id,heroId,type,label,stamina,...((!stashId||visibleStash)&&{cargoLoads,
        cargoUsed:visibleCargoSlots(cargoWeight(id,0,roster.cargo,inventory)),cargoCapacity:itemSlots(pet,roster)}),
        ...(visibleStash&&{stashId}),
        ...(stashId&&!visibleStash&&{locationUnavailable:true}),
        ...(vehicleId||(roster.members??[]).some(row=>row.petId===id)
          ?{moveLocked:true}:{})};
    }),
    members:roster.members.filter(member => allowed.has(member.heroId)).map(member => {
      const pet = (roster.pets ?? []).find(row => row.id === member.petId&&!row.stashId);
      const vehicle = roster.vehicles.find(row => row.id === member.vehicleId);
      const foot = crowsWalkingSpeed(cards.find(card => card.id === member.heroId)?.crow);
      const speed = vehicle ? vehicleSpeed(vehicle,roster) : pet && pet.stamina > 0 ? crowsPetCatalog[pet.type].speed
        : member.mode === 'foot' ? foot : undefined;
      return {...member,...(speed !== undefined && {speed})};
    }),
    ...(roster.pets?.length && {pets:roster.pets.filter(pet => !pet.stashId&&(master || allowed.has(pet.heroId))).map(pet => ({
      ...pet,freeSlots:Math.max(0,itemSlots(pet,roster)-visibleCargoSlots(cargoWeight(pet.id,0,roster.cargo,inventory))),
      mountable:!pet.vehicleId && pet.stamina > 0 && crowsPetCanRide(pet.type)
    }))}),
    cargoStock:stock.filter(row=>allowed.has(row.holder)||row.holder==='shared').map(({id,name,quantity,gear,holder})=>({id,name,quantity,holder,
      ...(gear&&{stackSize:gear.stack??1,slotsPerStack:gear.width??1}),
      ...(gear?.itemId&&{gear:{itemId:gear.itemId}}),
      ...(visibleLoadIds.has(id)&&gear?.catalogue&&{catalogue:gear.catalogue})})),
    cargo,
    vehicles:roster.vehicles.map(vehicle => {
      const capacity = vehicleCapacity(vehicle, roster, inventory);
      const speed = vehicleSpeed(vehicle,roster);
      return {id:vehicle.id,type:vehicle.type,label:vehicle.label,driverOccupied:capacity.driverOccupied,
        ...(vehicle.stamina === 0 && {unavailable:true}),
        ...(speed !== undefined && {speed}),
        ...(capacity.places !== undefined && {freeSeats:Math.max(0,capacity.places-capacity.passengers)}),
        ...(capacity.overload > 0n && {overloaded:true,...(master && {overloadSlots:capacity.overload.toString()})}),
        ...(master && {stamina:vehicle.stamina ?? crowsVehicleCatalog[vehicle.type].stamina,
          cargoSlots:visibleCargoSlots(capacity.cargo),passengers:capacity.passengers})};
    })
  };
}
