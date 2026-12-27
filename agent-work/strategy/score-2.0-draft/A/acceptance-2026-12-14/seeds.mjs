import {growConnectedRegion,hexKey,getCandidateHexes} from '../src/regionGrowth.ts';
import {createGenerationState,streamsFor} from '../src/worldRandom.ts';
import {kingdomKeys,findKingdomOrigin} from '../src/modes/kingdoms.ts';
import {rollCrowsPoint,CROWS_SETTLEMENTS} from '../src/crowsSettlements.ts';
import {createDetailGrid,worldToDetailCell,detailCellCenter} from '../src/detailGrid.ts';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
function sample(seed) {
 const rng=streamsFor(createGenerationState(seed)),origin={q:0,r:0};
 const size=6+Math.floor(rng.geography()*5);rng.geography();
 const region=growConnectedRegion(origin,size,new Set(),new Set(),new Set(),rng);
 const busy=new Set(region.map(hexKey));
 assert.ok(busy.size===region.length&&busy.size>=size);
 const next=getCandidateHexes(region)[0];
 const extension=growConnectedRegion(next,8,busy,new Set(),new Set(),rng);
 assert.ok(extension.length>=8&&extension.every(h=>!busy.has(hexKey(h))));
 const kingdom=kingdomKeys(findKingdomOrigin(next,busy));
 assert.equal(kingdom.size,144);assert.ok([...kingdom].every(k=>!busy.has(k)));
 const kind=Object.keys(CROWS_SETTLEMENTS)[seed%4];
 const {settlement}=rollCrowsPoint(kind,seed,1,next,true,false);
 const [lo,hi]=CROWS_SETTLEMENTS[kind].prosperity;
 assert.ok(settlement.prosperity>=lo&&settlement.prosperity<=hi);
 assert.equal(new Set(settlement.buildings.map(b=>b.type)).size,settlement.buildings.length);
 const grid=createDetailGrid(1);
 for(const h of extension)assert.equal(hexKey(worldToDetailCell(grid,detailCellCenter(grid,h))),hexKey(h));
 return [region,extension,[...kingdom],settlement];
}
for(let s=1;s<=200;s++){
 const t=performance.now(),v=sample(s);const ms=performance.now()-t;
 assert.deepEqual(sample(s),v);
 console.log(JSON.stringify({s,ms,hash:createHash('sha256').update(JSON.stringify(v)).digest('hex')}));
}
