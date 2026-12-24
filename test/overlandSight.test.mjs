import test from 'node:test';
import assert from 'node:assert/strict';
import {canSeeOverland,overlandVisible,canopy} from '../scripts/vtt-preview/overland-sight.mjs';
const position={q:0,r:0};
const map=(rows)=>new Map(rows.map(([q,r,height,biome='open_plains',water=null])=>[`${q},${r}`,{q,r,height,biome,water}]));
const seen=(cells,key,o)=>canSeeOverland(cells,position,cells.get(key),o);
test('height at either endpoint extends horizon, same elevation plateau is not a wall',()=>{
 let m=map([[0,0,3],[1,0,1],[2,0,1],[3,0,1],[4,0,1]]);
 assert.equal(seen(m,'3,0'),true);assert.equal(seen(m,'4,0'),false);
 m=map([[0,0,1],[1,0,1],[2,0,1],[3,0,3]]);assert.equal(seen(m,'3,0'),true);assert.equal(seen(m,'2,0'),false);
 m=map([[0,0,3],[1,0,3],[2,0,3],[3,0,3]]);assert.equal(seen(m,'3,0'),true);
 m=map([[0,0,3],[1,0,3],[2,0,1]]);assert.equal(seen(m,'2,0'),false);
});
test('forest conceals low objects and blocks sight, but a hill/tall landmark or viewpoint can clear canopy',()=>{
 let m=map([[0,0,1],[1,0,1,'plain_mixed_forest'],[2,0,1],[3,0,1]]);
 assert.equal(seen(m,'2,0',{observerBoost:0,objectHeight:1}),false);
 assert.equal(seen(m,'2,0',{observerBoost:1,objectHeight:1}),true);
 assert.equal(seen(m,'3,0',{objectHeight:3}),true);
 m=map([[0,0,1,'plain_mixed_forest'],[1,0,1],[2,0,1]]);
 assert.equal(seen(m,'1,0'),false);assert.equal(seen(m,'1,0',{observerBoost:1}),true);assert.equal(seen(m,'2,0',{observerBoost:1}),true);assert.equal(seen(m,'2,0'),false);
 m=map([[0,0,3],[1,0,1],[2,0,1,'plain_mixed_forest']]);
 assert.equal(seen(m,'2,0'),true);assert.equal(seen(m,'2,0',{objectHeight:0}),false);assert.equal(seen(m,'2,0',{objectHeight:1}),true);
 assert.equal(canopy({biome:'lowland_jungle'}),1);assert.equal(canopy({biome:'dead_woodland'}),.5);
});
test('temporary viewpoint and range limit alter current sight only; reset restores baseline',()=>{
 const m=map([[0,0,1],[1,0,1],[2,0,1],[3,0,1]]);
 assert.deepEqual(overlandVisible(m,position).map(c=>c.q),[0,1]);
 assert.deepEqual(overlandVisible(m,position,m.values(),{observerBoost:1}).map(c=>c.q),[0,1,2]);
 assert.deepEqual(overlandVisible(m,position,m.values(),{observerBoost:1,rangeLimit:1}).map(c=>c.q),[0,1]);
 assert.deepEqual(overlandVisible(m,position).map(c=>c.q),[0,1]);
 const sea=map([[0,0,1],[1,0,1],[2,0,3,'open_plains','sea']]);assert.equal(seen(sea,'2,0'),false);
});

test('mountain peak temporary +1 extends ordinary height 3 to 4, then resets',()=>{
 const m=map([[0,0,3],[1,0,1],[2,0,1],[3,0,1],[4,0,1],[5,0,1]]);
 assert.equal(seen(m,'4,0'),false);assert.equal(seen(m,'4,0',{observerBoost:1}),true);
 assert.equal(seen(m,'5,0',{observerBoost:1}),false);assert.equal(seen(m,'4,0'),false);
});

test('dense forest ground-level adjacent terrain is blocked, but high land/woodland is different',()=>{
 const dense=map([[0,0,1,'plain_mixed_forest'],[1,0,1],[0,1,3]]);
 assert.equal(seen(dense,'1,0'),false);assert.equal(seen(dense,'0,1'),true);assert.equal(seen(dense,'1,0',{observerBoost:1}),true);
 const sparse=map([[0,0,1,'deciduous_woodland'],[1,0,1]]);assert.equal(seen(sparse,'1,0'),true);
});

test('ordinary flat-ground landmarks do not appear through an intervening hex',()=>{
 const m=map([[0,0,1],[1,0,1],[2,0,1],[3,0,1]]);
 assert.equal(seen(m,'1,0',{objectHeight:1}),true);
 assert.equal(seen(m,'2,0',{objectHeight:1}),false);
 assert.equal(seen(m,'2,0',{observerBoost:1,objectHeight:1}),true);
 const hill=map([[0,0,1],[1,0,1],[2,0,2]]);
 assert.equal(seen(hill,'2,0',{objectHeight:1}),true);
});
