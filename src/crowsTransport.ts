export const crowsVehicleCatalog = {
  cart: {name:{ru:'Повозка',en:'Cart'}, price:1000, stamina:25, size:'Large', slots:250, draftUnits:1},
  wagon: {name:{ru:'Фургон',en:'Wagon'}, price:5000, stamina:50, size:'Large', slots:725, draftUnits:2},
  'freight-wagon': {name:{ru:'Грузовая повозка',en:'Freight Wagon'}, price:15000, stamina:75, size:'Huge', slots:1500, draftUnits:4},
  canoe: {name:{ru:'Каноэ',en:'Canoe'}, price:250, stamina:15, size:'Large', slots:20, speed:5},
  rowboat: {name:{ru:'Вёсельная лодка',en:'Rowboat'}, price:500, stamina:25, size:'Large', slots:30, speed:5},
  keelboat: {name:{ru:'Килевая лодка',en:'Keelboat'}, price:15000, stamina:50, size:'Huge', slots:500, speed:5}
} as const;

export const crowsPetCatalog = {
  // Ordinary companions reuse the PT3 animal profiles in the bestiary; they
  // are not mounts or draft animals. Their canonical slots/speed/stamina
  // come from the same existing profile used by their battle token.
  dog:{name:{ru:'Собака',en:'Dog'},size:'Medium',stamina:9,speed:7,slots:1,ordinary:true},
  cat:{name:{ru:'Кошка',en:'Cat'},size:'Tiny',stamina:4,speed:5,slots:1,ordinary:true},
  goat:{name:{ru:'Коза',en:'Goat'},size:'Medium',stamina:8,speed:5,slots:2,ordinary:true},
  wolf:{name:{ru:'Волк',en:'Wolf'},size:'Medium',stamina:10,speed:7,slots:5,ordinary:true},
  camel:{name:{ru:'Верблюд',en:'Camel'},size:'Large',stamina:15,speed:8,slots:10,draftSlots:0},
  donkey:{name:{ru:'Осёл',en:'Donkey'},size:'Medium',stamina:5,speed:6,slots:10},
  elephant:{name:{ru:'Слон',en:'Elephant'},size:'Huge',stamina:25,speed:5,slots:25,draftSlots:15},
  'draft-horse':{name:{ru:'Тягловая лошадь',en:'Draft horse'},size:'Large',stamina:10,speed:8,slots:15,draftSlots:5},
  'riding-horse':{name:{ru:'Верховая лошадь',en:'Riding horse'},size:'Large',stamina:15,speed:10,slots:10,draftSlots:0},
  'war-horse':{name:{ru:'Боевая лошадь',en:'War horse'},size:'Large',stamina:20,speed:8,slots:10,draftSlots:0},
  mule:{name:{ru:'Мул',en:'Mule'},size:'Large',stamina:10,speed:7,slots:10,draftSlots:0},
  ox:{name:{ru:'Вол',en:'Ox'},size:'Large',stamina:20,speed:5,slots:20,draftSlots:10}
} as const;

export type CrowsPetType = keyof typeof crowsPetCatalog;
export const mountedHeroSlots = 6;
export const crowsPetCanRide = (type:CrowsPetType) => {
  const descriptor=crowsPetCatalog[type];
  return Boolean(descriptor && !('ordinary' in descriptor) && descriptor.size !== 'Medium');
};
export const crowsPetProfileId = (type:CrowsPetType):string => ({
  'riding-horse':'horse-riding','war-horse':'horse-war','draft-horse':'horse-draft'
} as Partial<Record<CrowsPetType,string>>)[type]??type;
export const isCrowsPetType = (value:unknown): value is CrowsPetType =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(crowsPetCatalog,value);

export type CrowsVehicleType = keyof typeof crowsVehicleCatalog;
export const defaultPassengerSlots = 10;

export function isCrowsVehicleType(value: unknown): value is CrowsVehicleType {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(crowsVehicleCatalog, value);
}

function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

export function crowsWalkingSpeed(profile: Record<string,unknown> | undefined) {
  const speed = profile?.speed;
  if (!isCount(speed)) return undefined;
  let occupiedWounds = 0;
  for (let slot = 1; slot <= 10; slot++) {
    if (typeof profile?.['slotEntry'+slot] === 'string' && Number(profile?.['wound'+slot]) > 0) occupiedWounds++;
  }
  return Math.max(0,speed-occupiedWounds);
}

export function passengerCapacity(slots: unknown, cargo: unknown, perPassenger: unknown) {
  if (!isCount(slots) || !isCount(cargo) || !isCount(perPassenger) || perPassenger === 0) return undefined;
  return {places:Math.max(0, Math.floor((slots - cargo) / perPassenger)), cargoFits:cargo <= slots};
}

export function passengerOverload(slots: unknown, cargo: unknown, perPassenger: unknown, passengers: unknown) {
  const cargoSlots = typeof cargo === 'bigint' ? cargo : isCount(cargo) ? BigInt(cargo) : undefined;
  if (!isCount(slots) || cargoSlots === undefined || cargoSlots < 0n ||
      !isCount(perPassenger) || perPassenger === 0 || !isCount(passengers)) return undefined;
  const excess = cargoSlots + BigInt(passengers) * BigInt(perPassenger) - BigInt(slots);
  return excess > 0n ? excess : 0n;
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
