export type CrowOpponent = {id:string;name:{en:string;ru:string};category:string;size:number;sizeClass:string;token:string;[key:string]:unknown};
export const crowPT3Opponents:ReadonlyArray<CrowOpponent>;
export function getCrowOpponent(id:string):CrowOpponent|undefined;
export function listCrowOpponents():ReadonlyArray<CrowOpponent>;
