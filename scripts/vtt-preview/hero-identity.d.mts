import type {ClassicField,HeroCard} from '../../src/vttHeroCards';
export function createHeroIdentity(host:HTMLElement,save:(card:HeroCard,...patch:['name'|'description',string]|['classicFields',ClassicField[]])=>Promise<boolean|undefined>,changeSection?:(section:'play'|'about'|'stashes'|'pets')=>void):{
  update(card:HeroCard|undefined,ru:boolean,disabled:boolean):void
};
export function revealHeroTab(row:HTMLElement|null|undefined,button:HTMLElement|null|undefined):void;
