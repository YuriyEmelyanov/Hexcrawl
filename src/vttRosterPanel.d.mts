import type {CrowsVehicleType} from './crowsTransport';
export type RosterView = {
  passengerSlots?: number;
  members: {heroId:string; mode:'foot'|'driver'|'passenger'|'unassigned'; vehicleId?:string}[];
  vehicles: {id:string; type:CrowsVehicleType; label:string; freeSeats?:number; driverOccupied:boolean}[];
};
export type RosterAction = {requestId:string} & (
  {kind:'roster-add-vehicle'; vehicleType:CrowsVehicleType} |
  {kind:'roster-set-member'; heroId:string; mode:'foot'|'driver'|'passenger'|'unassigned'|null; vehicleId?:string} |
  {kind:'roster-set-passenger-slots'; passengerSlots:number}
);
export function createRosterPanel(toggleHost:HTMLElement,host:HTMLElement,send:(action:RosterAction)=>Promise<boolean|undefined>,
  language:'ru'|'en'): {
  update(model?:{roster:RosterView; cards:{id:string; name:string}[]; disabled:boolean}):void;
  dispose():void;
};
