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
const signatures=new Set();
for(let seed=1;seed<=30;seed++){
 const cmd=createClassicRegionCommand(createRegionTrialProgress(),log);
 let map=emptyMap(seed),origin;
 for(let n=0;n<(seed<=3?10:1);n++){
   const anchorHex=n?[...map.candidateHexes].sort((a,b)=>(n===9?1:-1)*(a.q-b.q))[0]:{q:0,r:0};
   const r=cmd.buildRegion({accepted:map,anchorHex,options:{coastalPreference:'mainland'}});
   if(!r.success){console.log(seed,n,r.reason);break}
   map=r.proposal.map;
   assert.ok(map.toponyms["region:1"].ru);assert.ok(map.regions.at(-1).hexes.some(p=>p.q===anchorHex.q&&p.r===anchorHex.r));if(n)assert.ok(map.regions.at(-1).hexes.some(p=>map.regions.slice(0,-1).some(r=>r.hexes.some(u=>Math.max(Math.abs(p.q-u.q),Math.abs(p.r-u.r),Math.abs(p.q+p.r-u.q-u.r))===1))));if(seed<=3)console.log(seed,n,anchorHex);
   const keys=map.regions.flatMap(x=>x.hexes.map(p=>p.q+','+p.r));
   assert.equal(new Set(keys).size,keys.length);
   if(!n){origin=keys;signatures.add(JSON.stringify(keys));if(seed===1)console.log(Object.keys(map.toponyms).slice(0,4),Object.keys(map.regions[0]))}
   assert.ok(origin.every(k=>keys.includes(k)));
 }
 console.log(seed,map.regions.length)
}
console.log('distinct',signatures.size);
