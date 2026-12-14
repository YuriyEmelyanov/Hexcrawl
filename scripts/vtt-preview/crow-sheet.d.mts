import type {InventoryRow} from './inventory-ui.mjs';
import type {Crow} from '../../src/crowsHero';

export function createCrowSheet(host: HTMLElement, ru: boolean): {
  load(crow: Crow | undefined, rows: InventoryRow[]): void;
  setStock(rows: InventoryRow[]): void;
  setDisabled(disabled: boolean): void;
  read(): Crow | undefined;
};
