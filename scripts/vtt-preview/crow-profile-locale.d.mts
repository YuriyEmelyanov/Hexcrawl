import type {Crow} from '../../src/crowsHero';
export const generatedProfileMask: number;
export function generatedProfileBit(field:string): number;
export const crowFeatures: [string,string][];
export const crowRelationships: [string,string][];
export const crowBenefits: [string,string][];
export function localCrowProfile(crow:Crow | undefined,field:string,ru:boolean): Crow[string];
export function keepCrowProfileSource(previous:Crow | undefined,next:Crow,edited:Iterable<string>): void;
