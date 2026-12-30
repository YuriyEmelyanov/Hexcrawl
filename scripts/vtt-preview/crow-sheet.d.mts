import type {InventoryAction,InventoryRow} from './inventory-ui.mjs';
import type {Crow} from '../../src/crowsHero';

export type CrowPetSheetAction = ({kind:'expedition';op:'move';asset:string;holder:string}
  | Pick<Extract<import('../../src/vttRosterPanel.mjs').RosterAction,{kind:'roster-set-pet-stamina'}>,'kind'|'petId'|'stamina'>
  | Pick<Extract<import('../../src/vttRosterPanel.mjs').RosterAction,{kind:'roster-add-pet'}>,'kind'|'heroId'|'petType'|'label'>
  | Extract<import('../../src/vttRosterPanel.mjs').RosterAction,{kind:'roster-set-cargo'|'roster-transfer-stash-cargo'|'roster-add-vehicle'|'roster-set-vehicle-owner'|'roster-set-vehicle-stash'}>)
  & {requestId:string;revision:number};
export type CrowVillage = {id:string; name:string; names?:{ru?:string;en?:string}; q:number; r:number};

export function readCrowHeroFile(file:File|undefined):Promise<unknown>;
export function focusCrowName(name: HTMLInputElement, trigger: HTMLButtonElement): void;

export function createCrowSheet(host: HTMLElement, ru: boolean): {
  load(crow: Crow | undefined, rows: InventoryRow[], villageName?: string, preserveView?: boolean, description?:string): void;
  setVillageName(name?: string, readOnly?: boolean): void;
  setNpcContact(contact?: import('../../src/VttVillageNpcs').VillageNpcContact, open?:(contact:import('../../src/VttVillageNpcs').VillageNpcContact)=>void):void;
  setVillages(choices: CrowVillage[], open?: (village: CrowVillage) => void, currentSelection?:string): void;
  setActionResult(record?:import('../../src/vttChat').CrowItemActivationRecord,openChat?:()=>void):void;
  setStock(rows: InventoryRow[]): void;
  setConfirmed(profile: Crow | undefined, description?:string): void;
  openStore(storeId:string):boolean;
  identitySlot:HTMLElement;
  folio(existing:boolean):void;
  setSection(next:string):void;
  setInventory(model?: {id:string; rows:InventoryRow[]; stores:import('../../src/expedition').Stash[]; assets:import('../../src/expedition').Asset[];
    heroes:{id:string;name:string;crow?:Crow}[]; tradeRecipients?:{id:string;playerId:string;playerName:string;heroName:string}[]; roster?:import('../../src/vttRosterPanel.mjs').RosterView; links?:{id:string;title:string}[]; act:(action:InventoryAction)=>Promise<boolean|undefined>; petAct?:(action:CrowPetSheetAction)=>Promise<boolean|undefined>; stashAct?:(action:import('../../src/expedition').StashAction)=>Promise<boolean|undefined>; master?:boolean; dungeonInside?:boolean; dungeonLights?:{dungeonId:string;rows:{id:string;holder:string;lit:boolean;remaining:number;canRefuel:boolean}[]}; lightAct?:(action:{kind:'dungeon';op:'light'|'douse'|'refuel';dungeonId:string;entryId:string;revision:number})=>Promise<boolean|undefined>; revision:number}):void;
  setReferenceAction(act?:(referenceId:string)=>Promise<boolean|undefined>):void;
  setProgression(act?:(action:import('../../src/crowsAdvancement').CrowProgressionAction)=>Promise<boolean|undefined>):void;
  setDisabled(disabled: boolean,inlineAllowed?:boolean): void;
  inlineChange(card: import('../../src/vttHeroCards').HeroCard,path:string,value:unknown): import('../../src/vttHeroCards').CrowSheetChange;
  read(): Crow | undefined;
};
