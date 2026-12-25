import {svgPoints} from './routeBends';
import {fineRoadPresentation,fineRiverStrokeWidth,type FineRoad,type FineCrossing} from './oneMilePresentation';
import {useId,useMemo,type ReactNode,type MouseEvent,type KeyboardEvent} from 'react';
import {createDetailGrid,detailCellCenter,detailCellPolygon,detailFootprintBoundary,worldToDetailCell,type DetailCell,type WorldPoint} from './detailGrid';
import {detailFootprintExtentMiles,detailFootprintWorldAnchor} from './detailSizes';
import type {Detail1State,DetailPoiFootprint} from './detailModel';
import {fineCellKey,type OneMileCell,type FineCandidate} from './oneMile';
import {Engraving} from './rendering/EngravedTerrain';
import {engravingFor, type TerrainKind} from './rendering/engravingAssets';
import {foggedTerrain,CANDIDATE_COLOR} from './rendering/terrainBlend';
import type {SmallLakeView} from './smallLakeShore';
import {ColorHexGrid} from './rendering/ColorHexGrid';
type Paint=ReadonlyMap<string,readonly WorldPoint[]>;
type Props={nativeRiverPaint?:Paint;nativeRoadPaint?:Paint;smallLakes?:readonly SmallLakeView[];smallLakeDraft?:SmallLakeView;smallLakeDraftCells?:readonly DetailCell[];rapids:readonly {key:string;x1:number;y1:number;x2:number;y2:number}[];waterfalls:readonly {key:string;x:number;y:number}[];crossings:readonly FineCrossing[];state:Detail1State;cells:readonly OneMileCell[];candidates:readonly FineCandidate[];offset:WorldPoint;rotation?:string;rotated:boolean;revision:number;coordinates:boolean;
 poi:(p:DetailPoiFootprint)=>{label:string;image:string;typeLabel:string};geography?:(smallLakeRiverMask:string|undefined)=>ReactNode;interactive?:boolean;
 rivers:readonly {key:string;riverId?:number;edgeKey?:string;x1:number;y1:number;x2:number;y2:number;width:number;fullness:number}[];
 roads:readonly FineRoad[];
 onHover:(cell:DetailCell|null)=>void;onPick:(cell:DetailCell,candidate:boolean,revision:number,event?:MouseEvent<SVGGElement>)=>void;busy:boolean};
/** All geometry uses the original world frame. Full visual cells never become
 * generator coverage. Native source-six artwork is not rendered underneath. */
export function OneMileArtwork(p:Props){
 const radius=28/6,factor=Math.sqrt(3)*radius,grid=createDetailGrid(1,p.state.grid.origin),origin=p.state.grid.origin;
 const point=(v:WorldPoint)=>({x:(v.x-origin.x)*factor+p.offset.x,y:(v.y-origin.y)*factor+p.offset.y});
 const polygon=(c:DetailCell)=>detailCellPolygon(grid,c).map(point).map(v=>`${v.x},${v.y}`).join(' ');
 const center=(c:DetailCell)=>point(detailCellCenter(grid,c));
 const activate=(e:KeyboardEvent<SVGGElement>,cell:DetailCell,candidate:boolean)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();if(!p.busy)p.onPick(cell,candidate,p.revision);}};
 const clipPrefix=useId();
 const edits=p.state.fineCellEdits;
 const terrain=useMemo(()=>new Map(p.cells.map(row=>{
   const key=fineCellKey(row.cell);
   const land=edits?.[key]?.landBiomeId??row.landBiomeId;
   const id=!land || row.waterArea > row.acceptedArea-row.waterArea+1e-9 ? row.waterKind : land;
   if (!id || !engravingFor(id)) throw new Error(`Unknown projected map terrain at ${key}: ${id}`);
   return [key,id as TerrainKind];
 })),[p.cells,edits]);
 const fog=useMemo(()=>foggedTerrain([...p.cells.map(({cell})=>({
   ...cell,color:engravingFor(terrain.get(fineCellKey(cell))!)!.color,
 })),...p.candidates.map(({cell})=>({...cell,color:CANDIDATE_COLOR}))]),[p.cells,p.candidates,terrain]);
 const textures=fog.textures;
 const lakes=p.smallLakes??[];
 const shorelines=[...lakes,...(p.smallLakeDraft?[p.smallLakeDraft]:[])];
 const lakeCores=new Set(shorelines.flatMap(({lake})=>lake.cells.map(fineCellKey)));
 const riverMaskId=`${clipPrefix}-small-lake-rivers`;
 const riverMask=lakes.length?`url(#${riverMaskId})`:undefined;
 const riverMaskBounds=useMemo(()=>{
   if(!riverMask)return undefined;
   let left=p.offset.x,right=p.offset.x,top=p.offset.y,bottom=p.offset.y;
   const include=({x,y}:WorldPoint)=>{
     left=Math.min(left,x);right=Math.max(right,x);
     top=Math.min(top,y);bottom=Math.max(bottom,y);
   };
   for(const {cell} of p.cells)include(center(cell));
   for(const r of p.rivers){include({x:r.x1,y:r.y1});include({x:r.x2,y:r.y2});}
   const padding=factor*6;
   return {x:left-padding,y:top-padding,width:right-left+padding*2,height:bottom-top+padding*2};
 },[riverMask,p.cells,p.rivers,origin,p.offset]);
 const occupied=new Set<string>();
 const pointsOfInterest=p.state.poiFootprints.map(fp=>{
   const extent=detailFootprintExtentMiles(fp,grid),large=extent!==null&&extent>=1;
   const anchor=detailFootprintWorldAnchor(fp,grid);
   const targets=large?fp.cells.map(cell=>({cell,position:center(cell)})):
     [{cell:worldToDetailCell(grid,anchor),position:point(anchor)}];
   const markers=targets.filter(({cell})=>{
     const key=fineCellKey(cell);
     if(lakeCores.has(key)||occupied.has(key))return false;
     occupied.add(key);
     return true;
   });
   return {fp,outline:large?detailFootprintBoundary(grid,fp.cells):[],markers};
 });
 return <g data-fine-world transform={p.rotation}>
  <g data-fog-fringe="" pointerEvents="none" aria-hidden="true">{fog.fringe.map(cell=>{
   const c=center(cell),k=fineCellKey(cell),texture=textures.get(k);
   return texture?<image key={k} href={texture} x={c.x-factor/2} y={c.y-radius} width={factor} height={radius*2} preserveAspectRatio="none"/>:null;
  })}</g>
  <g data-fine-cells>{p.cells.map(({cell})=>{
   const key=fineCellKey(cell),id=terrain.get(key)!,c=center(cell),points=polygon(cell),clip=`${clipPrefix}-${key}`;
   const texture=textures.get(key),art=engravingFor(id)!;
   return <g key={key} data-fine-key={key} data-fine-terrain={id} role={p.interactive===false?undefined:"button"} tabIndex={p.interactive===false?-1:0} aria-label={key} aria-disabled={p.busy} onMouseEnter={()=>p.onHover(cell)} onMouseLeave={()=>p.onHover(null)} onFocus={()=>p.onHover(cell)} onBlur={()=>p.onHover(null)} onClick={e=>{e.stopPropagation();if(e.detail>1)return;if(!p.busy)p.onPick(cell,false,p.revision,e);}} onKeyDown={e=>activate(e,cell,false)}>
    <polygon points={points} fill={art.color} fillOpacity={texture?0:1} pointerEvents="all" data-legend-terrain={id}/>
    {texture&&<><defs><clipPath id={clip}><polygon points={points}/></clipPath></defs>
      <image className="terrain-blend" href={texture} clipPath={`url(#${clip})`}
        x={c.x-factor/2} y={c.y-radius} width={factor} height={radius*2} preserveAspectRatio="none" pointerEvents="none"/></>}
    {!occupied.has(key)&&!lakeCores.has(key)&&<Engraving id={id} x={c.x} y={c.y} radius={radius} rotated={p.rotated}/>}
   </g>;
  })}</g>
  {riverMask&&<defs><mask id={riverMaskId} maskUnits="userSpaceOnUse" {...riverMaskBounds} style={{maskType:'luminance'}} data-small-lake-river-mask>
   <rect {...riverMaskBounds} fill="white"/>
   {lakes.map(({lake})=>{
     // Rasterize the whole footprint once, so shared edges cannot expose the
     // river between adjacent water cells in the map or its PNG.
     const path=lake.cells.map(cell=>`M${polygon(cell)}Z`).join(' ');
     return <path key={lake.id} data-lake-mask={lake.id} d={path} fill="black"/>;
   })}
  </mask></defs>}
  {shorelines.map(({lake})=>{
    const draft=lake===p.smallLakeDraft?.lake;
    return <g key={lake.id} data-small-lake={draft?undefined:lake.id} data-editor-only={draft?'small-lake-draft':undefined} pointerEvents="none" opacity={draft ? .7 : 1}>
      {lake.cells.map(cell=>{
        const key=fineCellKey(cell),c=center(cell);
        return <g key={key}>
          <polygon data-small-lake-shore-cell={key} data-legend-terrain="lake" points={polygon(cell)} fill={engravingFor('lake')!.color}/>
          <Engraving id="lake" x={c.x} y={c.y} radius={radius} rotated={p.rotated}/>
        </g>;
      })}
    </g>;
  })}
  {p.smallLakeDraftCells?.length&&<g data-editor-only="small-lake-selection" pointerEvents="none">
   {p.smallLakeDraftCells.map(cell=><polygon key={fineCellKey(cell)} data-small-lake-selected-cell={fineCellKey(cell)} points={polygon(cell)} fill="none" stroke="#f7dc6f" strokeWidth={.3} strokeDasharray=".7 .5"/>)}
  </g>}
  {p.geography?.(riverMask)??<><g className="rivers-layer" mask={riverMask} pointerEvents="none">{p.rivers.map(r=>p.nativeRiverPaint?.has(r.riverId+':'+r.edgeKey)
    ? <polyline key={r.key} points={svgPoints(p.nativeRiverPaint.get(r.riverId+':'+r.edgeKey)!)} data-river-fullness={r.fullness} className="river-polyline" strokeWidth={fineRiverStrokeWidth(r.fullness)}/>
    : <line key={r.key} data-river-fullness={r.fullness} x1={r.x1} y1={r.y1} x2={r.x2} y2={r.y2} className="river-polyline" strokeWidth={fineRiverStrokeWidth(r.fullness)}/>)}</g>
  <g className="roads-layer" pointerEvents="none">{p.roads.map(r=>{const plan=fineRoadPresentation(r,p.crossings,p.rivers);return <g key={r.key} data-fine-road={r.key}>
   {p.nativeRoadPaint?.has(r.key)&&(!plan.crossings.length||plan.crossings.every(c=>c.kind==='bridge'))
    ? <polyline points={svgPoints(p.nativeRoadPaint.get(r.key)!)} data-route-kind={r.kind} fill="none" stroke="#8b6a3f" strokeWidth={r.kind==='trail'?2.25/6:3/6} strokeDasharray={r.kind==='trail'?`${4.04145/6} ${4.04145/6}`:undefined}/>
    : plan.pieces.map((part,i)=><line key={i} {...part} data-route-kind={r.kind} stroke="#8b6a3f" strokeWidth={r.kind==='trail'?2.25/6:3/6} strokeDasharray={r.kind==='trail'?`${4.04145/6} ${4.04145/6}`:undefined} strokeLinecap="butt"/>)}
   {plan.rails.map(rail=><polyline key={rail.key} points={rail.points} fill="none" stroke="#4f3922" strokeWidth={1.1/6}/>)}
   {plan.crossings.map(c=><g key={c.key} data-fine-crossing={c.key} data-crossing-kind={c.kind}><title>{c.kind}</title></g>)}
  </g>;})}</g>
  <g mask={riverMask} pointerEvents="none">{p.rapids.map(m=><line key={m.key} x1={m.x1} y1={m.y1} x2={m.x2} y2={m.y2} className="river-rapid-mark" style={{strokeWidth:.2}}/>)}{p.waterfalls.map(w=><image className="river-waterfall" transform={p.rotated?`rotate(-90 ${w.x} ${w.y})`:undefined} key={w.key} href="/waterfall-color.svg" x={w.x-1.3} y={w.y-1.3} width={2.6} height={2.6}/>)}</g>

  </>}
  <g data-fine-grid pointerEvents="none"><ColorHexGrid cells={p.cells.map(row=>center(row.cell))} radius={radius} viewMagnification={6}/></g>
  {p.coordinates&&<g className="hex-coordinate-layer" pointerEvents="none">{p.cells.map(row=>{const c=center(row.cell);return <text transform={p.rotated?`rotate(-90 ${c.x} ${c.y})`:undefined} key={`${row.cell.q},${row.cell.r}`} x={c.x} y={c.y+3.4} fontSize={1.5} textAnchor="middle" fill="#152238">{row.cell.q}/{row.cell.r}</text>;})}</g>}
  <g pointerEvents="none">{Object.entries(edits??{}).filter(([,v])=>v.localPlace).map(([key])=>{
    const [q,r]=key.split(',').map(Number),c=center({q,r});
    return <circle key={key} data-local-place={key} cx={c.x} cy={c.y} r={1.3} fill="#fff4ce" stroke="#352b22" strokeWidth={0.5}/>;
  })}</g>
  <g data-fine-pois pointerEvents="none">{pointsOfInterest.map(({fp,outline,markers})=>{
   const v=p.poi(fp),size=radius*.62;
   return <g key={fp.poiId} data-poi-id={fp.poiId}>
    {outline.map((edge,i)=>{const a=point(edge.from),b=point(edge.to);return <line data-fine-outline={fp.poiId} key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#f7dc6f" strokeWidth={1.3/6} vectorEffect="non-scaling-stroke"/>;})}
    {markers.map(({cell,position:c})=>{
      const key=fineCellKey(cell);
      const terrainKind=terrain.get(key);
      return <g key={key} data-engraved-poi={key} data-legend-label={v.typeLabel}>
        <circle cx={c.x} cy={c.y} r={radius*.425} fill={terrainKind?engravingFor(terrainKind)!.poiColor:'#d8cfad'}
          stroke="#f4ecd5" strokeOpacity={0.75} strokeWidth={1/6}/>
        <image transform={p.rotated?`rotate(-90 ${c.x} ${c.y})`:undefined} className="poi-marker" href={v.image}
          x={c.x-size/2} y={c.y-size/2} width={size} height={size} role="img" aria-label={v.label}/>
      </g>;
    })}
   </g>;
  })}</g>
  <g data-editor-only="fine-candidates">{p.candidates.map(row=><g key={`${row.cell.q},${row.cell.r}`} data-fine-candidate={`${row.cell.q},${row.cell.r}`} role={p.interactive===false?undefined:"button"} tabIndex={p.interactive===false?-1:0} aria-label={`+ ${row.cell.q}/${row.cell.r}`} aria-disabled={p.busy} onClick={e=>{e.stopPropagation();if(e.detail>1)return;if(!p.busy)p.onPick(row.cell,true,p.revision,e);}} onKeyDown={e=>activate(e,row.cell,true)}><polygon points={polygon(row.cell)} fill={CANDIDATE_COLOR} fillOpacity={textures.has(fineCellKey(row.cell))?0:1} pointerEvents="all" stroke="#929084" strokeWidth={.8/6} vectorEffect="non-scaling-stroke" strokeDasharray="2 2"/>{textures.get(fineCellKey(row.cell))&&<image href={textures.get(fineCellKey(row.cell))} x={center(row.cell).x-factor/2} y={center(row.cell).y-radius} width={factor} height={radius*2} preserveAspectRatio="none" style={{clipPath:`polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)`}} pointerEvents="none"/>}</g>)}</g>
 </g>;
}
