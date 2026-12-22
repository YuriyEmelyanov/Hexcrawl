import type {DiceRoll} from '../../src/vttDice.ts';
type Localized={ru:string;en:string};
export type BattleOpponentActionRecord={
  actor:Localized;action:Localized;effect:Localized;
  tier?:1|2|3;doom?:boolean;critical?:boolean;extraAction?:false;
};
export function battleOpponentActionText(event:BattleOpponentActionRecord,rolls:DiceRoll[],language:string,formatRoll:(roll:DiceRoll)=>string):string;
