export type ClassicInventoryEntry={id:string;name:string;holder:string;quantity:number;definitionId?:string;worn?:true};
export type ClassicInventoryHolder={id:string;name:string;owner?:string;kind:'pack'|'stash'|'pet';legacyShared?:boolean;remote?:boolean;location?:{q:number;r:number};creatureId?:string;mountSeats?:number;slotCount:number;
  slots:{slot:number;entry:ClassicInventoryEntry}[]};
export function classicSlotCapacity(holder:ClassicInventoryHolder):{used:number;free:number;total:number};
export function classicSelectionEntry(holders:ClassicInventoryHolder[]|undefined,selection:{id:string;holder:string;slot:number}|undefined):ClassicInventoryEntry|undefined;
export type ClassicExpeditionAction =
  {op:'store';storeId:string;hero:string;name:string}|
  {op:'add';holder:string;type:'pet';name:string;speed:0;seats:0;creatureId?:string;mountSeats?:number}|
  {op:'pet-profile';asset:string;creatureId:string;mountSeats:number}|
  {op:'move';asset:string;holder:string}|{op:'remove';asset:string};
export type ClassicInventoryAction={requestId:string;revision:number}&(
  {kind:'classic-inventory-resize';holder:string;slot?:number}|
  {kind:'classic-inventory-add';holder:string;slot:number;definitionId:string}|
  {kind:'classic-inventory-add';holder:string;slot:number;name:string;quantity:number}|
  {kind:'classic-inventory-transfer';entryId:string;holder:string;quantity:number}|
  {kind:'inventory-link';entryId:string;cardId:string|null}|
  {kind:'inventory-spend';entryId:string;quantity:number}|
  {kind:'classic-inventory-move';entryId:string;holder:string;slot:number}|
  {kind:'classic-inventory-wear';entryId:string;worn:boolean}|
  {kind:'classic-use-item';entryId:string;language:'ru'|'en'}|
  {kind:'classic-use-item';heroId:string;basicActionId:string;language:'ru'|'en'});
export function mountClassicInventory(host:HTMLElement,makePicker?:(language:'ru'|'en',onPick:(id:string)=>void)=>HTMLDetailsElement):{setSection(next:'play'|'about'|'stashes'|'pets'):void;update(next?:{
  hero:string;master?:boolean;holders:ClassicInventoryHolder[];revision:number;language:'ru'|'en';disabled:boolean;
  submit:(action:ClassicInventoryAction)=>Promise<boolean|undefined>;
  openChat?:()=>void;
  expedition?:(action:ClassicExpeditionAction)=>Promise<boolean|undefined>;
  pick?:(holder:string,slot:number)=>void;
  recipients?:{id:string;name:string}[];links?:{id:string;title:string}[];
}):void};
