export type DungeonChoice={pointId:string;label:string};
export type DungeonCheck={id:string;turn:number;die:number;en:number;reason:'turn'|'noise';sceneId?:string};
export type DungeonState={id:string;pointId:string;hex:{q:number;r:number};party:string[];greedEligibility?:'first'|'return'|'unknown';greedLocked?:boolean;en:number;lights:string[];encounters:DungeonCheck[];lastCheck?:DungeonCheck;results:{id:string;turn:number;name:string;hero:string;rolls:number[];remaining:number}[]};
export type DungeonMap={id:string;name:string;current:boolean;active:boolean;encounterId?:string};
export type DungeonView=DungeonState&{label:string;lightChoices:{id:string;holder:string;hero:string;name:string;nameRu:string;nameEn:string;remaining:number;lit:boolean;canRefuel:boolean}[];resting:boolean;activeBattle:boolean;maps:DungeonMap[];attachableMaps:DungeonMap[]};
export function readDungeon(value:unknown):DungeonState|undefined;
