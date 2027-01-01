import type {DayProcedure} from './crowsProcedure.ts';

export type NavigationRecovery = {serial:number;hero:string;tier:1|2|3;faces:number[];total:number};
export type NavigationPlan = {basis:number;origin:{q:number;r:number};requested:number[];faces:number[];route:number[]};
export type CrowNavigation = {lost:boolean;sinceSerial:number;recovery?:NavigationRecovery;plan?:NavigationPlan;reason?:'map'|'landmark'|'npc'|'gm'|'end'|'start'|'correction'};
export type CrowNavigationView = Omit<CrowNavigation,'plan'> & {plan?:NavigationPlan & {valid:boolean}};

// A Guide's *actual* task at the beginning of a lost day is Back on Track.
// Keep the original assignment for the guest's planning interface. The
// private check does not imply a public change in their role or modifiers.
export const privateGuideOnly=(nav:CrowNavigation|undefined,p:DayProcedure) =>
 !!nav && (nav.recovery?.serial===p.serial || nav.lost&&nav.sinceSerial<p.serial);

// Canonical map is point-up, so NW and NE tie for northernmost. Choose NW
// as one; the following neighbors are clockwise. Display rotation must not
// change the result of a world-space roll.
export const lostDirection=(face:number)=>[2,1,0,5,4,3][face-1];
export const navigationDirections=['E','NE','NW','W','SW','SE'] as const;


export type NavigationHex={q:number;r:number};
const actualVectors=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]] as const;
export const navigationHexKey=(h:NavigationHex)=>h.q+','+h.r;
export function navigationPath(origin:NavigationHex,route:number[]):NavigationHex[]{
 const points=[origin];
 for(const direction of route){
  const vector=actualVectors[direction];if(!vector)break;
  const last=points[points.length-1];points.push({q:last.q+vector[0],r:last.r+vector[1]});
 }
 return points;
}
// Drafts are local to the Ref. A different proposal, position, map/room, or
// actual procedure day invalidates them; an unrelated public update does not.
export function privateRouteBasis(room:string|undefined,routeBasis:number|undefined,mapVersion:string|undefined,origin:NavigationHex|undefined|null,requested:number[],sinceSerial:number|undefined,daySerial:number|undefined){
 return room&&Number.isSafeInteger(routeBasis)&&origin&&requested.length&&sinceSerial!==undefined&&Number.isSafeInteger(daySerial)?JSON.stringify([room,routeBasis,mapVersion,origin.q,origin.r,requested,sinceSerial,daySerial]):undefined;
}
export function navigationChoices(origin:NavigationHex,route:number[],limit:number,existing:(key:string)=>boolean){
 if(route.length>=Math.min(128,limit))return [];
 const path=navigationPath(origin,route);if(path.length!==route.length+1||!path.every(h=>existing(navigationHexKey(h))))return [];
 const end=path[path.length-1];
 return actualVectors.flatMap(([dq,dr],direction)=>{const position={q:end.q+dq,r:end.r+dr};return existing(navigationHexKey(position))?[{direction,position}]:[]});
}
export function validNavigationDraft(origin:NavigationHex,route:number[],limit:number,existing:(key:string)=>boolean){
 const path=navigationPath(origin,route);
 return route.length>0&&route.length<=Math.min(limit,128)&&path.length===route.length+1&&path.every(h=>existing(navigationHexKey(h)));
}
