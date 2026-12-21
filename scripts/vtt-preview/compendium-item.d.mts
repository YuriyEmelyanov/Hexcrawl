type ItemMode = 'classic' | 'crows';
type Locale = 'ru' | 'en';
export function compendiumItem(id: string, mode: ItemMode, language: Locale): {
  id:string; title:string; type:string; art:()=>SVGSVGElement; description?:string; fields:string[];
} | undefined;
export function createCompendiumItemDetail(id: string, mode: ItemMode, language: Locale): HTMLElement | undefined;
