import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createGenerationHarness } from './test/helpers/hx070-trace-035723.mjs';
import { prepareRegularRegionGeometry } from './src/regionFootprint.ts';
const read = (...parts) => readFile(parts.join('/'),'utf8').then(JSON.parse);
const fixture = await read('test/fixtures','classic-six-regions-seed42.json');
const evidence = process.argv[2];
const canonical = x => JSON.parse(JSON.stringify(x));
const hexKey = x => x.q+','+x.r;
const refs = [];
const h=createGenerationHarness(42,'?generationDebug=1','ru',{
  onFootprint(growth,targetSize,draws,actual) {
    let i=0;
    const rng={
      geography:()=>{assert.ok(i<draws.length);return draws[i++];},
      poi:()=>assert.fail('The land footprint does not consume the POI stream')
    };
    const before=JSON.stringify([...growth.terrain]);
    const independent=prepareRegularRegionGeometry(growth,targetSize,rng);
    assert.equal(i,draws.length);
    assert.equal(JSON.stringify([...growth.terrain]),before);
    assert.deepEqual(canonical(independent),canonical(actual));
    if(independent.kind==='ready'){
      assert.deepEqual([...independent.regionKeySet],[...actual.regionKeySet]);
      assert.deepEqual([...independent.existingSeaForRivers],[...actual.existingSeaForRivers]);
    }
    const sameCenter=key=>JSON.stringify(key.centerHex);
    refs.push({regionHexes:canonical(independent.regionHexes), center: sameCenter(independent), targets:targetSize, draws:draws.length});
  }
});
h.injectFunction('readTextFile',async f=>f.text);
h.setWindow({alert:msg=>assert.fail(msg),confirm:()=>true,matchMedia:()=>({matches:false})});
await h.render().handleImportJson({target:{files:[{text:JSON.stringify(fixture)}],value:'fixture'}});
h.render().setGenSizeCategory('auto');
h.render().setGenCoastal('mainland');
h.guardRandom();
for(const [num,anchor] of [[7,{q:-1,r:0}],[8,{q:1,r:3}]]){
  const offset=refs.length;
  h.render().generateAt(anchor);
  const result=h.render();
  assert.equal(result.generationError,null);
  const region=result.regions.at(-1);
  assert.equal(region.id,num);
  const stage=refs.slice(offset);
  assert.deepEqual(stage.at(-1).regionHexes,canonical(region.hexes));
  assert.equal(stage.at(-1).center,JSON.stringify(region.centerHex));
  const reference=await read(evidence,'seed42-region-'+num+'.json');
  assert.deepEqual(canonical(region.hexes),reference.map.regions.at(-1).hexes);
  console.log(JSON.stringify({region:num,anchor:hexKey(anchor),center:hexKey(region.centerHex),attempts:stage.length,cells:region.hexes.length,
    geographyDraws:stage.map(x=>x.draws),footprintSha256:createHash('sha256').update(JSON.stringify(region.hexes)).digest('hex'),
    directGeometryEqualsProduction:true,terrainInputUnchanged:true,poiUnused:true}));
}
