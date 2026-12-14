import {getSharedHexEdgeVertexKeys} from "../src/regionDocument.ts";
import {createGenerationLogger} from '../src/generationDiagnostics.ts';
import {emptyRiverFeatures} from '../src/manualRivers.ts';
import {createClassicRegionCommand} from '../src/classicRegionCommand.ts';
import {createRegionTrialProgress} from '../src/regionTrials.ts';
import {createGenerationState, toponymSeedFor} from '../src/worldRandom.ts';
const log = createGenerationLogger('', {log() {}, warn() {}, error() {}});
function emptyMap(seed) {
  return {
    seas: [], nextSeaId: 1, riverFeatures: emptyRiverFeatures(),
    generation: createGenerationState(seed), toponyms: {}, toponymSeed: toponymSeedFor(seed),
    regions: [], candidateHexes: [], rivers: [], roads: [], crossings: [],
    hexTerrainByKey: new Map(), biomeOverrideByHexKey: new Map(), waterPoiByKey: new Map(),
    editorNames: {}, gmNotesByHexKey: {}, nextLakeId: 1, nextRoadId: 1, nextRiverId: 1, nextObstacleId: 1
  };
}
import assert from 'node:assert/strict';
import {AUTOMATIC_BIOMES} from '../src/regionBiome.ts';
const counts={regions:0,join:0,cross:0,wrong:0,extraPoi:0};
const key=p=>p.q+','+p.r;
for(let seed=1;seed<=60;seed++){
 const cmd=createClassicRegionCommand(createRegionTrialProgress(),log);
 let map=emptyMap(seed);
 for(let n=0;n<4;n++){
  const res=cmd.buildRegion({accepted:map,anchorHex:n?map.candidateHexes[0]:{q:0,r:0},options:{coastalPreference:'mainland'}});
  if(!res.success)break;
  map=res.proposal.map;
  if(!n&&seed<=30){
   const reg=map.regions[0],poi=[...reg.pointsOfInterest].sort((a,b)=>a.q-b.q||a.r-b.r)[0];
   if(poi)counts.extraPoi++;if(seed===1)console.log(Object.keys(map));
   console.log(seed,poi&&key(poi),poi&&reg.pointOfInterestKinds[key(poi)],Object.keys(poi??{}),Object.keys(map.gmNotesByHexKey).length,Object.keys(map).filter(k=>/scene|encounter|faction|placeCard|threat|rumor|narrative|event/i.test(k)));
  }
 }
 const owners=new Map();
 const expect=[],actual=map.crossings.map(c=>[c.roadId,c.riverId,c.riverEdgeKey].join(':'));
 for(const road of map.roads)for(const s of road.segments){
  const edge=getSharedHexEdgeVertexKeys(s.from,s.to)?.sort().join('|');
  for(const river of map.rivers)if(river.sectors.some(z=>z.edgeKeys.includes(edge)))expect.push([road.id,river.id,edge].join(':'));
 }
 assert.deepEqual(expect.sort(),actual.sort());
 for(const river of map.rivers){
  const levels=river.sectors.map(s=>map.regions.find(r=>r.id===s.assignedRegionId)?.heightLevel);
  if(levels.some((v,i)=>i&&v<levels[i-1]))console.log('descent',seed,river.id,levels.join('-'));
 }
 for(const r of map.regions){
  counts.regions++;
  const b=AUTOMATIC_BIOMES[r.biomeId];
  if(b?.heightLevel!==r.heightLevel||!(b?.[r.biomeLandType+'Weight']>0))counts.wrong++;
  for(const p of r.hexes)owners.set(key(p),r.id)
 }
 for(const s of map.roads.flatMap(r=>r.segments))if(owners.has(key(s.from))&&owners.has(key(s.to))&&owners.get(key(s.from))!==owners.get(key(s.to)))counts.join++;
 for(const c of map.crossings){assert.ok(c.kind&&map.rivers.some(r=>r.id===c.riverId)&&map.roads.some(r=>r.id===c.roadId));counts.cross++}
}
console.log(counts)
