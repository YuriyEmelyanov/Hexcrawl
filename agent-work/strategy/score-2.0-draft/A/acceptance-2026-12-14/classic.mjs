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
for(let seed=1;seed<=200;seed++){
 const mode=['mainland','coast','auto'][(seed-1)%3]
 try {
 const cmd=createClassicRegionCommand(createRegionTrialProgress(),log);
 const r=cmd.buildRegion({accepted:emptyMap(seed),anchorHex:{q:0,r:0},options:{coastalPreference:mode}});
 console.log(JSON.stringify([seed,mode,r.success===true&&r.proposal?.map?.regions?.length===1?'ok':r.success===false?'rejected':'invalid']))
 }catch(e){console.log(JSON.stringify([seed,mode,'error',String(e).slice(0,200)]))}
}

