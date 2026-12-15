import {createGenerationLogger} from './src/generationDiagnostics.ts';
import {emptyRiverFeatures} from './src/manualRivers.ts';
import {createClassicRegionCommand} from './src/classicRegionCommand.ts';
import {createRegionTrialProgress} from './src/regionTrials.ts';
import {createGenerationState, toponymSeedFor} from './src/worldRandom.ts';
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
function probe(seed,options){
 const r=createClassicRegionCommand(createRegionTrialProgress(),log).buildRegion({accepted:emptyMap(seed),anchorHex:{q:0,r:0},options});
 if(!r.success)return {refused:true};
 const m=r.proposal.map, region=m.regions[0];
 return {coast:region.isCoastal,sea:m.seas.length,size:region.hexes.length,sites:region.pointsOfInterest.length,center:!!region.centralPoiKind};
}
for(let seed=1;seed<=30;seed++)console.log(JSON.stringify({seed,plain:probe(seed,{}),land:probe(seed,{targetSize:18,coastalPreference:'mainland'}),coast:probe(seed,{targetSize:18,coastalPreference:'coast'})}));
