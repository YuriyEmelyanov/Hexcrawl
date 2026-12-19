export type CrowExpertiseGroup = 'general' | 'spell' | 'weapon';
export type CrowCatalogueEntry<Group extends string> = Readonly<{
 id:string; group:Group; label:Readonly<{en:string;ru:string}>; aliases:ReadonlyArray<string>;
 source:Readonly<{edition:'PT3';book:'rules'|'characters';page:number}>;
}>;
export const crowExpertiseGroups: Readonly<Record<CrowExpertiseGroup,Readonly<{en:string;ru:string}>>>;
export const crowExpertises: ReadonlyArray<CrowCatalogueEntry<CrowExpertiseGroup>>;
export const crowNpcBenefits: ReadonlyArray<CrowCatalogueEntry<'npc-benefit'>>;
export function crowExpertise(value:unknown): CrowCatalogueEntry<CrowExpertiseGroup>|undefined;
export function crowNpcBenefit(value:unknown): CrowCatalogueEntry<'npc-benefit'>|undefined;
export function crowExpertiseParts(text:unknown): {raw:string;entry:CrowCatalogueEntry<CrowExpertiseGroup>|undefined}[];
export const backgrounds: {name:string; boost:string[]; stamina:number; trait:string; skills:string;
 expertiseIds:string[]; canonicalSkills:string; kit:[string,number][]}[];
