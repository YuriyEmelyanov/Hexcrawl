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
