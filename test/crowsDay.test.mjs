import test from 'node:test'
import assert from 'node:assert/strict'
import {travelDay,dawn,adjustment} from '../src/crowsDay.ts'
const run=(segments=[],day={},weather='clear')=>travelDay({day:{...dawn,...day},segments,steps:segments.length,heroes:[{}],weather},5)
test('Crows speed bands, guide, mode and weather',()=>{
 assert.deepEqual([3,4,6,7,9,10].map(adjustment),[-1,0,0,1,1,2])
 assert.deepEqual(['clear','rain','downpour','thunderstorm'].map(w=>run([],{},w).total),[2,1,1,0])
 assert.equal(run([],{mode:3,terrain:-1,guide:2}).total,4)
 assert.equal(run([],{manualRange:7}).total,7)
})
test('Crows road is conditional for the entire day, river charge does not stack',()=>{
 const road={road:true},river={exposed:true}
 const a=run([road]).after
 assert.equal(run([road],a).left,2)
 const b=run([{}],a)
 assert.equal(b.total,2)
 assert.equal(run([road],b.after).excess,1)
 assert.equal(run([river,river],{current:-1}).total,1)
 assert.equal(run([river],{boat:true}).total,2)
 assert.equal(run([],{current:1}).total,3)
})

import {reachablePrefix} from '../src/crowsDay.ts'
test('Road limit recalculates before cutting an unfordable final leg',()=>{
 const road={road:true},j={master:true,heroes:[{}],steps:4,day:dawn,segments:[road,road,road,{exposed:true}]}
 assert.equal(reachablePrefix(j,5),3)
 assert.equal(reachablePrefix({...j,day:{...dawn,spent:1,allRoad:false}},5),1)
 assert.equal(reachablePrefix({...j,day:{...dawn,manualRange:0}},5),0)
 assert.equal(reachablePrefix({...j,master:false},5),0)
})

test('Crows exceptional weather movement is exactly its flat rule adjustment',()=>{
 assert.deepEqual(['blizzard','coldSnap','heatWave','sandstorm','snow','windy','fog'].map(w=>run([],{},w).total),[0,2,2,0,2,2,2]);
 assert.equal(run([],{mode:3},'blizzard').total,1);
});
