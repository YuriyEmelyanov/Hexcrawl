import type {CrowCoinLot} from '../scripts/vtt-preview/inventory-ui.mjs';
import type {CrowsPetType,CrowsVehicleType} from './crowsTransport';
export type RosterView = {
  passengerSlots?: number;
  vehicleOwnerChoices?:string[];
  members: {heroId:string; mode:'foot'|'driver'|'passenger'|'mount'|'unassigned'; vehicleId?:string; petId?:string; speed?:number}[];
  vehicles: {id:string; type:CrowsVehicleType; label:string; ownerId?:string;stashId?:string;parked?:true;atBase?:true;locationUnavailable?:true; freeSeats?:number; driverOccupied:boolean; cargoSlots?:number; passengers?:number; overloaded?:boolean; overloadSlots?:string; speed?:number; stamina?:number; unavailable?:boolean}[];
  pets?: {id:string; heroId:string; type:CrowsPetType; label:string; stamina:number; vehicleId?:string; freeSlots:number; mountable:boolean}[];
  petSheets?: {id:string;heroId:string;type:CrowsPetType;label:string;stamina:number;stashId?:string;locationUnavailable?:true;moveLocked?:true;cargoUsed?:number;cargoCapacity?:number;cargoLoads?:{id:string;name:string;quantity:number;catalogue?:string;dungeonFind?:{dungeonId:string;pointId?:string;turn:number;greedEligibility?:'first'|'return'|'unknown'};gear?:{itemId:string;catalogue?:string};coinLots?:CrowCoinLot[];rationUnits?:number[]}[]}[];
  cargoStock: {id:string; name:string; quantity:number; rationUnits?:number[]; holder?:string; stackSize?:number; slotsPerStack?:number; catalogue?:string; gear?:{itemId:string;catalogue?:string}}[];
  cargo: {entryId:string; vehicleId?:string; petId?:string; quantity:number; stackSize:number; slotsPerStack:number}[];
};
export type RosterAction = {requestId:string} & (
  {kind:'roster-add-vehicle'; vehicleType:CrowsVehicleType;ownerId?:string;label?:string} |
  {kind:'roster-set-vehicle-owner';vehicleId:string;ownerId:string} |
  {kind:'roster-set-vehicle-stash';vehicleId:string;stashId:string|null} |
  {kind:'roster-rename-vehicle'; vehicleId:string; label:string} |
  {kind:'roster-remove-vehicle'; vehicleId:string} |
  {kind:'roster-set-member'; heroId:string; mode:'foot'|'driver'|'passenger'|'mount'|'unassigned'|null; vehicleId?:string; petId?:string} |
  {kind:'roster-transfer-pet-cargo';entryId:string;fromPetId:string;petId:string;quantity:number} |
  {kind:'roster-transfer-stash-cargo';entryId:string;petId:string;stashId:string;direction:'load'|'unload';quantity:number} |
  {kind:'roster-set-cargo';entryId:string;vehicleId:null;place?:string} |
  ({kind:'roster-set-cargo';entryId:string;quantity:number;stackSize:number;slotsPerStack:number} &
    ({vehicleId:string;petId?:never} | {petId:string;vehicleId?:never})) |
  {kind:'roster-add-pet';heroId:string;petType:CrowsPetType;label:string} |
  {kind:'roster-set-harness';petId:string;vehicleId:string|null} |
  {kind:'roster-set-vehicle-stamina';vehicleId:string;stamina:number} |
  {kind:'roster-set-pet-stamina';petId:string;stamina:number} |
  {kind:'roster-set-passenger-slots'; passengerSlots:number}
);
export function createRosterPanel(toggleHost:HTMLElement,host:HTMLElement,send:(action:RosterAction)=>Promise<boolean|undefined>,
  language:'ru'|'en'): {
  update(model?:{roster:RosterView; cards:{id:string; name:string}[]; partyHeroes?:{id:string;away:boolean}[]; disabled:boolean}):void;
  dispose():void;
};
