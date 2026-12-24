export type ClassicCreature = {id:string;category:'human'|'animal'|'monster';size:number;token:string;name:{en:string;ru:string};description:{en:string;ru:string}};
export const classicCreatureCatalog:ReadonlyArray<ClassicCreature>;
export function getClassicCreature(id:unknown):ClassicCreature|undefined;
export function creatureAppearance(profile:unknown):{en:string;ru:string};
