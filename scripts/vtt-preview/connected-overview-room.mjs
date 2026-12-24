import {directions} from './room.mjs';
import {normalizeRoadSegmentKey,getSharedHexEdgeVertexKeys} from '../../src/regionDocument.ts';
import {getHexEdgesAsVertexPairs} from '../../src/riverModel/regionGeometry.ts';
import {toPixel} from '../../src/rendering/baseHexArtwork.ts';
import {emptyKnowledge,readKnowledge,observeKnowledge,discloseKnowledge,isRememberedHere,contextualDisclosureHere} from './connected-knowledge.mjs';
import {overviewArtwork,lakeCellsForShore} from './overview-artwork.mjs';
import {interiorWaterArtwork} from './routes.mjs';
const key=({q,r})=>`${q},${r}`;
const same=(a,b)=>a&&b&&key(a)===key(b);
const unique=items=>[...new Set(items.filter(Boolean))];
const groups=['pois','marks','routes'];
const empty=()=>({pois:[],marks:[],routes:[]});
export const shoreKey=(a,b)=>'shore:'+ [key(a),key(b)].sort().join('_');
export function shoreRoutes(cells){
 const result=new Map();
 for(const a of cells.values())for(const [dq,dr] of directions){
  const b=cells.get(key({q:a.q+dq,r:a.r+dr}));
  if(!b||Boolean(a.water)===Boolean(b.water)||a.water==='sea'||b.water==='sea')continue;
  const id=shoreKey(a,b),edge=getSharedHexEdgeVertexKeys(a,b);
  if(edge&&!result.has(id))result.set(id,{kind:'shore',visibilityKey:id,width:1.6,solid:true,points:edge.map(v=>v.split(',').map(Number))});
 }
 return [...result.values()];
}
const keysOf=area=>groups.flatMap(group=>(area[group]??[]).map(item=>item.visibilityKey).filter(Boolean));
// Waterway continuity is topological: consecutive observed local edges
// must share a real vertex. A river ID alone says nothing about which bank
// or section the party has actually reached.
function waterContacts(position,keys,kind){
 const wanted=new Set(keys.filter(id=>typeof id==='string'&&id.startsWith(kind+':')));
 if(!wanted.size||!position)return [];
 const contacts=[];
 for(const edge of getHexEdgesAsVertexPairs(position)){
  const section=edge.edgeKey.replaceAll('.','d').replaceAll('|','_');
  const id=kind==='shore'?shoreKey(position,edge.neighborHex):null;
  if((kind==='shore'&&wanted.has(id))||(kind==='river'&&[...wanted].some(k=>k.split(':')[2]===section))){
   contacts.push(edge.from.key,edge.to.key);
  }
 }
 return contacts;
}
function followsWater(from,to,oldKeys,newKeys,kind){
 const seen=new Set(waterContacts(from,oldKeys,kind));
 return waterContacts(to,newKeys,kind).some(vertex=>seen.has(vertex));
}
function travelledRoad(room,from,to){
 if(!from||same(from,to))return false;
 const segment=normalizeRoadSegmentKey(from,to);
 return Boolean(room.authorSave?.map?.roads?.some(road=>{
  if(!road.segments.some(part=>['road','trail'].includes(part.kind)&&normalizeRoadSegmentKey(part.from,part.to)===segment))return false;
  const root='road:'+road.id,section=root+':'+segment.replace(/\./g,'d').replace(/\|/g,'_');
  // A deliberately hidden route cannot secretly orient the party. Use the
  // actual authored segment and its observed geometry, never just a shared ID.
  return room.routes.some(r=>['road','trail'].includes(r.kind)
    &&(r.visibilityKey===root||r.visibilityKey===section||r.visibilityKey?.startsWith(section+':'))
    &&room.visibilityOverrides?.[r.visibilityKey]!=='hide');
 }));
}
export function readOverview(value){
 const knowledge=readKnowledge(value?.knowledge);
 if(!knowledge||value?.version!==1||typeof value.high!=='boolean'||(value.lastPosition!==null&&(!Number.isSafeInteger(value.lastPosition?.q)||!Number.isSafeInteger(value.lastPosition?.r))))return undefined;
 if(!value.origins||typeof value.origins!=='object'||Array.isArray(value.origins)||!Object.entries(value.origins).every(([id,p])=>Number.isSafeInteger(Number(id))&&Number(id)>0&&Number(id)<knowledge.next&&Number.isSafeInteger(p?.q)&&Number.isSafeInteger(p?.r)))return undefined;
 if(value.crossedEdge!==undefined&&value.crossedEdge!==null&&typeof value.crossedEdge!=='string')return undefined;
 return {version:1,high:value.high,knowledge,lastPosition:value.lastPosition,origins:{...value.origins},crossedEdge:value.crossedEdge??null};
}
export function startOverview(room){
 const old=room.mapMemory??{cells:{},areas:{}};
 const known=[...Object.keys(old.cells).map(k=>'hex:'+k),...Object.values(old.areas).flatMap(keysOf)];
 const anchor=known.filter(k=>/^(poi|road|river|shore):/.test(k));
 if(room.state.position)anchor.push('visited:'+key(room.state.position));
 const knowledge=room.state.position?observeKnowledge(emptyKnowledge(),{oriented:true,observed:known,newAnchors:anchor}):emptyKnowledge();
 return {version:1,high:false,knowledge,lastPosition:room.state.position,origins:knowledge.local!==null&&room.state.position?{[knowledge.local]:{q:0,r:0}}:{}};
}
export function overviewNow(room,position=room.state.position){
 return overviewArtwork(room,position,{observerBoost:room.overview?.high?1:0});
}
export function contextualShown(room,target){
 return !room.overview||room.visibilityOverrides?.[target]==='pin'||contextualDisclosureHere(room.overview.knowledge,target);
}
export function observeOverview(room,position,{manual=new Set()}={}){
 if(!room.overview)return room.overview;
 let overview=readOverview(room.overview)??startOverview(room);
 if(manual.size)manual=new Set([...manual,...lakeCellsForShore(room,room.routes.filter(route=>manual.has(route.visibilityKey))).map(cell=>'hex:'+key(cell))]);
 if(!position){
  if(!manual.size)return overview;
  const knowledge=discloseKnowledge(overview.knowledge,{elements:[...manual],anchors:[...manual].filter(k=>/^(poi|road|river|shore):/.test(k))});
  const origins={...overview.origins,[knowledge.local]:{q:0,r:0}};
  return {...overview,knowledge,origins};
 }
 const previous=overview.knowledge,from=overview.lastPosition;
 const moved=!same(from,position),high=Boolean(overview.high&&!moved);
 // The host's manual visibility does not make an object physically unrecognizable.
 // Knowledge uses actual sight including explicitly disclosed objects; player artwork
 // still uses contextual filtering, so the mere existence of a manual reveal is not
 // evidence of recognition before the party reaches/sees the object.
 const art=overviewArtwork(room,position,{observerBoost:high?1:0,includeDisclosed:true,physicalEdges:true});
 const local=art.areas.find(([k])=>k===key(position))?.[1]??empty();
 const localRoads=local.routes.filter(r=>['road','trail'].includes(r.kind)).map(r=>r.visibilityKey);
 const riverEdges=local.routes.filter(r=>r.kind==='river').map(r=>r.visibilityKey);
 // Crossing a river away from a known road is not following its banks.
 // Ignore the just-crossed edge as an anchor until the next movement, also
 // on subsequent edits and reloads at this exact position.
 const roadLink=moved&&travelledRoad(room,from,position);
 const shared=moved&&from?getHexEdgesAsVertexPairs(from).find(e=>same(e.neighborHex,position)):null;
 const crossedEdge=moved?(shared&&!roadLink&&!room.expedition?.day?.boat?shared.edgeKey.replaceAll('.','d').replaceAll('|','_'):null):overview.crossedEdge??null;
 const isCrossed=id=>Boolean(crossedEdge&&id?.startsWith('river:')&&id.split(':')[2]===crossedEdge);
 const crossedRiver=moved&&room.routes.some(route=>route.kind==='river'&&isCrossed(route.visibilityKey));
 const localRivers=riverEdges.filter(id=>!isCrossed(id));
 const shore=local.routes.filter(r=>r.kind==='shore').map(r=>r.visibilityKey);
 const knownPOIs=(room.pois.get(key(position))??[]).filter(p=>room.visibilityOverrides?.[p.visibilityKey]!=='hide'&&
    // A site the party was told about is recognizable on actual arrival, even
    // when it otherwise needs a discovery procedure.
    (['show','pin'].includes(room.visibilityOverrides?.[p.visibilityKey])||art.pois.some(v=>v.visibilityKey===p.visibilityKey))).map(p=>p.visibilityKey);
 const recognized=unique([...(moved?['visited:'+key(position)]:[]),...localRoads,...localRivers,...shore,...knownPOIs,...art.pois.map(p=>p.visibilityKey)]);
 const seenEdges=unique(art.areas.flatMap(([,a])=>a.routes.filter(r=>['road','trail','river','shore'].includes(r.kind)).map(r=>r.visibilityKey)));
 const observed=unique([...art.cells.map(c=>'hex:'+key(c)),...keysOf(art)]);
 const anchors=unique(['visited:'+key(position),...seenEdges.filter(id=>!isCrossed(id)),...art.pois.map(p=>p.visibilityKey)]);
 let linked=!from||!moved||travelledRoad(room,from,position);
 // A party on foot can follow continuous banks just like a boat follows
 // the channel. The edge crossed between the hexes must not itself be a river
 // unless on a known road/boat. Require the previous actual contact to be registered
 // in the departure fragment; neither a hidden nor a newly edited remote
 // segment can silently reconnect the map.
 if(moved&&from){
   const last=overviewArtwork(room,from,{observerBoost:overview.high?1:0,includeDisclosed:true,physicalEdges:true}).areas.find(([k])=>k===key(from))?.[1];
   const oldKeys=kind=>(last?.routes??[]).filter(r=>r.kind===kind&&previous.anchors[r.visibilityKey]?.includes(previous.local)).map(r=>r.visibilityKey);
   if(!crossedRiver&&followsWater(from,position,oldKeys('river'),localRivers,'river'))linked=true;
   if(followsWater(from,position,oldKeys('shore'),shore,'shore'))linked=true;
 }
 let knowledge=observeKnowledge(previous,{linked,oriented:!from||Boolean(localRoads.length||localRivers.length||shore.length)||(!moved&&previous.active!==null),recognized,newAnchors:anchors,observed});
 // Only truly explicit disclosure keys are passed here. Refreshes from an edit
 // or restore are not a fresh disclosure into the currently active fragment.
 if(manual.size)knowledge=discloseKnowledge(knowledge,{elements:[...manual],anchors:[...manual].filter(k=>/^(poi|road|river|shore):/.test(k))});
 const origins={...overview.origins};if(knowledge.local!==null&&!origins[knowledge.local])origins[knowledge.local]=from?position:{q:0,r:0};
 return {...overview,knowledge,high,lastPosition:{...position},origins,crossedEdge};
}
export function filterOverviewMemory(room){
 const memory=room.mapMemory;if(!room.overview||!memory)return memory;
 const k=room.overview.knowledge;
 return {cells:Object.fromEntries(Object.entries(memory.cells??{}).filter(([coord])=>isRememberedHere(k,'hex:'+coord)).map(([coord,cell])=>[coord,cell.edgeColors?{...cell,edgeColors:cell.edgeColors.map((color,i)=>{const [dq,dr]=[[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]][i];return room.visibilityOverrides?.['hex:'+key({q:cell.q+dq,r:cell.r+dr})]==='hide'?null:color;})}:cell])),areas:Object.fromEntries(Object.entries(memory.areas??{}).map(([coord,area])=>[coord,Object.fromEntries(groups.map(group=>[group,(area[group]??[]).filter(item=>isRememberedHere(k,item.visibilityKey))]))]))};
}
// Migrate the already-observed artwork, not fresh master geography. Remote
// rivers/roads refresh only when actually visible in their own area.
export function rememberOverviewArtwork(memory,art,overrides){
 const areas={...memory.areas};
 const naturallyObserved=new Set(art.areas.filter(([,a])=>a.terrainVisible!==false).map(([coord])=>coord));
 const terrain=art.cells.filter(cell=>naturallyObserved.has(key(cell)));
 const inspectedWater=new Set(interiorWaterArtwork(terrain,Object.values(areas).flatMap(a=>a.routes.filter(r=>['river','shore'].includes(r.kind)))));
 for(const [coord,area] of art.areas){
  if(area.local)continue;
  const previous=areas[coord]??empty(),keys=new Set(area.pois.map(p=>p.visibilityKey));
  const keepOverride=item=>Boolean(overrides[item.visibilityKey]);
  const fresh=new Set(area.routes.map(r=>r.kind+":"+r.visibilityKey));
  const remoteRoutes=previous.routes.filter(r=>keepOverride(r)||!fresh.has(r.kind+":"+r.visibilityKey)&&
    !(area.terrainVisible!==false&&['river','shore'].includes(r.kind)&&inspectedWater.has(r))&&!(area.roadVisible&&r.kind==='road'));
  areas[coord]={...previous,pois:[...previous.pois.filter(p=>!keys.has(p.visibilityKey)),...area.pois],routes:[...remoteRoutes,...area.routes]};
 }
 return {...memory,areas};
}

// Coordinates in the player projection are local to the currently connected
// fragment. The actual world remains in room.state/room.cells. Keep this
// transformation at the projection boundary; never put the origin in view.
export function overviewOrigin(room){
 if(!room.overview||[...room.cells.keys()].every(coord=>room.visibilityOverrides?.['hex:'+coord]==='pin'))return {q:0,r:0};
 return room.overview.origins[room.overview.knowledge.local]??room.state.position??{q:0,r:0};
}
export function overviewRelativePosition(room,p){const origin=overviewOrigin(room);return {...p,q:p.q-origin.q,r:p.r-origin.r};}
export function overviewWorldPosition(room,p){const origin=overviewOrigin(room);return {...p,q:p.q+origin.q,r:p.r+origin.r};}
export function overviewCanSeeWorld(room,p){
 const id='hex:'+key(p), override=room.visibilityOverrides?.[id];
 if(override==='hide')return false;
 return room.cells.has(key(p))&&(!room.overview||override==='pin'||override==='show'&&contextualShown(room,id)||isRememberedHere(room.overview.knowledge,id)||overviewNow(room).cells.some(c=>same(c,p)));
}
export function publicOverviewProjection(room,view){
 if(!room.overview||!view.position)return view;
 const origin=overviewOrigin(room);
 const shift=loc=>overviewRelativePosition(room,loc);
 const delta=toPixel(origin.q,origin.r),point=([x,y])=>[x-delta.x,y-delta.y];
 const result={...view,position:shift(view.position),cells:view.cells.map(shift),pois:view.pois.map(shift),routes:view.routes.map(route=>({...route,points:route.points.map(point),...(route.crossing&&{crossing:point(route.crossing)})})),marks:view.marks.map(mark=>({...mark,x:mark.x-delta.x,y:mark.y-delta.y}))};
 if(view.rememberedKeys)result.rememberedKeys=view.rememberedKeys.map(k=>{const [q,r]=k.split(',').map(Number);return key(shift({q,r}));});
 if(view.battleScene?.hex)result.battleScene={...view.battleScene,hex:shift(view.battleScene.hex)};
 return result;
}
