import type {HeroCard,HeroCardFields,CrowSheetChange} from './vttHeroCards.ts';
import type {InventoryRow,InventoryAction} from '../scripts/vtt-preview/inventory-ui.mjs';
import type {ClassicInventoryHolder,ClassicInventoryAction} from '../scripts/vtt-preview/classic-inventory-ui.mjs';
type Lang='ru'|'en';
type NumberBase={id:string;label:string;current:number;max:number};
type CrowStamina=NumberBase&{kind:'crow-stamina';card:HeroCard};
type CrowDefense=NumberBase&{kind:'crow-defense';entryId:string};
type ClassicVital=NumberBase&{kind:'classic-vital';card:HeroCard};
type NumberControl=CrowStamina|CrowDefense|ClassicVital;
type ActionBase={castingChoice?:boolean;allowUnconscious?:boolean;group?:'quick'|'maneuver'|'action'|'reaction';detail?:string;id:string;label:string;block?:'ammo'|'depleted'|'unconfigured'};
type ActionControl=ActionBase&({kind:'crow-item';heroId:string;entryId:string;mode?:'melee'|'ranged';reloaded?:true}
 |{kind:'crow-cast-decision';heroId:string;pendingId:string;effort:boolean}
 |{kind:'crow-combat';heroId:string;actionId:string;entryId?:string}
 |{kind:'classic-item';entryId:string;language:Lang}|{kind:'classic-basic';heroId:string;basicActionId:string;language:Lang});
export type BattleHeroControls={stamina?:CrowStamina;wounds?:{current:number;max:number};defense:CrowDefense[];vitals:ClassicVital[];actions:ActionControl[]};
export function battleHeroControls(card:HeroCard|undefined, inventory:readonly InventoryRow[],language:Lang,
  classicInventory?:readonly ClassicInventoryHolder[],actionRecord?:import('./vttChat').CrowItemActivationRecord):BattleHeroControls|undefined;
type SceneContext={battleSceneId?:string;battleSceneStatus?:'active'|'paused'};
export type BattleHeroCommand=({kind:'crow-combat-action';id:string;actionId:string;entryId?:string;revision:number;requestId:string}&SceneContext)|(Extract<InventoryAction,{kind:'crow-activate-item'|'inventory-set-defense'}>|
  Extract<ClassicInventoryAction,{kind:'classic-use-item'}>)&SceneContext|
  ({kind:'edit-hero'|'edit-assigned-hero';id:string;revision:number;cardRevision:number}&(
    {requestId:string;crowChange:CrowSheetChange}|{card:HeroCardFields}
  ));
export function battleHeroCommand(control:NumberControl|ActionControl|undefined,value:number|undefined,
  options:{master:boolean;revision:number;requestId?:string}&SceneContext):BattleHeroCommand|undefined;
type QuickNumber={id:string;label:string;current:number;max:number;save(next:number):Promise<boolean|undefined>};
type QuickAction={castingChoice?:boolean;castDecision?:boolean;allowUnconscious?:boolean;group?:ActionControl['group'];detail?:string;id:string;label:string;block?:ActionControl['block'];run():Promise<boolean|undefined>};
export type BattleHeroQuick={stamina?:QuickNumber;wounds?:{current:number;max:number};defense:QuickNumber[];vitals:QuickNumber[];actions:QuickAction[]};
export function battleHeroQuick(card:HeroCard|undefined,inventory:readonly InventoryRow[],language:Lang,
  classicInventory:readonly ClassicInventoryHolder[]|undefined,options:{
    master:boolean;revision:number;actionRecord?:import('./vttChat').CrowItemActivationRecord;send(command:BattleHeroCommand):Promise<boolean|undefined>;
  }&SceneContext):BattleHeroQuick|undefined;
