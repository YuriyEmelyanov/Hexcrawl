import type {CrowsVehicleType} from './crowsTransport';
export type RosterView = {
  passengerSlots?: number;
  members: {heroId:string; mode:'foot'|'driver'|'passenger'|'unassigned'; vehicleId?:string}[];
  vehicles: {id:string; type:CrowsVehicleType; label:string; freeSeats?:number; driverOccupied:boolean; cargoSlots?:number}[];
  cargoStock: {id:string; name:string; quantity:number}[];
  cargo: {entryId:string; vehicleId:string; quantity:number; stackSize:number; slotsPerStack:number}[];
};
export type RosterAction = {requestId:string} & (
  {kind:'roster-add-vehicle'; vehicleType:CrowsVehicleType} |
  {kind:'roster-rename-vehicle'; vehicleId:string; label:string} |
  {kind:'roster-remove-vehicle'; vehicleId:string} |
  {kind:'roster-set-member'; heroId:string; mode:'foot'|'driver'|'passenger'|'unassigned'|null; vehicleId?:string} |
  {kind:'roster-set-cargo';entryId:string;vehicleId:null} |
  {kind:'roster-set-cargo';entryId:string;vehicleId:string;quantity:number;stackSize:number;slotsPerStack:number} |
  {kind:'roster-set-passenger-slots'; passengerSlots:number}
);
export function createRosterPanel(toggleHost:HTMLElement,host:HTMLElement,send:(action:RosterAction)=>Promise<boolean|undefined>,
  language:'ru'|'en'): {
  update(model?:{roster:RosterView; cards:{id:string; name:string}[]; disabled:boolean}):void;
  dispose():void;
};
