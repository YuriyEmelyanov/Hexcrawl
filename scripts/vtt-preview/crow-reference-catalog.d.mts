import type {backgrounds} from './crow-pt3.mjs';
import type {CrowPT3BaseItem} from './crow-pt3-base-items.mjs';
import type {ReferenceLibrary} from '../vtt-static/reference-library.mjs';

export const crowPT3TableIds: Readonly<{
  backgrounds: 'crow-pt3-backgrounds'; expertises: 'crow-pt3-expertises';
  benefits: 'crow-pt3-npc-benefits'; starterTraits: 'crow-pt3-starter-traits'; starterItems:'crow-pt3-starter-items';
}>;
export const crowPT3TableSources: Readonly<Record<typeof crowPT3TableIds[keyof typeof crowPT3TableIds],
  Readonly<{edition:'PT3'; book:'rules'|'characters'|'inventory'; firstPage:number; lastPage:number}>>>;
type DeepReadonly<T> = T extends object ? {readonly [K in keyof T]: DeepReadonly<T[K]>} : T;
export function crowPT3BackgroundForDice(first: number, second: number, lang?: 'ru'|'en'):
  {id:string; text:string; first:number; second:number; definition:DeepReadonly<typeof backgrounds[number]>}|undefined;
export function crowPT3ReferenceLibrary(lang?: 'ru'|'en'): ReferenceLibrary;
export function crowPT3LookupRows(tableId: string, lang?: 'ru'|'en'): Array<{id:string; text:string}>;

export function crowPT3ItemSource(id:string,lang?:'ru'|'en'): {id:string;book:'characters'|'inventory';name:string;page:number;regions?:[number,number,number,number][]}|undefined;

export function crowPT3ItemText(item: Readonly<CrowPT3BaseItem>, lang: 'ru'|'en'): string;
