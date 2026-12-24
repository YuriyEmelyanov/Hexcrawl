import {overlandVisible,canSeeOverland,canopy} from './overland-sight.mjs';
import {marksAt,routesAt,interiorWaterArtwork} from './routes.mjs';
const key=({q,r})=>`${q},${r}`;
const distance=(a,b)=>Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.q+a.r-b.q-b.r));
const distinct=items=>[...new Map(items.map(item=>[JSON.stringify(item),item])).values()];

// A surveyed bank is evidence of the lake tile immediately on its wet
// side. It says nothing about the lake's next tile or what lies on it.
export function lakeCellsForShore(room,routes){
 const result=new Map();
 for(const route of routes){
   if(route.kind!=='shore'||!route.visibilityKey?.startsWith('shore:')||
      room.visibilityOverrides?.[route.visibilityKey]==='hide')continue;
   for(const coord of route.visibilityKey.slice(6).split('_')){
     const cell=room.cells.get(coord);
     if(cell?.water==='lake'&&room.visibilityOverrides?.['hex:'+coord]!=='hide')result.set(coord,cell);
   }
 }
 return [...result.values()];
}

// Only natural current observations. Explicit master disclosures remain
// independently filtered by the current knowledge component.
export function overviewArtwork(room,position,options={}){
 const empty={pois:[],marks:[],routes:[]};
 if(!position)return {...empty,cells:[],areas:[]};
 const auto=item=>options.includeDisclosed?room.visibilityOverrides?.[item.visibilityKey]!=='hide':!room.visibilityOverrides?.[item.visibilityKey];
 const visible=overlandVisible(room.cells,position,room.cells.values(),options)
   .filter(cell=>room.visibilityOverrides?.['hex:'+key(cell)]!=='hide');
 const source=room.cells.get(key(position));
 const observerHeight=(source?.water==='sea'?1:source?.height??1)+(options.observerBoost?1:0);
 const routes=room.routes.filter(auto),marks=room.marks.filter(auto);
 const interiorRoutes=interiorWaterArtwork(visible,routes,{},position),interiorMarks=interiorWaterArtwork(visible,marks,{},position);
 const areas=[];
 for(const cell of visible){
   const here=key(cell)===key(position);
   const roadVisible=!here&&distance(position,cell)===1&&!canopy(cell)&&observerHeight>(cell.water==='sea'?1:cell.height??1)
     &&canSeeOverland(room.cells,position,cell,{...options,objectHeight:0});
   // Rivers are continuous within naturally observed terrain. Remote roads only
   // from a higher observation position into an adjacent, non-forested hex.
   const sourceRoutes=here&&options.physicalEdges?routes:interiorRoutes;
   const sourceMarks=here&&options.physicalEdges?marks:interiorMarks;
   const selectedRoutes=here?sourceRoutes:sourceRoutes.filter(route=>['river','shore'].includes(route.kind)||roadVisible&&route.kind==='road');
   const cellMarks=here?marksAt(sourceMarks,cell):[];
   const clipped=routesAt(selectedRoutes,cell,cellMarks,{wholeWaterEdges:true,extendLocalRoads:here});
   const pois=(room.pois.get(key(cell))??[]).filter(auto).filter(point=>{
     if(here)return point.discovery==='passage'||point.discovery==='landmark';
     return point.discovery==='landmark'&&canSeeOverland(room.cells,position,cell,{...options,objectHeight:1});
   });
   areas.push([key(cell),{pois,marks:cellMarks,routes:clipped,local:here,roadVisible}]);
 }
 // A landmark's top can be visible even when the underlying low terrain is
 // outside the horizon. Do not invent a terrain observation beneath it.
 const observedHexes=new Set(areas.map(([coord])=>coord));
 for(const [coord,points] of room.pois){
   if(observedHexes.has(coord)||room.visibilityOverrides?.['hex:'+coord]==='hide')continue;
   const cell=room.cells.get(coord);
   if(!cell)continue;
   const pois=points.filter(point=>auto(point)&&point.discovery==='landmark'&&canSeeOverland(room.cells,position,cell,{...options,objectHeight:1}));
   if(pois.length)areas.push([coord,{pois,marks:[],routes:[],local:false,roadVisible:false,terrainVisible:false}]);
 }
 const observedRoutes=distinct(areas.flatMap(([,a])=>a.routes));
 // Expand terrain only after observations have been calculated. An extra
 // lake tile cannot create further shoreline, roads, POIs or sight radius.
 const terrain=new Map(visible.map(cell=>[key(cell),cell]));
 for(const cell of lakeCellsForShore(room,observedRoutes))terrain.set(key(cell),cell);
 return {cells:[...terrain.values()],areas,pois:distinct(areas.flatMap(([,a])=>a.pois)),marks:distinct(areas.flatMap(([,a])=>a.marks)),routes:observedRoutes};
}
