export const crowsVehicleCatalog = {
  cart: {name:{ru:'Повозка',en:'Cart'}, price:1000, stamina:25, size:'Large', slots:250, draftUnits:1},
  wagon: {name:{ru:'Фургон',en:'Wagon'}, price:5000, stamina:50, size:'Large', slots:725, draftUnits:2},
  'freight-wagon': {name:{ru:'Грузовая повозка',en:'Freight Wagon'}, price:15000, stamina:75, size:'Huge', slots:1500, draftUnits:4},
  canoe: {name:{ru:'Каноэ',en:'Canoe'}, price:250, stamina:15, size:'Large', slots:20, speed:5},
  rowboat: {name:{ru:'Вёсельная лодка',en:'Rowboat'}, price:500, stamina:25, size:'Large', slots:30, speed:5},
  keelboat: {name:{ru:'Килевая лодка',en:'Keelboat'}, price:15000, stamina:50, size:'Huge', slots:500, speed:5}
} as const;

export type CrowsVehicleType = keyof typeof crowsVehicleCatalog;
export const defaultPassengerSlots = 10;

export function isCrowsVehicleType(value: unknown): value is CrowsVehicleType {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(crowsVehicleCatalog, value);
}

function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

export function passengerCapacity(slots: unknown, cargo: unknown, perPassenger: unknown) {
  if (!isCount(slots) || !isCount(cargo) || !isCount(perPassenger) || perPassenger === 0) return undefined;
  return {places:Math.max(0, Math.floor((slots - cargo) / perPassenger)), cargoFits:cargo <= slots};
}

const draftUnits = {Large:1, Huge:2, 'Holy Shit':8} as const;
type DraftAnimal = {size:string; speed?:number};

export function crowsVehicleSpeed(type:CrowsVehicleType, animals:readonly DraftAnimal[]) {
  const descriptor = crowsVehicleCatalog[type];
  if ('speed' in descriptor) return descriptor.speed;
  let units = 0;
  let slowest = Number.POSITIVE_INFINITY;
  for (const animal of animals) {
    if (!Object.prototype.hasOwnProperty.call(draftUnits, animal.size) || !isCount(animal.speed)) return undefined;
    units += draftUnits[animal.size as keyof typeof draftUnits];
    slowest = Math.min(slowest, animal.speed);
  }
  return units >= descriptor.draftUnits ? slowest : undefined;
}
