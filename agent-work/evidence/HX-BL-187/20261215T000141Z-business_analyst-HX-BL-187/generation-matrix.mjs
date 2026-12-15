import assert from 'node:assert/strict';
import {appendFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const [checkout, mode, first = '1', last = '200'] = process.argv.slice(2);
if (!checkout || !['crows', 'mythic', 'mile'].includes(mode)) {
  throw new Error('Usage: node generation-matrix.mjs CHECKOUT crows|mythic|mile FIRST LAST');
}
const {createGenerationHarness} = await import(pathToFileURL(resolve(checkout, 'test/helpers/generation-harness.mjs')));
const {kingdomKeys} = await import(pathToFileURL(resolve(checkout, 'src/modes/kingdoms.ts')));
const coord=c=>c.q+','+c.r;
const snapshot=h=>{const x=JSON.parse(JSON.stringify(h.render().createSaveData()));delete x.savedAt;return x};
const file = mode + '-' + first + '.jsonl';
for(let seed=+first;seed<=+last;seed++){
  const started=performance.now();
  let step='initial', h, beforeCommand;
  try {
    h=createGenerationHarness(seed);
    h.setWindow({alert:()=>{},confirm:()=>true,matchMedia:()=>({matches:false})});
    h.render().setSeedInput(String(seed));
    assert.ok(h.render().applyWorldSeed());
    assert.equal(snapshot(h).generation.masterSeed,seed);
    if(mode==='mythic')h.render().setGenerationMode('mythic');
    if(mode==='crows'){
      h.render().applyDocument({...h.render().captureDocument(),crowsEnabled:true});
      assert.equal(snapshot(h).ui.crowsEnabled,true);
    }
    const before=snapshot(h);
    step='generate';
    h.render().generateAt(h.render().candidateHexes[0]??{q:0,r:0});
    for(let i=0;i<305&&h.render().kingdomJob;i++)h.render().advanceKingdom();
    assert.equal(h.render().kingdomJob,null);
    assert.equal(h.render().generationError,null);
    assert.ok(h.render().regions.length>0);
    if(mode==='mile'){
      step='adapt';beforeCommand=snapshot(h);
      assert.equal(h.render().switchFineStep(1),true,h.render().automaticFineError??'fine-step');
      assert.ok(h.render().fineDisplay,'fine-display');
    }
    const startMap=snapshot(h);
    if(mode==='mile'||mode==='crows'){
      step='continue';
      if(mode==='mile'){
        const candidate=h.render().fineCandidates[0];
        assert.ok(candidate);
        assert.equal(h.render().pickFine(candidate.cell,true,h.render().getDocumentRevision()),true);
      }else{
        assert.ok(h.render().candidateHexes[0]);
        h.render().generateAt(h.render().candidateHexes[0]);
      }
      assert.equal(h.render().generationError,null);
    }
    step='validate';
    const built=snapshot(h), regs=built.map.regions, cells=regs.flatMap(r=>r.hexes.map(coord));
    const set=new Set(cells);
    assert.strictEqual(cells.length,set.size);
    for(const road of built.map.roads??[])for(const s of road.segments)assert.ok(set.has(coord(s.from))&&set.has(coord(s.to)));
    if(mode==='mythic'){
      const kingdom=built.map.kingdoms[0];assert.ok(kingdom);
      assert.equal([...kingdomKeys(kingdom.origin)].filter(v=>set.has(v)).length,144);
      assert.equal(regs.find(r=>r.id===kingdom.regionIds[0]).centralPoiKind,'throne');
    }else{
      assert.equal(regs.length,startMap.map.regions.length+1);
    }
    if(mode==='mile')assert.ok(built.map.physicalGrid===undefined||built.map.physicalGrid.version===3);
    h.geometry.assertHexcrawlSaveData(built);
    step='undo';
    h.render().undoMap();
    assert.deepEqual(snapshot(h).map,(mode==='mythic'?before:startMap).map);
    h.render().redoMap();
    assert.deepEqual(snapshot(h),built);
    assert.ok(performance.now()-started<=120000,'seed exceeds 120s');
    appendFileSync(file,JSON.stringify({seed,ms:Math.round(performance.now()-started),cells:set.size,regions:regs.length,roads:built.map.roads?.length??0,rivers:built.map.rivers?.length??0,ok:true})+'\n');
  }catch(e){appendFileSync(file,JSON.stringify({seed,step,priorDocumentUnchanged:h&&beforeCommand?JSON.stringify(snapshot(h))===JSON.stringify(beforeCommand):null,error:String(e).split('\n').slice(0,4).join(' '),ms:Math.round(performance.now()-started),ok:false})+'\n');}
}
