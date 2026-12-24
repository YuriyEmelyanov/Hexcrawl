import type {Crow} from '../../src/crowsHero';
export type CrowTrait={id:string;tree:string;page:number;position:number;cost:number;label:{en:string;ru:string};description:{en:string;ru:string};connected:readonly string[]};
export type CrowTraitTree={id:string;label:{en:string;ru:string};page:number;traits:readonly CrowTrait[];edges:readonly number[][];lines:readonly number[][]};
export const crowTraitTrees:readonly CrowTraitTree[];
export function crowTrait(id:unknown):CrowTrait|undefined;
export function crowTraitTree(id:unknown):CrowTraitTree|undefined;
export function crowStarterTrait(crow:Crow|undefined):CrowTrait|undefined;
export function crowOwnedTraits(crow:Crow|undefined):CrowTrait[];
export function crowTraitSpend(crow:Crow|undefined):{total:number;spent:number;available:number;restedAvailable:number};
export function readCrowTraitPurchases(crow:Crow):boolean;
export function crowTraitEligibility(crow:Crow|undefined,id:unknown):'invalid'|'owned'|'connection'|'xp'|'rest'|'available';
export function crowPurchaseTrait(crow:Crow,id:unknown):import('../../src/vttHeroCards').CrowSheetChange|null;

export function crowBowRangeTraits(crow:Crow|undefined,weapon:{id:string}|undefined,mode:string|undefined):CrowTrait[];
