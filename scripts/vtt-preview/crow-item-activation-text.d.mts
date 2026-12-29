import type {DiceRoll} from '../../src/vttDice';
export type ItemActivation={hero:string;item:string;role:string;
  effect:'healing'|'backlash'|'damage'|'miss'|'spell-miss'|'cast';mode?:'melee'|'ranged';ammoRemaining?:number;thrown?:true;dismember?:number;amount?:number;applied?:number;
  tier:number;critical:boolean;doom:boolean;hirelingRange?:number;remainingUsageDice?:0|1};
export type CrowItemActivationRecord={heroId:string;activation:ItemActivation;rolls:DiceRoll[]};
export function crowItemActivationText(action:ItemActivation,rolls:DiceRoll[],language:'ru'|'en',formatRoll?:(roll:DiceRoll)=>string):string;
