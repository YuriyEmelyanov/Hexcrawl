import assert from 'node:assert/strict';
import { neighbors } from './src/modes/kingdoms.ts';
import { createInitialRiverSectors, getHexCornerPoints } from './src/riverModel/generation.ts';
import { buildRiverGraphForRegion, getRiverPathEdgeKeys } from './src/riverModel/regionGeometry.ts';
import { buildUsedRiverEdges } from './src/riverModel/regionCompletion.ts';
import { connectIncomingTributariesToMainPath, mergeRiversWithConnector, selectThroughRiverConnector } from './src/riverModel/regionConnections.ts';

const origin={q:0,r:0}, hexes=[origin,...neighbors(origin)];
const upstream={id:1,heightLevel:3,hexes:[{q:-2,r:0}]};
const downstream={id:2,heightLevel:1,hexes:[{q:2,r:0}]};
const through={id:3,heightLevel:2,hexes};
const branch={id:4,heightLevel:3,hexes:[{q:0,r:-2}]};
const alt={id:5,heightLevel:1,hexes:[{q:0,r:2}]};
const regions=[upstream,downstream,through,branch,alt];
const riverGraph=buildRiverGraphForRegion(hexes,regions.flatMap(region=>region.hexes),[]);
function river(region,incoming,fullness) {
  const corners=getHexCornerPoints(region.hexes[0]);
  const boundary=corners.findIndex((v,i)=>riverGraph.nodes.get(v.key)?.isRegionBoundaryVertex &&
    !riverGraph.nodes.get(corners[(i+1)%6].key)?.isRegionBoundaryVertex);
  assert.ok(boundary>=0);
  const near=corners[boundary], far=corners[(boundary+1)%6];
  const vertexPath=incoming?[far,near]:[near,far];
  return {id:region.id,regionId:region.id,vertexPath,sectors:createInitialRiverSectors(region.id,vertexPath,fullness,{},region.id)};
}
const rivers=[river(upstream,true,3),river(downstream,false,1),river(branch,true,2),river(alt,false,1)];
const touchingEndpoints=rivers.map(r=>({riverId:r.id,endpointType:(r.id===1||r.id===4)?'end':'start',vertex:(r.id===1||r.id===4)?r.vertexPath.at(-1):r.vertexPath[0]}));
const occupiedRiverVertices=new Set(rivers.flatMap(r=>r.vertexPath.map(v=>v.key)));
const usedRiverEdges=buildUsedRiverEdges(rivers);
const input={region:through,regions,rivers,touchingEndpoints,middleVertices:getHexCornerPoints(origin),riverGraph,usedRiverEdges,occupiedRiverVertices};
const before=structuredClone(input);
let draws=0;
const rng={geography:()=>{draws++;return 0.5;},poi:()=>assert.fail('wrong RNG stream')};
const selected=selectThroughRiverConnector(input,rng);
const chosen=selected.bestConnector;
assert.ok(chosen?.connectorSplit);
assert.deepEqual(input,before);
assert.equal(draws,4,'draws happen for every valid drop before sorting');
assert.equal(selected.candidatePairs.length,4);
const {left,right}=chosen.pair;
const joined=mergeRiversWithConnector(rivers,left.riverId,right.riverId,chosen.connectorPath,undefined,through.id,chosen.connectorSplit);
assert.ok(joined);
assert.ok(!joined.some(r=>r.id===right.riverId));
const junction=joined.find(r=>r.id===left.riverId);
for(const id of [left.riverId,right.riverId]) {
  for(const s of rivers.find(r=>r.id===id).sectors)assert.deepEqual(junction.sectors.find(x=>x.id===s.id),s);
}
const tributary=touchingEndpoints.find(e=>e.endpointType==='end'&&e.riverId!==left.riverId);
const occupied=new Set([...occupiedRiverVertices]);
const blocked=new Set([...usedRiverEdges,...getRiverPathEdgeKeys(chosen.connectorPath,riverGraph)]);
const withTributary=connectIncomingTributariesToMainPath(through,joined,[tributary],chosen.connectorPath,riverGraph,blocked,occupied);
assert.ok(withTributary);
const tributaryPath=withTributary.find(r=>r.id===tributary.riverId).vertexPath;
assert.ok(chosen.connectorPath.slice(1,-1).some(v=>v.key===tributaryPath.at(-1).key));
assert.deepEqual(input,before);
const forbidden={...input,region:{...through,heightLevel:1},regions:regions.map(r=>[2,5].includes(r.id)?{...r,heightLevel:3}:r)};
assert.equal(selectThroughRiverConnector(forbidden,{ geography:()=>assert.fail('invalid path must not consume a draw'), poi:rng.poi }).bestConnector,undefined);
console.log(JSON.stringify({candidates:selected.candidatePairs.length,draws,connector:[left.riverId,right.riverId],vertex_count:junction.vertexPath.length,original_sectors:'exact',tributary:[tributary.riverId,tributaryPath.at(-1).key],uphill:'rejected'}));
