import type {DiceRoll} from '../../src/vttDice.ts';
type Localized={ru:string;en:string};
export type BattleOpponentActionRecord={
  role?:'master'|'player';actor:Localized;action:Localized;effect:Localized;range?:Localized;
  tier?:1|2|3;doom?:boolean;critical?:boolean;extraAction?:false;
};
export function crowOpponentRange(value:unknown):Localized|undefined;
export function battleOpponentActionText(event:BattleOpponentActionRecord,rolls:DiceRoll[],language:string,formatRoll:(roll:DiceRoll)=>string):string;
