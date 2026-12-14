import type {Crow} from '../../src/crowsHero';

export function createCrowSheet(host: HTMLElement, ru: boolean): {
  load(crow?: Crow): void;
  setStock(rows: {id:string; name:string; quantity:number}[]): void;
  setDisabled(disabled: boolean): void;
  read(): Crow | undefined;
};
