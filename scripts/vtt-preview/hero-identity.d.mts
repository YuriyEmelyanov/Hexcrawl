import type {ClassicField,HeroCard} from '../../src/vttHeroCards';
export function createHeroIdentity(host:HTMLElement,save:(card:HeroCard,...patch:['name'|'description'|'avatarId',string]|['classicFields',ClassicField[]])=>Promise<boolean|undefined>,changeSection?:(section:'play'|'about'|'stashes'|'pets')=>void):{
  update(card:HeroCard|undefined,ru:boolean,disabled:boolean):void
};
export function revealHeroTab(row:HTMLElement|null|undefined,button:HTMLElement|null|undefined):void;
export const heroAvatarIds:readonly string[];
export function isHeroAvatarId(id:unknown):id is string;
type HeroAvatar = {id?:string;avatarId?:string};
export function getHeroAvatarId(card?:HeroAvatar):string;
export function heroAvatarSource(card?:HeroAvatar):string;
export function heroAvatarImage(card?:HeroAvatar):HTMLImageElement;
export function mountHeroAvatarPicker(host:HTMLElement,save:(card:HeroCard,key:'avatarId',value:string)=>Promise<boolean|undefined>):{
  update(card:HeroCard|undefined,ru:boolean,disabled:boolean):void
};
