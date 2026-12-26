import {crowConditionRoll,crowAdjustedTier} from './crow-test-modifiers.mjs';
// Explicit metadata distinguishes a signature test from a generic 2d10 roll.
export function readCrowManualCheck(value) {
  if(!value||typeof value!=='object'||![-2,-1,0,1,2].includes(value.level)||
    !Number.isInteger(value.modifier)||Math.abs(value.modifier)>97)return;
  return {level:value.level,modifier:value.modifier};
}
export function crowManualFormula(value) {
  const check=readCrowManualCheck(value);if(!check)return;
  const {rollModifier}=crowConditionRoll(undefined,{edges:Math.max(check.level,0),banes:Math.max(-check.level,0),modifier:check.modifier});
  return '2d10'+(rollModifier>0?'+'+rollModifier:rollModifier||'');
}
export function crowManualResult(roll,value) {
  const check=readCrowManualCheck(value);if(!check||roll?.formula!==crowManualFormula(check))return;
  const {tierShift}=crowConditionRoll(undefined,{edges:Math.max(check.level,0),banes:Math.max(-check.level,0),modifier:check.modifier});
  return {...check,...crowAdjustedTier(roll,tierShift)};
}
