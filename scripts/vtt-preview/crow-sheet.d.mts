import type {InventoryAction,InventoryRow} from './inventory-ui.mjs';
import type {Crow} from '../../src/crowsHero';

export type CrowVillage = {id:string; name:string; names?:{ru?:string;en?:string}; q:number; r:number};

export function readCrowHeroFile(file:File|undefined):Promise<unknown>;
export function focusCrowName(name: HTMLInputElement, trigger: HTMLButtonElement): void;

export function createCrowSheet(host: HTMLElement, ru: boolean): {
  load(crow: Crow | undefined, rows: InventoryRow[], villageName?: string, preserveView?: boolean): void;
  setVillageName(name?: string, readOnly?: boolean): void;
  setVillages(choices: CrowVillage[], open?: (village: CrowVillage) => void): void;
  setStock(rows: InventoryRow[]): void;
  setConfirmed(profile: Crow | undefined): void;
  openStore(storeId:string):boolean;
  descriptionSlot:HTMLElement;
  folio(existing:boolean,description?:HTMLElement|null):void;
  setSection(next:string):void;
  setInventory(model?: {id:string; rows:InventoryRow[]; stores:import('../../src/expedition').Stash[]; assets:import('../../src/expedition').Asset[];
    heroes:{id:string;name:string;crow?:Crow}[]; roster?:import('../../src/vttRosterPanel.mjs').RosterView; links?:{id:string;title:string}[]; act:(action:InventoryAction)=>Promise<boolean|undefined>; revision:number}):void;
  setDisabled(disabled: boolean,inlineAllowed?:boolean): void;
  inlineChange(card: import('../../src/vttHeroCards').HeroCard,path:string,value:unknown): import('../../src/vttHeroCards').CrowSheetChange;
  read(): Crow | undefined;
};
