import type {Crow} from '../../src/crowsHero';
export type Attribute = 'agility'|'mind'|'strength';
export type CrowProgressionInput = {
 totalXP:number; restedXP:number; appliedLevel:number; attributes:Partial<Record<Attribute,number>>;
 knownExpertises:readonly string[]; allExpertises:readonly string[];
};
export type CrowProgressionPlan = {level:number;threshold:number;hasEnoughXP:boolean;afterRest:boolean;canApply:boolean;
 maxEffort:number;maxStaminaGain:number;expertiseChoices:string[];characteristicChoices:Attribute[]};
export type CrowProgressionAction = {op:'establish';level:number}|{op:'record-rest';completed:true}|
 {op:'apply';level:number;expertise?:string;characteristic?:Attribute}|{op:'buy-trait';traitId:string};
export function crowLevelThreshold(level:number): number|undefined;
export function crowEarnedLevel(totalXP:number): number|undefined;
export function planCrowLevel(input:CrowProgressionInput):CrowProgressionPlan|undefined;
export function planCrowCard(profile:Crow):CrowProgressionPlan|undefined;
export function crowProgressionChange(profile:Crow,action:CrowProgressionAction):import('../../src/vttHeroCards').CrowSheetChange|null;
