import type {Crow} from '../../src/crowsHero';

export function createCrowSheet(host: HTMLElement, ru: boolean): {
  load(crow?: Crow): void;
  setDisabled(disabled: boolean): void;
  read(): Crow | undefined;
};
