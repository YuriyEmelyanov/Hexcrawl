import type {CrowCoinLot} from './inventory-ui.mjs';
import type {Crow} from '../../src/crowsHero.ts';
export type PortableLegacy = {schema:'hexcrawl-hero-cards'; version:1; cards:[{name:string;description:string}]};
export type PortableHero = {
  schema:'hexcrawl-crows-hero'; version:1; edition:'PT3';
  hero:{name:string;description:string;crow:Crow};
  items:{id:string;name:string;quantity:number;gear?:{width:number;stack:number;coinPurse?:true;catalogue?:string};containedIn?:string;equipment?:'armor'|'wearable';coinLots?:CrowCoinLot[];rationUnits?:number[]}[];
  pets:{id:string;type:string;label:string;stamina:number;vehicleId?:string}[];
  vehicles?:{id:string;type:string;label:string;stamina?:number;cargoSlots?:number}[];
  cargo:{entryId:string;petId?:string;vehicleId?:string;quantity:number;stackSize:number;slotsPerStack:number}[];
  companions?:{id:string;type:'Dog'|'Goat';name:string}[];
};
export function readCrowPortable(value:unknown):PortableHero|null;
export function remapCrowPortable(value:unknown,createId?:()=>string):PortableHero|null;
