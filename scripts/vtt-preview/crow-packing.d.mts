import type {Asset,Stash} from '../../src/expedition';
export function crowStoreLabel(store:Pick<Stash,'id'|'name'|'home'|'legacyShared'|'thrownWeapons'|'location'|'remote'>,ru:boolean):string;
export function crowStoreContents(assets:Asset[],storeId:string):Asset[];
export function localCrowStock(row:{name:string;catalogue?:string;gear?:{catalogue?:string}},ru:boolean):string;

export function displayedRationAmount(row:{quantity:number,rationUnits?:number[]}):number;
export function formatRationAmount(n:number):string;
