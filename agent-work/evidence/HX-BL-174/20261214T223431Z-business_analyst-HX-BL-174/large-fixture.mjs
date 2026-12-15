import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';

const [baseFile, output] = process.argv.slice(2);
const original=JSON.parse(await readFile(baseFile,'utf8'));
const result=structuredClone(original);
const source=original.map, map=result.map;
map.regions=[];map.roads=[];map.rivers=[];map.crossings=[];map.candidateHexes=[];
map.terrainByHexKey={};map.toponyms.names={};
let poiCount=0;
for(let tile=0;tile<=192;tile++){
  const dq=20*(tile%14),dr=20*Math.floor(tile/14);
  const dx=28*Math.sqrt(3)*(dq+dr/2),dy=42*dr;
  const qr=({q,r})=>({q:q+dq,r:r+dr});
  const qKey=(q,r)=>q+','+r;
  const qString=key=>qKey(...key.split(',').map((v,i)=>Number(v)+(i?dr:dq)));
  const vKey=(x,y)=>Number(x.toFixed(3))+','+Number(y.toFixed(3));
  const byVertex=new Map();
  const v=({x,y,key})=>{
    const vertex={x:x+dx,y:y+dy,key:vKey(x+dx,y+dy)};
    if(key)byVertex.set(key,vertex.key);
    return vertex;
  };
  const regionId=id=>id+tile*source.regions.length;
  const roadId=id=>id+tile*source.roads.length;
  const riverId=id=>id+tile*source.rivers.length;
  const regions=tile===192?source.regions.slice(0,2):source.regions;
  for(const region of regions){
    const keep=poiCount<500;
    const pois=keep?region.pointsOfInterest.slice(0,Math.max(0,500-poiCount-1)):[];
    const primary=keep&&!region.suppressCentralPoi;
    poiCount+=pois.length+Number(primary);
    map.regions.push({...region,id:regionId(region.id),hexes:region.hexes.map(qr),centerHex:qr(region.centerHex),
      anchorHex:qr(region.anchorHex),suppressCentralPoi:!primary,pointsOfInterest:pois.map(qr),
      pointOfInterestKinds:Object.fromEntries(pois.map(({q,r})=>[qString(qKey(q,r)),region.pointOfInterestKinds[qKey(q,r)]]))});
  }
  if(tile!==192)for(const [key,value] of Object.entries(source.terrainByHexKey))
    map.terrainByHexKey[qString(key)]={...value,lakeId:value.lakeId+tile*2};
  if(tile>=25)continue;
  for(const river of source.rivers){
    const path=river.vertexPath.map(v);
    const edge=key=>key.split('|').map(k=>byVertex.get(k)).sort().join('|');
    const controls=river.controlPoints&&Object.fromEntries(Object.entries(river.controlPoints)
      .map(([key,value])=>[key,value&&typeof value==='object'?v(value):value]));
    map.rivers.push({...river,id:riverId(river.id),regionId:regionId(river.regionId),vertexPath:path,
      ...(controls&&{controlPoints:controls}),sectors:river.sectors.map(sector=>({...sector,
        id:riverId(river.id)+':sector:'+sector.sectorIndex,riverId:riverId(river.id),assignedRegionId:regionId(sector.assignedRegionId),
        vertexPath:sector.vertexPath.map(v),edgeKeys:sector.edgeKeys.map(edge),
        startVertexKey:byVertex.get(sector.startVertexKey),endVertexKey:byVertex.get(sector.endVertexKey)}))});
  }
  if(tile>=20)continue;
  for(const road of source.roads)map.roads.push({...road,id:roadId(road.id),regionId:regionId(road.regionId),
    segments:road.segments.map(segment=>({...segment,from:qr(segment.from),to:qr(segment.to)}))});
  for(const crossing of source.crossings){
    const roadSegmentKey=crossing.roadSegmentKey.split('|').map(qString).sort().join('|');
    map.crossings.push({...crossing,roadId:roadId(crossing.roadId),riverId:riverId(crossing.riverId),roadSegmentKey,
      riverEdgeKey:crossing.riverEdgeKey.split('|').map(k=>byVertex.get(k)).sort().join('|'),
      key:roadId(crossing.roadId)+':'+roadSegmentKey+':'+riverId(crossing.riverId)});
  }
}
result.counters={...result.counters,nextLakeId:385,nextRoadId:101,nextRiverId:101};
result.ui={...result.ui,mapScale:1,selectedHex:{q:0,r:0}};
const cells=new Set(map.regions.flatMap(region=>region.hexes.map(({q,r})=>q+','+r)));
assert.equal(cells.size,10000);
assert.equal(poiCount,500);
assert.equal(map.roads.length,100);
assert.equal(map.rivers.length,100);
await writeFile(output,JSON.stringify(result));
