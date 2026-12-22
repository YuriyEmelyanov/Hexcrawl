export type CrowItemDisplay = {id?:string;kind:string;type:string;icon:string;short?:string;effect?:unknown};
export function crowItemView(row: object, ru: boolean): CrowItemDisplay;
export function createCrowItemIcon(view: CrowItemDisplay): SVGSVGElement;
export function isCrowRasterArtId(id: unknown): boolean;
export function crowItemArtSource(view: CrowItemDisplay): string;
