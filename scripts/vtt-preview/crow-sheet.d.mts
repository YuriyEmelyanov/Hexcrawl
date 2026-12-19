import type {InventoryRow} from './inventory-ui.mjs';
import type {Crow} from '../../src/crowsHero';

export type CrowVillage = {id:string; name:string; q:number; r:number};

export function focusCrowName(name: HTMLInputElement, trigger: HTMLButtonElement): void;

export function createCrowSheet(host: HTMLElement, ru: boolean): {
  load(crow: Crow | undefined, rows: InventoryRow[], villageName?: string, preserveView?: boolean): void;
  setVillageName(name?: string, readOnly?: boolean): void;
  setVillages(choices: CrowVillage[], open?: (village: CrowVillage) => void): void;
  setStock(rows: InventoryRow[]): void;
  setConfirmed(profile: Crow | undefined): void;
  setMove(handler?: (entry:string,from:number,to:number) => Promise<boolean | undefined>): void;
  setDisabled(disabled: boolean): void;
  read(): Crow | undefined;
};
