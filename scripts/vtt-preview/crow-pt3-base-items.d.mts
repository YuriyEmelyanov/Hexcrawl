export type CrowPT3BaseItem = {
  id:string; en:string; ru:string; kind:string; page:number; partType?:string; materialType?:string; artId?:string;
  region?:readonly [number,number,number,number]; sourceBook?:'characters'; stack?:number; slots?:number;
  attack?:string; melee?:number; ranged?:number; rank?:number; school?:string; timing?:'Act'|'Man'|'Attk';
  usageDice?:number; price?:number; defense?:number; brief?:readonly [string,string];
};
export const crowPT3BaseItems:readonly Readonly<CrowPT3BaseItem>[];
export const crowPT3CreaturePartItems:readonly Readonly<CrowPT3BaseItem>[];
export const crowPT3LooseGoldItem:Readonly<CrowPT3BaseItem>;
export const crowPT3InventoryItems:readonly Readonly<CrowPT3BaseItem>[];
export function crowPT3BaseItemById(id:string|undefined):Readonly<CrowPT3BaseItem>|undefined;

export function crowItemNames(item:Pick<CrowPT3BaseItem,"id"|"ru"|"en">):string[];
