import type {HeroCard, CrowSheetChange} from '../../src/vttHeroCards';
export function crowSheetChanges(baseline: Pick<HeroCard,'name' | 'description' | 'crow'>, draft: Pick<HeroCard,'name' | 'description' | 'crow'>): CrowSheetChange;
export type CrowSaveIntent = {key:string; revision:number; id:string};
export function crowSaveIntent(pending:CrowSaveIntent | undefined,id:string,revision:number,changes:CrowSheetChange): CrowSaveIntent;
export function bindCrowInline(form:HTMLFormElement,getModel:()=>undefined|{id:string;revision:number;ru:boolean;value:(path:string)=>unknown;
  allowed:(id:string)=>boolean; cancel?:(path:string,value:unknown)=>void; change?:(path:string,value:unknown)=>CrowSheetChange;
  send:(id:string,intent:CrowSaveIntent,changes:import('../../src/vttHeroCards').CrowSheetChange)=>Promise<boolean|undefined>}):{refresh():void;dispose():void};
export function crowInlineValue(card:HeroCard,path:string):unknown;
export function crowInlineChange(card:HeroCard,profile:HeroCard['crow'],path:string,value:unknown):CrowSheetChange;
