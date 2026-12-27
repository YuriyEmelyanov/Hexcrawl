import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {createGenerationHarness}=await import(pathToFileURL(process.argv[2]+'/test/helpers/generation-harness.mjs'));
const h=createGenerationHarness(42),a=()=>h.render(),g=h.geometry;
const prompts=[];h.setWindow({confirm:m=>{prompts.push(m);return true;}});
a().addFallbackTractToMap({q:0,r:0});
const b=a().captureDocument().map, x={q:0,r:0}, y={q:1,r:0};
const region={...b.regions[0],hexes:[x,y],centerHex:x,anchorHex:x,finalSize:2,targetSize:2,pointsOfInterest:[],pointOfInterestKinds:{},heightLevel:1};
const outer=new Set(g.getHexCornerPoints(y).map(v=>v.key)),path=g.getHexCornerPoints(x).filter(v=>outer.has(v.key));
a().restoreSnapshot({...b,regions:[region],rivers:[],roads:[],crossings:[],hexTerrainByKey:new Map(),waterPoiByKey:new Map(),biomeOverrideByHexKey:new Map(),candidateHexes:g.getCandidateHexes([x,y],new Set()),nextRiverId:1,nextRoadId:1});
assert.equal(a().editRiverDocument({type:'create',regionId:region.id,path,fullness:2}),true);
const original=a().rivers[0],id=original.id;
assert.equal(a().editRoadDocument({type:'create',path:[x,y],kind:'trail'}),true,a().editError);
const oldCrossing=a().createSaveData().map.crossings[0];assert.ok(oldCrossing);
a().addFallbackTractToMap(a().candidateHexes[0]);
assert.equal(a().regions.length,2);
const current=a().rivers.find(r=>r.id===id);
const candidates = [...g.getHexCornerPoints(x),...g.getHexCornerPoints(y)];
let testedPath;
for(const end of candidates){
 if(path.some(v=>v.key===end.key)) continue;
 for(const p of [[...path,end],[end,...path]]){
  if(!a().editRiverDocument({type:'replace',riverId:id,path:p,fullness:2},{confirmed:true}))continue;
  const next=a().rivers.find(r=>r.id===id), keep=a().createSaveData().map.crossings.some(c=>c.key===oldCrossing.key);
  if(keep&&next.sectors.every(s=>(s.assignedRegionId??next.regionId)===region.id)&&next.vertexPath.length>2){testedPath=p;break;}
  a().undoMap();
 }
 if(testedPath)break;
}
assert.ok(testedPath,a().editError);
const snap=()=>{const {savedAt,...o}=a().createSaveData();return JSON.parse(JSON.stringify(o));};
const before=snap();prompts.length=0;
a().regenerateLastRegion();if(a().pendingRegen)a().finishPendingRegeneration();
const after=snap(),now=after.map.rivers.find(r=>r.id===id);
const data={crossingAfterManualEdit:before.map.crossings,crossingAfterReroll:after.map.crossings,oldCrossing,id,original:original.vertexPath.map(v=>v.key),edited:testedPath.map(v=>v.key),
 final:now?.vertexPath.map(v=>v.key),retained:JSON.stringify(before.map.rivers.find(r=>r.id===id))===JSON.stringify(now),
 reroll:JSON.stringify(before.map.regions[1])!==JSON.stringify(after.map.regions[1]),prompts:prompts.length,error:a().generationError?.reason??null};
console.log(JSON.stringify(data));
