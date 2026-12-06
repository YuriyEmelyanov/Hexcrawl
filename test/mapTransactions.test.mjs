import {knaveContentFixture} from './helpers/knave-fixture.mjs';
import {adjacentSeaGrowthFixture,seaFixture} from './helpers/sea-fixture.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createGenerationHarness,prepareLegacyRefinedSave} from './helpers/generation-harness.mjs';
import {detailAuthoredState} from '../src/detailModel.ts';
import {composeScopedDetailState} from '../src/geometryRefinementState.ts';
import {prepareGeometryPlan} from '../src/geometryPlan.ts';
import {detailFootprintPolygons} from '../src/detailSizes.ts';
import {refinementShoreContains,refinementShoreIntervals} from '../src/geometryRefinementShore.ts';
import {createDetailGrid,worldToDetailCell} from '../src/detailGrid.ts';
import {prepareGeometryRefinementBoundary,geometryMixedRiverPaths} from '../src/geometryRefinementBoundary.ts';
import {normalizeRefinementRiverSource} from '../src/geometryRefinementSource.ts';
import {projectGeometryRefinementEdit} from '../src/geometryRefinementScope.ts';
import {reconcileDetailGeography} from '../src/detailGeography.ts';
import {projectOneMile} from '../src/oneMile.ts';
import {hasFullDrySupport,hasFullOneMileSupport} from '../src/smallLakes.ts';
import {synchronizeToponyms} from '../src/toponyms.ts';
import {validateRiverNetwork} from '../src/riverModel/core.ts';
const serial=v=>JSON.parse(JSON.stringify(v));
const stable=app=>{const d=serial(app.createSaveData());delete d.savedAt;return d;};
function setup(seed=42) {
  const h=createGenerationHarness(seed); h.render(); const alerts=[];
  h.setWindow({alert:m=>alerts.push(m),matchMedia:()=>({matches:false})});
  h.injectFunction('readTextFile',async file=>file.text);
  return {h,alerts};
}
const load=(h,data)=>h.render().handleImportJson({target:{files:[{text:JSON.stringify(data)}],value:'file'}});
const fixture=JSON.parse(fs.readFileSync(new URL('./fixtures/road-entry-zigzags.json',import.meta.url)));
function assertUndoRedo(h,before,after) {
  h.render().undoMap(); assert.deepEqual(stable(h.render()),before,'undo before');
  h.render().redoMap(); assert.deepEqual(stable(h.render()),after,'redo after');
}
test('import is one exact transaction; invalid and preparation failure preserve both stacks',async()=>{
  const {h,alerts}=setup(); const empty=stable(h.render()); await load(h,fixture);
  const loaded=stable(h.render());assert.equal(h.render().undoHistory.length,1);assertUndoRedo(h,empty,loaded);
  h.render().setSelectedHex(fixture.map.regions[0].centerHex);
  h.render().setSelectedHexBiomeOverride('open_hills');h.render().undoMap();
  const before=stable(h.render()), stacks=serial([h.render().undoHistory,h.render().redoHistory]);
  const invalid=structuredClone(fixture); invalid.map.roads[0].segments='broken'; await load(h,invalid);
  assert.deepEqual(stable(h.render()),before);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
  // E4-1.1 / HX023-E4-SPEC-01: actual legacy import must reject malformed
  // obstacles before changing the document, RNG, undo or an existing redo branch.
  const mythic=JSON.parse(fs.readFileSync(new URL('./fixtures/import-v2/baseline-mythic.json',import.meta.url)));
  for(const language of ['ru','en'])for(const version of [2,3,4])for(const defect of ['same','distant','edge']) {
    h.render().setLanguage(language);
    const broken=structuredClone(mythic);broken.version=version;broken.generation=structuredClone(before.generation);
    const o=broken.map.obstacles[0];
    if(defect==='same')o.neighborHex={...o.hex};
    if(defect==='distant')o.neighborHex={q:o.hex.q+3,r:o.hex.r};
    if(defect==='edge')o.edgeKey='not-a-common-edge';
    const document=serial(h.render().captureDocument());
    await load(h,broken);
    assert.match(alerts.at(-1),/map\.obstacles\[0\]/,language+' '+version+' '+defect);
    if(defect!=='edge')assert.match(alerts.at(-1),language==='ru'?/два разных соседних гекса/:/two distinct adjacent hexes/);
    assert.deepEqual(serial(h.render().captureDocument()),document,'invalid obstacles preserve full document and RNG');
    assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks,'invalid obstacles preserve both stacks');
    assert.equal(h.render().isImporting,false);
  }
  const restore=h.injectFunction('getToponymEntities',()=>{throw Error('injected preparation failure');});
  await load(h,fixture);restore(); assert.equal(alerts.length,20);assert.equal(h.render().isImporting,false);
  assert.deepEqual(stable(h.render()),before);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
  await load(h,fixture);assert.equal(h.render().redoHistory.length,0);
});
test('all existing manual families, import, reset, and 100 exact undo/redo snapshots',async()=>{
  const {h}=setup();await load(h,fixture);
  const r=fixture.map.regions[0], hex=r.hexes.find(h=>h.q!==r.centerHex.q||h.r!==r.centerHex.r);
  h.render().setSelectedHex(hex);
  const actions=[
    ()=>h.render().setSelectedHexBiomeOverride('open_hills'),
    ()=>h.render().resetSelectedHexBiomeOverride(),
    ()=>h.render().setSelectedPoiKind('ruins'),
    ()=>h.render().setSelectedPoiKind('lair'),
    ()=>h.render().deleteSelectedPoi(),
  ];
  for(const action of actions) {const before=stable(h.render());action();const after=stable(h.render());assert.notDeepEqual(after,before);assertUndoRedo(h,before,after);}
  h.render().setSelectedHex(r.centerHex);let before=stable(h.render());h.render().setSelectedCentralPoiKind('city');assertUndoRedo(h,before,stable(h.render()));
  // All three water operations on a real water hex in the compatibility corpus.
  const lake=JSON.parse(fs.readFileSync(new URL('./fixtures/lake-reentry-map.json',import.meta.url)));
  await load(h,lake);const water=Object.keys(lake.map.terrainByHexKey).find(k=>lake.map.terrainByHexKey[k].terrainOverride==='lake');
  const [q,rr]=water.split(',').map(Number);h.render().setSelectedHex({q,r:rr});
  for(const action of [()=>h.render().setSelectedWaterPoiKind('shipwreck'),()=>h.render().setSelectedWaterPoiKind('rocks'),()=>h.render().deleteSelectedWaterPoi()]) {
    before=stable(h.render());action();const after=stable(h.render());assert.notDeepEqual(after,before);assertUndoRedo(h,before,after);
  }
  before=stable(h.render());h.render().resetMap();assertUndoRedo(h,before,stable(h.render()));
  const beforeSnapshots=[], afterSnapshots=[];
  for(let i=0;i<100;i++) {
    if(i%10!==0 && i%10!==9) h.render().setSelectedHex(hex);
    beforeSnapshots.push(stable(h.render()));
    if(i%10===0) await load(h,fixture);
    else if(i%10===9) h.render().resetMap();
    else if(i%10===3) h.render().setSelectedPoiKind('ruins');
    else if(i%10===6) h.render().deleteSelectedPoi();
    else if(i%10===7) h.render().resetSelectedHexBiomeOverride();
    else if([1,2,5,8].includes(i%10)) {
      const river=h.render().rivers[0],edge=[river.vertexPath[0].key,river.vertexPath[1].key].sort().join('|');
      const edit=i%10<3?{type:'rapid',riverId:river.id,edgeKey:edge,state:i%10===1?'off':'auto'}:{type:'waterfall',vertexKey:river.vertexPath[0].key,state:i%10===5?'off':'auto'};
      assert.equal(h.render().editRiverFeatures([edit]),true);
    } else h.render().setSelectedHexBiomeOverride('open_hills');
    const next=stable(h.render());assert.notDeepEqual(next,beforeSnapshots[i],`operation ${i}`);afterSnapshots.push(next);
  }
  for(let i=99;i>=0;i--) {h.render().undoMap();assert.deepEqual(stable(h.render()),beforeSnapshots[i],`undo ${i}`);}
  for(let i=0;i<100;i++) {h.render().redoMap();assert.deepEqual(stable(h.render()),afterSnapshots[i],`redo ${i}`);}

});
test('manual edits do not replace generation checkpoints, regenerate rollback retains undo and redo',()=>{
  const {h}=setup();h.render().safelyAddRegionToMap({q:0,r:0},{targetSize:8,coastalPreference:'mainland'});
  const region=h.render().regions[0];h.render().setSelectedHex(region.centerHex);h.render().setSelectedHexBiomeOverride('open_hills');
  let before=stable(h.render());h.render().deleteLastRegion();assert.equal(h.render().regions.length,0);assertUndoRedo(h,before,stable(h.render()));
  h.render().undoMap();before=stable(h.render());
  const stacks=serial([h.render().undoHistory,h.render().redoHistory]);
  const restore=h.injectFunction('chooseRegionCenter',()=>{throw Error('injected regenerate error');});
  h.render().regenerateLastRegion();h.render().finishPendingRegeneration();restore();
  assert.deepEqual(stable(h.render()),before);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
  h.render().regenerateLastRegion();h.render().finishPendingRegeneration();const after=stable(h.render());assertUndoRedo(h,before,after);
  // HX023-E5-R1 / E5-06: Delete restores the checkpoint and Undo restores the manually changed river.
  // HX-BL-069 F1 preserves a deletion of an independent exterior river
  // during Classic reroll, while Delete Last Region keeps checkpoint behavior.
  for(const command of ['deleteLastRegion','regenerateLastRegion'])for(const language of ['ru','en'])for(const kind of ['deleted','moved','unchanged','new-last-region']) {
    const {h}=setup(42),g=h.geometry;h.render().setLanguage(language);
    h.render().addFallbackTractToMap({q:0,r:0});
    const base=h.render().captureDocument().map,a={q:0,r:0},b={q:1,r:0};
    const region={...base.regions[0],hexes:[a,b],centerHex:a,anchorHex:a,finalSize:2,targetSize:2,pointsOfInterest:[],pointOfInterestKinds:{},heightLevel:1};
    const other=new Set(g.getHexCornerPoints(b).map(v=>v.key)),path=g.getHexCornerPoints(a).filter(v=>other.has(v.key));
    h.render().restoreSnapshot({...base,regions:[region],rivers:[],roads:[],crossings:[],hexTerrainByKey:new Map(),waterPoiByKey:new Map(),biomeOverrideByHexKey:new Map(),candidateHexes:g.getCandidateHexes([a,b],new Set()),nextRiverId:1,nextRoadId:1});
    assert.equal(h.render().editRiverDocument({type:'create',regionId:region.id,path,fullness:2}),true);
    const id=h.render().rivers[0].id;
    h.render().addFallbackTractToMap(h.render().candidateHexes[0]);
    assert.equal(h.render().regions.length,2);assert.ok(h.render().history.at(-1).rivers.some(r=>r.id===id));
    if(kind==='deleted')assert.equal(h.render().editRiverDocument({type:'remove',riverId:id,includeArms:true},{confirmed:true}),true);
    if(kind==='moved'||kind==='new-last-region') {
      // R2: use the actual draft/preview UI; replacing may derive a new owner.
      const last=h.render().regions[1];let accepted=null;
      for(const hex of last.hexes) {
        const corners=g.getHexCornerPoints(hex);
        for(let i=0;i<corners.length;i++) {
          const next=[corners[i],corners[(i+1)%corners.length]];
          if(h.render().editRiverDocument({type:'replace',riverId:id,path:next,regionId:region.id,fullness:2},{confirmed:true})&&h.render().rivers.find(r=>r.id===id).regionId===last.id){accepted=next;break;}
        }
        if(accepted)break;
      }
      assert.ok(accepted,'valid path wholly in last region');h.render().undoMap();
      if(kind==='new-last-region') {
        let created=false;
        for(const hex of last.hexes){const vertices=g.getHexCornerPoints(hex);for(let i=0;i<vertices.length;i++){
          if(h.render().editRiverDocument({type:'create',path:[vertices[i],vertices[(i+1)%vertices.length]],regionId:last.id,fullness:1})){created=true;break;}
        }if(created)break;}
        assert.ok(created,'independent new river in last region');
        assert.equal(h.render().rivers.length,2);
      } else {
        h.render().setEditMode(true);assert.equal(h.render().startRiverDraft(id),true);
        for(const v of accepted)assert.equal(h.render().appendRiverDraft(v.key),true);
        h.render().finishRiverDraft();assert.ok(h.render().riverCommandPreview);
        assert.equal(h.render().confirmRiverCommand(h.render().riverCommandPreview),true);
      }
      if(kind==='moved')assert.equal(h.render().rivers.find(r=>r.id===id).regionId,last.id);
    }
    if(kind==='unchanged'||kind==='new-last-region') {
      // Isolate the no-warning contract from automatic river continuation.
      const current=h.render().captureDocument().map,checkpoint=h.render().history.at(-1);
      h.render().restoreSnapshot({...current,rivers:[...checkpoint.rivers,...current.rivers.filter(r=>!checkpoint.rivers.some(old=>old.id===r.id))],riverFeatures:checkpoint.riverFeatures});
      const dialogs=[];h.setWindow({alert(){},confirm:m=>{dialogs.push(m);return true;}});
      h.render()[command]();
      if(command==='regenerateLastRegion')h.render().finishPendingRegeneration();
      assert.equal(dialogs.length,0,'no retained manual river change');continue;
    }
    h.render().setSelectedHex(region.centerHex);h.render().setSelectedHexBiomeOverride('open_hills');h.render().undoMap();assert.ok(h.render().redoHistory.length);
    const beforeSave=stable(h.render());
    const dialogs=[];h.setWindow({alert(){},confirm:m=>{dialogs.push(m);return false;},matchMedia:()=>({matches:false})});
    h.render()[command]();
    if(command==='regenerateLastRegion')h.render().finishPendingRegeneration();
    if (command === 'regenerateLastRegion') {
      assert.deepEqual(dialogs,[],'reroll commits without a confirmation');
      assert.equal(h.render().generationError,null);
      const rerolled=stable(h.render());
      assert.notDeepEqual(rerolled.map.regions[1],beforeSave.map.regions[1]);
      assert.equal(rerolled.map.rivers.some(river => river.id === id),kind !== 'deleted');
      assertUndoRedo(h,beforeSave,rerolled);
      if(kind === 'deleted'){
        h.render().regenerateLastRegion();
        h.render().finishPendingRegeneration();
        assert.ok(!stable(h.render()).map.rivers.some(river => river.id === id));
      }
      continue;
    }
    assert.deepEqual(dialogs,[],'river geometry alone does not interrupt deletion');
    assert.equal(h.render().pendingRegen,null);
    const restored=stable(h.render());assert.ok(restored.map.rivers.some(r=>r.id===id));assertUndoRedo(h,beforeSave,restored);
  }
  // HX023-E5-R3: new cross-region river, no checkpoint identity.
for(const command of ['deleteLastRegion','regenerateLastRegion'])for(const language of ['ru','en']){
 const {h}=setup(42),g=h.geometry;h.render().setLanguage(language);h.setWindow({alert(){}});
 h.render().addFallbackTractToMap({q:0,r:0});
 const base=h.render().captureDocument().map,a={q:0,r:0},b={q:1,r:0};
 const region={...base.regions[0],hexes:[a,b],centerHex:a,anchorHex:a,finalSize:2,targetSize:2,pointsOfInterest:[],pointOfInterestKinds:{},heightLevel:1};
 h.render().restoreSnapshot({...base,regions:[region],rivers:[],roads:[],crossings:[],riverFeatures:{rapids:[],waterfalls:[]},hexTerrainByKey:new Map(),waterPoiByKey:new Map(),biomeOverrideByHexKey:new Map(),candidateHexes:g.getCandidateHexes([a,b],new Set()),nextRiverId:1,nextRoadId:1});
 h.render().addFallbackTractToMap(h.render().candidateHexes[0]);assert.equal(h.render().regions.length,2);
 const current=h.render().captureDocument().map,last=current.regions[1];
 assert.equal(h.render().history.at(-1).rivers.length,0);
 // Fixture omits generation-only river noise before the one actual UI creation.
 h.render().restoreSnapshot({...current,rivers:[],roads:[],crossings:[],riverFeatures:{rapids:[],waterfalls:[]}});
 const ctx=g.buildManualRiverGeometryContext(h.render().captureDocument().map),adj=new Map();
 for(const [edge,owners] of ctx.geometry.edgeOwners){const [u,v]=edge.split('|');for(const [x,y] of [[u,v],[v,u]]){if(!adj.has(x))adj.set(x,[]);adj.get(x).push({key:y,owners});}}
 let accepted=null,trials=0;
 outer:for(const [start,edges] of adj)for(const e of edges.filter(e=>e.owners.length===1&&e.owners[0]===last.id)){
  const queue=[[start,e.key]];
  while(queue.length){const keys=queue.shift(),end=keys.at(-1);if(keys.length>8)continue;
   const hasRetained=keys.slice(1).some((k,i)=>ctx.edgeOwners([keys[i],k].sort().join('|')).includes(region.id));
   if(hasRetained&&ctx.geometry.openVertices.has(end)){
    trials++;assert.ok(trials<=500,'bounded search');
    if(h.render().editRiverDocument({type:'create',path:keys.map(k=>ctx.vertex(k)),regionId:last.id,fullness:1})){accepted=keys;break outer;}
   }
   if(keys.length<8)for(const next of adj.get(end)??[])if(!keys.includes(next.key))queue.push([...keys,next.key]);
  }
 }
 assert.ok(accepted,'valid actual path starts in last region and touches retained region');
 h.render().undoMap();h.render().setEditMode(true);assert.equal(h.render().startRiverDraft(),true);
 for(const key of accepted)assert.equal(h.render().appendRiverDraft(key),true);
 assert.equal(h.render().finishRiverDraft(),true);
 if(h.render().riverCommandPreview)assert.equal(h.render().confirmRiverCommand(h.render().riverCommandPreview),true);
 const river=h.render().rivers.at(-1);assert.equal(river.regionId,last.id);
 assert.ok(river.sectors.some(s=>s.assignedRegionId===region.id),'accepted river changes retained region');
 const authoredName=language==='ru'?'Авторское русло':'Named river';
 if(command==='deleteLastRegion'){
  h.render().showNameTarget(`river:${river.id}`);
  h.render().changeNameDraft(authoredName,h.render().nameDraft);
  assert.equal(h.render().saveNameDraft(),true);
 }
 h.geometry.assertHexcrawlSaveData(h.render().createSaveData());
 h.render().setSelectedHex(region.centerHex);h.render().setSelectedHexBiomeOverride('open_hills');h.render().undoMap();
 const before=structuredClone(h.render().captureDocument()),stacks=structuredClone([h.render().undoHistory,h.render().redoHistory]),dialogs=[];
 assert.ok(stacks[0].length&&stacks[1].length);
 h.setWindow({alert(){},confirm:m=>{dialogs.push(m);return false;}});h.render()[command]();
 if(command==='regenerateLastRegion'){
  assert.ok(h.render().pendingRegen);
  h.render().finishPendingRegeneration();
  assert.equal(h.render().generationError,null);
  assert.deepEqual(dialogs,[]);
 }else{
  assert.equal(dialogs.length,1,'losing a named river from a retained region requires consent');
  assert.ok(dialogs[0].includes(authoredName));
  assert.deepEqual(structuredClone(h.render().captureDocument()),before);
  assert.deepEqual(structuredClone([h.render().undoHistory,h.render().redoHistory]),stacks);
  h.setWindow({alert(){},confirm:()=>true});h.render()[command]();
 }
 assert.equal(h.render().pendingRegen,null);
 const after=structuredClone(h.render().captureDocument());assert.notDeepEqual(after,before);
 h.geometry.assertHexcrawlSaveData(h.render().createSaveData());
 h.render().undoMap();assert.deepEqual(structuredClone(h.render().captureDocument()),before);
 h.render().redoMap();assert.deepEqual(structuredClone(h.render().captureDocument()),after);
}

});
test('a restored river cannot silently overwrite a surviving authored name', () => {
  const {h} = setup(42), g = h.geometry;
  h.setWindow({alert() {}});
  h.render().addFallbackTractToMap({q:0,r:0});
  const base=h.render().captureDocument().map;
  const a={q:0,r:0}, b={q:1,r:0};
  const region={...base.regions[0],hexes:[a,b],centerHex:a,anchorHex:a,finalSize:2,targetSize:2,pointsOfInterest:[],pointOfInterestKinds:{},heightLevel:1};
  h.render().restoreSnapshot({...base,regions:[region],rivers:[],roads:[],crossings:[],hexTerrainByKey:new Map(),waterPoiByKey:new Map(),biomeOverrideByHexKey:new Map(),candidateHexes:g.getCandidateHexes([a,b],new Set()),nextRiverId:1,nextRoadId:1});
  for (const hex of [a,b]) {
    const corners=g.getHexCornerPoints(hex);
    const used=new Set(h.render().rivers.flatMap(river=>river.vertexPath.map(v=>v.key)));
    const path = corners.map((corner,i) => [corner,corners[(i+1)%corners.length]]).find(edge=>edge.every(v=>!used.has(v.key))&&h.render().editRiverDocument({type:'create',regionId:region.id,path:edge,fullness:2}));
    assert.ok(path);
  }
  const [restored,surviving]=h.render().rivers;
  h.render().addFallbackTractToMap(h.render().candidateHexes[0]);
  const checkpoint=h.render().history.at(-1);
  assert.deepEqual(Array.from(checkpoint.rivers.map(river=>river.id)),[restored.id,surviving.id]);
  assert.equal(h.render().editRiverDocument({type:'remove',riverId:restored.id,includeArms:true},{confirmed:true}),true);
  const desiredName=checkpoint.toponyms['river:'+restored.id].ru;
  h.render().setEditMode(true);
  h.render().showNameTarget('river:'+surviving.id);
  h.render().changeNameDraft(desiredName,h.render().nameDraft);
  assert.equal(h.render().saveNameDraft(),true);
  assert.equal(h.render().toponyms['river:'+surviving.id].ru,desiredName);
  const before = stable(h.render());
  const dialogs=[];
  h.setWindow({alert(){},confirm(message){dialogs.push(message);return false;}});
  h.render().deleteLastRegion();
  assert.deepEqual(dialogs, []);
  assert.equal(h.render().toponyms['river:'+surviving.id].ru,desiredName);
  assert.notEqual(h.render().toponyms['river:'+restored.id].ru,desiredName);
  assertUndoRedo(h,before,stable(h.render()));
});

test('pending file read serializes imports and blocks edits, generation and reset',async()=>{
  const {h}=setup();await load(h,fixture);const before=stable(h.render());
  let finish;h.injectFunction('readTextFile',()=>new Promise(resolve=>finish=resolve));
  const first=load(h,fixture);assert.equal(h.render().isImporting,true);
  await load(h,{schema:'wrong'}); h.render().resetMap();h.render().setSelectedHexBiomeOverride('open_hills');
  h.render().safelyAddRegionToMap(h.render().candidateHexes[0],{targetSize:8});
  assert.deepEqual(stable(h.render()),before);finish(JSON.stringify(fixture));await first;
  assert.equal(h.render().isImporting,false);assert.equal(h.render().undoHistory.length,2);
});

test('all manifest saves round-trip unchanged entities, names and can continue then undo',async()=>{
  const manifest=JSON.parse(fs.readFileSync(new URL('./fixtures/import-v2/manifest.json',import.meta.url)));
  const crypto=await import('node:crypto');
  for(const item of manifest.entries) {
    const bytes=fs.readFileSync(new URL('../'+item.path,import.meta.url));
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),item.sha256,item.path);
    const data=JSON.parse(bytes),{h,alerts}=setup(42);await load(h,data);
    assert.deepEqual(alerts,[],item.path);
    const saved=stable(h.render());
    for(const layer of ['regions','rivers','roads','crossings','terrainByHexKey']) assert.deepEqual(saved.map[layer],data.map[layer],item.path+' '+layer);
    for(const layer of ['kingdoms','waterPoiByHexKey','biomeOverrideByHexKey'])assert.deepEqual(saved.map[layer],data.map[layer]??(layer==='kingdoms'||layer==='obstacles'?[]:{}),item.path+' '+layer);
    assert.deepEqual(saved.map.obstacles.map(({id,...o})=>o),data.map.obstacles??[],item.path+' obstacle geometry');
    assert.equal(saved.version,10);assert.equal(saved.counters.nextObstacleId,(data.map.obstacles??[]).length+1);
    if(data.map.toponyms)for(const [key,name] of Object.entries(data.map.toponyms.names))assert.deepEqual(saved.map.toponyms.names[key],name,item.path+' name '+key);
    h.geometry.assertHexcrawlSaveData(serial(h.render().createSaveData()));
    // Reload the normalized export: only savedAt may change.
    await load(h,saved);assert.deepEqual(stable(h.render()),saved,item.path+' normalized roundtrip');
    const anchor=h.render().candidateHexes[0]??{q:0,r:0};
    const result=h.render().safelyAddRegionToMap(anchor,{targetSize:8,coastalPreference:'mainland'});
    assert.equal(result.success,true,item.path+' continuation '+JSON.stringify(result));
    h.render().undoMap();assert.deepEqual(stable(h.render()),saved,item.path+' undo continuation');
  }
});
test('v5 obstacle IDs and counter survive migration, round-trip and history; invalid v5 is atomic',async()=>{
  const legacy=JSON.parse(fs.readFileSync(new URL('./fixtures/import-v2/baseline-mythic.json',import.meta.url)));
  // Structural compatibility is distinct from the restrictions on new commands.
  const obstacle=legacy.map.obstacles[0];
  legacy.map.terrainByHexKey[`${obstacle.hex.q},${obstacle.hex.r}`]={terrainOverride:'sea'};
  const roadId=Math.max(0,...legacy.map.roads.map(r=>r.id))+1;
  legacy.map.roads.push({id:roadId,regionId:legacy.map.regions[0].id,segments:[{from:obstacle.hex,to:obstacle.neighborHex,kind:'road'}]});
  legacy.counters.nextRoadId=roadId+1;
  const {h,alerts}=setup();
  await load(h,legacy);assert.deepEqual(alerts,[]);
  const migrated=stable(h.render());assert.equal(migrated.version,10);
  const sorted=[...legacy.map.obstacles].map(o=>o.edgeKey).sort();
  assert.deepEqual(migrated.map.obstacles,legacy.map.obstacles.map(o=>({...o,id:sorted.indexOf(o.edgeKey)+1})));
  assert.equal(migrated.counters.nextObstacleId,sorted.length+1);
  for(const version of [2,3,4]){
    await load(h,{...legacy,version,generation:migrated.generation});
    assert.deepEqual(stable(h.render()),migrated,'deterministic legacy migration '+version);
  }
  const edited=structuredClone(migrated);edited.map.obstacles.forEach(o=>o.id+=1000);
  delete edited.map.obstacles[0].kingdomId;edited.counters.nextObstacleId=2000;
  const before=stable(h.render());await load(h,edited);assert.deepEqual(stable(h.render()),edited,'persisted IDs not renumbered');
  assertUndoRedo(h,before,edited);
  // A low but safe counter is normalized upwards without touching IDs.
  const low=structuredClone(edited);low.counters.nextObstacleId=1;await load(h,low);
  const normalized=stable(h.render());assert.equal(normalized.counters.nextObstacleId,Math.max(...edited.map.obstacles.map(o=>o.id))+1);
  assert.deepEqual(normalized.map.obstacles,edited.map.obstacles);
  h.render().undoMap();const exact=serial(h.render().captureDocument()),stacks=serial([h.render().undoHistory,h.render().redoHistory]);
  for(const mutate of [d=>delete d.counters.nextObstacleId,d=>d.counters.nextObstacleId=0,d=>d.counters.nextObstacleId=Number.MAX_SAFE_INTEGER+1,
    d=>delete d.map.obstacles[0].id,d=>d.map.obstacles[1].id=d.map.obstacles[0].id,d=>d.map.obstacles[0].id=Number.MAX_SAFE_INTEGER,
    d=>d.map.obstacles[0].neighborHex={...d.map.obstacles[0].hex}]){
    const bad=structuredClone(edited);mutate(bad);const count=alerts.length;await load(h,bad);
    assert.equal(alerts.length,count+1);assert.match(alerts.at(-1),/map\.obstacles|counters\.nextObstacleId/);
    assert.deepEqual(serial(h.render().captureDocument()),exact);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
  }
  h.render().redoMap();assert.deepEqual(stable(h.render()),normalized);
  const resetBefore=stable(h.render());h.render().resetMap();assert.equal(stable(h.render()).counters.nextObstacleId,1);
  h.render().undoMap();assert.deepEqual(stable(h.render()),resetBefore);
  // Actual App commands reuse the prepared context and shared transaction history.
  h.render().setEditMode(true);
  let choice;
  for(const region of h.render().regions)for(const hex of region.hexes){
    if(choice)break;h.render().setSelectedHex(hex);h.render().startObstacleChoice(null);
    choice=h.render().obstacleChoices.find(c=>!c.reason);
  }
  assert.ok(choice,'fixture has an available dry free edge');
  const addBefore=stable(h.render()),allocated=addBefore.counters.nextObstacleId;
  assert.equal(h.render().editObstacleDocument(choice.edit,h.render().obstacleDraft),true);
  const added=stable(h.render());assert.equal(added.counters.nextObstacleId,allocated+1);
  assert.equal(added.map.obstacles.at(-1).id,allocated);assertUndoRedo(h,addBefore,added);
  h.render().startObstacleChoice(allocated);
  const source=added.map.obstacles.at(-1);
  const noOpBefore=serial(h.render().captureDocument()),noOpStacks=serial([h.render().undoHistory,h.render().redoHistory]);
  assert.equal(h.render().editObstacleDocument({type:'move',id:allocated,hex:source.hex,neighborHex:source.neighborHex},h.render().obstacleDraft),true);
  assert.deepEqual(serial(h.render().captureDocument()),noOpBefore);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),noOpStacks);
  h.render().startObstacleChoice(allocated);
  const move=h.render().obstacleChoices.find(c=>!c.reason&&JSON.stringify(c.edit.neighborHex)!==JSON.stringify(source.neighborHex));assert.ok(move);
  assert.equal(h.render().editObstacleDocument(move.edit,h.render().obstacleDraft),true);
  const moved=stable(h.render());assert.equal(moved.counters.nextObstacleId,allocated+1);assert.equal(moved.map.obstacles.at(-1).id,allocated);assertUndoRedo(h,added,moved);
  assert.equal(h.render().editObstacleDocument({type:'remove',id:allocated}),true);
  const removed=stable(h.render());assert.equal(removed.map.obstacles.some(o=>o.id===allocated),false);assertUndoRedo(h,moved,removed);
});
test('no-op and failed imports preserve redo; fresh edit clears it; reset on empty is a no-op',async()=>{
  const {h}=setup();h.render().resetMap();assert.equal(h.render().undoHistory.length,0);
  await load(h,fixture);const r=h.render().regions[0];h.render().setSelectedHex(r.centerHex);
  h.render().setSelectedHexBiomeOverride('open_hills');h.render().setSelectedHexBiomeOverride('open_plains');h.render().undoMap();
  const stacks=serial([h.render().undoHistory,h.render().redoHistory]);
  h.render().setSelectedHexBiomeOverride('open_hills');
  await h.render().handleImportJson({target:{files:[],value:''}});
  assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
  h.render().setSelectedHexBiomeOverride('semi_desert');assert.equal(h.render().redoHistory.length,0);
});


// HIST/UI notes contract: use existing production handler harness and full-document comparisons.
test('notes autosave coalesces a series, preserves redo on no-op, and commits before other operations',async()=>{
  const {h}=setup();await load(h,fixture);
  const hex=fixture.map.regions[0].hexes[0],key=`${hex.q},${hex.r}`;
  h.render().setSelectedHex(hex);const before=stable(h.render()),count=h.render().undoHistory.length;
  for(const text of ['  🗝','  🗝 <b>text</b>','  🗝 <b>text</b>\nsecond  ']) h.render().changeNotesText(key,text);
  const after=stable(h.render());assert.equal(after.map.gmNotesByHexKey[key],'  🗝 <b>text</b>\nsecond  ');
  assert.equal(h.render().undoHistory.length,count+1,'one entry for input series');
  const without=d=>{d=structuredClone(d);delete d.map.gmNotesByHexKey;return d;};
  assert.deepEqual(without(before),without(after));assertUndoRedo(h,before,after);
  h.render().undoMap();const redo=serial(h.render().redoHistory);
  h.render().changeNotesText(key,'temporary');h.render().changeNotesText(key,'');h.render().finishNotesGroup();
  assert.deepEqual(serial(h.render().redoHistory),redo,'net-noop restores prior redo');
  h.render().redoMap();h.render().changeNotesText(key,'');h.render().finishNotesGroup();
  assert.equal(stable(h.render()).map.gmNotesByHexKey[key],undefined);h.render().undoMap();assert.deepEqual(stable(h.render()),after);
  h.render().changeNotesText(key,'last character!');await load(h,fixture);h.render().undoMap();
  assert.equal(stable(h.render()).map.gmNotesByHexKey[key],'last character!','import starts after latest text');
});
test('import replaces notes exactly and legacy imports clear them; malformed notes preserve full history',async()=>{
  const {h,alerts}=setup();const key=fixture.map.regions[0].hexes.map(h=>`${h.q},${h.r}`)[0];
  const a=structuredClone(fixture);a.map.gmNotesByHexKey={[key]:'  A\r\n🗝  '};await load(h,a);const before=stable(h.render());
  const b=structuredClone(a);b.map.gmNotesByHexKey={[key]:'B'};await load(h,b);assertUndoRedo(h,before,stable(h.render()));
  const data=stable(h.render()), stacks=serial([h.render().undoHistory,h.render().redoHistory]);
  b.map.gmNotesByHexKey[key]=null;await load(h,b);assert.equal(alerts.length,1);assert.deepEqual(stable(h.render()),data);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
  await load(h,fixture);assert.deepEqual(stable(h.render()).map.gmNotesByHexKey,{});h.render().undoMap();assert.deepEqual(stable(h.render()),data);
});
test('deleting a real region removes unsupported small lakes and undo restores all of them',()=>{
  const {h}=setup();
  h.render().addFallbackTractToMap({q:0,r:0});
  assert.equal(h.render().switchFineStep(1),true);
  const dryRows=()=>h.render().fineCells.filter(hasFullDrySupport);
  const key=({q,r})=>`${q},${r}`;
  const originalFine=new Set(h.render().fineCells.map(row=>key(row.cell)));
  const first=dryRows(), firstKeys=new Set(first.map(row=>key(row.cell)));
  h.render().switchFineStep(6);
  h.render().addFallbackTractToMap(h.render().candidateHexes[0]);
  assert.equal(h.render().regions.length,2);
  assert.equal(h.render().switchFineStep(1),true);
  const added=dryRows().filter(row=>!firstKeys.has(key(row.cell)));
  assert.ok(first.length&&added.length>=2);
  for(const {cell} of [added[0],added[1],first[0]]){
    const app=h.render();
    assert.equal(app.pickFine(cell,false,app.getDocumentRevision()),true);
    h.render().startSmallLake();
    h.render().commitSmallLake();
    assert.equal(h.render().editError,null);
  }
  const fine=added.find(row=>!originalFine.has(key(row.cell))).cell;
  const app=h.render();
  assert.ok(app.pickFine(fine,false,app.getDocumentRevision()));
  h.render().setFineHover(null);h.render().startFineDraft();
  assert.ok(h.render().changeFineDraft({note:'lake note'},h.render().fineDraft));
  assert.ok(h.render().saveFineDraft(h.render().fineDraft));
  assert.equal(h.render().switchFineStep(6),true);
  const coarse=h.render().regions.at(-1).hexes[0];
  h.render().setSelectedHex(coarse);
  h.render().changeNotesText(key(coarse),'region note');h.render().finishNotesGroup();
  const before=stable(h.render()), count=h.render().undoHistory.length, prompts=[];
  h.setWindow({confirm:prompt=>{prompts.push(prompt);return false;}});
  h.render().deleteLastRegion();
  assert.deepEqual(stable(h.render()),before);
  assert.equal(h.render().undoHistory.length,count);
  assert.doesNotMatch(prompts.at(-1),/малые озёра/);
  assert.doesNotMatch(prompts.at(-1),/№3/);
  assert.equal(prompts.length,1);
  assert.ok(prompts[0].includes(key(fine))&&prompts[0].includes(key(coarse)));
  assert.match(prompts[0],/локальные правки/);
  assert.match(prompts[0],/заметки мастера/);
  h.setWindow({confirm:prompt=>{prompts.push(prompt);return true;}});
  h.render().deleteLastRegion();
  const after=stable(h.render());
  assert.deepEqual(prompts,[prompts[0],prompts[0]]);
  assert.equal(after.map.regions.length,1);
  assert.deepEqual(after.map.physicalGrid.smallLakes,{nextId:4,lakes:[before.map.physicalGrid.smallLakes.lakes[2]]});
  assert.equal(h.render().undoHistory.length,count+1);
  assertUndoRedo(h,before,after);
});
test('a new trail crossing a retained small lake is rejected before save and history',async()=>{
  const {h,alerts}=setup();
  await load(h,JSON.parse(fs.readFileSync(new URL('./fixtures/e6-water-editor.json',import.meta.url))));
  assert.equal(h.render().switchFineStep(1),true);
  const {pickFine,getDocumentRevision}=h.render();
  assert.equal(pickFine({q:3,r:-12},false,getDocumentRevision()),true);
  h.render().startSmallLake();h.render().commitSmallLake();
  assert.equal(h.render().editError,null);
  assert.equal(h.render().switchFineStep(6),true);
  const before=stable(h.render()),stacks=serial([h.render().undoHistory,h.render().redoHistory]);
  assert.equal(before.map.physicalGrid.smallLakes.lakes.length,1);
  const trail={type:'create',path:[{q:0,r:-2},{q:1,r:-2}],kind:'trail'};
  assert.equal(h.render().editRoadDocument(trail),false);
  assert.match(h.render().editError,/Берег малого озера пересекает дорогу или тропу №1/);
  assert.deepEqual(stable(h.render()),before);
  assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
  await load(h,before);assert.deepEqual(alerts,[]);assert.deepEqual(stable(h.render()),before);
  h.render().undoMap();assert.deepEqual(stable(h.render()),before);
  h.render().redoMap();assert.deepEqual(stable(h.render()),before);
});
test('regeneration is immediate and checkpoint replacement losses can be undone together',async()=>{
  const {h}=setup(42), app=()=>h.render();
  await load(h,JSON.parse(fs.readFileSync(new URL('./fixtures/e6-water-editor.json',import.meta.url))));
  assert.ok(app().chooseKnaveProfile(true));
  const geometry=h.geometry.buildManualRiverGeometryContext(app().captureDocument().map);
  const path=['-24.249,-98','-24.249,-70','0,-56','0,-28','24.249,-14','24.249,14','0,28','0,56','-24.249,70','-24.249,98']
    .map(key=>geometry.vertex(key));
  assert.ok(app().editRiverDocument({type:'create',regionId:1,path,fullness:1}));
  assert.ok(app().safelyAddRegionToMap({q:3,r:3}).success);
  assert.ok(app().editRiverDocument({type:'remove',riverId:1,includeArms:true},{confirmed:true}));
  const last = app().regions.at(-1);
  const point = last.centralPoiKind && !last.suppressCentralPoi && !last.isTract ? last.centerHex : last.pointsOfInterest[0];
  assert.ok(point,'fixture has a point in the replaced region');
  app().setEditMode(true);
  app().showNameTarget(`poi:${last.id}:${point.q},${point.r}`);
  app().changeNameDraft('Сторожевая башня',app().nameDraft);
  app().changeOtherNameDraft('Watchtower',app().nameDraft);
  assert.ok(app().saveNameDraft());
  assert.ok(app().switchFineStep(1));
  for(const cell of [{q:29,r:7},{q:31,r:7}]){
    assert.ok(app().pickFine(cell,false,app().getDocumentRevision()));
    app().removeSelectedSmallLake();
  }
  assert.ok(app().switchFineStep(6));
  const originalMap=app().captureDocument().map;
  const key=({q,r})=>q+','+r;
  const oldCoverage=new Set(projectOneMile(h.geometry.oneMileSources(originalMap),originalMap.physicalGrid.grid.origin)
    .filter(hasFullOneMileSupport).map(row=>key(row.cell)));
  app().setGenSizeCategory('tract');
  const before=stable(app()), stacks=structuredClone([app().undoHistory,app().redoHistory]);
  const prompts=[];
  h.setWindow({confirm:message=>{prompts.push(message);return false;}});
  app().regenerateLastRegion();
  app().finishPendingRegeneration();
  assert.deepEqual(prompts,[]);
  const after=stable(app());
  assert.ok(!after.map.rivers.some(river => river.id === 1),'reroll does not restore the deleted exterior river');
  const remaining=new Set(after.map.physicalGrid.smallLakes.lakes.map(lake=>lake.id));
  const lost=before.map.physicalGrid.smallLakes.lakes.filter(lake=>!remaining.has(lake.id));
  assert.ok(lost.length>0);
  const previous=before.map.physicalGrid.smallLakes;
  assert.ok(previous.lakes.every(lake=>lake.id!==17&&lake.id!==19),'fixture lakes were deleted before regeneration');
  const created=after.map.physicalGrid.smallLakes.lakes.filter(lake=>lake.id>=previous.nextId);
  assert.ok(created.length>0,'newly covered area still receives lakes');
  for(const lake of created)for(const cell of lake.cells){
    assert.ok(!oldCoverage.has(key(cell)),'regeneration rolled an already covered cell '+key(cell));
  }
  assert.equal(app().undoHistory.length,stacks[0].length+1);
  assertUndoRedo(h,before,after);
});
test('restoring a region checkpoint automatically removes lakes conflicting with the restored paths',async()=>{
  const {h,alerts}=setup();
  const source=JSON.parse(fs.readFileSync(new URL('./fixtures/e6-water-editor.json',import.meta.url)));
  const trail={id:1,regionId:1,segments:[{from:{q:0,r:-1},to:{q:1,r:-1},kind:'trail'}]};
  source.map.roads=[trail];source.map.nextRoadId=2;
  await load(h,source);
  h.render().addFallbackTractToMap(h.render().candidateHexes[0]);
  assert.equal(h.render().regions.length,2);
  assert.equal(h.render().editRoadDocument({type:'remove',roadId:trail.id}),true);
  assert.equal(h.render().switchFineStep(1),true);
  for(const cell of [{q:3,r:-6},{q:9,r:13}]){
    const app=h.render();
    assert.equal(app.pickFine(cell,false,app.getDocumentRevision()),true);
    h.render().startSmallLake();
    h.render().commitSmallLake();
    assert.equal(h.render().editError,null);
  }
  assert.equal(h.render().switchFineStep(6),true);
  const before=stable(h.render()),stacks=serial([h.render().undoHistory,h.render().redoHistory]);
  h.setWindow({alert:m=>alerts.push(m),confirm:()=>assert.fail('Unexpected confirmation for a lake loss')});
  h.render().deleteLastRegion();
  const after=stable(h.render());
  assert.equal(after.map.regions.length,1);
  assert.deepEqual(after.map.roads,[trail]);
  assert.deepEqual(after.map.physicalGrid.smallLakes,{nextId:3,lakes:[before.map.physicalGrid.smallLakes.lakes[1]]});
  assert.equal(h.render().undoHistory.length,stacks[0].length+1);
  assertUndoRedo(h,before,after);
  await load(h,after);
  assert.deepEqual(alerts,[]);
  assert.deepEqual(stable(h.render()),after);
});
test('removing a neighbouring lake preserves a legacy shoreline across deletion, water editing and reload',async()=>{
  const {h,alerts}=setup();
  h.render().addFallbackTractToMap({q:0,r:0});
  h.render().addFallbackTractToMap(h.render().candidateHexes[0]);
  const retained={id:1,origin:'manual',cells:[{q:-8,r:-3}]};
  const adjacent={id:2,origin:'manual',cells:[{q:-8,r:-4},{q:-7,r:-4},{q:-6,r:-4},{q:-6,r:-3}]};
  const pick=cell=>assert.ok(h.render().pickFine(cell,false,h.render().getDocumentRevision()));
  const mask=()=>serial(h.render().acceptedLakeArtwork.views.find(view=>view.lake.id===1).lake.cells);
  assert.ok(h.render().switchFineStep(1));
  pick(retained.cells[0]);h.render().startSmallLake();h.render().commitSmallLake();
  assert.ok(h.render().switchFineStep(6));
  const legacy=stable(h.render());
  legacy.map.physicalGrid.smallLakes={nextId:3,lakes:[retained,adjacent]};
  for(const action of ['remove','water']){
    await load(h,legacy);
    assert.ok(h.render().switchFineStep(1));
    assert.deepEqual(mask(),retained.cells);
    if(action==='remove'){
      pick(adjacent.cells[0]);h.render().removeSelectedSmallLake();
    }else{
      assert.ok(h.render().switchFineStep(6));
      h.render().setEditMode(true);h.render().setSelectedHex({q:-1,r:0});
      assert.ok(h.render().startWaterDraft('lake'));
      assert.ok(h.render().finishWaterDraft());
    }
    const after=stable(h.render());
    assert.deepEqual(after.map.physicalGrid.smallLakes,{nextId:3,lakes:[retained]});
    h.render().undoMap();
    assert.deepEqual(stable(h.render()).map.physicalGrid.smallLakes,legacy.map.physicalGrid.smallLakes);
    h.render().redoMap();assert.deepEqual(stable(h.render()),after);
    await load(h,after);
    assert.ok(h.render().switchFineStep(1));assert.deepEqual(mask(),retained.cells);
    assert.deepEqual(alerts,[]);
  }
});
test('expanding into a dry neighbour keeps the accepted manual shore, including legacy saves',async()=>{
  const {h,alerts}=setup();
  const source=JSON.parse(fs.readFileSync(new URL('./fixtures/e6-water-editor.json',import.meta.url)));
  const shore=()=>serial(h.render().acceptedLakeArtwork.views[0].lake.cells);
  const acceptedCells=[{q:9,r:13}];
  await load(h,source);
  assert.equal(h.render().switchFineStep(1),true);
  const app=h.render();
  assert.equal(app.pickFine({q:9,r:13},false,app.getDocumentRevision()),true);
  h.render().startSmallLake();h.render().commitSmallLake();
  assert.deepEqual(shore(),acceptedCells);
  assert.equal(h.render().switchFineStep(6),true);
  const saved=stable(h.render());
  const legacy=structuredClone(saved);
  legacy.map.physicalGrid.smallLakes.lakes[0].shoreCells=[{q:10,r:12}];
  for(const input of [saved,legacy]){
    await load(h,input);
    assert.deepEqual(stable(h.render()),input);
    const generated=h.render().safelyAddRegionToMap({q:3,r:3});
    assert.equal(generated.success,true);
    const result=stable(h.render());
    assert.equal(result.map.regions.length,2);
    assert.deepEqual(result.map.physicalGrid.smallLakes.lakes.find(lake=>lake.id===1),input.map.physicalGrid.smallLakes.lakes[0]);
    assertUndoRedo(h,input,result);
    h.setWindow({alert:m=>alerts.push(m),confirm:()=>true,matchMedia:()=>({matches:false})});
    h.render().deleteLastRegion();
    const restored=stable(h.render());
    assert.equal(restored.map.regions.length,input.map.regions.length);
    assert.equal(restored.map.physicalGrid.smallLakes.nextId,input.map.physicalGrid.smallLakes.nextId);
    assert.ok(result.map.physicalGrid.smallLakes.lakes.length>1);
    assert.ok(h.render().safelyAddRegionToMap({q:3,r:3}).success);
    assert.deepEqual(stable(h.render()).map.physicalGrid.smallLakes,result.map.physicalGrid.smallLakes);
    await load(h,result);
    assert.equal(h.render().switchFineStep(1),true);
    assert.ok(h.render().fineCells.some(row=>row.cell.q===8&&row.cell.r===14&&hasFullDrySupport(row)));
    assert.deepEqual(shore(),acceptedCells);
    assert.deepEqual(alerts,[]);
  }
});
test('delete retains latest surviving notes, confirms loss, undo restores; generation conflict is rejected before commit',async()=>{
  const {h}=setup();h.setWindow({alert(){},confirm:()=>false,matchMedia:()=>({matches:false})});
  h.render().addFallbackTractToMap({q:0,r:0});h.render().addFallbackTractToMap(h.render().candidateHexes[0]);
  const a=h.render().regions[0].hexes[0],ak=`${a.q},${a.r}`,b=h.render().regions[1].hexes[0],bk=`${b.q},${b.r}`;
  h.render().setSelectedHex(a);h.render().changeNotesText(ak,'latest first');h.render().finishNotesGroup();
  h.render().setSelectedHex(b);h.render().changeNotesText(bk,'second');h.render().finishNotesGroup();const before=stable(h.render());
  h.render().deleteLastRegion();assert.deepEqual(stable(h.render()),before);
  h.setWindow({alert(){},confirm:()=>true,matchMedia:()=>({matches:false})});h.render().deleteLastRegion();
  assert.deepEqual(stable(h.render()).map.gmNotesByHexKey,{[ak]:'latest first'});assertUndoRedo(h,before,stable(h.render()));
  const doc=h.render().captureDocument(),stacks=serial([h.render().undoHistory,h.render().redoHistory]);
  const map={...doc.map,regions:[],hexTerrainByKey:new Map()};
  assert.throws(()=>h.render().recordGenerated(doc.map,map,a,h.render().captureGenerationBackup()),/notes|заметк/);
  assert.deepEqual(serial(h.render().captureDocument()),serial(doc));assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
  // Force the actual generation finalizer to propose losing a noted water hex.
  const source=stable(h.render());source.map.terrainByHexKey['999,999']={terrainOverride:'sea'};source.map.seas.push({id:source.map.nextSeaId++,hexKeys:['999,999']});source.map.gmNotesByHexKey['999,999']='keep sea';
  await load(h,source);const exact=serial(h.render().captureDocument()),timeline=serial([h.render().undoHistory,h.render().redoHistory]);
  const restores=[];
  for(const name of ['completeRegionRiverEnds','reconcileRegionRiverModel']) {
    const original=h.geometry[name];restores.push(h.injectFunction(name,(...args)=>{const result=original(...args);if(result.terrain){result.terrain=new Map(result.terrain);result.terrain.delete('999,999');}return result;}));
  }
  const result=h.render().safelyAddRegionToMap(h.render().candidateHexes[0],{targetSize:8,coastalPreference:'mainland'});
  restores.forEach(restore=>restore());assert.equal(result.success,false);assert.match(result.diagnostic.message,/999,999/);
  assert.deepEqual(serial(h.render().captureDocument()),exact);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),timeline);
});

test('direct names change only the captured locale; exact history, validation, legacy other locale and stale fault guards',async()=>{
  // N01/N03/N04: helper-unit rename cases already exist; this protects the actual
  // App boundary, its distinct kingdom storage and delayed document handlers.
  const {h}=setup();
  const source=JSON.parse(fs.readFileSync(new URL('./fixtures/import-v2/baseline-mythic.json',import.meta.url)));
  source.map.kingdoms[0].name.ru='x'.repeat(81); // previously valid legacy kingdom name
  await load(h,source);
  const navigationBefore=stable(h.render()),navigationHistory=serial([h.render().undoHistory,h.render().redoHistory]);
  for(const target of h.render().nameTargets){
    const hex=h.render().nameTargetHex(target.key);if(!hex)continue;
    assert.equal(h.render().selectNameTarget(target.key),true);assert.deepEqual(serial(h.render().selectedHex),serial(hex));
    if(target.type==='river'){const river=h.render().rivers.find(r=>`river:${r.id}`===target.key);const edges=new Set(river.vertexPath.slice(1).map((v,i)=>[river.vertexPath[i].key,v.key].sort().join('|')));assert.ok([...h.geometry.getHexEdgeKeys(hex)].some(e=>edges.has(e)));}
  }
  const afterNavigation=stable(h.render());assert.deepEqual(afterNavigation.map,navigationBefore.map);assert.deepEqual(afterNavigation.generation,navigationBefore.generation);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),navigationHistory);
  const staleNavigation=h.render().selectNameTarget;h.render().resetMap();assert.equal(staleNavigation('region:1'),false);await load(h,source);
  const legacyStacks=serial([h.render().undoHistory,h.render().redoHistory]);
  h.render().showNameTarget('kingdom:'+source.map.kingdoms[0].id);
  assert.equal(h.render().saveNameDraft(),true,'unchanged legacy name is a no-op');
  assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),legacyStacks);
  const targets=h.render().nameTargets;
  for(const type of ['region','settlement','river','lake','kingdom']) {
    const target=targets.find(t=>t.type===type);assert.ok(target,type+' target');
    for (const locale of ['en','ru']) {
    h.render().setLanguage(locale);
    const before=stable(h.render()), length=h.render().undoHistory.length;
    h.render().showNameTarget(target.key);
    let draft=h.render().nameDraft;
    h.render().changeNameDraft(locale==='ru'?'Автор '+type:'Author '+type,draft);
    const dirty=h.render();dirty.resetMap();await load(h,fixture);dirty.undoMap();
    assert.deepEqual(stable(h.render()),before,'dirty mutation guards');
    assert.equal(h.render().saveNameDraft(),true);
    const after=stable(h.render());assert.equal(h.render().undoHistory.length,length+1);
    const expected=structuredClone(before);
    if(type==='kingdom')expected.map.kingdoms.find(k=>`kingdom:${k.id}`===target.key).name[locale]=locale==='ru'?'Автор '+type:'Author '+type;
    else expected.map.toponyms.names[target.key][locale]=locale==='ru'?'Автор '+type:'Author '+type;
    assert.deepEqual(after,expected,'only captured locale changed, other locale literal');assertUndoRedo(h,before,after);
    }
  }
  h.render().undoMap();
  const exact=stable(h.render()), stacks=serial([h.render().undoHistory,h.render().redoHistory]);
  h.render().showNameTarget(h.render().nameTargets[0].key);
  h.render().changeNameDraft('invalid\u0000name',h.render().nameDraft);
  assert.equal(h.render().saveNameDraft(),false);assert.ok(h.render().nameErrors.general);h.render().cancelNameDraft();
  h.render().showNameTarget(h.render().nameTargets[0].key);
  h.render().changeNameDraft('Prepared failure',h.render().nameDraft);
  const restoreClone=h.injectFunction('structuredClone',()=>{throw Error('name preparation fault');});
  assert.equal(h.render().saveNameDraft(),false);restoreClone();h.render().cancelNameDraft();
  assert.deepEqual(stable(h.render()),exact);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
  const key=h.render().nameTargets[0].key;
  h.render().showNameTarget(key);h.render().saveNameDraft();
  assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks,'no-op keeps redo');
  h.render().showNameTarget(key);let draft=h.render().nameDraft;
  h.render().changeNameDraft('must never apply',draft);
  const staleSave=h.render().saveNameDraft, staleDraft=h.render().nameDraft;
  const replacement=h.render().captureDocument();h.render().applyDocument(replacement);
  assert.equal(staleSave(staleDraft),false);
  assert.deepEqual(stable(h.render()),exact,'stale handler preserves replacement');
  assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
});

// E2 adds canonical region changes, distinct from already covered local override writes.
// Reuse the actual-handler harness rather than a second transaction implementation.
test('region biome respects stored height and canonical neighbors, keeps all overrides and exact metadata/history',async()=>{
  const {h}=setup();await load(h,fixture);
  const legacy=stable(h.render());const legacyKey=Object.keys(legacy.map.toponyms.names).find(k=>k.startsWith('region:'));
  legacy.map.toponyms.names[legacyKey].kind='river'; // accepted old metadata, unrelated to terrain
  h.geometry.assertHexcrawlSaveData(legacy);await load(h,legacy);
  const r=h.render().regions[0];h.render().setSelectedHex(r.centerHex);
  h.render().setSelectedHexBiomeOverride('semi_desert');
  assert.deepEqual(stable(h.render()).map.toponyms,legacy.map.toponyms,'local terrain preserves literal legacy name metadata');
  const before=stable(h.render()), stacks=serial([h.render().undoHistory,h.render().redoHistory]);
  const choices=Object.values(h.geometry.BIOMES).filter(b=>b.heightLevel===r.heightLevel);
  assert.equal(choices.length,({1:18,2:8,3:8})[r.heightLevel]);
  for(const b of Object.values(h.geometry.BIOMES)) {
    const allowed=!h.render().regionBiomeReason(r,b.id);
    const previous=stable(h.render());
    h.render().setSelectedRegionBiome(b.id);
    const next=stable(h.render());
    if(!allowed||b.id===r.biomeId) assert.deepEqual(next,previous,'unavailable/no-op '+b.id);
    else {
      const expected=structuredClone(previous), region=expected.map.regions.find(x=>x.id===r.id);
      Object.assign(region,{biomeId:b.id,biomeLabel:b.label,biomePrimaryEmoji:b.primaryEmoji,biomeSecondaryEmojis:[...b.secondaryEmojis],biomeEmojiLabel:b.primaryEmoji+b.secondaryEmojis.join('')});
      assert.deepEqual(next,expected,'only five canonical fields '+b.id);
      assertUndoRedo(h,previous,next);h.render().undoMap();
    }
  }
  const valid=choices.find(b=>b.id!==r.biomeId&&!h.render().regionBiomeReason(r,b.id));assert.ok(valid);
  const exact=stable(h.render()), timeline=serial([h.render().undoHistory,h.render().redoHistory]);
  const restore=h.injectFunction('structuredClone',()=>{throw Error('biome preparation fault');});
  h.render().setSelectedRegionBiome(valid.id);restore();
  assert.deepEqual(stable(h.render()),exact);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),timeline);
  h.render().setSelectedRegionBiome(valid.id);const edited=stable(h.render());
  const {h:other}=setup();await load(other,edited);
  const anchor=h.render().candidateHexes[0];
  const first=h.render().safelyAddRegionToMap(anchor,{targetSize:8,coastalPreference:'mainland'});
  const second=other.render().safelyAddRegionToMap(anchor,{targetSize:8,coastalPreference:'mainland'});
  assert.equal(first.success,true);assert.equal(second.success,true);
  assert.deepEqual(stable(h.render()),stable(other.render()),'two edited copies continue identically');
  h.render().undoMap();assert.deepEqual(stable(h.render()),edited);
  const stale=h.render().setSelectedRegionBiome;
  await load(h,fixture);const replacement=stable(h.render());stale(valid.id);assert.deepEqual(stable(h.render()),replacement,'old callback cannot change imported world');
  // Canonical neighbors (not visual overrides) constrain a new manual choice.
  const neighbor=h.render().regions.find(n=>n.id!==r.id&&n.hexes.some(x=>r.hexes.some(y=>h.geometry.getHexNeighbors(y).some(z=>z.q===x.q&&z.r===x.r))));
  if(neighbor)for(const b of choices) if(b.id!==neighbor.biomeId&&!h.geometry.isBiomesCompatible(b.id,neighbor.biomeId,h.geometry.BIOME_COMPATIBILITY_MATRIX)) assert.ok(h.render().regionBiomeReason(r,b.id));
  assert.ok(before.map.biomeOverrideByHexKey[`${r.centerHex.q},${r.centerHex.r}`]);
});

// E3 preparation has no UI yet. Exercise the actual commit, not a copied history model.
test('manual road command commits exactly once and stale callback cannot write after import',async()=>{
  const {h,alerts}=setup();await load(h,fixture);assert.deepEqual(alerts,[]);
  const app=h.render(),r=app.roads[0],s=r.segments[0];
  const segmentKey=[`${s.from.q},${s.from.r}`,`${s.to.q},${s.to.r}`].sort().join('|');
  const same={type:'kind',roadId:r.id,segmentKey,kind:s.kind};
  const before=stable(app),stack=app.undoHistory.length;
  assert.equal(app.editRoadDocument(same),true);assert.equal(h.render().undoHistory.length,stack);
  // Use a new path between neighbouring named/destination hexes via the imported fixture.
  // The real crossing handler provides a mutation whenever the fixture has a crossing.
  const crossing=before.map.crossings[0];assert.ok(crossing,'fixture crossing required');
  const command={type:'crossing',roadId:crossing.roadId,segmentKey:crossing.roadSegmentKey,riverId:crossing.riverId,kind:crossing.kind==='bridge'?'ferry':'bridge'};
  assert.equal(h.render().editRoadDocument(command),true);
  const arrows = h.render().riverDirectionArrows;
  assert.ok(arrows.length > 0, 'ordinary river edges still show flow');
  const crossingEdges = new Set(before.map.crossings.map(c => c.riverEdgeKey));
  assert.ok(arrows.every(arrow => !crossingEdges.has(arrow.edgeKey)), 'crossing symbols have no flow arrow');
  const after=stable(h.render());assert.notDeepEqual(after,before);assert.equal(h.render().undoHistory.length,stack+1);assertUndoRedo(h,before,after);
  const stale=h.render().editRoadDocument;await load(h,fixture);const imported=stable(h.render());
  assert.equal(stale(command),false);assert.deepEqual(stable(h.render()),imported);
});

test('road draft is ephemeral, blocks other writes, commits once and stale finish is inert',async()=>{
 const {h}=setup(),data=structuredClone(fixture),segment=data.map.roads[0].segments[0];
 const suppressed=JSON.parse(fs.readFileSync(new URL('./fixtures/suppressed-road-endpoint.json',import.meta.url)));
 for(const isTract of [false,true]){
  const input=structuredClone(suppressed),region=input.map.regions.find(r=>r.id===1);
  region.isTract=isTract;region.suppressCentralPoi=!isTract;
  await load(h,input);h.render().setSelectedHex({q:4,r:6});h.render().setEditMode(true);
  const before=stable(h.render()),history=serial([h.render().undoHistory,h.render().redoHistory]);
  h.render().startRoadDraft();h.render().appendRoadDraft({q:3,r:6});
  assert.equal(h.render().finishRoadDraft(),false,'empty suppressed/tract center is not a destination');
  assert.deepEqual(stable(h.render()),before);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),history);
  h.render().resetRoadDraft();region.pointsOfInterest.push({q:3,r:6});await load(h,input);
  assert.equal(h.render().editRoadDocument({type:'create',path:[{q:4,r:6},{q:3,r:6}],kind:'trail'}),true,'explicit POI remains eligible');
 }

 data.map.roads=[];data.map.crossings=[];
 for(const p of [segment.from,segment.to]){const r=data.map.regions.find(r=>r.hexes.some(x=>x.q===p.q&&x.r===p.r));assert.ok(r);const central=r.centralPoiKind&&!r.suppressCentralPoi&&!r.isTract&&r.centerHex.q===p.q&&r.centerHex.r===p.r;if(!central&&!r.pointsOfInterest.some(x=>x.q===p.q&&x.r===p.r))r.pointsOfInterest.push({...p});}
 await load(h,data);h.render().setSelectedHex(segment.from);h.render().setEditMode(true);
 const before=stable(h.render()),stacks=serial([h.render().undoHistory,h.render().redoHistory]);
 assert.equal(h.render().startRoadDraft(),true);
 assert.equal(h.render().finishRoadDraft(),false);assert.deepEqual(stable(h.render()),before);
 h.render().resetMap();h.render().undoMap();h.render().setSelectedPoiKind('ruins');await load(h,fixture);
 assert.deepEqual(stable(h.render()),before);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
 assert.equal(h.render().appendRoadDraft({q:999,r:999}),false);
 assert.equal(h.render().appendRoadDraft(segment.to),true);
 h.render().resetRoadDraft();assert.deepEqual(stable(h.render()),before);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
 h.render().startRoadDraft();h.render().appendRoadDraft(segment.to);
 const stale=h.render().finishRoadDraft;assert.equal(stale(),true);const after=stable(h.render());
 assert.equal(after.map.roads.length,1);assert.equal(h.render().undoHistory.length,stacks[0].length+1);assert.equal(h.render().roadDraft,null);assert.deepEqual(after.generation,before.generation);
 assertUndoRedo(h,before,after);await load(h,fixture);const imported=stable(h.render());stale();assert.deepEqual(stable(h.render()),imported);
});

test('E5 native v7 feature intentions and counter survive real import, edits, history and rejected files',async()=>{
  const {h,alerts}=setup();await load(h,fixture);const legacy=stable(h.render());
  assert.equal(legacy.version,10);assert.deepEqual(legacy.map.riverFeatures,{rapids:[],waterfalls:[]});
  const native=structuredClone(legacy), eligibility=h.geometry.riverFeatureEligibility(native.map.rivers,native.map.regions,new Map(Object.entries(native.map.terrainByHexKey)),native.map.crossings);
  const targets=native.map.rivers.flatMap(r=>r.vertexPath.slice(1).map((v,i)=>({riverId:r.id,edgeKey:[r.vertexPath[i].key,v.key].sort().join('|')})));
  const rapid=targets.find(e=>eligibility.rapid(e.riverId,e.edgeKey));assert.ok(rapid,'fixture has a real eligible rapid edge');
  const vertex=native.map.rivers[0].vertexPath[0].key;
  native.map.riverFeatures={rapids:[{...rapid,state:'on'}],waterfalls:[{vertexKey:vertex,state:'off'}]};native.counters.nextRiverId+=100;
  await load(h,native);assert.equal(alerts.length,0);const imported=stable(h.render());assert.deepEqual(imported.map.riverFeatures,native.map.riverFeatures);assert.equal(imported.counters.nextRiverId,native.counters.nextRiverId);
  assert.ok(h.render().rapidRiverEdgeKeys.has(rapid.edgeKey),'renderer uses saved On');assertUndoRedo(h,legacy,imported);
  const region=imported.map.regions[0];h.render().setSelectedHex(region.centerHex);const before=stable(h.render());h.render().setSelectedHexBiomeOverride('open_hills');const edited=stable(h.render());assert.deepEqual(edited.map.riverFeatures,before.map.riverFeatures);assert.equal(edited.counters.nextRiverId,before.counters.nextRiverId);assertUndoRedo(h,before,edited);
  // Native Off persists even where Auto could be false, and actually suppresses the marker.
  const off=structuredClone(edited);off.map.riverFeatures.rapids[0].state='off';await load(h,off);assert.equal(alerts.length,0);assert.equal(h.render().rapidRiverEdgeKeys.has(rapid.edgeKey),false);
  await load(h,stable(h.render()));assert.equal(alerts.length,0);assert.equal(stable(h.render()).map.riverFeatures.rapids[0].state,'off');
  h.render().undoMap();const document=serial(h.render().captureDocument()),stacks=serial([h.render().undoHistory,h.render().redoHistory]);
  for(const mutate of [d=>delete d.map.riverFeatures,d=>delete d.counters.nextRiverId,d=>d.counters.nextRiverId=0,d=>d.map.riverFeatures.rapids[0].state=['on'],d=>d.map.riverFeatures.rapids.push({...d.map.riverFeatures.rapids[0]}),d=>d.map.riverFeatures.waterfalls[0].state='on']){
    const invalid=structuredClone(off);mutate(invalid);const n=alerts.length;await load(h,invalid);assert.equal(alerts.length,n+1);assert.deepEqual(serial(h.render().captureDocument()),document);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
  }
});

function riverBackendFixture(withCrossing){
 const {h}=setup();h.render().addFallbackTractToMap({q:0,r:0});const g=h.geometry,base=h.render().captureDocument().map,a={q:0,r:0},b={q:1,r:0};
 const region={...base.regions[0],hexes:[a,b],centerHex:a,anchorHex:a,finalSize:2,targetSize:2,pointsOfInterest:[],pointOfInterestKinds:{},heightLevel:1};
 const corners=g.getHexCornerPoints(a),other=new Set(g.getHexCornerPoints(b).map(v=>v.key)),path=corners.filter(v=>other.has(v.key));assert.equal(path.length,2);
 const edge=path.map(v=>v.key).sort().join('|'),river={id:1,regionId:region.id,vertexPath:path,sectors:g.createInitialRiverSectors(1,path,2,{},region.id)},key='1:0,0|1,0:1';
 const road={id:1,regionId:region.id,segments:[{from:a,to:b,kind:'road'}]};
 h.render().restoreSnapshot({...base,regions:[region],rivers:[river],roads:withCrossing?[road]:[],crossings:withCrossing?[{key,roadId:1,roadSegmentKey:'0,0|1,0',riverId:1,riverEdgeKey:edge,kind:'ford'}]:[],hexTerrainByKey:new Map(),waterPoiByKey:new Map(),biomeOverrideByHexKey:new Map(),candidateHexes:g.getCandidateHexes([a,b],new Set()),nextRiverId:2,nextRoadId:withCrossing?2:1});
 return {h,g,path,edge,key,a,b};
}
// New contracts: real river backend with crossings/history and same-transaction
// E3 feature resolution. Existing pure tests cannot prove setters/revisions.
test('E5 real river transaction resolves deep ford once and preserves no-op, failure and exact undo redo',()=>{
 const {h,g,edge,key}=riverBackendFixture(true),before=stable(h.render()),stacks=serial([h.render().undoHistory,h.render().redoHistory]),f={type:'fullness',riverId:1,edgeKey:edge,fullness:3};
 assert.equal(h.render().editRiverDocument(f),false);assert.deepEqual(stable(h.render()),before);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
 h.render().setEditMode(true);
 assert.equal(h.render().requestRiverCommand(f),false);assert.equal(h.render().riverPreviewPlan.plan.unresolvedCrossings.length,1);assert.equal(h.render().confirmRiverCommand(),false);
 const cancelled=h.render().confirmRiverCommand;h.render().cancelRiverCommand();assert.equal(cancelled(),false);assert.deepEqual(stable(h.render()),before);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
 h.render().requestRiverCommand(f);const firstPreview=h.render().riverCommandPreview;h.render().changeRiverPreview({crossingKinds:{[key]:'ferry'}});assert.equal(h.render().confirmRiverCommand(firstPreview),false,'old preview callback is inert');
 assert.equal(h.render().riverPreviewPlan.plan.unresolvedCrossings.length,0);h.render().cancelRiverCommand();
 const stale=h.render().editRiverDocument;assert.equal(stale(f,{crossingKinds:{[key]:'bridge'},confirmed:true}),true);const after=stable(h.render());assert.equal(after.map.crossings[0].kind,'bridge');assert.ok(after.map.rivers[0].sectors.every(s=>s.fullness===3));assert.deepEqual(after.generation,before.generation);assert.equal(h.render().undoHistory.length,stacks[0].length+1);assert.equal(stale(f),false);assertUndoRedo(h,before,after);
 const document=serial(h.render().captureDocument()),history=serial([h.render().undoHistory,h.render().redoHistory]);const restore=h.injectFunction('getToponymEntities',()=>{throw Error('river preparation clone/name fault');});assert.equal(h.render().editRiverDocument({...f,fullness:4}),false);restore();assert.deepEqual(serial(h.render().captureDocument()),document);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),history);
 assert.equal(h.render().editRiverDocument({type:'remove',riverId:1,includeArms:false}),false);assert.deepEqual(stable(h.render()),after);
 assert.equal(h.render().editRiverDocument({type:'remove',riverId:1,includeArms:false},{confirmed:true}),true);const removed=stable(h.render());assert.equal(removed.map.rivers.length,0);assert.equal(removed.map.crossings.length,0);assert.equal(removed.counters.nextRiverId,2);g.assertHexcrawlSaveData(removed);
 h.render().undoMap();assert.deepEqual(stable(h.render()),after);const redo=serial(h.render().redoHistory);assert.equal(h.render().editRiverDocument(f),true);assert.deepEqual(serial(h.render().redoHistory),redo);h.render().redoMap();assert.deepEqual(stable(h.render()),removed);
});
test('E5 real feature and E3 crossing resolution share one accepted transaction with exact reload',async()=>{
 const {h,g,edge,a,b}=riverBackendFixture(false),before=stable(h.render()),rapid={type:'rapid',riverId:1,edgeKey:edge,state:'on'};
 assert.equal(h.render().editRiverFeatures([rapid]),true);const on=stable(h.render());assert.equal(on.map.riverFeatures.rapids[0].state,'on');assertUndoRedo(h,before,on);
 const road={type:'create',path:[a,b],kind:'road'},doc=serial(h.render().captureDocument()),stacks=serial([h.render().undoHistory,h.render().redoHistory]);
 assert.equal(h.render().editRoadDocument(road),false);assert.deepEqual(serial(h.render().captureDocument()),doc);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
 assert.equal(h.render().editRoadDocument(road,undefined,[{...rapid,state:'off'}]),true);const result=stable(h.render());assert.equal(result.map.roads.length,1);assert.equal(result.map.crossings[0].kind,'bridge');assert.equal(result.map.riverFeatures.rapids[0].state,'off');assert.deepEqual(result.generation,on.generation);assert.equal(h.render().undoHistory.length,stacks[0].length+1);g.assertHexcrawlSaveData(result);assertUndoRedo(h,on,result);await load(h,result);assert.deepEqual(stable(h.render()),result);
 h.render().undoMap();h.render().undoMap();assert.deepEqual(stable(h.render()),on);h.render().setEditMode(true);
 assert.equal(h.render().editRoadDocument(road),false);const resolution=h.render().roadFeatureResolution;assert.equal(resolution.conflicts.length,1);assert.deepEqual(stable(h.render()),on);
 h.render().resetMap();assert.deepEqual(stable(h.render()),on,'pending marker choice blocks another writer');
 assert.equal(h.render().editRoadDocument(road,undefined,[{...rapid,state:'auto'}],resolution),true);const automatic=stable(h.render());assert.equal(automatic.map.riverFeatures.rapids.length,0);assert.equal(automatic.map.crossings.length,1);g.assertHexcrawlSaveData(automatic);

});

// E5-02: a path draft has a different lifecycle from a prepared river edit.
// Reuse the physical fixture/harness; no duplicate numerical rule table.
test('E5 river draft guards writes, preserves invalid and cancelled work and commits one exact document',async()=>{
 const {h,g,a,path:occupied}=riverBackendFixture(false);h.render().setSelectedHex(a);h.render().setEditMode(true);
 const before=stable(h.render()),stacks=serial([h.render().undoHistory,h.render().redoHistory]);
 const corners=g.getHexCornerPoints(a),busy=new Set(occupied.map(v=>v.key));
 const edge=corners.map((v,i)=>[v,corners[(i+1)%corners.length]]).find(vs=>vs.every(v=>!busy.has(v.key)));assert.ok(edge);
 assert.equal(h.render().startRiverDraft(),true);assert.equal(h.render().riverDraft.path.length,0);
 const oldAppend=h.render().appendRiverDraft;assert.equal(h.render().finishRiverDraft(),false);
 // These are actual handlers, not merely disabled DOM controls.
 h.render().resetMap();h.render().undoMap();h.render().redoMap();h.render().generateAt({q:8,r:8});h.render().setSelectedPoiKind('ruins');h.render().changeNotesText('0,0','blocked');h.render().applyWorldSeed();
 assert.equal(h.render().editRiverFeatures([{type:'waterfall',vertexKey:occupied[0].key,state:'off'}]),false);
 assert.equal(h.render().editRiverDocument({type:'reverse',riverId:1}),false);
 await load(h,fixture);assert.deepEqual(stable(h.render()),before);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
 assert.equal(h.render().appendRiverDraft('not-a-vertex'),false);assert.equal(h.render().appendRiverDraft(edge[0].key),true);
 assert.equal(oldAppend(edge[1].key),false,'obsolete path callback cannot extend a new draft object');
 assert.equal(h.render().finishRiverDraft(),false);assert.deepEqual(stable(h.render()),before);
 assert.equal(h.render().appendRiverDraft(edge[1].key),true);
 assert.equal(h.render().appendRiverDraft(edge[0].key),true,'previous vertex undoes one draft step');assert.equal(h.render().riverDraft.path.length,1);
 const staleFinish=h.render().finishRiverDraft;h.render().resetRiverDraft();assert.deepEqual(stable(h.render()),before);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
 assert.equal(h.render().startRiverDraft(),true);assert.equal(staleFinish(),false);
 h.render().appendRiverDraft(edge[0].key);h.render().appendRiverDraft(edge[1].key);
 const finish=h.render().finishRiverDraft;assert.equal(finish(),true);const after=stable(h.render());assert.equal(after.map.rivers.length,before.map.rivers.length+1);assert.equal(after.counters.nextRiverId,before.counters.nextRiverId+1);assert.deepEqual(after.generation,before.generation);assert.equal(h.render().riverDraft,null);assert.equal(h.render().undoHistory.length,stacks[0].length+1);
 assert.equal(finish(),false,'double captured completion is inert');assert.deepEqual(stable(h.render()),after);
 assertUndoRedo(h,before,after);await load(h,after);assert.deepEqual(stable(h.render()),after);assert.equal(finish(),false);
 h.render().setSelectedHex(a);h.render().setEditMode(true);
 const id=after.map.rivers.at(-1).id,old=after.map.rivers.find(r=>r.id===id),prior=stable(h.render());
 assert.equal(h.render().startRiverDraft(id),true);for(const v of old.vertexPath)assert.equal(h.render().appendRiverDraft(v.key),true,'replacement may reuse its own occupied edge');
 assert.equal(h.render().finishRiverDraft(),true,'same path is a no-op');assert.deepEqual(stable(h.render()),prior);
 assert.equal(h.render().startRiverDraft(id),true);for(const v of [...old.vertexPath].reverse())assert.equal(h.render().appendRiverDraft(v.key),true);
 assert.equal(h.render().finishRiverDraft(),false);assert.ok(h.render().riverCommandPreview,'replacement is previewed before commit');assert.deepEqual(stable(h.render()),prior);
 const replace=h.render().confirmRiverCommand;assert.equal(replace(),true);const replaced=stable(h.render());assert.equal(replaced.counters.nextRiverId,prior.counters.nextRiverId);assert.deepEqual(replaced.map.rivers.find(r=>r.id===id).vertexPath,[...old.vertexPath].reverse());assert.deepEqual(replaced.map.toponyms,prior.map.toponyms);assert.deepEqual(replaced.map.tags,prior.map.tags);assert.equal(replace(),false);g.assertHexcrawlSaveData(replaced);assertUndoRedo(h,prior,replaced);

});

// E6 W01/W02/W07/W08: use the existing real transaction harness. Pure shape
// and identity cases live in manualWater; this lifecycle catches setter wiring.
const waterFixture=JSON.parse(fs.readFileSync(new URL('./fixtures/e6-water-editor.json',import.meta.url)));
async function waterSetup(data=waterFixture){const {h,alerts}=setup();await load(h,data);assert.deepEqual(alerts,[]);h.render().setEditMode(true);h.render().setSelectedHex({q:0,r:0});return h;}
test('source water edit removes unsupported lakes in one action with exact undo and redo',async()=>{
 const h=await waterSetup();
 assert.equal(h.render().switchFineStep(1),true);
 for(const cell of [{q:0,r:0},{q:1,r:0},{q:6,r:0}]){
  const app=h.render();
  assert.ok(hasFullDrySupport(app.fineCells.find(row=>row.cell.q===cell.q&&row.cell.r===cell.r)));
  assert.equal(app.pickFine(cell,false,app.getDocumentRevision()),true);
  h.render().startSmallLake();
  h.render().commitSmallLake();
  assert.equal(h.render().editError,null);
 }
 assert.equal(h.render().switchFineStep(6),true);
 h.render().setEditMode(true);
 h.render().setSelectedHex({q:0,r:0});
 const before=stable(h.render()),stacks=serial([h.render().undoHistory,h.render().redoHistory]);
 assert.equal(h.render().startWaterDraft('lake'),true);
 assert.equal(h.render().finishWaterDraft(),true);
 const after=stable(h.render());
 assert.equal(after.map.terrainByHexKey['0,0'].terrainOverride,'lake');
 assert.deepEqual(after.map.physicalGrid.smallLakes,{nextId:4,lakes:[before.map.physicalGrid.smallLakes.lakes[2]]});
 assert.equal(h.render().undoHistory.length,stacks[0].length+1);
 assertUndoRedo(h,before,after);
 await load(h,after);
 assert.deepEqual(stable(h.render()),after);
});
test('E6 real water transaction preserves dormant biome, notes, RNG, exact history and v7 roundtrip',async()=>{
 const h=await waterSetup(),before=stable(h.render()),oldGeneration=serial(before.generation),count=h.render().undoHistory.length;
 assert.equal(h.render().startWaterDraft('lake'),true);assert.equal(h.render().finishWaterDraft(),true);
 const after=stable(h.render());assert.equal(after.map.terrainByHexKey['0,0'].lakeId,20);assert.equal(after.counters.nextLakeId,21);assert.equal(h.render().undoHistory.length,count+1);
 assert.deepEqual(after.generation,oldGeneration);assert.equal(after.map.gmNotesByHexKey['0,0'],before.map.gmNotesByHexKey['0,0']);assert.equal(after.map.biomeOverrideByHexKey['0,0'],before.map.biomeOverrideByHexKey['0,0']);assert.deepEqual(after.map.regions[0].hexes,before.map.regions[0].hexes);
 assertUndoRedo(h,before,after);await load(h,after);assert.deepEqual(stable(h.render()),after);
 h.render().setEditMode(true);assert.equal(h.render().startWaterDraft('land'),true);assert.equal(h.render().finishWaterDraft(),false);
 let a=h.render();assert.ok(a.waterPreview.plan.losses.some(l=>l.type==='name'));a.changeWaterDraft(a.waterDraft,{options:{acceptedLosses:a.waterPreview.plan.losses.map(l=>l.id)},preview:true});
 assert.equal(h.render().finishWaterDraft(h.render().waterDraft,true),true);
 const land=stable(h.render());assert.equal(land.map.terrainByHexKey['0,0'],undefined);assert.equal(land.counters.nextLakeId,21);assert.equal(land.map.biomeOverrideByHexKey['0,0'],before.map.biomeOverrideByHexKey['0,0']);assert.equal(land.map.gmNotesByHexKey['0,0'],before.map.gmNotesByHexKey['0,0']);
 await load(h,land);h.render().setEditMode(true);assert.equal(h.render().startWaterDraft('lake'),true);assert.equal(h.render().finishWaterDraft(),true);assert.equal(stable(h.render()).map.terrainByHexKey['0,0'].lakeId,21,'deleted ID floor survives reload');
});
test('E6 real POI/name/tag losses require every explicit answer and Undo restores authored content',async()=>{
 const f=structuredClone(waterFixture);f.map.regions[0].pointsOfInterest=[{q:0,r:0}];f.map.regions[0].pointOfInterestKinds={'0,0':'village'};
 const {rollTag,editTag,emptyTags}=await import('../src/tags/engine.ts'),{mythicDefinitions}=await import('../src/tags/mythic.ts');
 const owner={kind:'poi',regionId:1,hexKey:'0,0'};let tags=rollTag(emptyTags(),owner,mythicDefinitions['mb.feature'],42);tags=editTag(tags,owner,'mb.feature',0,'ru','Авторский текст');f.map.tags=tags;
 f.map.toponyms.names['settlement:1:0,0']={ru:'Авторская деревня',en:'Authored Village',kind:'settlement',model:'germanic',revision:4};
 const initial=await waterSetup(f),named=stable(initial.render());named.map.editorNames={'poi:1:0,0':{en:'Explicit authored',ru:'Явное авторское'}};
 named.map.knave={profile:{id:'classic.knave2',version:1,physicalHex:{length:6,unit:'mile',measurementConvention:null}},difficultyByHex:{'0,0':'difficult'},discoveryByPoi:{'poi:1:0,0':{mode:'interaction',clueText:'Authored test clue'}},content:knaveContentFixture('poi:1:0,0',{kind:'settlement'})};
 const h=await waterSetup(named),before=stable(h.render());h.render().startWaterDraft('lake');assert.equal(h.render().finishWaterDraft(),false);
 let a=h.render(),losses=a.waterPreview.plan.losses;assert.deepEqual(serial(losses.map(l=>l.type).sort()),['discovery','knave','name','name','poi','tag']);
 assert.equal(a.finishWaterDraft(a.waterDraft,true),false);assert.deepEqual(stable(h.render()),before);
 a=h.render();a.changeWaterDraft(a.waterDraft,{options:{acceptedLosses:[losses[0].id]},preview:true});assert.equal(h.render().finishWaterDraft(h.render().waterDraft,true),false);assert.deepEqual(stable(h.render()),before);
 a=h.render();a.changeWaterDraft(a.waterDraft,{options:{acceptedLosses:losses.map(l=>l.id)},preview:true});assert.equal(h.render().finishWaterDraft(h.render().waterDraft,true),true);
 const after=stable(h.render());assert.equal(after.map.regions[0].pointsOfInterest.length,0);assert.deepEqual(after.map.editorNames,{});assert.equal(after.map.tags.instances.length,0);assert.equal(before.map.poiDiscovery['poi:1:0,0'],'interaction');assert.equal(after.map.poiDiscovery?.['poi:1:0,0'],undefined);assert.deepEqual(after.map.knave.content,{schemaVersion:1,byPoi:{},rollCounters:{}});assert.equal(after.map.knave.difficultyByHex['0,0'],'difficult');assert.deepEqual(after.generation,before.generation);assert.equal(after.map.gmNotesByHexKey['0,0'],before.map.gmNotesByHexKey['0,0']);assertUndoRedo(h,before,after);
});
test('E6 water cancel/no-op/stale callbacks and snapshot failure preserve map and both history branches',async()=>{
 const h=await waterSetup();h.render().setSelectedPoiKind('lair');h.render().undoMap();const before=stable(h.render()),stacks=serial([h.render().undoHistory,h.render().redoHistory]);
 h.render().startWaterDraft('land');assert.equal(h.render().finishWaterDraft(),true);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
 h.render().startWaterDraft('lake');const old=h.render(),draft=old.waterDraft;old.toggleWaterHex('1,0',draft);assert.equal(old.finishWaterDraft(draft,true),false,'stale closure must not act on changed mask');
 h.render().changeNotesText('0,0','must be blocked');h.render().undoMap();assert.deepEqual(stable(h.render()),before);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
 h.render().resetWaterDraft();assert.deepEqual(stable(h.render()),before);
 h.render().startWaterDraft('lake');
 const failure=Error('injected water snapshot failure'),failureStack=failure.stack,logStart=h.logs.length;
 const fail=h.injectFunction('structuredClone',()=>{throw failure;});assert.equal(h.render().finishWaterDraft(),false);fail();
 const diagnostics=h.logs.slice(logStart);assert.equal(diagnostics.length,1,'unexpected failure is retained once');assert.equal(diagnostics[0].level,'error');assert.equal(diagnostics[0].args.length,2,'no map or notes are appended to diagnostics');assert.match(diagnostics[0].args[0],/water/i);assert.equal(diagnostics[0].args[1],failure,'keep the original Error');assert.equal(diagnostics[0].args[1].stack,failureStack,'keep its original stack');
 assert.equal(h.render().waterDraft.preview,true,'failed preparation retains the draft for correction');assert.deepEqual(stable(h.render()),before);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
 for(const expected of [new h.geometry.WaterEditError('sea_minimum'),new h.geometry.TagCapacityError('owner')]){
  const start=h.logs.length,restore=h.injectFunction('structuredClone',()=>{throw expected;});assert.equal(h.render().finishWaterDraft(),false);restore();assert.equal(h.logs.length,start,'expected domain refusals do not emit unexpected-error diagnostics');
  assert.ok(h.render().waterDraft);assert.deepEqual(stable(h.render()),before);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
 }
 const failAgain=h.injectFunction('structuredClone',()=>{throw failure;}),restoreLogger=h.injectFunction('console.error',()=>{throw Error('injected diagnostic sink failure');});
 assert.equal(h.render().finishWaterDraft(),false,'diagnostic sink failure cannot escape the atomic refusal');failAgain();restoreLogger();assert.ok(h.render().waterDraft);assert.deepEqual(stable(h.render()),before);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
 h.render().resetWaterDraft();h.render().startWaterDraft('lake');const current=h.render(),captured=current.waterDraft;assert.equal(current.finishWaterDraft(captured),true);assert.equal(current.finishWaterDraft(captured),false,'double completion must not commit twice');assert.equal(h.render().undoHistory.length,stacks[0].length+1);
});

test('E6 real water dependencies block roads and require explicit barrier/water-POI loss without deleting notes',async()=>{
 const road=structuredClone(waterFixture);road.map.roads=[{id:1,regionId:1,segments:[{from:{q:0,r:0},to:{q:1,r:0},kind:'trail'}]}];road.counters.nextRoadId=2;
 const h=await waterSetup(road),before=stable(h.render()),stacks=serial([h.render().undoHistory,h.render().redoHistory]);h.render().startWaterDraft('lake');assert.equal(h.render().finishWaterDraft(),false);assert.match(h.render().waterPreview.error,/Дорога|Road/);assert.deepEqual(stable(h.render()),before);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
 const legacyWet=structuredClone(road);legacyWet.map.terrainByHexKey={'0,0':{terrainOverride:'lake',lakeId:3}};const lh=await waterSetup(legacyWet);assert.throws(()=>lh.geometry.prepareWaterMapEdit(lh.render().captureDocument().map,{target:'land',hexKeys:['0,0']}),/road_end/,'a changed wet endpoint cannot borrow an unrelated old dead-end allowance');
 const barrier=structuredClone(waterFixture),g=h.geometry,a={q:0,r:0},b={q:1,r:0},edges=g.getHexEdgeKeys(a),edge=[...g.getHexEdgeKeys(b)].find(k=>edges.has(k));barrier.map.obstacles=[{id:1,hex:a,neighborHex:b,edgeKey:edge}];barrier.counters.nextObstacleId=2;barrier.version=8;barrier.map.editorNames={'obstacle:1':{ru:'Именной вал',en:'Named barrier'}};
 const bh=await waterSetup(barrier),old=stable(bh.render());bh.render().startWaterDraft('lake');assert.equal(bh.render().finishWaterDraft(),false);let app=bh.render();assert.ok(app.waterPreview.plan.losses.some(l=>l.type==='obstacle'));assert.ok(app.waterPreview.plan.losses.some(l=>l.id==='editorName:obstacle:1'&&l.value.en==='Named barrier'));app.changeWaterDraft(app.waterDraft,{options:{acceptedLosses:app.waterPreview.plan.losses.map(l=>l.id)},preview:true});assert.equal(bh.render().finishWaterDraft(bh.render().waterDraft,true),true);assert.equal(bh.render().obstacles.length,0);assert.deepEqual(stable(bh.render()).map.editorNames,{});assertUndoRedo(bh,old,stable(bh.render()));
 const water=structuredClone(waterFixture);water.map.terrainByHexKey={'0,0':{terrainOverride:'lake',lakeId:3}};water.map.waterPoiByHexKey={'0,0':'underwater_ruins'};
 const wh=await waterSetup(water),original=stable(wh.render());wh.render().startWaterDraft('land');assert.equal(wh.render().finishWaterDraft(),false);app=wh.render();assert.ok(app.waterPreview.plan.losses.some(l=>l.type==='waterPoi'));app.changeWaterDraft(app.waterDraft,{options:{acceptedLosses:app.waterPreview.plan.losses.map(l=>l.id)},preview:true});assert.equal(wh.render().finishWaterDraft(wh.render().waterDraft,true),true);assert.equal(wh.render().captureDocument().map.waterPoiByKey.size,0);assert.equal(wh.render().captureDocument().map.gmNotesByHexKey['0,0'],original.map.gmNotesByHexKey['0,0']);assertUndoRedo(wh,original,stable(wh.render()));
 const biomes=Object.values(g.BIOMES),first=biomes.find(a=>biomes.some(b=>a.id!==b.id&&!g.isBiomesCompatible(a.id,b.id,g.BIOME_COMPATIBILITY_MATRIX))),second=biomes.find(b=>first.id!==b.id&&!g.isBiomesCompatible(first.id,b.id,g.BIOME_COMPATIBILITY_MATRIX));assert.ok(first&&second);
 const incompatible=structuredClone(waterFixture),template=incompatible.map.regions[0];incompatible.map.regions=[first,second].map((biome,i)=>({...template,id:i+1,hexes:[{q:i*2,r:0},{q:i*2,r:1}],centerHex:{q:i*2,r:0},anchorHex:{q:i*2,r:0},finalSize:2,biomeId:biome.id,heightLevel:biome.heightLevel,biomeLabel:biome.label,biomePrimaryEmoji:biome.primaryEmoji,biomeSecondaryEmojis:biome.secondaryEmojis,biomeEmojiLabel:biome.primaryEmoji}));incompatible.map.terrainByHexKey={'1,0':{terrainOverride:'sea'},'1,1':{terrainOverride:'sea'}};incompatible.map.biomeOverrideByHexKey={};
 const ih=await waterSetup(incompatible),prior=stable(ih.render());assert.throws(()=>ih.geometry.prepareWaterMapEdit(ih.render().captureDocument().map,{target:'land',hexKeys:['1,0','1,1'],regionAssignments:{'1,0':1}}),/biome_boundary/);assert.deepEqual(stable(ih.render()),prior);
});

test('E6 real water feature conflict requires Off/Auto together with the accepted geography',async()=>{
 const h=await waterSetup(),g=h.geometry,ctx=g.buildManualRiverGeometryContext(h.render().captureDocument().map);
 // Physical grid path through the selected cell, with genuine open endpoints.
 const keys=['-24.249,-98','-24.249,-70','0,-56','0,-28','24.249,-14','24.249,14','0,28','0,56','-24.249,70','-24.249,98'];
 const path=keys.map(k=>ctx.vertex(k));assert.ok(path.every(Boolean));assert.equal(h.render().editRiverDocument({type:'create',regionId:1,path,fullness:1}),true);
 const river=h.render().rivers[0],edge=['24.249,-14','24.249,14'].sort().join('|');assert.equal(h.render().editRiverFeatures([{type:'rapid',riverId:river.id,edgeKey:edge,state:'on'}]),true);
 const nameKey=`rapid:${river.id}:${edge}`;h.render().showNameTarget(nameKey);h.render().changeNameDraft('Именной порог',h.render().nameDraft);h.render().changeOtherNameDraft('Named rapid',h.render().nameDraft);assert.equal(h.render().saveNameDraft(),true);
 const before=stable(h.render());h.render().startWaterDraft('lake');assert.equal(h.render().finishWaterDraft(),false);let a=h.render();assert.equal(a.waterPreview.plan.unresolvedFeatures.length,1);assert.deepEqual(stable(a),before);
 a.changeWaterDraft(a.waterDraft,{options:{featureEdits:[{type:'rapid',riverId:river.id,edgeKey:edge,state:'off'}]},preview:true});assert.equal(h.render().finishWaterDraft(h.render().waterDraft,true),false);assert.deepEqual(stable(h.render()),before);a=h.render();assert.ok(a.waterPreview.plan.losses.some(l=>l.id===`editorName:${nameKey}`&&l.value.en==='Named rapid'));a.changeWaterDraft(a.waterDraft,{options:{...a.waterDraft.options,acceptedLosses:a.waterPreview.plan.losses.map(l=>l.id)},preview:true});assert.equal(h.render().finishWaterDraft(h.render().waterDraft,true),true);
 const after=stable(h.render());assert.deepEqual(after.map.editorNames,{});assert.equal(after.map.riverFeatures.rapids[0].state,'off');assert.ok(after.map.terrainByHexKey['0,0']);assert.deepEqual(after.generation,before.generation);assert.deepEqual(after.map.rivers.map(r=>r.vertexPath),before.map.rivers.map(r=>r.vertexPath));assertUndoRedo(h,before,after);
});

test('E6 delete restores water but Classic reroll preserves a removed exterior lake',async()=>{
 const f=structuredClone(waterFixture),{rollTag,editTag,emptyTags}=await import('../src/tags/engine.ts'),{mythicDefinitions}=await import('../src/tags/mythic.ts');
 f.map.terrainByHexKey={'0,0':{terrainOverride:'lake',lakeId:3}};f.map.tags=editTag(rollTag(emptyTags(),{kind:'lake',id:3},mythicDefinitions['mb.water'],42),{kind:'lake',id:3},'mb.water',0,'ru','Авторская вода');
 const h=await waterSetup(f);h.render().addFallbackTractToMap(h.render().candidateHexes[0]);assert.equal(h.render().regions.length,2);
 const checkpoint=h.render().history.at(-1);h.render().setSelectedHex({q:0,r:0});h.render().startWaterDraft('land');assert.equal(h.render().finishWaterDraft(),false);let a=h.render();a.changeWaterDraft(a.waterDraft,{options:{acceptedLosses:a.waterPreview.plan.losses.map(l=>l.id)},preview:true});assert.equal(h.render().finishWaterDraft(h.render().waterDraft,true),true);
 const before=stable(h.render()),stacks=serial([h.render().undoHistory,h.render().redoHistory]),questions=[];
 h.setWindow({confirm:m=>{questions.push(m);return false;}});h.render().deleteLastRegion();assert.match(questions.at(-1),/вода и берег/);assert.deepEqual(stable(h.render()),before);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
 h.setWindow({confirm:()=>true});h.render().deleteLastRegion();const after=stable(h.render());
 assert.deepEqual(after.map.terrainByHexKey,Object.fromEntries(checkpoint.hexTerrainByKey));assert.deepEqual(after.map.tags,serial(checkpoint.tags));assert.deepEqual(after.map.toponyms.names,serial(checkpoint.toponyms));assert.deepEqual(after.generation,serial(checkpoint.generation));assert.deepEqual(after.map.gmNotesByHexKey,serial(checkpoint.gmNotesByHexKey));assert.equal(after.map.tags.instances[0].overrides[0].ru,'Авторская вода');assertUndoRedo(h,before,after);

 h.render().undoMap();assert.deepEqual(stable(h.render()),before);
 const rerollConfirmations=[];
 h.setWindow({confirm:message=>{rerollConfirmations.push(message);return false;}});
 h.render().regenerateLastRegion();h.render().finishPendingRegeneration();
 const rerolled=stable(h.render());
 assert.equal(h.render().generationError,null);
 assert.notDeepEqual(rerolled.map.regions.at(-1),before.map.regions.at(-1));
 assert.equal(rerolled.map.terrainByHexKey['0,0'],undefined);
 assert.ok(!rerolled.map.tags.instances.some(tag=>tag.owner.kind==='lake'&&tag.owner.id===3));
 assert.equal(rerollConfirmations.length,0);
 assertUndoRedo(h,before,rerolled);
});

for(const mode of ['classic','mythic'])test(`SEA App named split/merge is one explicit atomic water transaction ${mode}`,async()=>{
 const f=seaFixture(mode);f.map.editorNames={'sea:7':{ru:'Северное море',en:'Northern Sea'}};
 const h=await waterSetup(f);h.render().setSelectedHex({q:1,r:2});
 const before=stable(h.render()),history=serial([h.render().undoHistory,h.render().redoHistory]);
 h.render().startWaterDraft('land');assert.equal(h.render().finishWaterDraft(),false);let a=h.render();
 assert.equal(a.waterPreview.plan.sea.unresolved[0].type,'split');assert.deepEqual(stable(h.render()),before);
 a.changeWaterDraft(a.waterDraft,{options:{seaSplitKeep:{7:'2,2'}},preview:true});a=h.render();assert.equal(a.waterPreview.plan.sea.unresolved.length,0);
 const stale=a.waterDraft;a.changeWaterDraft(stale,{options:{seaSplitKeep:{7:'-1,2'}},preview:true});assert.equal(a.finishWaterDraft(stale,true),false);
 a=h.render();assert.equal(a.finishWaterDraft(a.waterDraft,true),true);const after=stable(h.render());
 assert.deepEqual(after.map.seas,[{id:7,hexKeys:['-1,2','0,2']},{id:20,hexKeys:['2,2','3,2','3,3']}]);assert.equal(after.map.nextSeaId,21);
 assert.deepEqual(after.map.editorNames,before.map.editorNames);assert.deepEqual(after.generation,before.generation);assert.deepEqual(after.map.gmNotesByHexKey,before.map.gmNotesByHexKey);assert.equal(h.render().undoHistory.length,history[0].length+1);
 assertUndoRedo(h,before,after);await load(h,after);assert.deepEqual(stable(h.render()),after);
 const merge=seaFixture(mode,true);merge.map.editorNames={'sea:7':{ru:'Северное море',en:'Northern Sea'},'sea:12':{ru:'Залив Туманов',en:'Misty Bay'}};await load(h,merge);h.render().setEditMode(true);h.render().setSelectedHex({q:-2,r:2});
 const named=stable(h.render()),count=h.render().undoHistory.length;h.render().startWaterDraft('sea');assert.equal(h.render().finishWaterDraft(),false);a=h.render();assert.equal(a.waterPreview.plan.sea.unresolved[0].type,'merge');
 a.changeWaterDraft(a.waterDraft,{options:{seaMergeKeep:{'-3,2':12}},preview:true});a=h.render();assert.equal(a.finishWaterDraft(a.waterDraft,true),false,'choosing an heir is not consent to name loss');assert.deepEqual(stable(h.render()),named);
 a=h.render();const losses=a.waterPreview.plan.losses;assert.ok(losses.some(l=>l.id==='editorName:sea:7'));a.changeWaterDraft(a.waterDraft,{options:{seaMergeKeep:{'-3,2':12},acceptedLosses:losses.map(l=>l.id)},preview:true});
 assert.equal(h.render().finishWaterDraft(h.render().waterDraft,true),true);const joined=stable(h.render());assert.deepEqual(joined.map.editorNames,{'sea:12':merge.map.editorNames['sea:12']});assert.equal(joined.map.seas.length,1);assert.equal(joined.map.seas[0].id,12);assert.equal(joined.map.nextSeaId,20);assert.equal(h.render().undoHistory.length,count+1);assert.deepEqual(joined.generation,named.generation);assertUndoRedo(h,named,joined);
});

test('SEA-ADJ a manual bridge merges only the affected seas in distinct oceans', async () => {
  const fixture = adjacentSeaGrowthFixture();
  const water = {terrainOverride:'sea'};
  fixture.map.seas[0].hexKeys.push('-2,3');
  fixture.map.seas.push({id:17,hexKeys:['4,0','5,0']});
  for (const key of ['-2,3','4,0','5,0']) fixture.map.terrainByHexKey[key] = water;
  fixture.map.editorNames['sea:17'] = {ru:'Дальнее море',en:'Far Sea'};
  const h = await waterSetup(fixture);
  h.render().setSelectedHex({q:3,r:1});
  const before = stable(h.render());
  const history = h.render().undoHistory.length;
  h.render().startWaterDraft('sea');
  assert.equal(h.render().finishWaterDraft(),false);
  let view = h.render();
  const [choice] = view.waterPreview.plan.sea.unresolved;
  assert.equal(choice.type,'merge');
  assert.deepEqual(Array.from(choice.allowed),[12,17]);
  view.changeWaterDraft(view.waterDraft,{options:{seaMergeKeep:{[choice.key]:17}},preview:true});
  view = h.render();
  assert.equal(view.finishWaterDraft(view.waterDraft,true),false);
  assert.deepEqual(stable(h.render()),before);
  assert.equal(h.render().undoHistory.length,history);
  view = h.render();
  assert.deepEqual(Array.from(view.waterPreview.plan.unresolvedLosses,loss=>loss.id),['editorName:sea:12']);
  view.changeWaterDraft(view.waterDraft,{options:{seaMergeKeep:{[choice.key]:17},acceptedLosses:['editorName:sea:12']},preview:true});
  view = h.render();
  assert.equal(view.finishWaterDraft(view.waterDraft,true),true);
  const after = stable(h.render());
  assert.deepEqual(after.map.seas[0],before.map.seas[0]);
  assert.deepEqual(after.map.seas.map(sea=>sea.id),[7,17]);
  assert.ok(after.map.seas[1].hexKeys.includes('3,1'));
  assert.deepEqual(after.map.editorNames,{
    'sea:7':before.map.editorNames['sea:7'],
    'sea:17':before.map.editorNames['sea:17']
  });
  assert.equal(after.map.nextSeaId,before.map.nextSeaId);
  assert.deepEqual(after.generation,before.generation);
  assertUndoRedo(h,before,after);
  await load(h,after);
  assert.deepEqual(stable(h.render()),after);
});

test('SEA-ADJ coastal turns preserve adjacent named seas, choose by sides and round-trip', async () => {
  const source = adjacentSeaGrowthFixture();
  const h = await waterSetup(source);
  const anchor = {q:-2, r:3};
  for (const expected of [7, 12]) {
    const fixture = structuredClone(source);
    if (expected === 12) {
      fixture.map.seas[1].hexKeys.push('-1,3');
      fixture.map.terrainByHexKey['-1,3'] = {terrainOverride:'sea'};
      fixture.map.seas.reverse();
    }
    await load(h, fixture);
    h.render().setGenSizeCategory('locality');
    const before = stable(h.render());
    h.render().growCoastalSea(anchor);
    const after = stable(h.render());
    assert.deepEqual(after.map.terrainByHexKey['-2,3'], {terrainOverride:'sea'});
    assert.deepEqual(after.map.seas.map(sea => sea.id), [7, 12]);
    assert.equal(after.map.seas.find(sea => sea.hexKeys.includes('-2,3')).id, expected);
    assert.deepEqual(after.map.editorNames, before.map.editorNames);
    assert.equal(after.map.nextSeaId, before.map.nextSeaId);
    assert.equal(after.map.seas.find(sea => sea.id !== expected).hexKeys.length,
      before.map.seas.find(sea => sea.id !== expected).hexKeys.length);
    for (const {id, hexKeys} of before.map.seas) {
      assert.ok(hexKeys.every(key => after.map.seas.find(sea => sea.id === id).hexKeys.includes(key)));
    }
    assertUndoRedo(h, before, after);
    if (expected === 7) {
      const confirmations = [];
      h.setWindow({confirm: message => {confirmations.push(message); return false;}});
      h.render().regenerateLastRegion();
      const regenerated = stable(h.render());
      assert.notDeepEqual(regenerated.generation, after.generation);
      assert.equal(regenerated.map.seas.find(sea => sea.hexKeys.includes('-2,3')).id, 7);
      assert.deepEqual(regenerated.map.editorNames, before.map.editorNames);
      h.render().deleteLastRegion();
      const deleted = stable(h.render());
      assert.deepEqual(deleted.map.seas, before.map.seas);
      assert.deepEqual(deleted.map.editorNames, before.map.editorNames);
      assert.deepEqual(confirmations, []);
      assertUndoRedo(h, regenerated, deleted);
    }
    await load(h, after);
    assert.deepEqual(stable(h.render()), after);
  }
});

test('SEA real continuation and checkpoint restore retain identity and require explicit named-water warning',async()=>{
 const f=seaFixture();f.map.editorNames={'sea:7':{ru:'Северное море',en:'Northern Sea'}};
 const h=await waterSetup(f),before=stable(h.render());
 const doc=h.render().captureDocument(),timeline=serial([h.render().undoHistory,h.render().redoHistory]);
 const losing={...doc.map,hexTerrainByKey:new Map([...doc.map.hexTerrainByKey].filter(([,t])=>t.terrainOverride!=='sea'))};
 assert.throws(()=>h.render().recordGenerated(doc.map,losing,{q:0,r:0},h.render().captureGenerationBackup()),/authored_name_loss:sea:7/);assert.deepEqual(stable(h.render()),before);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),timeline);
 h.render().safelyAddRegionToMap(h.render().candidateHexes.find(h=>h.q===-4)??h.render().candidateHexes[0],{targetSize:1,coastalPreference:'mainland'});assert.equal(h.render().generationError,null);let after=stable(h.render());assert.deepEqual(after.map.editorNames,before.map.editorNames);assert.equal(after.map.seas.find(s=>s.id===7).hexKeys.includes('3,3'),true);
 h.render().setEditMode(true);h.render().showNameTarget('sea:7');h.render().changeNameDraft('Изменённое море',h.render().nameDraft);assert.equal(h.render().saveNameDraft(),true);after=stable(h.render());
 let warning='';h.setWindow({confirm:m=>{warning=m;return false;}});h.render().deleteLastRegion();assert.match(warning,/вода|water/);assert.deepEqual(stable(h.render()),after);
 h.setWindow({confirm:()=>true});h.render().deleteLastRegion();const restored=stable(h.render());assert.deepEqual(restored.map.seas,before.map.seas);assert.equal(restored.map.nextSeaId,before.map.nextSeaId);assert.deepEqual(restored.map.editorNames,before.map.editorNames);assertUndoRedo(h,after,restored);
});

// G208-AUTO uses the App's accepted preparation, source edit, save, import and
// history handlers. Pure geometry preparers do not exercise these writes.
function geometryRiverBackendFixture(withCrossing=false){
 const f=riverBackendFixture(withCrossing),{h,g}=f,map=h.render().captureDocument().map;
 // A second independent accepted region makes an unrelated persisted path a
 // literal witness rather than merely checking that IDs survived a reroute.
 const c={q:4,r:0},d={q:5,r:0},template=map.regions[0];
 const region={...template,id:2,hexes:[c,d],centerHex:c,anchorHex:c};
 const other=new Set(g.getHexCornerPoints(d).map(v=>v.key));
 const path=g.getHexCornerPoints(c).filter(v=>other.has(v.key));
 assert.equal(path.length,2);
 const river={id:2,regionId:2,vertexPath:path,sectors:g.createInitialRiverSectors(2,path,2,{},2)};
 h.render().restoreSnapshot({...map,regions:[...map.regions,region],rivers:[...map.rivers,river],nextRiverId:3,
   candidateHexes:g.getCandidateHexes([...template.hexes,c,d],new Set())});
 h.guardRandom();
 return f;
}
function geometryChoicePaths(save,riverId){
 return save.map.physicalGrid.geometryRefinement.riverPlan.paths.filter(p=>p.riverId===riverId);
}
function geometryPoiRiverBackendFixture(extraRoadPart=false){
 const f=geometryRiverBackendFixture(),{h,a,b,edge}=f,map=h.render().captureDocument().map;
 const owner='poi:1:0,0',content=knaveContentFixture(owner,{river:true});
 content.byPoi[owner]={...content.byPoi[owner],category:'structure',site:{selection:'compatible_pool',table:'structures',sourceRow:96,
   ru:'Authored fixture structures 96',references:[],representation:'mill'}};
 const west={q:-1,r:0};
 const regions=map.regions.map(r=>r.id===1?{...r,hexes:[west,...r.hexes],finalSize:3,targetSize:3,pointsOfInterest:[a],pointOfInterestKinds:{'0,0':'mill'}}:r);
 const c={q:4,r:0},d={q:5,r:0},e={q:6,r:0},otherRiver=map.rivers.find(r=>r.id===2),otherEdge=otherRiver.vertexPath.map(v=>v.key).sort().join('|');
 if(extraRoadPart){const r=regions.find(r=>r.id===2);const cells=new Map([c,d,e].flatMap(cell=>[cell,...h.geometry.getHexNeighbors(cell)]).map(cell=>[`${cell.q},${cell.r}`,cell]));r.hexes=[...cells.values()];r.finalSize=r.hexes.length;r.targetSize=r.hexes.length;
  // Keep the real river mouth on the enlarged land boundary, not an invented lake.
  const incidence=new Map(),adjacent=new Map();for(const cell of r.hexes){const corners=h.geometry.getHexCornerPoints(cell);for(let i=0;i<corners.length;i++){const v=corners[i],w=corners[(i+1)%corners.length];incidence.set(v.key,(incidence.get(v.key)??0)+1);const list=adjacent.get(v.key)??[];list.push(w,corners[(i+corners.length-1)%corners.length]);adjacent.set(v.key,list);}}
  const old=otherRiver.vertexPath,queue=[[old.at(-1)]],seen=new Set(old.map(v=>v.key));let extension;while(queue.length){const path=queue.shift(),last=path.at(-1);if(incidence.get(last.key)<3){extension=path;break;}for(const next of adjacent.get(last.key)??[])if(!seen.has(next.key)){seen.add(next.key);queue.push([...path,next]);}}
  assert.ok(extension);otherRiver.vertexPath=[...old,...extension.slice(1)];otherRiver.sectors=h.geometry.createInitialRiverSectors(2,otherRiver.vertexPath,2,{},2);
 }
 const roads=[{id:1,regionId:1,segments:[{from:a,to:b,kind:'road'}]},
   {id:2,regionId:2,segments:[{from:c,to:d,kind:'trail'},...(extraRoadPart?[{from:d,to:e,kind:'trail'}]:[])]}];
 if(extraRoadPart){const loop=[d,{q:5,r:-1},{q:6,r:-1},e,{q:6,r:1},{q:5,r:1},d];roads.push({id:3,regionId:2,segments:loop.slice(1).map((to,i)=>({from:loop[i],to,kind:'trail'}))});}
 const crossings=[{key:'1:0,0|1,0:1',roadId:1,roadSegmentKey:'0,0|1,0',riverId:1,riverEdgeKey:edge,kind:'bridge'},
   {key:'2:4,0|5,0:2',roadId:2,roadSegmentKey:'4,0|5,0',riverId:2,riverEdgeKey:otherEdge,kind:'bridge'}];
 if(extraRoadPart){const edges=new Set(otherRiver.vertexPath.slice(1).map((v,i)=>[otherRiver.vertexPath[i].key,v.key].sort().join('|')));for(const road of roads.filter(r=>r.id!==1))for(const part of road.segments){const other=new Set(h.geometry.getHexCornerPoints(part.to).map(v=>v.key)),edge=h.geometry.getHexCornerPoints(part.from).filter(v=>other.has(v.key)).map(v=>v.key).sort().join('|'),pair=[`${part.from.q},${part.from.r}`,`${part.to.q},${part.to.r}`].sort().join('|'),key=`${road.id}:${pair}:2`;if(edges.has(edge)&&!crossings.some(c=>c.key===key))crossings.push({key,roadId:road.id,roadSegmentKey:pair,riverId:2,riverEdgeKey:edge,kind:'bridge'});}}
 h.render().restoreSnapshot({...map,regions,roads,crossings,nextRoadId:extraRoadPart?4:3,candidateHexes:h.geometry.getCandidateHexes(regions.flatMap(r=>r.hexes),new Set()),
   editorNames:{[owner]:{en:'Authored Mill',ru:'Авторская мельница'}},gmNotesByHexKey:{'0,0':'Keep the mill and both approaches.'},
   knave:{profile:{id:'classic.knave2',version:1,physicalHex:{length:6,unit:'mile',measurementConvention:null}},
     difficultyByHex:{},discoveryByPoi:{},content}});
 const adaptation=h.render().previewOneMile();assert.ok(adaptation,h.render().editError??'source footprint adaptation');
 const authored=structuredClone(adaptation.state);
 // Existing fine placement supplies a known source-bank side. Its marker,
 // source water contact and actual road entry all remain in the same fine cell.
 authored.poiFootprints=authored.poiFootprints.map(p=>({...p,worldAnchor:{x:p.worldAnchor.x-.1,y:p.worldAnchor.y}}));
 h.render().restoreSnapshot({...h.render().captureDocument().map,physicalGrid:authored});
 return {...f,owner};
}
async function acceptGeometryRefinement(h){
 const before=stable(h.render()),history=serial([h.render().undoHistory,h.render().redoHistory]);
 const legacy=prepareLegacyRefinedSave(h);
 assert.deepEqual(stable(h.render()),before);
 assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),history);
 await load(h,legacy);
 const after=stable(h.render());assert.equal(after.version,16);assert.equal(after.map.physicalGrid.version,4);
 assert.equal(h.render().undoHistory.length,history[0].length+1,'legacy import is one existing transaction');
 assertUndoRedo(h,before,after);
 return after;
}
function scopedOutsideDocument(h){
 const doc=h.render().captureDocument(),cell={q:40,r:40},key='40,40',template=doc.map.regions[0],region={...template,id:3,hexes:[cell],centerHex:cell,anchorHex:cell,finalSize:1,targetSize:1,heightLevel:1,isTract:true,isCoastal:false,suppressCentralPoi:true,pointsOfInterest:[cell],pointOfInterestKinds:{[key]:'mill'}};
 const sourceMap={...doc.map,regions:[...doc.map.regions,region],physicalGrid:detailAuthoredState(doc.map.physicalGrid),candidateHexes:h.geometry.getCandidateHexes([...doc.map.regions.flatMap(r=>r.hexes),cell],new Set(doc.map.hexTerrainByKey.keys()))};
 sourceMap.toponyms=synchronizeToponyms(doc.map.toponyms,[...Object.entries(doc.map.toponyms).map(([key,value])=>({key,kind:value.kind})),{key:'region:3',kind:doc.map.toponyms[`region:${template.id}`].kind}],doc.map.toponymSeed);
 const authored=reconcileDetailGeography(sourceMap,h.geometry.detailMapRiverGeometry(sourceMap,sourceMap.physicalGrid.grid.origin)),outside=authored.poiFootprints.find(f=>f.legacyRef==='poi:3:40,40'),fineKey=`${outside.cells[0].q},${outside.cells[0].r}`;
 const global={...authored,fineCellEdits:{...authored.fineCellEdits,[fineKey]:{name:{ru:'Новое место',en:'New site'},note:'keep unrefined authored data'}}},scoped=composeScopedDetailState(global,doc.map.physicalGrid.geometryRefinement),incoming=serial(h.render().createSaveData({...doc,map:{...sourceMap,physicalGrid:scoped}}));delete incoming.savedAt;
 return {doc,cell,key,region,sourceMap,global,outside,incoming};
}
test('G208-AUTO failed scale preparation is localized and preserves the document and redo',()=>{
 const {h,a}=geometryRiverBackendFixture();h.render().setSelectedHex(a);
 h.render().setSelectedHexBiomeOverride('open_hills');h.render().undoMap();
 const before=stable(h.render()),history=serial([h.render().undoHistory,h.render().redoHistory]);
 assert.ok(history[1].length,'start with an available redo branch');
 const restore=h.injectFunction('geometryPlanInput',()=>{throw Error('GEO2 locked_geometry: detail-poi:1');});
 try{
  for(const locale of ['ru','en']){
   h.render().setLanguage(locale);
   assert.equal(h.render().switchFineStep(1),false);
   const message=h.render().automaticFineError;
   assert.ok(message.startsWith(locale==='ru'?'1-мильная карта не открылась.':'The 1-mile map did not open.'));
   assert.match(message,locale==='ru'?/объект №1.*Исходная карта сохранена/:/site №1.*The source map is unchanged/);
   assert.doesNotMatch(message,/GEO2|locked_geometry/);
  }
 }finally{restore();h.render().setLanguage('ru');}
 assert.deepEqual(stable(h.render()),before);
 assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),history);
 assert.equal(h.render().switchFineStep(1),true,h.render().automaticFineError);
 assert.equal(h.render().switchFineStep(6),true);
 assert.deepEqual(stable(h.render()),before);
 assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),history);
});
test('G208-AUTO actual ordinary river edit atomically updates physical4, preserves unrelated choices, roundtrips16 and restores in one undo redo',async()=>{
 const {h,edge,a,owner}=geometryPoiRiverBackendFixture(),dialogs=[];
 h.setWindow({confirm:message=>{dialogs.push(message);return false;},alert:message=>{throw Error(message);}});
 const accepted=await acceptGeometryRefinement(h);
 assert.ok(geometryChoicePaths(accepted,2).length,'fixture contains a genuinely unrelated accepted river path');
 h.render().setSelectedHex(a);h.render().setSelectedHexBiomeOverride('open_hills');h.render().undoMap();
 const before=stable(h.render()),history=serial([h.render().undoHistory,h.render().redoHistory]);
 assert.ok(history[1].length);
 const oldEdit=h.render().editRiverDocument;
 assert.equal(oldEdit({type:'fullness',riverId:1,edgeKey:edge,fullness:3}),true,h.render().editError??'valid ordinary source edit');
 const after=stable(h.render());
 assert.equal(after.version,16);assert.equal(after.map.physicalGrid.version,4);
 assert.ok(after.map.rivers.find(r=>r.id===1).sectors.every(s=>s.fullness===3));
 assert.notEqual(after.map.physicalGrid.geometryRefinement.sourceFingerprint,before.map.physicalGrid.geometryRefinement.sourceFingerprint);
 assert.deepEqual(geometryChoicePaths(after,2),geometryChoicePaths(before,2),'unaffected chosen route remains literal');
 const poiId=before.map.physicalGrid.poiIdentities.byLegacyRef[owner];
 const oldPoi=before.map.physicalGrid.poiFootprints.find(p=>p.poiId===poiId),newPoi=after.map.physicalGrid.poiFootprints.find(p=>p.poiId===poiId);
 assert.equal(after.map.physicalGrid.poiIdentities.byLegacyRef[owner],poiId,'automatic movement preserves accepted identity');
 assert.notDeepEqual(newPoi.worldAnchor,oldPoi.worldAnchor,'unlocked river-required POI moves with the new bank');
 assert.deepEqual(newPoi.extent,oldPoi.extent,'automatic movement preserves accepted extent');
 const oldRoads=before.map.physicalGrid.geometryRefinement.roads,newRoads=after.map.physicalGrid.geometryRefinement.roads;
 assert.notDeepEqual(newRoads.roads.filter(r=>r.roadId===1),oldRoads.roads.filter(r=>r.roadId===1),'linked road approaches follow the moved entry');
 assert.deepEqual(newRoads.roads.filter(r=>r.roadId===2),oldRoads.roads.filter(r=>r.roadId===2),'unrelated stored road path remains literal');
 assert.deepEqual(newRoads.crossings.filter(c=>c.roadId===2),oldRoads.crossings.filter(c=>c.roadId===2),'unrelated crossing choices remain literal');
 assert.deepEqual(after.generation,before.generation,'source adaptation does not consume world RNG');
 assert.deepEqual(after.map.editorNames,before.map.editorNames);assert.deepEqual(after.map.gmNotesByHexKey,before.map.gmNotesByHexKey);
 assert.equal(h.render().undoHistory.length,history[0].length+1);assert.equal(h.render().redoHistory.length,0);
 assert.deepEqual(dialogs,[],'ordinary automatic movement does not add a confirmation');
 assert.equal(oldEdit({type:'fullness',riverId:1,edgeKey:edge,fullness:4}),false,'old revision callback cannot apply another edit');
 assert.deepEqual(stable(h.render()),after);
 assertUndoRedo(h,before,after);
 h.injectFunction('readTextFile',async file=>file.text);
 await load(h,after);assert.deepEqual(stable(h.render()),after,'public16 reopens its exact stored choices without rerouting');
 // Reuse this real accepted lifecycle for the new global/scoped public16
 // boundary, not another setup/seed. The added tract is a detached source
 // snapshot, not proof of ordinary connected expansion or UI activation.
 const {doc,cell,key,region,sourceMap,global,outside,incoming}=scopedOutsideDocument(h);
 const beforeScoped=stable(h.render()),beforeCount=h.render().undoHistory.length;
 const restorePrepare=h.injectFunction('geometryPlanInput',()=>{throw Error('Import must not prepare/reroute stored choices');});
 try{await load(h,incoming);}finally{restorePrepare();}
 const reopened=stable(h.render());assert.deepEqual(reopened,incoming,'actual public16 loader retains global owners and exact scoped choices');assert.equal(h.render().undoHistory.length,beforeCount+1);assertUndoRedo(h,beforeScoped,reopened);
 assert.equal(reopened.map.physicalGrid.poiIdentities.byLegacyRef['poi:3:40,40'],outside.poiId);assert.deepEqual(reopened.map.physicalGrid.geometryRefinement.riverPlan.paths,after.map.physicalGrid.geometryRefinement.riverPlan.paths);assert.deepEqual(reopened.generation,after.generation);
 // Only the ordinary remove command may drop a retained river reference.
 const removeMap=h.render().captureDocument().map,missingRiver={...removeMap,rivers:removeMap.rivers.filter(r=>r.id!==2),crossings:removeMap.crossings.filter(c=>c.riverId!==2)};
 assert.equal(projectGeometryRefinementEdit(h.geometry.geometryPlanInput(missingRiver),removeMap.physicalGrid.geometryRefinement).code,'missing_scope_reference','an ungranted missing river remains a conflict');
 assert.equal(projectGeometryRefinementEdit(h.geometry.geometryPlanInput(missingRiver),removeMap.physicalGrid.geometryRefinement,{riverIds:new Set([1])}).code,'missing_scope_reference','permission for another river cannot hide this loss');
 const missingCrossing={...removeMap,crossings:removeMap.crossings.filter(c=>c.riverId!==2)};
 assert.equal(projectGeometryRefinementEdit(h.geometry.geometryPlanInput(missingCrossing),removeMap.physicalGrid.geometryRefinement,{riverIds:new Set([2])}).code,'missing_scope_reference','crossing is still required while its river survives');
 const beforeRemove=stable(h.render()),removeStacks=serial([h.render().undoHistory,h.render().redoHistory]),removeCount=h.render().undoHistory.length;
 assert.equal(h.render().editRiverDocument({type:'remove',riverId:2,includeArms:false}),false,'ordinary removal confirmation remains required');assert.deepEqual(stable(h.render()),beforeRemove);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),removeStacks);
 assert.equal(h.render().editRiverDocument({type:'remove',riverId:2,includeArms:false},{confirmed:true}),true,h.render().editError??'valid scoped river removal');
 const removed=stable(h.render());assert.equal(h.render().undoHistory.length,removeCount+1);assert.equal(removed.map.rivers.some(r=>r.id===2),false);assert.equal(removed.map.crossings.some(c=>c.riverId===2),false);
 assert.equal(removed.map.physicalGrid.geometryRefinement.riverPlan.paths.some(p=>p.riverId===2),false);assert.equal(removed.map.physicalGrid.geometryRefinement.roads.crossings.some(c=>c.riverId===2),false);
 assert.deepEqual(geometryChoicePaths(removed,1),geometryChoicePaths(beforeRemove,1));assert.deepEqual(removed.map.physicalGrid.geometryRefinement.roads.roads.filter(r=>r.roadId===1),beforeRemove.map.physicalGrid.geometryRefinement.roads.roads.filter(r=>r.roadId===1));
 assert.deepEqual(removed.map.physicalGrid.poiIdentities,beforeRemove.map.physicalGrid.poiIdentities);assert.deepEqual(removed.map.physicalGrid.poiFootprints,beforeRemove.map.physicalGrid.poiFootprints);assert.deepEqual(removed.map.physicalGrid.fineCellEdits,beforeRemove.map.physicalGrid.fineCellEdits);assert.deepEqual(removed.generation,beforeRemove.generation);assert.deepEqual(removed.counters,beforeRemove.counters);
 assertUndoRedo(h,beforeRemove,removed);await load(h,removed);assert.deepEqual(stable(h.render()),removed,'removed scoped16 reloads exact choices');await load(h,reopened);assert.deepEqual(stable(h.render()),reopened,'restore accepted source fixture for remaining lifecycle');
 h.render().setSelectedHex(cell);const beforeMetadata=stable(h.render()),metadataCount=h.render().undoHistory.length;h.render().setSelectedHexBiomeOverride('open_hills');const metadata=stable(h.render());assert.equal(metadata.map.biomeOverrideByHexKey[key],'open_hills');assert.equal(h.render().undoHistory.length,metadataCount+1);assert.deepEqual(metadata.map.physicalGrid.geometryRefinement.riverPlan.paths,reopened.map.physicalGrid.geometryRefinement.riverPlan.paths);assert.deepEqual(metadata.map.physicalGrid.fineCellEdits,global.fineCellEdits);assertUndoRedo(h,beforeMetadata,metadata);
 // G208: a source edit in the retained scope must replan that scope, not
 // compose changed authored footprints against the stale accepted layer.
 const beforeScopedEdit=stable(h.render()),scopedHistory=h.render().undoHistory.length;
 assert.equal(h.render().editRiverDocument({type:'fullness',riverId:1,edgeKey:edge,fullness:2}),true,h.render().editError??'scoped source edit');
 const adapted=stable(h.render());assert.equal(h.render().undoHistory.length,scopedHistory+1);
 assert.notEqual(adapted.map.physicalGrid.geometryRefinement.sourceFingerprint,beforeScopedEdit.map.physicalGrid.geometryRefinement.sourceFingerprint);
 assert.deepEqual(geometryChoicePaths(adapted,2),geometryChoicePaths(beforeScopedEdit,2));
 assert.deepEqual(adapted.map.physicalGrid.geometryRefinement.roads.roads.filter(r=>r.roadId===2),beforeScopedEdit.map.physicalGrid.geometryRefinement.roads.roads.filter(r=>r.roadId===2));
 assert.deepEqual(adapted.map.physicalGrid.poiIdentities,beforeScopedEdit.map.physicalGrid.poiIdentities);
 assert.deepEqual(adapted.map.physicalGrid.poiFootprints.find(f=>f.poiId===outside.poiId),beforeScopedEdit.map.physicalGrid.poiFootprints.find(f=>f.poiId===outside.poiId));
 assert.deepEqual(adapted.map.physicalGrid.fineCellEdits,global.fineCellEdits);assert.deepEqual(adapted.generation,beforeScopedEdit.generation);
 assert.deepEqual(dialogs,[]);assertUndoRedo(h,beforeScopedEdit,adapted);
 await load(h,adapted);assert.deepEqual(stable(h.render()),adapted,'updated scoped16 imports exact stored choices');
 h.render().undoMap();const protectedSave=stable(h.render()),protectedStacks=serial([h.render().undoHistory,h.render().redoHistory]);assert.ok(protectedStacks[1].length);
 assert.equal(h.render().editRiverDocument({type:'remove',riverId:1,includeArms:false},{confirmed:true}),false,'missing retained dependency rejects scoped edit');
 assert.deepEqual(stable(h.render()),protectedSave);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),protectedStacks);
 const alerts=[];h.setWindow({alert:message=>alerts.push(message),confirm:()=>true,matchMedia:()=>({matches:false})});
 const invalidScoped=structuredClone(protectedSave);invalidScoped.map.physicalGrid.globalAuthoredState.poiFootprints[0].worldAnchor.x+=.01;await load(h,invalidScoped);assert.equal(alerts.length,1);assert.deepEqual(stable(h.render()),protectedSave);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),protectedStacks);
 const touching=structuredClone(protectedSave),near={q:0,r:-1};touching.map.regions.push({...region,id:4,hexes:[near],centerHex:near,anchorHex:near,pointsOfInterest:[],pointOfInterestKinds:{}});touching.map.candidateHexes=h.geometry.getCandidateHexes(touching.map.regions.flatMap(r=>r.hexes),new Set(Object.keys(touching.map.terrainByHexKey)));
 touching.map.toponyms.names=synchronizeToponyms(touching.map.toponyms.names,[...Object.entries(touching.map.toponyms.names).map(([key,value])=>({key,kind:value.kind})),{key:'region:4',kind:touching.map.toponyms.names['region:3'].kind}],touching.map.toponyms.seed);
 assert.doesNotThrow(()=>h.geometry.assertHexcrawlSaveData(touching),'exact closure admits land support without inventing a feature contact');await load(h,touching);assert.equal(alerts.length,1);assert.deepEqual(stable(h.render()).map.physicalGrid.geometryRefinement,protectedSave.map.physicalGrid.geometryRefinement);assertUndoRedo(h,protectedSave,stable(h.render()));
});
// A generated domain is a distinct handler/history path from a source edit.
// Reuse the tiny accepted fixture; no seed sweep or duplicate routing tests.
test('GEO2 actual connected land-only generation retains old refinement and leaves new domain unrefined in one history action',async()=>{
 const {h}=geometryRiverBackendFixture(),control=geometryRiverBackendFixture().h;
 await acceptGeometryRefinement(h);
 const initial=h.render().captureDocument().map;h.render().restoreSnapshot({...initial,physicalGrid:{...initial.physicalGrid,fineCellEdits:{'0,0':{name:{ru:'Старое место',en:'Old site'},note:'Preserve local data across expansion'}}}});
 const before=stable(h.render()),count=h.render().undoHistory.length,anchor={q:-1,r:0};
 assert.ok(h.render().candidateHexes.some(c=>c.q===anchor.q&&c.r===anchor.r),'new land is connected to accepted support');
 const options={mode:'mythic',targetSize:1,biomeId:h.render().regions[0].biomeId,coastalPreference:'mainland'};
 control.render().safelyAddRegionToMap(anchor,options);
 h.render().safelyAddRegionToMap(anchor,options);
 const after=stable(h.render()),plain=stable(control.render());assert.equal(h.render().generationError,null);assert.equal(after.version,16);assert.equal(after.map.regions.length,before.map.regions.length+1);
 assert.deepEqual(after.map.physicalGrid.fineCellEdits,before.map.physicalGrid.fineCellEdits);
 const newRegion=after.map.regions.at(-1);assert.equal(JSON.parse(after.map.physicalGrid.geometryRefinement.sourceFingerprint.slice('geo2-source-input-v1:'.length)).regions.some(r=>r.id===newRegion.id),false,'new region does not acquire refinement');
 for(const [alias,id]of Object.entries(before.map.physicalGrid.poiIdentities?.byLegacyRef??{}))assert.equal(after.map.physicalGrid.poiIdentities.byLegacyRef[alias],id);
 assert.ok((after.map.physicalGrid.poiIdentities?.nextId??0)>=(before.map.physicalGrid.poiIdentities?.nextId??0));
 assert.equal(h.render().undoHistory.length,count+1);assert.deepEqual(after.map.physicalGrid.geometryRefinement,before.map.physicalGrid.geometryRefinement,'empty dependency closure preserves all accepted choices literally');
 assert.ok(after.map.physicalGrid.globalAuthoredState);assert.equal(after.map.physicalGrid.geometryRefinement.sourceState.poiFootprints.length,before.map.physicalGrid.geometryRefinement.sourceState.poiFootprints.length);
 for(const k of ['regions','rivers','roads','crossings','terrainByHexKey','waterPoiByHexKey','toponyms','nextRiverId','nextRoadId'])assert.deepEqual(after.map[k],plain.map[k],`ordinary generated source ${k} unchanged by refinement`);
 assert.deepEqual(after.counters,plain.counters);assert.deepEqual(after.generation,plain.generation,'refinement integration consumes no extra world RNG');assertUndoRedo(h,before,after);
 await load(h,after);assert.deepEqual(stable(h.render()),after,'connected scoped16 imports stored geometry exactly');
 // Historical global source metadata can lag behind the live outer layer.
 const liveMap=h.render().captureDocument().map,liveLayer=liveMap.physicalGrid;
 const {selectedCell:ignoredCell,selectedWorldPoint:ignoredPoint,...clearedLayer}=liveLayer;
 h.render().restoreSnapshot({...liveMap,physicalGrid:{...clearedLayer,globalAuthoredState:{...liveLayer.globalAuthoredState,selectedCell:{q:0,r:0}},fineCellEdits:{...liveLayer.fineCellEdits,'0,0':{name:{ru:'После расширения',en:'After expansion'},note:'Latest live local note'}}}});
 // The persisted scope stays stable until a separately saved legacy plan is loaded.
 const scopeInput=h.geometry.geometryPlanInput(h.render().captureDocument().map),ordinary=prepareGeometryPlan(scopeInput);
 assert.equal(ordinary.status,'error');assert.ok(ordinary.refs.some(r=>r.includes('refinement_domain_expansion')),'ordinary edit cannot acquire a new domain');
 h.render().setSelectedHexBiomeOverride('open_hills');h.render().undoMap();
 const beforeExplicit=stable(h.render()),explicitStacks=serial([h.render().undoHistory,h.render().redoHistory]);assert.ok(explicitStacks[1].length);
 const expandedLegacy=prepareLegacyRefinedSave(h);
 assert.deepEqual(stable(h.render()),beforeExplicit);
 assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),explicitStacks);
 await load(h,expandedLegacy);
 const expanded=stable(h.render());assert.equal(h.render().undoHistory.length,explicitStacks[0].length+1);
 assert.equal(JSON.parse(expanded.map.physicalGrid.geometryRefinement.sourceFingerprint.slice('geo2-source-input-v1:'.length)).regions.some(r=>r.id===newRegion.id),true);
 assert.deepEqual(expanded.map.physicalGrid.geometryRefinement.riverPlan.paths,after.map.physicalGrid.geometryRefinement.riverPlan.paths,'unrelated old river paths remain literal');
 assert.equal(expanded.map.physicalGrid.selectedCell,undefined,'cleared live focus must not return from historical global source');assert.deepEqual(expanded.map.physicalGrid.fineCellEdits,beforeExplicit.map.physicalGrid.fineCellEdits);assert.deepEqual(expanded.generation,beforeExplicit.generation);assert.deepEqual(expanded.counters,beforeExplicit.counters);
 assertUndoRedo(h,beforeExplicit,expanded);
 const expandedStacks=serial([h.render().undoHistory,h.render().redoHistory]);
 assert.equal(h.render().switchFineStep(1),true,h.render().automaticFineError);assert.equal(h.render().switchFineStep(6),true);
 assert.deepEqual(stable(h.render()),expanded);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),expandedStacks);
 await load(h,expanded);assert.deepEqual(stable(h.render()),expanded,'expanded refinement16 reopens stored choices without rerouting');
 h.render().undoMap();const protectedSave=stable(h.render()),protectedStacks=serial([h.render().undoHistory,h.render().redoHistory]);assert.ok(protectedStacks[1].length);
 // Nonempty terminal continuation and failed closure history are covered by
 // the mixed-seam lifecycle below; this case retains the empty land contract.
});
// Separate risk: removing one road part while its ID and another part survive.
// Reuse the accepted/scoped fixture builder, not another seed series.
test('GEO2 actual scoped road and crossing-part removal preserve surviving geometry and one undo redo',async()=>{
 const {h}=geometryPoiRiverBackendFixture(true);await acceptGeometryRefinement(h);
 const {incoming}=scopedOutsideDocument(h);await load(h,incoming);const before=stable(h.render()),count=h.render().undoHistory.length;
 assert.equal(before.map.roads.find(r=>r.id===2).segments.length,2);
 const source=h.render().captureDocument().map,accepted=source.physicalGrid.geometryRefinement;
 assert.equal(h.render().editRoadDocument({type:'remove',roadId:2}),true,h.render().editError??'whole scoped road removal');
 const whole=stable(h.render());assert.equal(h.render().undoHistory.length,count+1);assert.equal(whole.map.roads.some(r=>r.id===2),false);assert.equal(whole.map.crossings.some(c=>c.roadId===2),false);assert.equal(whole.map.physicalGrid.geometryRefinement.roads.roads.some(r=>r.roadId===2),false);
 assert.deepEqual(whole.map.physicalGrid.geometryRefinement.riverPlan,before.map.physicalGrid.geometryRefinement.riverPlan);assert.deepEqual(whole.map.physicalGrid.geometryRefinement.roads.roads.filter(r=>r.roadId===1),before.map.physicalGrid.geometryRefinement.roads.roads.filter(r=>r.roadId===1));assert.deepEqual(whole.map.physicalGrid.poiIdentities,before.map.physicalGrid.poiIdentities);assert.deepEqual(whole.map.physicalGrid.fineCellEdits,before.map.physicalGrid.fineCellEdits);assert.deepEqual(whole.generation,before.generation);assert.deepEqual([whole.map.nextRoadId,whole.map.nextRiverId],[before.map.nextRoadId,before.map.nextRiverId]);assert.deepEqual(whole.map.physicalGrid.geometryRefinement.roads.roads.filter(r=>r.roadId===3),before.map.physicalGrid.geometryRefinement.roads.roads.filter(r=>r.roadId===3));assertUndoRedo(h,before,whole);
 await load(h,whole);assert.deepEqual(stable(h.render()),whole);await load(h,before);const partBefore=stable(h.render()),partCount=h.render().undoHistory.length;
 assert.equal(h.render().editRoadDocument({type:'remove',roadId:2,segmentKey:'4,0|5,0'}),true,h.render().editError??'one scoped crossing part removal');
 const part=stable(h.render());assert.equal(h.render().undoHistory.length,partCount+1);assert.equal(part.map.roads.find(r=>r.id===2).segments.length,1);assert.equal(part.map.crossings.some(c=>c.roadId===2),false);assert.equal(part.map.physicalGrid.geometryRefinement.roads.crossings.some(c=>c.roadId===2),false);
 assert.deepEqual(part.map.physicalGrid.geometryRefinement.roads.roads.filter(r=>r.roadId===2&&r.sourceRoadSegmentKey==='5,0|6,0'),partBefore.map.physicalGrid.geometryRefinement.roads.roads.filter(r=>r.roadId===2&&r.sourceRoadSegmentKey==='5,0|6,0'),'unremoved part remains literal');assert.deepEqual(part.map.physicalGrid.geometryRefinement.riverPlan,partBefore.map.physicalGrid.geometryRefinement.riverPlan);assert.deepEqual(part.map.physicalGrid.poiIdentities,partBefore.map.physicalGrid.poiIdentities);assert.deepEqual(part.map.physicalGrid.fineCellEdits,partBefore.map.physicalGrid.fineCellEdits);assert.deepEqual(part.generation,partBefore.generation);assert.deepEqual([part.map.nextRoadId,part.map.nextRiverId],[partBefore.map.nextRoadId,partBefore.map.nextRiverId]);assertUndoRedo(h,partBefore,part);
 await load(h,part);assert.deepEqual(stable(h.render()),part,'part removal16 imports the retained road ID and exact choices');
 const missingRoad={...source,roads:source.roads.filter(r=>r.id!==2),crossings:source.crossings.filter(c=>c.roadId!==2)};
 assert.equal(projectGeometryRefinementEdit(h.geometry.geometryPlanInput(missingRoad),accepted).code,'missing_scope_reference','an unrequested whole road loss stays an error');
 assert.equal(projectGeometryRefinementEdit(h.geometry.geometryPlanInput(missingRoad),accepted,{roadParts:new Map([[2,new Set(['4,0|5,0'])]])}).code,'missing_scope_reference','one permitted part cannot authorize losing the whole two-part road');
 const missingCrossing={...source,crossings:source.crossings.filter(c=>c.key!=='2:4,0|5,0:2')};
 assert.equal(projectGeometryRefinementEdit(h.geometry.geometryPlanInput(missingCrossing),accepted,{roadParts:new Map([[2,new Set(['4,0|5,0'])]])}).code,'missing_scope_reference','permission does not hide a crossing loss while its exact part survives');
 assert.ok(before.map.physicalGrid.geometryRefinement.roads.roads.some(r=>r.roadId===2&&r.sourceRoadSegmentKey==='5,0|6,0'));


});
test('G208-AUTO actual closure failure and invalid16 import preserve source, refinement and the available redo branch',async()=>{
 const {h,edge,a}=geometryRiverBackendFixture();await acceptGeometryRefinement(h);
 h.render().setSelectedHex(a);h.render().setSelectedHexBiomeOverride('open_hills');h.render().undoMap();
 const before=stable(h.render()),history=serial([h.render().undoHistory,h.render().redoHistory]);assert.ok(history[1].length);
 const restore=h.injectFunction('prepareSourceTransition',()=>{throw Error('GEO2 locked_geometry: detail-poi:locked');});
 try{assert.equal(h.render().editRiverDocument({type:'fullness',riverId:1,edgeKey:edge,fullness:3}),false);}finally{restore();}
 assert.deepEqual(stable(h.render()),before,'failed closure leaves accepted source and refinement together');
 assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),history,'failed closure preserves redo');
 const alerts=[];h.setWindow({alert:message=>alerts.push(message)});h.injectFunction('readTextFile',async file=>file.text);
 const invalid=structuredClone(before);invalid.map.rivers[0].sectors=invalid.map.rivers[0].sectors.map(s=>({...s,fullness:3}));
 await load(h,invalid);assert.equal(alerts.length,1,'invalid16 is refused by the actual import handler');
 assert.deepEqual(stable(h.render()),before);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),history);
 assert.equal(h.render().isImporting,false);
 let finish;h.injectFunction('readTextFile',()=>new Promise(resolve=>{finish=resolve;}));
 const importing=load(h,before);assert.equal(h.render().isImporting,true);
 assert.equal(h.render().switchFineStep(1),false,'busy import blocks scale changes');
 assert.equal(h.render().editRiverDocument({type:'fullness',riverId:1,edgeKey:edge,fullness:3}),false);
 h.render().resetMap();
 assert.deepEqual(stable(h.render()),before,'export during import still uses the accepted physical4');
 assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),history,'blocked operations do not touch history');
 finish(JSON.stringify(before));await importing;assert.equal(h.render().isImporting,false);
 assert.deepEqual(stable(h.render()),before,'valid16 import restores stored choices exactly after the busy interval');
});
test('G208-AUTO actual missing required river dependency rejects the source edit without changing map or redo',async()=>{
 const {h,a}=geometryPoiRiverBackendFixture();await acceptGeometryRefinement(h);
 h.render().setSelectedHex(a);h.render().setSelectedHexBiomeOverride('open_hills');h.render().undoMap();
 const before=stable(h.render()),history=serial([h.render().undoHistory,h.render().redoHistory]);assert.ok(history[1].length);
 // The user authorizes the ordinary river deletion. Its dependent source-row
 // requirement still forbids accepting a mill with a missing river reference.
 assert.equal(h.render().editRiverDocument({type:'remove',riverId:1,includeArms:false},{confirmed:true}),false);
 assert.deepEqual(stable(h.render()),before,'an invalid complete closure keeps source, authored state and chosen geometry');
 assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),history,'a rejected source edit preserves the old redo branch');
 assert.equal(h.render().riverCommandPreview,null,'the refusal does not introduce a geometry movement confirmation');
 assert.ok(h.render().editError,'the original handler explains the refused edit');
});

// Distinct risk: a generated source continuation touches accepted fine geometry.
test('GEO2 actual mixed river continuation retains scoped crossings, identities and one undo redo',async()=>{
 const {h}=geometryRiverBackendFixture(true),control=geometryRiverBackendFixture(true).h;
 await acceptGeometryRefinement(h);
 const start=h.render().captureDocument().map;
 h.render().restoreSnapshot({...start,physicalGrid:{...start.physicalGrid,fineCellEdits:{'0,0':{name:{ru:'Старый берег',en:'Old bank'},note:'Keep through mixed continuation'}}}});
 h.render().setSelectedHex({q:0,r:0});h.render().setSelectedHexBiomeOverride('open_hills');h.render().undoMap();
 const before=stable(h.render()),count=h.render().undoHistory.length,terminal=h.render().rivers.find(r=>r.id===1).vertexPath[0],anchor=h.render().candidateHexes.find(c=>h.geometry.getHexCornerPoints(c).some(v=>v.key===terminal.key));
 assert.ok(anchor);assert.ok(h.render().redoHistory.length);
 const options={mode:'mythic',targetSize:1,biomeId:h.render().regions[0].biomeId,coastalPreference:'mainland'};
 control.render().safelyAddRegionToMap(anchor,options);assert.equal(control.render().generationError,null);
 h.render().safelyAddRegionToMap(anchor,options);assert.equal(h.render().generationError,null,h.render().generationError?.reason);
 const after=stable(h.render()),plain=stable(control.render()),refined=after.map.physicalGrid.geometryRefinement;
 assert.equal(h.render().undoHistory.length,count+1);assert.equal(h.render().redoHistory.length,0);assert.equal(after.version,16);
 assert.equal(after.map.regions.length,before.map.regions.length+1);
 for(const field of ['regions','rivers','roads','crossings','toponyms','terrainByHexKey','nextRiverId','nextRoadId'])assert.deepEqual(after.map[field],plain.map[field],`source ${field} matches the original generator`);
 assert.deepEqual(after.generation,plain.generation);assert.deepEqual(after.counters,plain.counters);
 for(const [alias,id]of Object.entries(before.map.physicalGrid.poiIdentities.byLegacyRef))assert.equal(after.map.physicalGrid.poiIdentities.byLegacyRef[alias],id);assert.ok(after.map.physicalGrid.poiIdentities.nextId>=before.map.physicalGrid.poiIdentities.nextId);assert.deepEqual(after.map.physicalGrid.fineCellEdits,before.map.physicalGrid.fineCellEdits);
 assert.deepEqual(geometryChoicePaths(after,2),geometryChoicePaths(before,2),'unrelated old paths remain literal');
 for(const c of before.map.crossings)assert.deepEqual(after.map.crossings.find(x=>x.key===c.key),c,'typed existing crossing identity and kind survive the continuation');
 assert.equal(refined.riverPlan.paths.length,before.map.physicalGrid.geometryRefinement.riverPlan.paths.length,'new source edges remain unrefined');
 assert.equal(JSON.parse(refined.sourceFingerprint.slice('geo2-source-input-v1:'.length)).regions.some(r=>r.id===after.map.regions.at(-1).id),false);
 const source=normalizeRefinementRiverSource({...h.geometry.geometryPlanInput(h.render().captureDocument().map).riverInput});assert.equal(source.status,'prepared');
 const port=refined.riverPlan.ports.find(p=>p.sourceKey===terminal.key),mixed=geometryMixedRiverPaths(source,refined),continued=mixed.filter(p=>p.riverId===1);
 assert.equal(continued.length,1);assert.deepEqual(continued[0].points.at(-1),port.point,'new generalized segment shares the exact stored old fine port');
 assert.ok(refined.riverPlan.terminations.some(t=>t.sourceKey===terminal.key&&t.kind==='continuation'));
 assertUndoRedo(h,before,after);
 const restore=h.injectFunction('geometryPlanInput',()=>{throw Error('Loading must not search/reroute stored geometry');});try{await load(h,after);}finally{restore();}
 assert.deepEqual(stable(h.render()),after,'mixed16 roundtrip retains actual choices');
 h.render().undoMap();const protectedState=stable(h.render()),stacks=serial([h.render().undoHistory,h.render().redoHistory]);assert.ok(stacks[1].length);
 const bad=structuredClone(after);bad.map.rivers.find(r=>r.id===1).sectors[0].fullness=3;
 await load(h,bad);assert.deepEqual(stable(h.render()),protectedState);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks,'incompatible seam import preserves redo');
 const wetPoi=structuredClone(after),outside=wetPoi.map.physicalGrid.globalAuthoredState.poiFootprints.find(f=>!refined.sourceState.poiFootprints.some(old=>old.poiId===f.poiId));assert.ok(outside);
 outside.worldAnchor={x:3.2,y:-2.078460969082653};outside.cells=[{q:4,r:-2}];outside.extent={kind:'manual_size',diameterMiles:.01,basis:'conditional',note:'Mixed-water import regression'};outside.attachments=[];
 wetPoi.map.physicalGrid.poiFootprints=structuredClone(wetPoi.map.physicalGrid.globalAuthoredState.poiFootprints);wetPoi.map.roads=wetPoi.map.roads.filter(r=>r.id===1);wetPoi.map.crossings=wetPoi.map.crossings.filter(c=>c.roadId===1);
 assert.throws(()=>h.geometry.assertHexcrawlSaveData(wetPoi),/scoped_boundary_requires_closure/,'an outside POI cannot sit in the endpoint-adjusted new water');await load(h,wetPoi);assert.deepEqual(stable(h.render()),protectedState);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);
 const full=structuredClone(after);delete full.map.physicalGrid.globalAuthoredState;await load(h,full);assert.deepEqual(stable(h.render()),protectedState);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks,'a mixed map cannot masquerade as a wholly refined map');
});

// A new road ID at an existing dry endpoint is distinct from a river seam.
test('GEO2 actual mixed dry road approach preserves existing typed crossing and history',async()=>{
 const {h,a}=geometryRiverBackendFixture(true),control=geometryRiverBackendFixture(true).h;await acceptGeometryRefinement(h);
 const before=stable(h.render()),count=h.render().undoHistory.length,options={mode:'mythic',targetSize:1,biomeId:h.render().regions[0].biomeId,coastalPreference:'mainland'},west={q:-1,r:0};
 control.render().safelyAddRegionToMap(west,options);assert.equal(control.render().generationError,null);
 h.render().safelyAddRegionToMap(west,options);assert.equal(h.render().generationError,null,h.render().generationError?.reason);
 const generated=stable(h.render()),newRoad=generated.map.roads.find(r=>!before.map.roads.some(old=>old.id===r.id));assert.ok(newRoad);
 assert.ok(newRoad.segments.some(s=>[s.from,s.to].some(p=>p.q===a.q&&p.r===a.r)),'actual generated approach reaches the existing network endpoint');
 assert.equal(h.render().undoHistory.length,count+1);assert.deepEqual(generated.map.physicalGrid.geometryRefinement,before.map.physicalGrid.geometryRefinement);
 assert.deepEqual(generated.map.roads,stable(control.render()).map.roads);assert.deepEqual(generated.generation,stable(control.render()).generation);assertUndoRedo(h,before,generated);
 const kind=newRoad.segments[0].kind==='trail'?'road':'trail';
 assert.equal(h.render().editRoadDocument({type:'kind',roadId:newRoad.id,kind}),true,h.render().editError??'ordinary edit of an outside approach');
 const after=stable(h.render());assert.equal(h.render().undoHistory.length,count+2);
 assert.deepEqual(after.map.physicalGrid.geometryRefinement,generated.map.physicalGrid.geometryRefinement,'outside kind edit does not reroute retained geometry');
 assert.deepEqual(after.map.crossings,generated.map.crossings);assert.deepEqual(after.generation,generated.generation);assertUndoRedo(h,generated,after);
 await load(h,after);assert.deepEqual(stable(h.render()),after);
});

// Separate risk: a complete all-mode shoreline may overlap new empty region
// support. No road/river/POI contact is authorized by this support-only case.
test('GEO2 scoped lake growth across empty support replans shoreline in one actual water transaction',async()=>{
 const {h}=geometryRiverBackendFixture(),base=h.render().captureDocument().map;const regions=base.regions.map(r=>r.id===2?{...r,hexes:[...r.hexes,{q:6,r:0}],finalSize:3,targetSize:3}:r);h.render().restoreSnapshot({...base,regions,candidateHexes:h.geometry.getCandidateHexes(regions.flatMap(r=>r.hexes),new Set())});h.render().setEditMode(true);h.render().setSelectedHex({q:6,r:0});assert.equal(h.render().startWaterDraft('lake'),true);assert.equal(h.render().finishWaterDraft(),true);
 h.render().setEditMode(false);const adaptation=h.render().previewOneMile();assert.ok(adaptation);assert.equal(h.render().applyOneMilePreview(adaptation),true);await acceptGeometryRefinement(h);
 const doc=h.render().captureDocument(),cell={q:7,r:0},anchor={q:8,r:0},template=doc.map.regions[0],region={...template,id:3,hexes:[cell,anchor],centerHex:anchor,anchorHex:anchor,finalSize:2,targetSize:2,pointsOfInterest:[],pointOfInterestKinds:{},isTract:true,suppressCentralPoi:true};
 const sourceMap={...doc.map,regions:[...doc.map.regions,region],physicalGrid:detailAuthoredState(doc.map.physicalGrid),candidateHexes:h.geometry.getCandidateHexes([...regions.flatMap(r=>r.hexes),cell,anchor],new Set(doc.map.hexTerrainByKey.keys()))};
 sourceMap.toponyms=synchronizeToponyms(doc.map.toponyms,[...Object.entries(doc.map.toponyms).map(([key,value])=>({key,kind:value.kind})),{key:'region:3',kind:doc.map.toponyms['region:1'].kind}],doc.map.toponymSeed);
 const authored=reconcileDetailGeography(sourceMap,h.geometry.detailMapRiverGeometry(sourceMap,sourceMap.physicalGrid.grid.origin));
 const incoming=serial(h.render().createSaveData({...doc,map:{...sourceMap,physicalGrid:composeScopedDetailState(authored,doc.map.physicalGrid.geometryRefinement)}}));delete incoming.savedAt;
 await load(h,incoming);assert.equal(h.render().captureDocument().map.regions.length,3,'scope with shoreline contact imports');
 h.render().setEditMode(true);h.render().setSelectedHex(cell);
 const before=stable(h.render()),count=h.render().undoHistory.length,oldLake=before.map.terrainByHexKey['6,0'].lakeId,oldBody=before.map.physicalGrid.geometryRefinement.riverPlan.lakes.find(l=>l.lakeId===oldLake);
 assert.equal(h.render().startWaterDraft('lake'),true);assert.equal(h.render().finishWaterDraft(),true,h.render().editError??JSON.stringify(h.render().waterPreview));
 const after=stable(h.render()),newBody=after.map.physicalGrid.geometryRefinement.riverPlan.lakes.find(l=>l.lakeId===oldLake);
 assert.equal(after.map.terrainByHexKey['7,0'].lakeId,oldLake);assert.equal(h.render().undoHistory.length,count+1);
 for(const mode of ['tiles','emoji','color'])assert.notEqual(newBody.modes[mode].signature,oldBody.modes[mode].signature,'each shoreline rebuilt');
 assert.deepEqual(after.generation,before.generation);assert.deepEqual(after.counters,before.counters);assert.deepEqual(after.map.gmNotesByHexKey,before.map.gmNotesByHexKey);assert.deepEqual(after.map.physicalGrid.fineCellEdits,before.map.physicalGrid.fineCellEdits);
 assert.equal(JSON.parse(after.map.physicalGrid.geometryRefinement.sourceFingerprint.slice('geo2-source-input-v1:'.length)).regions.some(r=>r.id===3),false,'new region stays outside refinement');
 assert.deepEqual(after.map.physicalGrid.geometryRefinement.riverPlan.paths,before.map.physicalGrid.geometryRefinement.riverPlan.paths,'unrelated rivers literal');
 assertUndoRedo(h,before,after);h.render().undoMap();const stacks=serial([h.render().undoHistory,h.render().redoHistory]);
 const restore=h.injectFunction('geometryLakeInputs',()=>{throw Error('injected shoreline failure');});
 assert.equal(h.render().startWaterDraft('lake'),true);assert.equal(h.render().finishWaterDraft(),false);restore();
 assert.deepEqual(stable(h.render()),before);assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks,'failure preserves redo');h.render().resetWaterDraft();
 const invalid=structuredClone(after);delete invalid.map.terrainByHexKey['7,0'];await load(h,invalid);assert.deepEqual(stable(h.render()),before,'stale water body16 is rejected');assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),stacks);h.render().redoMap();
 await load(h,after);assert.deepEqual(stable(h.render()),after,'exact16 shoreline readback');
 // Reuse this accepted grown body: a marker on the dry side of its broad
 // control-hull/fine-cell envelope is not an occupied water intersection.
 h.render().setEditMode(true);h.render().setSelectedHex(anchor);h.render().setSelectedPoiKind('lair');
 const withPoi=h.render().captureDocument(),authoredPoi=detailAuthoredState(withPoi.map.physicalGrid),marker=authoredPoi.poiFootprints.find(f=>f.legacyRef==='poi:3:8,0');assert.ok(marker);
 const point={x:45.2,y:0},grid=createDetailGrid(1,authoredPoi.grid.origin),shifted={...marker,worldAnchor:point,cells:[worldToDetailCell(grid,point)]};
 const nextAuthored={...authoredPoi,poiFootprints:authoredPoi.poiFootprints.map(f=>f.poiId===marker.poiId?shifted:f)};
 const markerSave=serial(h.render().createSaveData({...withPoi,map:{...withPoi.map,physicalGrid:composeScopedDetailState(nextAuthored,withPoi.map.physicalGrid.geometryRefinement)}}));delete markerSave.savedAt;
 const candidateMap={...withPoi.map,physicalGrid:composeScopedDetailState(nextAuthored,withPoi.map.physicalGrid.geometryRefinement)},g=candidateMap.physicalGrid.geometryRefinement;
 const boundary=prepareGeometryRefinementBoundary({...h.geometry.geometryPlanInput(candidateMap),riverPlan:g.riverPlan,roadPaddingMiles:3},g);assert.equal(boundary.status,'prepared',JSON.stringify(boundary));assert.ok(boundary.potentialDependencies.some(p=>p.retainedRef.startsWith('lake:')&&p.addedRef===`POI:${marker.poiId}`),'actual control-hull/support candidate');
 await load(h,markerSave);assert.deepEqual(stable(h.render()),markerSave,'dry marker near current shoreline is allowed without relocation');
 const markerStacks=serial([h.render().undoHistory,h.render().redoHistory]),fringe={...shifted,worldAnchor:{x:45.01,y:0},cells:[worldToDetailCell(grid,{x:45.01,y:0})]},shape=g.riverPlan.lakes.find(l=>l.lakeId===oldLake).modes.tiles,polygon=detailFootprintPolygons(fringe,grid)[0];
 assert.equal(refinementShoreContains(shape,fringe.worldAnchor),false,'fringe anchor itself is dry');assert.ok(polygon.some((p,i)=>refinementShoreIntervals(shape,{from:p,to:polygon[(i+1)%polygon.length]}).intervals?.length),'model perimeter touches actual water');
 const invalidAuthored={...nextAuthored,poiFootprints:nextAuthored.poiFootprints.map(f=>f.poiId===marker.poiId?fringe:f)},wetSave=serial(h.render().createSaveData({...withPoi,map:{...withPoi.map,physicalGrid:composeScopedDetailState(invalidAuthored,g)}}));delete wetSave.savedAt;
 await load(h,wetSave);assert.deepEqual(stable(h.render()),markerSave,'dry center cannot authorize wet footprint');assert.deepEqual(serial([h.render().undoHistory,h.render().redoHistory]),markerStacks);


});

test('Classic reroll retains a manually changed exterior crossing when the road seam disappears', () => {
  const h = createGenerationHarness(1);
  const app = () => h.render();
  for (const anchor of [{q:0,r:0},{q:1,r:-1}]) {
    assert.equal(app().safelyAddRegionToMap(anchor, {targetSize:8,coastalPreference:'mainland',mode:'classic'}).success, true);
  }
  const crossing = stable(app()).map.crossings.find(item => item.roadId === 1 && item.roadSegmentKey === '0,0|0,1');
  assert.ok(crossing);
  assert.equal(app().editRoadDocument({type:'kind',roadId:crossing.roadId,segmentKey:crossing.roadSegmentKey,kind:'trail'}), true);
  assert.equal(app().editRoadDocument({type:'crossing',roadId:crossing.roadId,segmentKey:crossing.roadSegmentKey,
    riverId:crossing.riverId,kind:'ferry'}), true);
  const waterfall = '96.995,112';
  assert.equal(app().editRiverFeatures([{type:'waterfall',vertexKey:waterfall,state:'on'}]), true);
  const before = stable(app());
  const seam = map => map.roads.some(road => road.segments.some(({from,to}) =>
    [from,to].map(cell => cell.q+','+cell.r).sort().join('|') === '0,0|1,-1'));
  assert.equal(seam(before.map), true);
  app().regenerateLastRegion();
  app().finishPendingRegeneration();
  const after = stable(app());
  assert.equal(app().generationError, null);
  assert.notDeepEqual(after.map.regions.at(-1), before.map.regions.at(-1));
  assert.equal(seam(after.map), false);
  assert.deepEqual(after.map.crossings.filter(item => item.key === crossing.key), [{...crossing,kind:'ferry'}]);
  const retainedRoad = after.map.roads.find(road => road.id === crossing.roadId);
  assert.deepEqual(retainedRoad.segments,[{from:{q:0,r:1},to:{q:0,r:0},kind:'trail'}]);
  assert.deepEqual(after.map.riverFeatures.waterfalls, [{vertexKey:waterfall,state:'on'}]);
  assert.equal(app().riverWaterfalls.some(mark => mark.vertexKey === waterfall), true);
  assertUndoRedo(h, before, after);
});

test('Classic reroll protects a moved named point by its current region', async () => {
  for (const outward of [true, false]) {
    const {h} = setup(1);
    const app = () => h.render();
    for (const anchor of [{q:0,r:0},{q:1,r:-1}]) {
      assert.equal(app().safelyAddRegionToMap(anchor, {targetSize:8,coastalPreference:'mainland',mode:'classic'}).success, true);
    }

    app().setEditMode(true);
    const source = outward ? {q:1,r:1} : {q:1,r:0};
    const sourceRegion = outward ? 2 : 1;
    app().setSelectedHex(source);
    if (!outward) app().setSelectedPoiKind('ruins');
    app().showNameTarget(`poi:${sourceRegion}:${source.q},${source.r}`);
    app().changeNameDraft('Каменный дозор', app().nameDraft);
    app().changeOtherNameDraft('Stone Watch', app().nameDraft);
    assert.equal(app().saveNameDraft(), true);
    assert.equal(app().startPoiDraft({kind:'land',regionId:sourceRegion,hexKey:`${source.q},${source.r}`}), true);
    const target = outward ? ['1','0'] : ['2','-1'];
    assert.equal(app().changePoiTarget(...target), true);
    assert.equal(app().finishPoiDraft(), true);
    const before = stable(app());

    const prompts = [];
    h.setWindow({confirm: message => { prompts.push(message); return false; }});
    app().regenerateLastRegion();
    app().finishPendingRegeneration();
    assert.deepEqual(prompts, []);
    const after = stable(app());
    assert.equal(app().generationError, null);
    assert.notDeepEqual(after.map.regions.at(-1), before.map.regions.at(-1));
    assert.equal(after.map.regions[0].pointOfInterestKinds?.['1,0'], outward ? 'statue' : undefined);
    const destination = outward ? 'poi:1:1,0' : 'poi:2:2,-1';
    assert.deepEqual(after.map.editorNames[destination], outward ? {ru:'Каменный дозор',en:'Stone Watch'} : undefined);
    assert.equal(Object.keys(after.map.editorNames).length, outward ? 1 : 0);
    assertUndoRedo(h, before, after);
    const reloaded = setup(1).h;
    await load(reloaded, after);
    assert.deepEqual(stable(reloaded.render()).map, after.map);
  }
});

test('Classic reroll retries access that misses a city crossing the region boundary', async () => {
  const {h} = setup(1);
  const app = () => h.render();
  const original = JSON.parse(fs.readFileSync(new URL('./fixtures/classic-reroll-border-city.json',import.meta.url)));
  const border = structuredClone(original.map.physicalGrid.poiFootprints[0]);
  const interior = original.map.physicalGrid.poiFootprints[0];
  // Build the neighbouring region through the real generator before restoring
  // the authored city outline across the shared boundary.
  interior.worldAnchor.x -= 3;
  interior.cells.forEach(cell => { cell.q -= 3; });
  original.map.regions = original.map.regions.filter(region => region.id === 1);
  delete original.map.toponyms.names['region:2'];
  original.map.candidateHexes = h.geometry.getCandidateHexes(original.map.regions[0].hexes, new Set());
  original.generation = {...original.generation,masterSeed:6,streams:{geography:6,poi:6}};
  await load(h, original);
  assert.equal(app().history.length, 0);
  assert.equal(app().safelyAddRegionToMap({q:3,r:0},{targetSize:8,coastalPreference:'mainland'}).success, true);
  const doc = app().captureDocument();
  const grid = doc.map.physicalGrid;
  assert.ok(grid.poiFootprints.some(footprint => footprint.poiId === border.poiId));
  app().applyDocument({...doc,map:{...doc.map,physicalGrid:{...grid,
    poiFootprints:grid.poiFootprints.map(footprint => footprint.poiId === border.poiId ? border : footprint)}}});
  const before = stable(app());
  app().regenerateLastRegion();
  app().finishPendingRegeneration();
  const after = stable(app());
  assert.equal(app().generationError, null);
  assert.notDeepEqual(after.map.regions[1], before.map.regions[1]);
  assert.equal(after.map.regions[1].hexes.some(cell => cell.q === 3 && cell.r === 0), true);
  assert.deepEqual(after.map.physicalGrid.poiFootprints.find(footprint => footprint.poiId === border.poiId), border);
  assert.deepEqual(after.map.toponyms.names['settlement:1:2,0'], before.map.toponyms.names['settlement:1:2,0']);
  assert.equal(after.map.gmNotesByHexKey['2,0'], before.map.gmNotesByHexKey['2,0']);
  assertUndoRedo(h, before, after);
  const reloaded = setup(1).h;
  await load(reloaded, after);
  assert.deepEqual(stable(reloaded.render()).map, after.map);
});

test('Classic reroll keeps a new named trail entirely outside the replacement', async () => {
  const {h} = setup(1);
  const app = () => h.render();
  for (const anchor of [{q:0,r:0},{q:1,r:-1}]) {
    assert.equal(app().safelyAddRegionToMap(anchor,{targetSize:8,coastalPreference:'mainland',mode:'classic'}).success,true);
  }
  const id = app().captureDocument().map.nextRoadId;
  const nameKey = `road:${id}`;
  assert.equal(app().editRoadDocument({type:'create',path:[{q:0,r:0},{q:-1,r:1},{q:0,r:1}],kind:'trail'}),true);
  app().showNameTarget(nameKey);
  app().changeNameDraft('Тропа дозора',app().nameDraft);
  app().changeOtherNameDraft('Watch trail',app().nameDraft);
  assert.equal(app().saveNameDraft(),true);
  const before = stable(app());
  const crossings = map => map.crossings.filter(crossing => crossing.roadId === id);
  assert.equal(crossings(before.map).length,1);

  app().regenerateLastRegion();
  assert.ok(app().pendingRegen);
  app().finishPendingRegeneration();
  assert.equal(app().generationError,null);
  const after = stable(app());
  assert.notDeepEqual(after.map.regions[1],before.map.regions[1]);
  assert.deepEqual(after.map.roads.filter(road => road.id === id),before.map.roads.filter(road => road.id === id));
  assert.deepEqual(crossings(after.map),crossings(before.map));
  assert.deepEqual(after.map.editorNames[nameKey],before.map.editorNames[nameKey]);
  assert.ok(after.counters.nextRoadId > id);
  assertUndoRedo(h,before,after);
  const fresh = setup(1).h;
  await load(fresh,after);
  assert.deepEqual(stable(fresh.render()).map,after.map);
});

function makeExteriorRerollRiver(app,g) {
  app().addFallbackTractToMap({q:0,r:0});
  const initial = app().captureDocument().map, a={q:0,r:0}, b={q:1,r:0};
  const region = {...initial.regions[0],hexes:[a,b],centerHex:a,anchorHex:a,finalSize:2,targetSize:2,
    pointsOfInterest:[],pointOfInterestKinds:{},heightLevel:1};
  const other = new Set(g.getHexCornerPoints(b).map(vertex => vertex.key));
  const originalPath = g.getHexCornerPoints(a).filter(vertex => other.has(vertex.key));
  app().restoreSnapshot({...initial,regions:[region],rivers:[],roads:[],crossings:[],
    hexTerrainByKey:new Map(),waterPoiByKey:new Map(),biomeOverrideByHexKey:new Map(),
    candidateHexes:g.getCandidateHexes([a,b],new Set()),nextRiverId:1,nextRoadId:1});
  assert.equal(app().editRiverDocument({type:'create',regionId:region.id,path:originalPath,fullness:2}),true);
  const riverId = app().rivers[0].id;
  return {from:a,to:b,id:riverId};
}

test('Classic reroll preserves an edited independent exterior river', async () => {
  const {h} = setup(42);
  const app = () => h.render();
  const g = h.geometry;
  const {from:a,to:b,id:riverId} = makeExteriorRerollRiver(app,g);
  assert.equal(app().editRoadDocument({type:'create',path:[a,b],kind:'trail'}),true,app().editError);
  const crossing = stable(app()).map.crossings[0];
  assert.equal(crossing.riverId,riverId);
  app().addFallbackTractToMap(app().candidateHexes[0]);
  const corners = g.getHexCornerPoints(a);
  const editedPath = ['24.249,14','0,28'].map(key => corners.find(vertex => vertex.key === key));
  assert.equal(app().editRiverDocument({type:'replace',riverId,path:editedPath,fullness:2},{confirmed:true}),true);

  const before = stable(app());
  assert.ok(!before.map.crossings.some(item => item.key === crossing.key));
  const dialogs = [];
  h.setWindow({confirm: message => { dialogs.push(message); return false; }});
  app().regenerateLastRegion();
  app().finishPendingRegeneration();
  const after = stable(app());
  assert.equal(dialogs.length,0);
  assert.equal(app().generationError,null);
  assert.notDeepEqual(after.map.regions[1],before.map.regions[1]);
  assert.deepEqual(after.map.rivers.find(river => river.id === riverId),before.map.rivers.find(river => river.id === riverId));
  assert.ok(!after.map.crossings.some(item => item.key === crossing.key));
  assert.deepEqual(after.map.roads.find(item => item.id === crossing.roadId),before.map.roads.find(item => item.id === crossing.roadId));
  assertUndoRedo(h,before,after);
  const fresh = setup(42).h;
  await load(fresh,after);
  assert.deepEqual(stable(fresh.render()).map,after.map);
});

test('Classic reroll retains an edited exterior reach of a river crossing the boundary', async () => {
  const {h} = setup(42);
  const app = () => h.render();
  const g = h.geometry;
  app().setSeedInput('42');
  app().setGenSizeCategory('locality');
  app().setGenCoastal('auto');
  for (const [q,r] of [[0,0],[0,2],[3,-2],[3,-3],[2,-4],[0,-4]]) {
    const count = app().regions.length;
    app().generateAt({q,r});
    assert.equal(app().regions.length,count+1);
  }
  const river = app().rivers.find(item => item.id === 1);
  const from = river.vertexPath.findIndex(vertex => vertex.key === '-24.249,-182');
  const to = river.vertexPath.findIndex(vertex => vertex.key === '24.249,-154');
  assert.equal(to-from,3);
  const vertices = g.buildManualRiverGeometryContext(app().captureDocument().map).geometry.vertices;
  const detour = ['-24.249,-154','0,-140'];
  const path = [...river.vertexPath.slice(0,from+1),...detour.map(key => vertices.get(key)),...river.vertexPath.slice(to)];
  assert.equal(app().editRiverDocument({type:'replace',riverId:1,path,fullness:2},{confirmed:true}),true);
  const before = stable(app());
  const protectedPath = ['-24.249,-182',...detour,'24.249,-154'];
  assert.ok(before.map.rivers.find(item => item.id === 1).sectors.some(sector => sector.assignedRegionId === 6));

  app().regenerateLastRegion();
  assert.ok(app().pendingRegen);
  app().finishPendingRegeneration();
  const after = stable(app());
  assert.equal(app().generationError,null);
  assert.notDeepEqual(after.map.regions[5],before.map.regions[5]);
  const rerolled = after.map.rivers.find(item => item.id === 1);
  const start = rerolled.vertexPath.findIndex(vertex => vertex.key === protectedPath[0]);
  assert.deepEqual(rerolled.vertexPath.slice(start,start+protectedPath.length).map(vertex => vertex.key),protectedPath);
  const outsideCrossing = item => item.key === '1:0,0|0,1:1';
  assert.deepEqual(after.map.crossings.filter(outsideCrossing),before.map.crossings.filter(outsideCrossing));
  const built = g.buildRegionRiverNetwork(after.map.rivers,[],after.map.regions,after.map.candidateHexes,
    new Map(Object.entries(after.map.terrainByHexKey)),true);
  assert.deepEqual(serial(built.issues),[]);
  assert.equal(validateRiverNetwork(built.network).valid,true);
  assertUndoRedo(h,before,after);
  const fresh = setup(42).h;
  await load(fresh,after);
  assert.deepEqual(stable(fresh.render()).map,after.map);
});

test('Classic reroll keeps an edited confluence when the old regional connection disappears', async () => {
  const {h} = setup(42);
  const app = () => h.render();
  const g = h.geometry;
  app().setSeedInput('42');
  app().setGenSizeCategory('locality');
  for (const [q,r] of [[0,0],[0,2],[3,-2],[3,-3],[2,-4],[0,-4]]) {
    const count = app().regions.length;
    app().generateAt({q,r});
    assert.equal(app().regions.length,count+1);
  }
  const initial = stable(app());
  const tributary = initial.map.rivers.find(river => river.id === 4);
  assert.equal(tributary.vertexPath.at(-1).key,'-48.497,-196');
  const movedMouth = '0,-196';
  const vertices = g.buildManualRiverGeometryContext(app().captureDocument().map).geometry.vertices;
  const path = [...tributary.vertexPath.slice(0,-1), ...['-24.249,-238','0,-224',movedMouth].map(key => vertices.get(key))];
  assert.equal(app().editRiverDocument({type:'replace',riverId:4,path,fullness:2},{confirmed:true}),true);
  const exterior = initial.map.crossings.find(crossing => crossing.key === '1:0,0|0,1:1');
  const interior = initial.map.crossings.find(crossing => crossing.key === '4:-1,-4|-1,-5:1');
  assert.ok(exterior && interior);
  assert.equal(app().editRoadDocument({type:'crossing',roadId:exterior.roadId,segmentKey:exterior.roadSegmentKey,
    riverId:exterior.riverId,kind:'ferry'}),true);
  const before = stable(app());
  const oldTrunk = before.map.rivers.find(river => river.id === 1);
  const seam = '-72.746,-182';
  assert.ok(oldTrunk.sectors.some(sector => sector.assignedRegionId === 6 && sector.endVertexKey === seam));
  const mainlandTrunk = oldTrunk.vertexPath.slice(oldTrunk.vertexPath.findIndex(vertex => vertex.key === seam));
  const beforeTributary = before.map.rivers.find(river => river.id === 4);
  app().setGenCoastal('mainland');
  app().setGenBiome('open_plains');
  app().regenerateLastRegion();
  assert.ok(app().pendingRegen);
  app().finishPendingRegeneration();

  const after = stable(app());
  assert.equal(app().generationError,null);
  assert.notDeepEqual(after.map.regions[5],before.map.regions[5]);
  const trunk = after.map.rivers.find(river => river.id === 1);
  assert.deepEqual(trunk.vertexPath,mainlandTrunk);
  assert.equal(trunk.sectors[0].startReason,'river_start');
  assert.ok(trunk.sectors.some(sector => sector.endVertexKey === movedMouth && sector.endReason === 'river_confluence'));
  assert.ok(!trunk.sectors.some(sector => sector.endVertexKey === '-48.497,-196' && sector.endReason === 'river_confluence'));
  assert.deepEqual(after.map.rivers.find(river => river.id === 4).vertexPath,beforeTributary.vertexPath);
  assert.deepEqual(after.map.crossings.filter(crossing => crossing.key === exterior.key),[{...exterior,kind:'ferry'}]);
  assert.ok(!after.map.crossings.some(crossing => crossing.key === interior.key));
  const built = g.buildRegionRiverNetwork(after.map.rivers,[],after.map.regions,after.map.candidateHexes,
    new Map(Object.entries(after.map.terrainByHexKey)),true);
  assert.deepEqual(serial(built.issues),[]);
  assert.equal(validateRiverNetwork(built.network).valid,true);
  assertUndoRedo(h,before,after);
  const fresh = setup(42).h;
  await load(fresh,after);
  assert.deepEqual(stable(fresh.render()).map,after.map);
});

test('Classic reroll does not restore a removed exterior trail or its named ferry', async () => {
  const {h} = setup(1);
  const app = () => h.render();
  const g = h.geometry;
  const source = JSON.parse(fs.readFileSync(new URL('./fixtures/e6-water-editor.json',import.meta.url)));
  const from = {q:0,r:-1}, to = {q:1,r:-1};
  const trail = {id:1,regionId:1,segments:[{from,to,kind:'trail'}]};
  source.map.roads = [trail];
  source.map.nextRoadId = 2;
  await load(h,source);
  const toCorners = new Set(g.getHexCornerPoints(to).map(vertex => vertex.key));
  const path = g.getHexCornerPoints(from).filter(vertex => toCorners.has(vertex.key));
  const river = {id:1,regionId:1,vertexPath:path,sectors:g.createInitialRiverSectors(1,path,2,{},1)};
  const crossing = {key:'1:0,-1|1,-1:1',roadId:1,roadSegmentKey:'0,-1|1,-1',riverId:1,
    riverEdgeKey:path.map(vertex => vertex.key).sort().join('|'),kind:'ferry'};
  const map = app().captureDocument().map;
  const names = {'road:1':{ru:'Тропа дозора',en:'Watch trail'},
    ['crossing:'+crossing.key]:{ru:'Паром дозора',en:'Watch ferry'}};
  app().restoreSnapshot({...map,rivers:[river],crossings:[crossing],nextRiverId:2,
    editorNames:{...map.editorNames,...names}});
  app().addFallbackTractToMap(app().candidateHexes[0]);
  assert.equal(app().regions.length,2);
  app().requestRoadRemoval(trail.id);
  assert.equal(app().confirmNamedRoadRemoval(),true,app().editError);
  const before = stable(app());
  const assertMissing = data => {
    assert.ok(!data.map.roads.some(road => road.id === trail.id ||
      road.segments.some(segment => [g.hexKey(segment.from),g.hexKey(segment.to)].sort().join('|') === crossing.roadSegmentKey)));
    assert.ok(!data.map.crossings.some(item => item.key === crossing.key));
    for (const key of Object.keys(names)) assert.equal(data.map.editorNames[key],undefined);
  };
  assertMissing(before);

  app().deleteLastRegion();
  const deletedRegion = stable(app());
  assert.equal(deletedRegion.map.regions.length,1);
  assert.deepEqual(deletedRegion.map.roads,[trail]);
  assert.deepEqual(deletedRegion.map.crossings,[crossing]);
  assert.deepEqual(deletedRegion.map.editorNames,names);
  app().undoMap();
  assert.deepEqual(stable(app()),before);

  app().regenerateLastRegion();
  app().finishPendingRegeneration();
  const after = stable(app());
  assert.equal(app().generationError,null);
  assert.notDeepEqual(after.map.regions[1],before.map.regions[1]);
  assertMissing(after);
  assert.deepEqual(after.map.rivers.find(item => item.id === river.id).vertexPath,before.map.rivers.find(item => item.id === river.id).vertexPath);
  assert.ok(after.counters.nextRoadId >= before.counters.nextRoadId);
  assertUndoRedo(h,before,after);
  const fresh = setup(1).h;
  await load(fresh,after);
  assert.deepEqual(stable(fresh.render()).map,after.map);
});

test('Classic reroll preserves a new independent exterior lake and its water point', async () => {
  const h = await waterSetup();
  const app = () => h.render();
  app().addFallbackTractToMap(app().candidateHexes[0]);
  assert.equal(app().regions.length,2);
  app().setSelectedHex({q:0,r:0});
  app().startWaterDraft('lake');
  if (!app().finishWaterDraft()) {
    const draft = app().waterDraft;
    const acceptedLosses = app().waterPreview.plan.losses.map(loss => loss.id);
    app().changeWaterDraft(draft,{options:{acceptedLosses},preview:true});
    assert.equal(app().finishWaterDraft(app().waterDraft,true),true);
  }
  app().setSelectedWaterPoiKind('underwater_ruins');
  const pointKey = 'waterPoi:0,0';
  app().showNameTarget(pointKey);
  app().changeNameDraft('Руины на дне',app().nameDraft);
  app().changeOtherNameDraft('Sunken ruins',app().nameDraft);
  assert.equal(app().saveNameDraft(),true);
  app().changeNotesText('0,0','Заметка у нового озера');
  app().finishNotesGroup();
  const before = stable(app());
  const lake = before.map.terrainByHexKey['0,0'];
  assert.equal(lake.terrainOverride,'lake');
  assert.equal(before.map.waterPoiByHexKey['0,0'],'underwater_ruins');
  assert.equal(before.map.gmNotesByHexKey['0,0'],'Заметка у нового озера');
  const warnings = [];
  h.setWindow({confirm:message=>{warnings.push(message);return true;}});
  app().regenerateLastRegion();
  assert.ok(app().pendingRegen);
  app().finishPendingRegeneration();
  const after = stable(app());
  assert.equal(app().generationError,null);
  assert.notDeepEqual(after.map.regions[1],before.map.regions[1]);
  assert.deepEqual(after.map.terrainByHexKey['0,0'],lake);
  assert.equal(after.map.waterPoiByHexKey['0,0'],'underwater_ruins');
  assert.deepEqual(after.map.editorNames[pointKey],before.map.editorNames[pointKey]);
  assert.equal(after.map.gmNotesByHexKey['0,0'],before.map.gmNotesByHexKey['0,0']);
  assert.ok(after.counters.nextLakeId >= before.counters.nextLakeId);
  assert.ok(!warnings.some(message=>message.includes('вода и берег')));
  assertUndoRedo(h,before,after);
  const fresh = setup().h;
  await load(fresh,after);
  assert.deepEqual(stable(fresh.render()).map,after.map);
});

test('Classic reroll keeps a newly edited exterior lake connected to its river', async () => {
  const h = await waterSetup();
  const app = () => h.render();
  const g = h.geometry;
  const geometry = g.buildManualRiverGeometryContext(app().captureDocument().map);
  const vertices = ['-24.249,-98','-24.249,-70','0,-56','0,-28','24.249,-14','24.249,14','0,28','0,56','-24.249,70','-24.249,98'];
  assert.equal(app().editRiverDocument({type:'create',regionId:1,path:vertices.map(geometry.vertex),fullness:1}),true);
  const riverId = app().rivers[0].id;
  app().addFallbackTractToMap(app().candidateHexes[0]);
  assert.equal(app().regions.length,2);
  app().setSelectedHex({q:0,r:0});
  app().startWaterDraft('lake');
  if (!app().finishWaterDraft()) {
    const draft = app().waterDraft;
    app().changeWaterDraft(draft,{options:{acceptedLosses:app().waterPreview.plan.losses.map(loss => loss.id)},preview:true});
    assert.equal(app().finishWaterDraft(app().waterDraft,true),true);
  }
  const before = stable(app());
  const terrain = before.map.terrainByHexKey['0,0'];
  assert.equal(terrain.terrainOverride,'lake');
  const beforeRiver = before.map.rivers.find(river => river.id === riverId);
  assert.ok(beforeRiver.sectors.some(s => s.startReason === 'lake' || s.endReason === 'lake'));

  const warnings = [];
  h.setWindow({confirm:message=>{warnings.push(message);return true;}});
  app().regenerateLastRegion();
  app().finishPendingRegeneration();
  const after = stable(app());
  assert.equal(app().generationError,null);
  assert.notDeepEqual(after.map.regions[1],before.map.regions[1]);
  assert.deepEqual(after.map.terrainByHexKey['0,0'],terrain);
  const river = after.map.rivers.find(item => item.id === riverId);
  assert.deepEqual(river.vertexPath,beforeRiver.vertexPath);
  assert.ok(river.sectors.some(s => s.startReason === 'lake' || s.endReason === 'lake'));
  const net = g.buildRegionRiverNetwork(after.map.rivers,[],after.map.regions,after.map.candidateHexes,
    new Map(Object.entries(after.map.terrainByHexKey)),true);
  assert.deepEqual(serial(net.issues),[]);
  assert.equal(validateRiverNetwork(net.network).valid,true);
  assert.ok(!warnings.some(message=>message.includes('вода и берег')));
  assertUndoRedo(h,before,after);
  const fresh = setup().h;
  await load(fresh,after);
  assert.deepEqual(stable(fresh.render()).map,after.map);
});

test('Classic reroll preserves an authored split and names on a separate exterior coast', async () => {
  const source = seaFixture();
  source.map.editorNames = {'sea:7':{ru:'Северное море',en:'Northern Sea'}};
  const h = await waterSetup(source);
  const app = () => h.render();
  const anchor = app().candidateHexes.find(hex => hex.q === -4);
  assert.ok(anchor);
  assert.equal(app().safelyAddRegionToMap(anchor,{targetSize:1,coastalPreference:'mainland'}).success,true);
  assert.equal(app().regions.length,2);
  app().setSelectedHex({q:1,r:2});
  app().startWaterDraft('land');
  assert.equal(app().finishWaterDraft(),false);
  app().changeWaterDraft(app().waterDraft,{options:{seaSplitKeep:{7:'2,2'}},preview:true});
  const draft = app().waterDraft;
  app().changeWaterDraft(draft,{options:{...draft.options,acceptedLosses:app().waterPreview.plan.losses.map(loss=>loss.id)},preview:true});
  assert.equal(app().finishWaterDraft(app().waterDraft,true),true);
  app().showNameTarget('sea:7');
  app().changeNameDraft('Море у восточного берега',app().nameDraft);
  assert.equal(app().saveNameDraft(),true);
  const before = stable(app());
  assert.deepEqual(before.map.seas,[{id:7,hexKeys:['2,2','3,2','3,3']},{id:20,hexKeys:['-1,2','0,2']}]);

  const warnings = [];
  h.setWindow({confirm:message=>{warnings.push(message);return true;}});
  app().regenerateLastRegion();
  app().finishPendingRegeneration();
  const after = stable(app());
  assert.equal(app().generationError,null);
  assert.notDeepEqual(after.map.regions[1],before.map.regions[1]);
  assert.equal(after.map.terrainByHexKey['1,2'],undefined);
  assert.deepEqual(after.map.seas,before.map.seas);
  assert.deepEqual(after.map.editorNames['sea:7'],before.map.editorNames['sea:7']);
  assert.equal(after.map.nextSeaId,before.map.nextSeaId);
  assert.ok(!warnings.some(message=>message.includes('вода и берег')));
  assertUndoRedo(h,before,after);
  const fresh = setup().h;
  await load(fresh,after);
  assert.deepEqual(stable(fresh.render()).map,after.map);
});

test('Classic reroll keeps the remaining segment of a manually shortened exterior trail', async () => {
  const {h} = setup(42);
  const app = () => h.render();
  const source = JSON.parse(fs.readFileSync(new URL('./fixtures/e6-water-editor.json',import.meta.url)));
  const from = {q:0,r:-1}, junction = {q:1,r:-1}, to = {q:1,r:0};
  const removed = {from,to:junction,kind:'trail'};
  const kept = {from:junction,to,kind:'trail'};
  source.map.regions[0].pointsOfInterest = [junction,to];
  source.map.regions[0].pointOfInterestKinds = {'1,-1':'ruins','1,0':'ruins'};
  source.map.roads = [{id:1,regionId:1,segments:[removed,kept]}];
  source.counters.nextRoadId = 2;
  await load(h,source);
  app().showNameTarget('road:1');
  app().changeNameDraft('Развилка',app().nameDraft);
  app().changeOtherNameDraft('Fork',app().nameDraft);
  assert.equal(app().saveNameDraft(),true);
  app().addFallbackTractToMap(app().candidateHexes[0]);
  assert.equal(app().regions.length,2);
  app().requestRoadRemoval(1,'0,-1|1,-1');
  assert.equal(app().confirmNamedRoadRemoval(),true,app().editError);
  const before = stable(app());
  assert.deepEqual(before.map.roads.find(road => road.id === 1).segments,[kept]);
  app().regenerateLastRegion();
  app().finishPendingRegeneration();

  const after = stable(app());
  assert.equal(app().generationError,null);
  assert.notDeepEqual(after.map.regions[1],before.map.regions[1]);
  assert.deepEqual(after.map.roads.find(road => road.id === 1).segments,[kept]);
  assert.deepEqual(after.map.editorNames['road:1'],before.map.editorNames['road:1']);
  assertUndoRedo(h,before,after);
  const fresh = setup(42).h;
  await load(fresh,after);
  assert.deepEqual(stable(fresh.render()).map,after.map);
});

test('Classic reroll uses current ownership and metadata at a manually edited region boundary', async () => {
  const {h} = setup(1);
  const app = () => h.render();
  const first = {q:0,r:0}, second = {q:1,r:-1};
  const intoExterior = {q:2,r:1}, intoReplacement = {q:1,r:0};
  const classic = {targetSize:8,coastalPreference:'mainland',mode:'classic'};
  assert.equal(app().safelyAddRegionToMap(first,classic).success,true);
  const nameKey = 'road:2';
  const setName = (ru,en) => {
    app().showNameTarget(nameKey);
    assert.ok(app().nameDraft);
    app().changeNameDraft(ru,app().nameDraft);
    app().changeOtherNameDraft(en,app().nameDraft);
    assert.equal(app().saveNameDraft(),true);
  };
  setName('Тропа дозора','Watch trail');
  assert.equal(app().safelyAddRegionToMap(second,classic).success,true);
  setName('','');
  app().setSelectedHex(app().regions[0].centerHex);
  app().setSelectedRegionBiome('open_plains');
  app().setEditMode(true);
  const transfer = (cell,toRegionId) => {
    app().setSelectedHex(cell);
    assert.equal(app().startRegionDraft('transfer_hex'),true);
    const draft = app().regionDraft;
    assert.equal(app().changeRegionDraft(draft,{...draft.edit,toRegionId}),true);
    assert.equal(app().finishRegionDraft(),true,app().editError);
  };
  transfer(intoExterior,1);
  transfer(intoReplacement,2);
  app().setSelectedHex(intoExterior);
  app().setSelectedHexBiomeOverride('snow_plains');
  const before = stable(app());
  assert.equal(before.map.regions[0].biomeId,'open_plains');
  assert.equal(before.map.biomeOverrideByHexKey['2,1'],'snow_plains');
  assert.equal(before.map.editorNames[nameKey],undefined);
  app().regenerateLastRegion();
  app().finishPendingRegeneration();

  const after = stable(app());
  assert.equal(app().generationError,null);
  assert.notDeepEqual(after.map.regions[1],before.map.regions[1]);
  assert.deepEqual(after.map.regions[0].hexes,before.map.regions[0].hexes);
  assert.equal(after.map.regions[0].biomeId,'open_plains');
  assert.equal(after.map.biomeOverrideByHexKey['2,1'],'snow_plains');
  assert.equal(after.map.editorNames[nameKey],undefined);
  assertUndoRedo(h,before,after);
  const fresh = setup(1).h;
  await load(fresh,after);
  assert.deepEqual(stable(fresh.render()).map,after.map);
});

test('Classic reroll leaves a manual dry shore beside the replacement area', async () => {
  const source = seaFixture();
  source.map.editorNames = {'sea:7':{ru:'Северное море',en:'Northern Sea'}};
  const h = await waterSetup(source);
  const app = () => h.render();
  const anchor = {q:-2,r:3}, cell = {q:-1,r:2};
  assert.equal(app().safelyAddRegionToMap(anchor,{targetSize:1,coastalPreference:'mainland'}).success,true);
  assert.ok(app().regions[0].hexes.some(hex => h.geometry.hexKey(hex) === '-1,2'));
  assert.ok(h.geometry.getHexNeighbors(anchor).some(hex => h.geometry.hexKey(hex) === '-1,2'));
  app().setSelectedHex(cell);
  assert.equal(app().startWaterDraft('land'),true);
  if (!app().finishWaterDraft()) {
    const draft = app().waterDraft;
    const choices = app().waterPreview.plan.losses.map(loss => loss.id);
    app().changeWaterDraft(draft,{options:{...draft.options,acceptedLosses:choices},preview:true});
    assert.equal(app().finishWaterDraft(app().waterDraft,true),true,app().editError);
  }
  const before = stable(app());
  assert.equal(before.map.terrainByHexKey['-1,2'],undefined);

  const warnings = [];
  h.setWindow({confirm:message=>{warnings.push(message);return false;}});
  app().regenerateLastRegion();
  app().finishPendingRegeneration();
  const after = stable(app());
  assert.equal(app().generationError,null);
  assert.notDeepEqual(after.map.regions[1],before.map.regions[1]);
  assert.equal(after.map.terrainByHexKey['-1,2'],undefined);
  assert.deepEqual(after.map.seas,before.map.seas);
  assert.deepEqual(after.map.editorNames['sea:7'],before.map.editorNames['sea:7']);
  assert.equal(warnings.length,0);
  assertUndoRedo(h,before,after);
  const fresh = setup().h;
  await load(fresh,after);
  assert.deepEqual(stable(fresh.render()).map,after.map);
});

test('Classic reroll retains a newly recreated named exterior trail on the same edge', async () => {
  const {h} = setup(42);
  const app = () => h.render();
  const source = JSON.parse(fs.readFileSync(new URL('./fixtures/e6-water-editor.json',import.meta.url)));
  const from = {q:0,r:-1}, to = {q:1,r:-1};
  source.map.regions[0].pointsOfInterest = [to];
  source.map.regions[0].pointOfInterestKinds = {'1,-1':'ruins'};
  source.map.roads = [{id:1,regionId:1,segments:[{from,to,kind:'trail'}]}];
  source.counters.nextRoadId = 2;
  await load(h,source);
  assert.equal(app().safelyAddRegionToMap(app().candidateHexes[0],{targetSize:8,coastalPreference:'mainland',mode:'classic'}).success,true);
  app().requestRoadRemoval(1);
  assert.equal(app().confirmNamedRoadRemoval(),true,app().editError);
  app().setSelectedHex(from);
  app().setSelectedPoiKind('ruins');
  const id = stable(app()).counters.nextRoadId;
  assert.equal(app().editRoadDocument({type:'create',path:[from,to],kind:'trail'}),true,app().editError);
  app().showNameTarget('road:'+id);
  app().changeNameDraft('Новая тропа',app().nameDraft);
  app().changeOtherNameDraft('New trail',app().nameDraft);
  assert.equal(app().saveNameDraft(),true);
  const before = stable(app());
  app().regenerateLastRegion();
  assert.ok(app().pendingRegen,app().editError);
  app().finishPendingRegeneration();

  const after = stable(app());
  assert.equal(app().generationError,null);
  assert.notDeepEqual(after.map.regions[1],before.map.regions[1]);
  assert.ok(!after.map.roads.some(road => road.id === 1));
  assert.deepEqual(after.map.roads.find(road => road.id === id),before.map.roads.find(road => road.id === id));
  assert.deepEqual(after.map.editorNames['road:'+id],before.map.editorNames['road:'+id]);
  assertUndoRedo(h,before,after);
  const fresh = setup().h;
  await load(fresh,after);
  assert.deepEqual(stable(fresh.render()).map,after.map);
});

test('Classic reroll keeps the edited exterior river reach and its existing bridge', async () => {
  const {h} = setup(42);
  const app = () => h.render();
  const g = h.geometry;
  const {from,to,id} = makeExteriorRerollRiver(app,g);
  assert.equal(app().editRoadDocument({type:'create',path:[from,to],kind:'trail'}),true,app().editError);
  const bridge = stable(app()).map.crossings[0];
  app().addFallbackTractToMap(app().candidateHexes[0]);
  const originalAndExtended = ['24.249,-14','24.249,14','0,28'];
  const path = originalAndExtended.map(key => g.getHexCornerPoints(from).find(vertex => vertex.key === key));
  assert.equal(app().editRiverDocument({type:'replace',riverId:id,path,fullness:2},{confirmed:true}),true,app().editError);
  const before = stable(app());
  assert.deepEqual(before.map.crossings.find(item => item.key === bridge.key),bridge);
  app().regenerateLastRegion();
  app().finishPendingRegeneration();

  const after = stable(app());
  assert.equal(app().generationError,null);
  assert.notDeepEqual(after.map.regions[1],before.map.regions[1]);
  const savedPath = after.map.rivers.find(river => river.id === id).vertexPath.map(vertex => vertex.key);
  const start = savedPath.indexOf(originalAndExtended[0]);
  assert.ok(start >= 0);
  assert.deepEqual(savedPath.slice(start,start+originalAndExtended.length),originalAndExtended);
  assert.deepEqual(after.map.crossings.find(item => item.key === bridge.key),bridge);
  assertUndoRedo(h,before,after);
  const fresh = setup().h;
  await load(fresh,after);
  assert.deepEqual(stable(fresh.render()).map,after.map);
});

test('Classic reroll retains a cleared exterior waterfall name on a mixed river', async () => {
  const {h} = setup(42);
  const app = () => h.render();
  const {id} = makeExteriorRerollRiver(app,h.geometry);
  const vertexKey = '24.249,14', owner = 'waterfall:'+vertexKey;
  assert.equal(app().editRiverFeatures([{type:'waterfall',vertexKey,state:'on'}]),true,app().editError);
  const name = (ru,en) => {
    app().showNameTarget(owner);
    app().changeNameDraft(ru,app().nameDraft);
    app().changeOtherNameDraft(en,app().nameDraft);
    assert.equal(app().saveNameDraft(),true);
  };
  name('Серебряный каскад','Silver cascade');
  app().setGenSizeCategory('locality');
  app().setGenCoastal('mainland');
  app().generateAt({q:-1,r:0});
  assert.equal(app().regions.length,2);
  assert.ok(app().rivers.find(river => river.id === id).sectors.some(sector => sector.assignedRegionId === 2));
  name('','');
  const before = stable(app());
  assert.equal(before.map.editorNames[owner],undefined);
  app().regenerateLastRegion();
  app().finishPendingRegeneration();

  const after = stable(app());
  assert.equal(app().generationError,null);
  assert.notDeepEqual(after.map.regions[1],before.map.regions[1]);
  assert.equal(after.map.editorNames[owner],undefined);
  assert.deepEqual(after.map.riverFeatures,before.map.riverFeatures);
  assertUndoRedo(h,before,after);
  const fresh = setup().h;
  await load(fresh,after);
  assert.deepEqual(stable(fresh.render()).map,after.map);
});

test('Classic reroll rebuilds a replaced city route while retaining its exterior trail port', async () => {
  const {h} = setup(6);
  const app = () => h.render();
  const input = JSON.parse(fs.readFileSync(new URL('./fixtures/classic-reroll-city-road-port.json',import.meta.url)));
  await load(h, input);
  app().setGenSizeCategory('locality');
  app().setGenCoastal('mainland');
  app().generateAt({q:3,r:0});
  const before = stable(app());
  const footprint = map => map.physicalGrid.poiFootprints.find(p => p.poiId === 'detail-poi:1');
  const road = (map, id) => map.roads.find(r => r.id === id);
  const trailPort = map => footprint(map).attachments.find(a => a.kind === 'route' && a.routeId === 'road:1');
  const previousPort = footprint(before.map).attachments.find(a => a.kind === 'route' && a.routeId === 'road:3');
  assert.ok(previousPort, 'ordinary generation attaches a mixed road to the existing city');
  assert.ok(trailPort(before.map));

  app().regenerateLastRegion();
  assert.ok(app().pendingRegen);
  app().finishPendingRegeneration();
  const after = stable(app());
  assert.equal(app().generationError, null);
  assert.notDeepEqual(after.map.regions[1], before.map.regions[1]);
  assert.deepEqual(footprint(after.map).extent, footprint(before.map).extent);
  assert.deepEqual(trailPort(after.map), trailPort(before.map));
  assert.deepEqual(road(after.map, 1), road(before.map, 1));
  assert.deepEqual(after.map.editorNames['road:1'], before.map.editorNames['road:1']);
  assert.deepEqual(after.map.toponyms.names['settlement:1:2,0'], before.map.toponyms.names['settlement:1:2,0']);
  assert.equal(after.map.gmNotesByHexKey['2,0'], before.map.gmNotesByHexKey['2,0']);
  assertUndoRedo(h, before, after);
  const reopened = setup(6).h;
  await load(reopened, after);
  assert.deepEqual(stable(reopened.render()).map, after.map);
});
