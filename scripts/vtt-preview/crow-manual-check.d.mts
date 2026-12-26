import type {DiceRoll} from '../../src/vttDice';
export type CrowManualCheck={level:number;modifier:number};
export type CrowManualResult=CrowManualCheck&{tier:number;doom:boolean;critical:boolean};
export function readCrowManualCheck(value:unknown):CrowManualCheck|undefined;
export function crowManualFormula(value:unknown):string|undefined;
export function crowManualResult(roll:DiceRoll,value:unknown):CrowManualResult|undefined;
