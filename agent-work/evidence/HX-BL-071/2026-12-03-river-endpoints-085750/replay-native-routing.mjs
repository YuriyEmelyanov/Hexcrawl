import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRegionRiverGenerator} from './src/riverModel/regionRouting.ts';

assert.equal(typeof window,'undefined');
assert.equal(typeof document,'undefined');
const before=JSON.parse(await fs.readFile(process.argv[2],'utf8'));
const generate=createRegionRiverGenerator();
const report=[];
const canonical=x=>JSON.parse(JSON.stringify(x));
for(const {name,witnesses,chain} of before){
  let geographyDraws=0,poiDraws=0;
  const failures=[];
  for (const witness of witnesses){
    const {region,regions,rivers,candidates,terrain}=witness.input;
    const map=new Map(terrain);
    let geo=0,poi=0;
    const rng={geography:()=>{assert.ok(geo<witness.geography.length,'unexpected geography draw');return witness.geography[geo++];},
      poi:()=>{assert.ok(poi<witness.poi.length,'unexpected POI draw');return witness.poi[poi++];}};
    const result=generate(region,regions,rivers,candidates,map,rng);
    assert.deepEqual(canonical(result),witness.result);
    assert.deepEqual(canonical([...map]),witness.after);
    assert.equal(geo,witness.geography.length);assert.equal(poi,witness.poi.length);
    geographyDraws+=geo;poiDraws+=poi;
    if(!result.success)failures.push(result.reason);
  }
  const digest=createHash('sha256').update(JSON.stringify(witnesses)).digest('hex');
  report.push({name,witnesses:witnesses.length,digest,geographyDraws,poiDraws,failures,chain});
}
console.log(JSON.stringify(report));
