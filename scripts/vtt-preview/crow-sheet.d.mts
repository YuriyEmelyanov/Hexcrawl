import type {InventoryAction,InventoryRow} from './inventory-ui.mjs';
import type {Crow} from '../../src/crowsHero';

export type CrowVillage = {id:string; name:string; q:number; r:number};

export function focusCrowName(name: HTMLInputElement, trigger: HTMLButtonElement): void;

export function createCrowSheet(host: HTMLElement, ru: boolean): {
  load(crow: Crow | undefined, rows: InventoryRow[], villageName?: string, preserveView?: boolean): void;
  setVillageName(name?: string, readOnly?: boolean): void;
  setVillages(choices: CrowVillage[], open?: (village: CrowVillage) => void): void;
  setStock(rows: InventoryRow[]): void;
  setConfirmed(profile: Crow | undefined): void;
  setInventory(model?: {id:string; rows:InventoryRow[]; stores:import('../../src/expedition').Stash[];
    heroes:{id:string;name:string;crow?:Crow}[]; links?:{id:string;title:string}[]; act:(action:InventoryAction)=>Promise<boolean|undefined>; revision:number}):void;
  setDisabled(disabled: boolean): void;
  read(): Crow | undefined;
};
