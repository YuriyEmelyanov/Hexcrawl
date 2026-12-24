import {getClassicCreature} from './creature-catalog.mjs';
import {crowCarriedInventory} from './inventory.mjs';
import {crowWalking} from './crow-walking.mjs';
import {dawn,routeEffects} from '../../src/crowsDay.ts';
import {getRiverEdgeKey,getSharedHexEdgeVertexKeys,normalizeRoadSegmentKey} from '../../src/regionDocument.ts';
import {routePositions} from './room.mjs';
import {defaults,palette,kinds} from '../../src/expedition.ts';
import {crowsPetCatalog,crowsVehicleCatalog} from '../../src/crowsTransport.ts';
const id=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s);
const name=s=>typeof s==='string'&&s.trim().length>0&&s.length<=80;
const num=(n,max,min=0)=>Number.isFinite(n)&&n>=min&&n<=max;
const count=(n,max)=>Number.isInteger(n)&&num(n,max);
const animalProfile=(creatureId,mountSeats)=>{const p=getClassicCreature(creatureId);return p?.category==='animal'&&count(mountSeats,16)&&(mountSeats===0||p.size>=2)?p:undefined;};
const stashHex=value=>value!==null&&typeof value==='object'&&Object.keys(value).length===2&&
 Number.isSafeInteger(value.q)&&Number.isSafeInteger(value.r);
export const emptyExpedition=()=>({...defaults,miles:true,profiles:[],assets:[],stores:[]});
const clean=emptyExpedition;
export function withCrowHomes(expedition,cards) {
  const crows=cards.filter(card=>card.crow);
  if(!crows.length) return expedition;
  const e=expedition??clean();
  let stores=e.stores;
  const used=new Set([...cards.map(card=>card.id),...e.stores.map(s=>s.id),...e.assets.map(a=>a.id)]);
  for(const card of crows) {
    if(card.crow.hirelingProfile)continue;
    const home=stores.find(store=>store.home===true&&store.owner===card.id);
    // Initial title is materialized in a save; all projections follow the live
    // character name without using it as identity.
    if(home){
      const title=('Дом '+card.name).slice(0,80);
      if(home.name!==title)stores=stores.map(store=>store===home?{...store,name:title}:store);
      continue;
    }
    const candidate=card.id.slice(0,36);
    let homeId;
    for(let i=1;i<=128;i++){
      const n=(parseInt(candidate.slice(-8),16)+0x5ca10000+i)>>>0;
      const option=candidate.slice(0,-8)+n.toString(16).padStart(8,'0');
      if(!used.has(option)){homeId=option;break;}
    }
    if(!homeId)throw Error('No stable Crows home ID');
    used.add(homeId);
    stores=[...stores,{id:homeId,owner:card.id,name:('Дом '+card.name).slice(0,80),home:true}];
  }
  return stores===e.stores?e:{...e,stores};
}

export function withNewCrowAtBase(expedition,cards,id){
  const e=withCrowHomes(expedition,cards);
  if(!id||!cards.find(card=>card.id===id)?.crow||!e||e.profiles.some(row=>row.id===id))return e;
  return {...e,profiles:[...e.profiles,{id,away:true,pace:5,load:0,limit:10,color:palette[(cards.length-1)%palette.length]}]};
}

function legacy(room){
 const r=room.roster;
 return [...(r?.pets??[]).map(p=>{const type=crowsPetCatalog[p.type],ride=!p.stashId&&!p.vehicleId&&p.stamina>0&&type.size!=='Medium';
 return {id:p.id,name:p.label||type.name.ru,kind:ride?'horse':'pet',seats:+ride,speed:type.speed,holder:p.stashId??p.heroId,legacy:true,typedPet:true}}),
 ...(r?.vehicles??[]).map(v=>{const type=crowsVehicleCatalog[v.type];return {id:v.id,name:v.label||type.name.ru,holder:r.members?.find(m=>m.vehicleId===v.id&&m.mode==='driver')?.heroId||'shared',kind:type.speed?'boat':'cart',seats:0,speed:0,legacy:true}})];
}

function travelEdges(room,route){
 const map=room.authorSave?.map;
 const roads=new Map(),rivers=new Map();
 for(const r of map?.roads??[])for(const part of r.segments)
   roads.set(normalizeRoadSegmentKey(part.from,part.to),{kind:part.kind,id:r.id});
 for(const r of map?.rivers??[])for(let i=1;i<r.vertexPath.length;i++)
   rivers.set(getRiverEdgeKey(r.vertexPath[i-1],r.vertexPath[i]),r.id);
 let last=room.state.position;
 return route.map(to=>{
   const segment=normalizeRoadSegmentKey(last,to);
   const edge=getSharedHexEdgeVertexKeys(last,to)?.sort().join('|');
   const road=roads.get(segment),river=rivers.get(edge);
   const crossing=road&&river!==undefined&&(map?.crossings??[]).find(c=>c.roadId===road.id&&c.riverId===river&&c.roadSegmentKey===segment&&c.riverEdgeKey===edge);
   const bridge=crossing?.kind==='bridge';
   const water=room.cells.get(to.q+','+to.r)?.water;
   last=to;
   return {road:road?.kind==='road',bridge,exposed:!!(river!==undefined||water)&&!bridge&&crossing?.kind!=='ferry'};
 });
}
const dayValid=d=>d&&[1,2,3].includes(d.mode)&&[d.base,d.manualRange].every(n=>n===null||count(n,100))&&
 Number.isInteger(d.guide)&&num(d.guide,2,-1)&&Number.isInteger(d.terrain)&&num(d.terrain,10,-10)&&
 [-1,0,1].includes(d.current)&&count(d.spent,1000000)&&
 [d.allRoad,d.crossed,d.bridge,d.boat].every(v=>typeof v==='boolean');

export function expeditionView(room,controlled,canSeeStashLocation=()=>!controlled){
 const master=!controlled, can=h=>master||controlled.some(c=>c.id===h);
 const e=room.expedition??clean();
 const route=room.state.proposedRoute??(room.state.proposal!=null?[room.state.proposal]:[]);
 const crows=room.state.mapMode==='crows';
 const carried=crows?crowCarriedInventory(room.inventory,room.roster):room.inventory;
 const positions=routePositions(room.state.position,route);
 const edges=crows&&positions.length?travelEdges(room,positions):[];
 const segments=positions.map(({q,r},i)=>{
  const c=room.cells.get(q+','+r),terrain=c?.water||c?.biome||'plain';
  return {...(master&&edges[i]),terrain:master?terrain:(!crows&&c?.water?'lake':''),factor:e.costs?.find(row=>row.terrain===terrain)?.factor??1};
 });
 const heroes=(room.heroCards??[]).filter(card=>!card.archived).map(({id,name,crow},i)=>{
 const profile=e.profiles.find(p=>p.id===id);
 const stock=(carried?.entries??[]).filter(a=>a.holder===id);
 const gear=stock.reduce((s,a)=>s+a.quantity,0);
 const result={id,name,color:palette[i%palette.length],pace:5,load:0,limit:10,away:false,...profile,editable:can(id),gear};
 if(crows){
   const walking=crowWalking(crow,item=>stock.some(row=>row.id===item&&row.quantity>0),item=>stock.find(row=>row.id===item)?.gear?.width??1);
   result.pace=walking.base??0;
   result.wounds=walking.injuredSlots.length;
   result.unknownPace=walking.base===null;
   if(!result.editable){
     if(walking.speed!==null)result.publicWalk=walking.speed;
     result.pace=0;
   }
 }else if(!result.editable)result.publicWalk=Math.max(0,result.pace-Math.max(0,result.load+gear-result.limit));
 if(!result.editable){
   result.load=result.gear=0;
   delete result.wounds;
 }
 return result;
 });
 const stores=[{id:'shared',name:'Общий схрон',owner:''},...e.stores].filter(s=>!s.owner||heroes.some(row=>row.id===s.owner)&&can(s.owner))
 .map(({location,...s})=>({...s,...(location&&canSeeStashLocation(location)&&{location}),
  ...(s.home&&{name:('Дом '+room.heroCards.find(h=>h.id===s.owner)?.name).slice(0,80)})}));
 const assets=[...e.assets,...legacy(room).filter(a=>!e.assets.some(x=>x.id===a.id))]
 .filter(a=>heroes.some(h=>h.id===a.holder)||stores.some(s=>s.id===a.holder))
 .map(a=>can(a.holder)||stores.some(s=>a.holder===s.id)?a:{...a,name:'',creatureId:undefined,mountSeats:undefined,legacy:!!a.legacy});
 for(const row of carried?.entries??[]){
  if(row.containedIn||!row.quantity||!(heroes.some(h=>h.id===row.holder)&&can(row.holder)||stores.some(s=>s.id===row.holder)))continue;
  assets.push({id:row.id,name:row.name,...(row.gear?.catalogue&&{catalogue:row.gear.catalogue}),holder:row.holder,kind:'pack',seats:0,speed:0,quantity:row.quantity,legacy:false});
 }
 const routeDelta=crows&&!master?routeEffects(e.day??dawn,edges).delta:undefined;
 return {metric:!crows&&!e.miles,...(crows&&!master&&{routeDelta}),calendarActive:!!room.calendar&&room.calendar.mode!=='off',heroes,stores,assets,master,segments,manual:crows?0:e.manual,clock:e.clock,km:crows?8.04672:e.km,visible:e.visible,
 ...(crows&&{day:e.day??dawn,weather:room.weather?.enabled?room.weather.current:null}),
 steps:room.state.proposedRoute?.length||(room.state.proposal!=null?1:0),
 ...(master&&room.calendar?.mode==='date-time'&&{time:room.calendar.time})};
}
export function readExpedition(e,cards){
 if(e===undefined)return;
 const hero=h=>cards.some(c=>c.id===h),seen=new Set(cards.map(c=>c.id));
 const fresh=h=>id(h)&&!seen.has(h)&&seen.add(h);
 if(!e||(e.miles!==undefined&&typeof e.miles!=="boolean")||(e.day!==undefined&&!dayValid(e.day))||(e.costs!==undefined&&(!Array.isArray(e.costs)||e.costs.length>128||!e.costs.every(c=>name(c.terrain)&&num(c.factor,10,0.1))))||!(e.manual===0||num(e.manual,200,0.1))||!num(e.km,500,0.01)||typeof e.visible!=='boolean'||typeof e.clock!=='boolean'||
 !Array.isArray(e.profiles)||!Array.isArray(e.stores)||!Array.isArray(e.assets)||e.stores.filter(s=>!s.home).length>100||e.stores.length>100+cards.length||e.assets.length>1000||
 !e.profiles.every(p=>hero(p.id)&&(p.wounds===undefined||count(p.wounds,10))&&num(p.pace,200,0.1)&&count(p.load,10000)&&count(p.limit,10000)&&typeof p.away==='boolean'&&palette.includes(p.color))||
 !e.stores.every(s=>fresh(s.id)&&name(s.name)&&(s.owner===''||hero(s.owner))&&
    (s.home===undefined||(s.home===true&&cards.some(c=>c.id===s.owner&&c.crow)))&&
    (s.location===undefined||(!s.home&&stashHex(s.location))))||
 new Set(e.stores.filter(s=>s.home).map(s=>s.owner)).size!==e.stores.filter(s=>s.home).length||
 !e.assets.every(a=>fresh(a.id)&&name(a.name)&&kinds.includes(a.kind)&&num(a.speed,200)&&count(a.seats,100)&&
 (hero(a.holder)||a.holder==='shared'||e.stores.some(s=>s.id===a.holder))&&(a.creatureId===undefined?a.mountSeats===undefined:a.kind==='pet'&&animalProfile(a.creatureId,a.mountSeats))))throw Error('Invalid expedition');
 return e;
}
export function changeExpedition(room,a,controlled,canPlaceStash=()=>false){
 if(a.revision!==room.state.revision)return null;
 const v=expeditionView(room,controlled),e={...(room.expedition??clean())};
 const target=h=>v.heroes.some(c=>c.id===h&&c.editable)||v.stores.some(s=>s.id===h);
 const h=v.heroes.find(c=>c.id===a.hero&&c.editable);
 const asset=v.assets.find(x=>x.id===a.asset&&target(x.holder));
 if(a.op==='hero'&&h){
 const {id,pace,load,limit,color,away}={...h,...a.fields,id:h.id};
 if(v.day&&(Object.hasOwn(a.fields??{},'pace')||Object.hasOwn(a.fields??{},'wounds')))return null;
 const savedPace=v.day?(e.profiles.find(p=>p.id===id)?.pace??5):pace;
 e.profiles=[...e.profiles.filter(p=>p.id!==id),{id,pace:savedPace,load,limit,color,away}];
 }else if(a.op==='day'&&v.master&&v.day){
 const day={...v.day};
 for(const k of ['mode','base','guide','terrain','current','boat','manualRange'])if(Object.hasOwn(a,k))day[k]=a[k];
 if(Object.hasOwn(a,'clock')){
  if(typeof a.clock!=='boolean')return null;
  e.clock=a.clock;
 }
 if(!dayValid(day))return null;
 e.day=day;
 }else if(a.op==='rest'&&v.master&&v.day){
 e.day={...dawn,base:v.day.base};

 }else if(a.op==='settings'&&v.master){
 if(v.day&&(a.manual!==undefined||a.km!==undefined||a.costs!==undefined))return null;
 if(a.costs!==undefined){
  if(!Array.isArray(a.costs)||!a.costs.every(c=>c&&v.segments.some(s=>s.terrain===c.terrain)))return null;
  e.costs=[...(e.costs??[]).filter(old=>!a.costs.some(c=>c.terrain===old.terrain)),...a.costs.map(({terrain,factor})=>({terrain,factor}))];
 }
 for(const prop of Object.keys(defaults))if(Object.hasOwn(a,prop))e[prop]=a[prop];
 }else if(a.op==='store'&&(h||!a.hero)){
 if(a.location!==undefined&&(!v.day||(!v.master&&!h)||!stashHex(a.location)||!canPlaceStash(a.location)))return null;
 const storeId=a.storeId??crypto.randomUUID();
 if(!id(storeId)||e.stores.some(s=>s.id===storeId)||room.heroCards?.some(c=>c.id===storeId))return null;
 e.stores=[...e.stores,{id:storeId,owner:h?.id||'',name:a.name,...(a.location!==undefined&&{location:a.location})}];
 }else if(a.op==='locate-store'&&v.day){
 const store=e.stores.find(s=>s.id===a.storeId&&!s.home&&(v.master||s.owner&&v.heroes.some(h=>h.id===s.owner&&h.editable)));
 if(!store||!stashHex(a.location)||!canPlaceStash(a.location))return null;
 e.stores=e.stores.map(s=>s===store?{...s,location:a.location}:s);
 }else if(a.op==='add'&&target(a.holder)){
 if((a.type==='horse'||a.type==='cart')?(!num(a.speed,200,0.1)||!a.seats||(a.type==='horse'&&a.seats!==1)):a.seats!==0)return null;
 if(v.day&&!Number.isInteger(a.speed))return null;
 const typed=a.creatureId!==undefined||a.mountSeats!==undefined;
 if(typed&&(room.state.mapMode!=='classic'||a.type!=='pet'||!animalProfile(a.creatureId,a.mountSeats)))return null;
 e.assets=[...e.assets,{id:crypto.randomUUID(),holder:a.holder,name:a.name,kind:a.type,speed:a.speed,seats:a.seats,...(typed&&{creatureId:a.creatureId,mountSeats:a.mountSeats})}];
 }else if(a.op==='pet-profile'&&asset&&!asset.legacy&&asset.kind==='pet'&&room.state.mapMode==='classic'){
 if(!animalProfile(a.creatureId,a.mountSeats))return null;
 e.assets=e.assets.map(x=>x.id===asset.id?{...x,creatureId:a.creatureId,mountSeats:a.mountSeats}:x);
 }else if(a.op==='move'&&asset&&target(a.holder)&&!asset.legacy){
 e.assets=e.assets.map(x=>x.id===asset.id?{...x,holder:a.holder}:x);
 }else if(a.op==='remove'&&asset&&!asset.legacy){
 e.assets=e.assets.filter(x=>x.id!==asset.id);
 }else return null;
 try{return readExpedition(e,room.heroCards??[])}catch{return null}
}
