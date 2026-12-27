export type BattleParticipant = {
 id:string; kind:'hero'|'opponent'; heroId?:string; profileId?:string; name:string;
 nameI18n?:{en:string;ru:string}; size:number; position:{col:number;row:number}|null;
 canMove:boolean; classicAnimal?:boolean;classicPetId?:string;mountSeats?:number;pet?:boolean; petId?:string; ownerHeroId?:string; petSpeed?:number; canDrive?:boolean; canCommand?:boolean; canMount?:boolean; mountedOn?:string; classicConditions?:Array<{id:string;label:string;icon:string}>;conditions?:Array<"Blessed"|"Grabbed"|"Prone"|"Vulnerable"|"Unconscious"|"Weakened">; token?:string; avatarId?:string; [key:string]:unknown;
};
type BattleHex={q:number;r:number};
export type BattleSceneIndexEntry={id:string;name:string;hex:BattleHex|null;status:'active'|'paused';revision:number};
export type BattleSceneView = {
 name?:string;hex?:BattleHex|null;
 id:string; revision:number; status:'active'|'paused'; phase:'setup'|'turns'; activeParticipantId:string|null; order:string[]; round:number;
 grid:{columns:number;rows:number;cellSize:number;offsetX:number;offsetY:number};
classic?:boolean;canAnnotate?:boolean; conditionsEnabled?:boolean; petSources?:Array<{id:string;name:string;nameI18n?:{ru:string;en:string};size:number;token:string;profileId:string}>;
marks?:Array<{id:string;kind:'stroke'|'text';points?:{x:number;y:number}[];x?:number;y?:number;text?:string;
 color:string;authorName?:string;canDelete:boolean}>;
 mapAsset:{id:string;width:number;height:number} & (
 {kind:'blank';color:string} | {kind?:'image';mime:string}
); participants:BattleParticipant[];
};
export type BattleCatalog = ReadonlyArray<{
 id:string; name:{en:string;ru:string}; category:string; [key:string]:unknown;
}>;
type Input = {classic?:boolean;language:'ru'|'en'; scene?:BattleSceneView; enabled:boolean; master:boolean; canCreateBlank?:boolean;workspaceOpen?:boolean;heroRevision?:number|string; inspector?:{open:boolean;hex?:BattleHex;partyHex?:BattleHex;index:BattleSceneIndexEntry[]}; scope?:string; catalog?:BattleCatalog; heroes?:ReadonlyArray<{id:string;name:string;token?:string;size?:number}>};
type Options = {world:HTMLElement; compendium?:HTMLElement; indexHost?:HTMLElement; loadImage:(id:string,signal:AbortSignal)=>Promise<Blob>;
 send:(kind:string,details:Record<string,unknown>)=>Promise<boolean|{code:string}|undefined>;
 openCompendium?:()=>void;
 openBattle?:()=>void;
 openWorld?:(hex?:BattleHex|null)=>void;
 heroQuick?:(participant:BattleParticipant,scene:BattleSceneView)=>{stamina?:{current:number;max:number;save(next:number):Promise<boolean|undefined>};
 defense?:Array<{id?:string;label:string;current:number;max:number;save(next:number):Promise<boolean|undefined>}>;
 vitals?:Array<{id?:string;label:string;current:number;max:number;save(next:number):Promise<boolean|undefined>}>;
 actions:Array<{label:string;block?:string;run:()=>Promise<boolean|undefined>}>}|undefined;
 tokenUrl?:(token?:string,profileId?:string,avatarId?:string)=>string|undefined;
 activate?:(participant:BattleParticipant,action:{id:string},scene:BattleSceneView)=>{kind:string;details:Record<string,unknown>}|undefined;
};
export function mountBattleScene(board:HTMLElement,panel:HTMLElement,options:Options):{openCurrent():void;startNewAt(hex:BattleHex):void;update(input:Input):void;dispose():void};
export function battleTokenUrl(token?:string,profileId?:string,avatarId?:string):string|undefined;

