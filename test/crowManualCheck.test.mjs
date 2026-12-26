import test from 'node:test';
import assert from 'node:assert/strict';
import {crowManualFormula,crowManualResult} from '../scripts/vtt-preview/crow-manual-check.mjs';
import {parseChatDice,rollChatDice} from '../src/vttDice.ts';
import {readRollHistory} from '../scripts/vtt-preview/roll-history.mjs';
test('signature checks roll exactly two d10 and single edge/bane is ±2, double shifts tier, natural extremes override',()=>{
  const results=[[-2,'2d10',1],[-1,'2d10-2',1],[0,'2d10',2],[1,'2d10+2',2],[2,'2d10',3]];
  for(const [level,formula,tier] of results){
    const check={level,modifier:0};
    assert.equal(crowManualFormula(check),formula);
    let calls=0;const roll=rollChatDice(parseChatDice(formula),()=>{calls++;return 5;});
    assert.equal(calls,2);assert.equal(crowManualResult(roll,check).tier,tier);
    for(const [face,expected] of [[0,{doom:true,critical:false,tier:1}],[9,{doom:false,critical:true,tier:3}]]){
      const r=rollChatDice(parseChatDice(formula),()=>face);
      const {doom,critical,tier}=crowManualResult(r,check);
      assert.deepEqual({doom,critical,tier},expected);
    }
    roll.crowTest=crowManualResult(roll,check);
    const row={id:'a'.repeat(64),at:1,visibility:'gm',rolls:[roll]};
    assert.deepEqual(readRollHistory([row])[0].rolls[0],roll);
    assert.equal(readRollHistory([{...row,rolls:[{...roll,crowTest:{...roll.crowTest,doom:true}}]}]),null);
  }
  assert.equal(crowManualFormula({level:3,modifier:0}),undefined);
  assert.equal(crowManualFormula({level:1,modifier:3}),'2d10+5');
});
