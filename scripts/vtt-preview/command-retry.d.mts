import type {Journey} from '../../src/expedition';
export function isCrowTrackCommand(a:unknown):boolean;
export function canRetryCrowTrack(a:unknown,before?:Journey,after?:Journey):boolean;
export function isCrowRoleCommand(a:unknown):boolean;
export function canRetryCrowRole(a:unknown,before?:Journey,after?:Journey):boolean;
export function crowRoleSatisfied(a:unknown,before?:Journey,after?:Journey):boolean;
export function canRetryResolveAll(a:unknown,before?:Journey,after?:Journey):boolean;
export function isRouteCommand(a:unknown):boolean;
export function canRetryRoute(a:unknown,before:unknown,after:unknown):boolean;

export function isCrowRestRequest(a:unknown):boolean;
export function canRetryCrowRestRequest(a:unknown,before?:Journey,after?:Journey):boolean;

export function restRequestSatisfied(a:unknown,before?:Journey,after?:Journey):boolean;

export function isCrowRestDraftChoice(a:unknown):boolean;
export function bindCrowRestDraftChoice<T>(a:T,j?:Journey):T;
export function canRetryCrowRestDraftChoice(a:unknown,before?:Journey,after?:Journey):boolean;

export function isCrowTravelAdjustment(a:unknown):boolean;
export function canRetryCrowTravelAdjustment(a:unknown,before:unknown,after:unknown,master:boolean):boolean;
export function isCrowTreasureRoll(a:unknown):boolean;
export function crowTreasureRollSatisfied(a:unknown,view:unknown):boolean;
export function canRetryCrowTreasureRoll(a:unknown,before:unknown,after:unknown,master:boolean):boolean;
export function isCrowRoleRoll(a:unknown):boolean;
export function canRetryCrowRoleRoll(a:unknown,before?:Journey,after?:Journey,beforeCards?:unknown[],afterCards?:unknown[]):boolean;
export function bindCrowRestRequest<T>(a:T,j?:Journey,world?:unknown):T;
export function isCrowRestConfirm(a:unknown):boolean;
export function bindCrowRestConfirm<T>(a:T,j?:Journey):T;
export function canRetryCrowRestConfirm(a:unknown,before?:Journey,after?:Journey):boolean;

import type {AxialHex} from '../../src/regionGrowth';
export type RelocationSelection={position:AxialHex;revision:number;origin?:AxialHex;routeBasis?:number;mapVersion?:string;proposal?:number[];rotated?:boolean};
export function isRelocateCommand(a:unknown):boolean;
export function captureRelocation(position:AxialHex,view:unknown):RelocationSelection;
export function canKeepRelocation(selected:RelocationSelection|null|undefined,view:unknown,master:boolean):boolean;
export function relocationCommandFields(selected:RelocationSelection):{position:AxialHex;routeBasis?:number;mapVersion?:string;origin?:AxialHex};
export function canRetryRelocation(a:unknown,before:unknown,after:unknown,master:boolean):boolean;
export function isLocalStashCreate(a:unknown):boolean;
export function bindLocalStashCreate<T>(a:T,j?:Journey,world?:unknown):T;
export function canRetryLocalStashCreate(a:unknown,before?:Journey,after?:Journey):boolean;
export function isCrowRestCancel(a:unknown):boolean;
export function bindCrowRestCancel<T>(a:T,j?:Journey):T;
export function canRetryCrowRestCancel(a:unknown,before?:Journey,after?:Journey):boolean;
export function canRebaseVttMapEdit(before:unknown,after:unknown,editBase:string):boolean;

export function isCrowPace(a:unknown):boolean;
export function bindCrowPace<T>(a:T,j?:Journey):T;
export function canRetryCrowPace(a:unknown,before?:Journey,after?:Journey):boolean;
export function crowPaceSatisfied(a:unknown,before?:Journey,after?:Journey):boolean;
export function bindLocalStashTransfer<T>(a:T,j?:Journey,world?:unknown,rows?:unknown[]):T;
export function canRetryLocalStashTransfer(a:unknown,before?:Journey,after?:Journey,beforeRows?:unknown[],afterRows?:unknown[]):boolean;

export function isVillageVisitCommand(a:unknown):boolean;
export function canRetryVillageVisit(a:unknown,before:unknown,after:unknown,master:boolean):boolean;

export function isDungeonRestSetting(a:unknown):boolean;
export function bindDungeonRestSetting<T>(a:T,view:unknown):T;
export function dungeonRestSettingRebase(a:unknown,before:unknown,after:unknown):'reject'|'retry'|'satisfied';

export function isVillageNpcDismiss(a:unknown):boolean;
export function canRetryVillageNpcDismiss(a:unknown,before:unknown,after:unknown,master:boolean):boolean;

export function isCrowRestTimeAttestation(a:unknown):boolean;
export function bindCrowRestTimeAttestation<T>(a:T,view:unknown):T;
export function crowRestTimeAttestationRebase(a:unknown,before:unknown,after:unknown):'retry'|'satisfied'|'reject';
