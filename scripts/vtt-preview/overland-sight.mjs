import {forestFamily,isWoodland} from '../../src/rendering/forestStyle.ts';

const coord=({q,r})=>`${q},${r}`;
const distance=(q,r)=>Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r));
const level=cell=>cell?.water==='sea'?1:Math.max(1,Number.isFinite(cell?.height)?cell.height:1);
// Relative sight levels, not metres: the same coarse 1—3 terrain levels as the
// map. Dense canopy intervenes one level, sparse woodland half a level.
export function canopy(cell){
  if(!cell?.biome||cell.water||!forestFamily(cell.biome))return 0;
  return isWoodland(cell.biome)?0.5:1;
}
function round(q,r){
  const s=-q-r,Q=Math.round(q),R=Math.round(r),S=Math.round(s);
  const dq=Math.abs(Q-q),dr=Math.abs(R-r),ds=Math.abs(S-s);
  return dq>dr&&dq>ds?[-R-S,R]:dr>ds?[Q,-Q-S]:[Q,R];
}
const eyeOffset=.25;
const bounded=(n,min,max,base)=>Number.isFinite(n)?Math.min(max,Math.max(min,n)):base;
export function canSeeOverland(cells,position,target,{observerBoost=0,rangeLimit=null,objectHeight=null}={}){
  if(!position||!target)return false;
  const origin=cells.get(coord(position));
  if(!origin)return false;
  const q=target.q-position.q,r=target.r-position.r,d=distance(q,r);
  if(d===0)return true;
  const boost=observerBoost?1:0,object=objectHeight!==null;
  const bonus=object?bounded(objectHeight,0,3,0):0;
  const originHeight=level(origin)+boost,targetHeight=level(target)+bonus;
  // More elevation at either endpoint gives a longer horizon. Weather and
  // other circumstances can limit it explicitly, never invent a Crows modifier.
  // An ordinary landmark (+1 above its terrain) clears the local
  // sightline but does not extend the flat-ground horizon to two hexes.
  // Exceptional explicit height above that can extend the horizon.
  const targetHorizon=level(target)+Math.max(0,bonus-1);
  const range=Math.min(Math.max(originHeight,targetHorizon),rangeLimit===null?Infinity:bounded(rangeLimit,0,6,6));
  if(d>range)return false;
  if(d===1&&!object&&(canopy(origin)<1||boost>=canopy(origin)))return true; // dense forest is different
  const from=originHeight+eyeOffset,to=targetHeight+eyeOffset+(object?0:canopy(target));
  const rayHeight=t=>from+(to-from)*t;
  // A low observer inside dense vegetation has no clear line to distant low
  // features. A tall object or a viewpoint above the canopy can clear it.
  if(canopy(origin)>boost&&(d>1||object||canopy(origin)>=1)&&rayHeight(.5/d)<level(origin)+canopy(origin))return false;
  // A small object within a far forest remains concealed even when the canopy
  // itself is visible; an object above the canopy may be an explicit landmark.
  if(object&&bonus<canopy(target))return false;
  const clear=side=>{
    for(let i=1;i<d;i++){
      const t=i/d,[dq,dr]=round(q*t+side*.0001,r*t+side*.0002);
      const cell=cells.get(coord({q:position.q+dq,r:position.r+dr}));
      if(cell&&level(cell)+canopy(cell)>rayHeight(t))return false;
    }
    return true;
  };
  return clear(1)||clear(-1);
}
export function overlandVisible(cells,position,targets=cells.values(),options={}){
 return position?[...targets].filter(target=>canSeeOverland(cells,position,target,options)):[];
}
