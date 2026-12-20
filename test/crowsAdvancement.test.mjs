import test from 'node:test';
import assert from 'node:assert/strict';
import {crowEarnedLevel,crowLevelThreshold,planCrowLevel} from '../src/crowsAdvancement.ts';

const row={totalXP:100,restedXP:100,appliedLevel:1,attributes:{agility:2,mind:1,strength:0},knownExpertises:['rope'],allExpertises:['rope','bow']};
test('Crows PT3 advancement is cumulative, with no level cap at ten',()=>{
 assert.deepEqual(Array.from({length:11},(_,i)=>crowLevelThreshold(i+1)),[0,100,500,1250,2250,3500,5000,8000,15000,30000,60000]);
 assert.equal(crowEarnedLevel(99),1);assert.equal(crowEarnedLevel(100),2);
 assert.equal(crowEarnedLevel(29999),9);assert.equal(crowEarnedLevel(30000),10);
 assert.equal(crowEarnedLevel(60000),11);
 assert.equal(crowEarnedLevel(-1),undefined);
});
test('Crows can highlight the next level before its bonuses are allowed',()=>{
 const waiting=planCrowLevel({...row,restedXP:99});
 assert.equal(waiting.hasEnoughXP,true);assert.equal(waiting.canApply,false);
 const ready=planCrowLevel({...row,totalXP:150});
 assert.equal(ready.canApply,true);assert.equal(ready.level,2);
 assert.equal(ready.maxStaminaGain,2);assert.deepEqual(ready.expertiseChoices,['bow']);
});
test('Crows planner advances one level and accounts for capped choices',()=>{
 const long=planCrowLevel({...row,appliedLevel:4,totalXP:8000,restedXP:8000,attributes:{agility:4,mind:4,strength:4},knownExpertises:['rope','bow']});
 assert.equal(long.level,5);assert.equal(long.maxEffort,3);assert.equal(long.maxStaminaGain,5);
 assert.deepEqual(long.characteristicChoices,[]);assert.deepEqual(long.expertiseChoices,[]);
 const choice=planCrowLevel({...row,totalXP:2250,restedXP:2250,appliedLevel:4,attributes:{agility:4,mind:1,strength:0}});
 assert.deepEqual(choice.characteristicChoices,['mind','strength']);
 assert.equal(planCrowLevel({...row,appliedLevel:4,totalXP:2250,restedXP:2250,attributes:{}}).canApply,false);
});
