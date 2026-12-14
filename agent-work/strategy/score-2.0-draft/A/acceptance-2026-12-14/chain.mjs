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
for(let seed=1;seed<=200;seed++){
 const mode=['mainland','coast','auto'][(seed-1)%3];
 const cmd=createClassicRegionCommand(createRegionTrialProgress(),log);
 const start=performance.now();
 const make=(accepted,anchorHex)=>cmd.buildRegion({accepted,anchorHex,options:{coastalPreference:mode}});
 const r=make(emptyMap(seed),{q:0,r:0});
 assert.equal(r.success,true);
 const first=r.proposal.map, copy=structuredClone(first),mid=performance.now();
 const anchor=first.candidateHexes[0];
 assert.ok(anchor);
 const result=make(first,anchor);
 const end=performance.now();
 assert.deepEqual(first,copy);
 assert.ok(end-mid<120000 && mid-start<120000);
 if(result.success){
  const hexes=result.proposal.map.regions.flatMap(x=>x.hexes.map(p=>p.q+','+p.r));
  assert.equal(new Set(hexes).size,hexes.length);
  assert.ok(hexes.includes(anchor.q+','+anchor.r));
  assert.ok(first.regions[0].hexes.every(p=>hexes.includes(p.q+','+p.r)));
 }
 console.log(JSON.stringify({seed,mode,anchor,first:mid-start,next:end-mid,ok:result.success,reason:result.reason}));
}
