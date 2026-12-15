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
for(const options of [{},{coastalPreference:'mainland'}]){
 let count=0;
 for(let seed=1;seed<=30;seed++){
  const cmd=createClassicRegionCommand(createRegionTrialProgress(),log);
  const r=cmd.buildRegion({accepted:emptyMap(seed),anchorHex:{q:0,r:0},options});
  assert.ok(r.success);
  const m=r.proposal.map, reg=m.regions[0];
  const pois=[...(reg.centralPoiKind?[[reg.centerHex.q,reg.centerHex.r,reg.centralPoiKind]]:[]),...reg.pointsOfInterest.map(p=>[p.q,p.r,reg.pointOfInterestKinds[p.q+','+p.r]]),...[...m.waterPoiByKey].map(([key,v])=>[...key.split(',').map(Number),v])].sort(([q,r],[x,y])=>q-x||r-y);
  if(pois.length)count++;
  console.log(options.coastalPreference??'default',seed,reg.centralPoiKind,pois[0],Object.keys(m.gmNotesByHexKey).length,Object.keys(m.poiDiscovery??{}).length);
 }
 console.log('POI',count)
}
