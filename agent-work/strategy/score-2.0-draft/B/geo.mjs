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
import {createGenerationHarness} from './test/helpers/generation-harness.mjs';
import {validateRiverNetwork} from './src/riverModel/core.ts';
import {createHash} from 'node:crypto';
const g=createGenerationHarness(1).geometry;
const hash=x=>createHash('sha256').update(JSON.stringify(x,(_,v)=>v instanceof Map?[...v]:v)).digest('hex');
const build=(seed)=>createClassicRegionCommand(createRegionTrialProgress(),log).buildRegion({accepted:emptyMap(seed),anchorHex:{q:0,r:0},options:{coastalPreference:'mainland',targetSize:18}});
for(let seed=1;seed<=30;seed++){
 const r=build(seed);
 if(!r.success){console.log(JSON.stringify({seed,refused:true}));continue}
 const m=r.proposal.map;
 const net=g.buildRegionRiverNetwork(m.rivers,[],m.regions,m.candidateHexes,m.hexTerrainByKey);
 const flows=new Map(m.rivers.flatMap(r=>r.sectors.flatMap(s=>s.edgeKeys.map(k=>[k,s.fullness]))));
 const edges=net.network.edges.map(e=>({...e,fullness:flows.get(e.id)}));
 const checked=validateRiverNetwork({...net.network,edges});
 const roads=m.roads.flatMap(r=>r.segments), keys=new Set(roads.map(e=>[g.hexKey(e.from),g.hexKey(e.to)].sort().join('|')));
 const sample={seed,digest:hash(m),same:hash(m)===hash(build(seed).proposal.map),different:hash(m)!==hash(build(1000+seed).proposal.map),segments:roads.length,duplicates:roads.length-keys.size,types:[...new Set(roads.map(s=>s.kind))],crossings:m.crossings.length,valid:checked.valid&&!net.issues.length,flows:[...new Set(flows.values())],nodes:[...new Set(net.network.nodes.map(n=>n.kind))]};
 console.log(JSON.stringify(sample));
}
