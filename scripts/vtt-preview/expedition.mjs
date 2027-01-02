import {validReturnXp} from './crow-return-xp.mjs';
import {validTreasureLedger,treasureFor} from './crow-treasure-room.mjs';
import {villageNpcPortrait} from './crow-village-npcs.mjs';
import {validCrowNavigation,navigationView,navigationalEffects,finishNavigationDay,clearNavigationPlan} from './crow-navigation.mjs';
import {procedureFor,validDayProcedure,defaultMiasma,pendingTrackedAfterTravel,pendingCrowRoleChoice,dualRoleEligible,thisWayEligible} from './crow-day-procedure.mjs';
import {procedureEffects,emptyProcedure,taskGroup,travelTasks,orderedRoles} from '../../src/crowsProcedure.ts';
import {getClassicCreature} from './creature-catalog.mjs';
import {crowCarriedInventory} from './inventory.mjs';
import {heroAvatarSource} from './hero-identity.mjs';
import {crowWalking} from './crow-walking.mjs';
import {dawn,routeEffects} from '../../src/crowsDay.ts';
import {weatherAt} from '../../src/vttWeather.ts';
import {vttCalendarMinute} from '../../src/vttCalendar.ts';
import {getRiverEdgeKey,getSharedHexEdgeVertexKeys,normalizeRoadSegmentKey} from '../../src/regionDocument.ts';
import {routePositions} from './room.mjs';
import {toPixel} from '../../src/rendering/baseHexArtwork.ts';
import {defaults,palette,kinds,pace} from '../../src/expedition.ts';
import {accessibleStashes,localStashes,MAX_SHARED_STASHES,occupiedSharedStashCount,stashHasContents,stashLocation,stashHere} from './stash-access.mjs';
import {crowTravelProjection} from './roster.mjs';
import {crowsPetCatalog,crowsVehicleCatalog,crowsPetCanRide} from '../../src/crowsTransport.ts';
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
 return [...(r?.pets??[]).map(p=>{const type=crowsPetCatalog[p.type],ride=!p.stashId&&!p.vehicleId&&p.stamina>0&&crowsPetCanRide(p.type);
 return {id:p.id,name:p.label||type.name.ru,kind:ride?'horse':'pet',seats:+ride,speed:type.speed,holder:p.stashId??p.heroId,legacy:true,typedPet:true}}),
 ...(r?.vehicles??[]).map(v=>{const type=crowsVehicleCatalog[v.type];return {id:v.id,name:v.label||type.name.ru,holder:v.stashId||v.ownerId||r.members?.find(m=>m.vehicleId===v.id&&m.mode==='driver')?.heroId||'shared',kind:type.speed?'boat':'cart',seats:0,speed:0,legacy:true}})];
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
// Estimate only from artwork actually disclosed to the party, including memory.
// A hidden road or crossing must be indistinguishable from an absent one.
function publicTravelEvaluator(room,artwork){
 const cells=new Map(artwork.cells.map(c=>[c.q+','+c.r,c]));
 const sections=new Map(),legacy=[];
 for(const item of [...artwork.routes,...artwork.marks]){
   const [type,,section]=item.visibilityKey?.split(':')??[];
   if(!section){if(['road','river','bridge','ferry','rail'].includes(item.kind))legacy.push(item);continue;}
   const key=type+':'+section,kinds=sections.get(key)??new Set();
   kinds.add(item.kind);sections.set(key,kinds);
 }
 const near=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)<2;};
 const encode=key=>key?.replace(/\./g,'d').replace(/\|/g,'_');
 return {cells,edges:positions=>{
   let last=room.state.position;
   return positions.map(to=>{
     const road=sections.get('road:'+encode(normalizeRoadSegmentKey(last,to)));
     const river=sections.get('river:'+encode(getSharedHexEdgeVertexKeys(last,to)?.sort().join('|')));
     const fromPixel=toPixel(last.q,last.r),toPoint=toPixel(to.q,to.r),mid=[(fromPixel.x+toPoint.x)/2,(fromPixel.y+toPoint.y)/2];
     const legacyKinds=new Set(legacy.filter(item=>item.points?.some((p,i)=>i>0&&near(mid,item.points[i-1],p))||(Number.isFinite(item.x)&&Math.hypot(mid[0]-item.x,mid[1]-item.y)<2)).map(item=>item.kind));
     const bridge=!!road?.has('bridge')||!!road?.has('rail')||legacyKinds.has('bridge')||legacyKinds.has('rail');
     const crossing=!!river&&['river','river-arrow','rapid','waterfall'].some(kind=>river.has(kind));
     last=to;
     return {road:!!road?.has('road')||legacyKinds.has('road'),bridge,exposed:!!(crossing||legacyKinds.has('river')||cells.get(to.q+','+to.r)?.water)&&!bridge&&!road?.has('ferry')&&!legacyKinds.has('ferry')};
   });
 }};
}
export function guestTravelEdges(room,artwork,route=room.state.proposedRoute??(room.state.proposal!=null?[room.state.proposal]:[])){
 if(!room.state.position)return route.length?null:[];
 const {cells,edges}=publicTravelEvaluator(room,artwork);
 const positions=routePositions(room.state.position,route);
 return positions.every(p=>cells.has(p.q+','+p.r))?edges(positions):null;
}
// Classic may estimate travel from the same disclosed artwork, never the
// canonical terrain beyond the player's current/remembered map fragment.
export function guestClassicTravelSegments(room,artwork,route=room.state.proposedRoute??(room.state.proposal!=null?[room.state.proposal]:[])){
 if(!room.state.position)return route.length?null:[];
 const cells=new Map(artwork.cells.map(c=>[c.q+','+c.r,c]));
 const positions=routePositions(room.state.position,route);
 if(!positions.every(p=>cells.has(p.q+','+p.r)))return null;
 return positions.map(p=>{const cell=cells.get(p.q+','+p.r),terrain=cell.water||cell.biome||'plain';return {terrain,factor:room.expedition?.costs?.find(row=>row.terrain===terrain)?.factor??1};});
}
const dayValid=d=>d&&[1,2,3].includes(d.mode)&&[d.base,d.manualRange].every(n=>n===null||count(n,100))&&
 Number.isInteger(d.guide)&&num(d.guide,2,-1)&&Number.isInteger(d.terrain)&&num(d.terrain,10,-10)&&
 [-1,0,1].includes(d.current)&&count(d.spent,1000000)&&
 [d.allRoad,d.crossed,d.bridge,d.boat].every(v=>typeof v==='boolean');

export function crowActualRangeExhausted(room){
 if(!room.expedition?.clock)return false;
 // The player may propose the day's public plan without learning the
 // Ref's secret guide task or the actual remaining distance. Master confirms
 // any real limit; no private Lost bit changes admission or public forecast.
 const forecast={...room,state:{...room.state,proposal:null,proposedRoute:undefined}};
 const spent=room.expedition?.day?.spent??0;
 const plan=spent>0?expeditionView(forecast):expeditionView(forecast,[],()=>false,[]);
 const day=pace(plan).day;
 // At a zero known baseline a risky private Guide result may change the
 // day's range. Allow a proposal for the Ref before departure, not a
 // binary oracle for that result. Once travel happens, actual exhaustion
 // remains enforced as in the accepted master/player movement workflow.
 if(!spent&&plan.guideOutcomePrivate&&room.expedition?.day?.manualRange==null)return false;
 return Boolean(day?.ready&&day.remaining===0);
}

export function expeditionView(room,controlled,canSeeStashLocation=()=>!controlled,publicEdges=null){
 const master=!controlled, can=h=>master||controlled.some(c=>c.id===h);
 const e=room.expedition??clean();
 const route=room.state.proposedRoute??(room.state.proposal!=null?[room.state.proposal]:[]);
 const crows=room.state.mapMode==='crows';
 const navigation=crows&&master?navigationView(room):undefined;
 const classicGuest=room.state.mapMode==='classic'&&!master;
 const carried=crows?crowCarriedInventory(room.inventory,room.roster):room.inventory;
 const positions=room.state.position?routePositions(room.state.position,route):[];
 const edges=crows&&positions.length?(master?travelEdges(room,positions):publicEdges??[]):[];
 const segments=classicGuest?(publicEdges??[]):crows&&!master?(publicEdges??[]).map(()=>({terrain:"",factor:1})):positions.map(({q,r},i)=>{
  const c=room.cells.get(q+','+r),terrain=c?.water||c?.biome||'plain';
  return {...(master&&edges[i]),terrain:master?terrain:(!crows&&c?.water?'lake':''),factor:e.costs?.find(row=>row.terrain===terrain)?.factor??1};
 });
 const pendingRisky=crows&&e.procedure&&orderedRoles(e.procedure).find(r=>r.tier===undefined&&travelTasks[r.task].stats.length&&room.heroCards?.some(c=>c.id===r.hero&&!c.archived&&!e.profiles.find(h=>h.id===r.hero)?.away));
 const heroes=(room.heroCards??[]).filter(card=>!card.archived).map((card,i)=>{
 const {id,name,crow}=card;
 const profile=e.profiles.find(p=>p.id===id);
 const stock=(carried?.entries??[]).filter(a=>a.holder===id);
 const gear=stock.reduce((s,a)=>s+a.quantity,0);
 const result={id,name,color:palette[i%palette.length],pace:5,load:0,limit:10,away:false,...profile,editable:can(id),gear};
 if(crows||room.state.mapMode==='classic'){const npc=room.villageNpcs?.people.find(n=>n.id===card.id&&n.employment);result.avatar=npc?villageNpcPortrait(npc.portraitId):heroAvatarSource(card);}
 if(crows){
   // Permanently converted characters remain travelling GM NPCs, but do
   // not need a player role. An explicit GM assignment still participates
   // in ordered checks. Guests receive only its public pending bit, never
   // the NPC's assignment or outcome.
   const optional=crow?.miasmaPermanent===1;
   if(optional)result.roleRequired=false;
   const actual=!result.away?e.procedure?.roles.find(a=>a.hero===id):undefined;
   const assignment=!optional||master?actual:undefined;
   result.roleGroup=taskGroup(assignment?.task)??'none';
   if(assignment?.tier!==undefined||assignment?.roleChoice)result.roleCommitted=true;
   if(assignment?.roleChoice&&assignment.roleChoice.selected===undefined&&travelTasks[assignment.task].stats.length)result.roleChoicePending=true;
   // Public procedure readiness only: never disclose a foreign task, roll or outcome.
   if(actual&&actual.tier===undefined&&travelTasks[actual.task].stats.length)result.roleCheckPending=true;
   if(assignment&&result.editable){
    if(dualRoleEligible(room,assignment))result.roleToolEligible=true;
    if(taskGroup(assignment.task)==='guide'&&thisWayEligible(room,assignment.hero))result.thisWayEligible=true;
    if(assignment.tier!==undefined)result.roleOutcome=!assignment.faces?'safe':master||taskGroup(assignment.task)!=='guide'?assignment.tier:'hidden';
    const recovery=master&&taskGroup(assignment.task)==='guide'&&navigation?.recovery;
    if(recovery&&recovery.serial===e.procedure?.serial)result.roleOutcome=recovery.tier;
    result.roleCanRoll=pendingRisky?.hero===id&&!assignment.roleChoice&&!(assignment.task==='track'&&assignment.trackApproval!=='approved');
    if(assignment.tier===undefined&&travelTasks[assignment.task].stats.length&&pendingRisky&&pendingRisky.hero!==id)result.roleWaitFor=room.heroCards.find(c=>c.id===pendingRisky.hero)?.name;
   }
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
 // Empty generated recovery stashes stay in authority for receipt replay,
 // but occupy no space in the current player's sheet.
 const stores=accessibleStashes(room,controlled).filter(s=>(!s.owner||heroes.some(row=>row.id===s.owner)&&can(s.owner))&&
   (!s.thrownWeapons||stashHasContents(s,e,room.inventory,room.roster)))
 .map(store=>{
  const {location:saved,remote:_derived,...s}=store;
  const location=localStashes(room)?stashLocation(room,store):saved;
  return {...s,...(location&&canSeeStashLocation(location)&&{location:{q:location.q,r:location.r}}),
    ...(master&&localStashes(room)&&{remote:!stashHere(room,store)}),
    ...(s.home&&{name:('Дом '+room.heroCards.find(h=>h.id===s.owner)?.name).slice(0,80)})};
 });
 const visibleVehicle=a=>{
  const vehicle=crows&&room.roster?.vehicles?.find(v=>v.id===a.id);
  // Match roster projection: foreign transport is public while it travels
  // with the party, not when its owner is on base or it is parked. Even a
  // redacted synthetic asset ID would reveal the foreign physical asset.
  return master||!vehicle?.ownerId||can(vehicle.ownerId)||
    (!vehicle.stashId&&heroes.some(h=>h.id===vehicle.ownerId&&!h.away));
 };
 const assets=[...e.assets,...legacy(room).filter(a=>!e.assets.some(x=>x.id===a.id))]
 .filter(a=>visibleVehicle(a)&&(heroes.some(h=>h.id===a.holder)||stores.some(s=>s.id===a.holder)))
 .map(a=>can(a.holder)||stores.some(s=>a.holder===s.id)?a:{...a,name:'',creatureId:undefined,mountSeats:undefined,legacy:!!a.legacy});
 for(const row of carried?.entries??[]){
  if(row.containedIn||!row.quantity||!(heroes.some(h=>h.id===row.holder)&&can(row.holder)||stores.some(s=>s.id===row.holder)))continue;
  assets.push({id:row.id,name:row.name,...(row.gear?.catalogue&&{catalogue:row.gear.catalogue}),holder:row.holder,kind:'pack',seats:0,speed:0,quantity:row.quantity,...(row.rationUnits&&{rationUnits:row.rationUnits}),legacy:false});
 }
 const crowTravel=crows?crowTravelProjection(room.roster,heroes.filter(h=>!h.away).map(h=>h.id),room.inventory,e.assets):undefined;
 const proc=crows?{...procedureFor(room,master,controlled),...treasureFor(room,master,controlled)}:null;
 const previewActive=new Set(heroes.filter(h=>!h.away).map(h=>h.id));
 // Risky Guide outcomes (including numerical results which identify a
 // failure) stay private. The public plan retains deterministic Normal
 // route, all non-guide effects and ordinary pace/weather/terrain values.
 const publicProcedure=e.procedure&&{...e.procedure,roles:e.procedure.roles.filter(a=>taskGroup(a.task)!=='guide'||a.task==='normalRoute').map(({thisWayAward,...a})=>a)};
 const effects=crows&&e.procedure?(master?navigationalEffects(room,e.procedure,previewActive):procedureEffects(publicProcedure,e.day?.mode??2,previewActive)):null;
 const movementExhausted=crows&&!master&&(e.day?.spent??0)>0&&crowActualRangeExhausted(room);
 const guideOutcomePrivate=crows&&!master&&e.procedure?.roles.some(a=>taskGroup(a.task)==='guide'&&a.task!=='normalRoute');
 const routeDelta=crows&&!master?routeEffects(e.day??dawn,edges).delta:undefined;
 const result={localStashes:localStashes(room),...(localStashes(room)&&{stashContext:{basis:room.routeInputRevision??0,placed:!!room.state.position}}),metric:!crows&&!e.miles,...(crows&&!master&&{routeDelta,...(movementExhausted&&{movementExhausted:true}),...(guideOutcomePrivate&&{guideOutcomePrivate:true})}),calendarActive:!!room.calendar&&room.calendar.mode!=='off',heroes,stores,assets,master,segments,manual:crows?0:e.manual,clock:e.clock,km:crows?8.04672:e.km,visible:e.visible,
 ...(navigation&&{navigation}), ...(crows&&master&&e.procedure?.roles.some(a=>a.thisWayAward)&&{thisWayBonus:1}), ...(crows&&{...proc,...(room.dungeon&&{dungeonInside:true}),...(crowTravel&&{crowTravel}),procedureRestBasis:room.routeInputRevision??0,...(!master&&room.state.lastArrival&&room.state.lastArrival.toBasis===room.routeInputRevision&&room.state.lastArrival.serial===(e.procedure?.serial??1)&&{procedureRestArrival:room.state.lastArrival.fromBasis}),roleGuide:effects?.guide??0,roleEncounterDelta:effects?effects.travel+e.procedure.adjustTravel:0,day:e.day??dawn,weather:room.weather?.enabled?weatherAt(room.weather,vttCalendarMinute(room.calendar),room.calendar?.climate)?.current:null}),
 steps:(classicGuest||crows&&!master)&&!publicEdges?0:route.length,
 ...(master&&room.calendar?.mode==='date-time'&&{time:room.calendar.time})};
 // Only after the public budget is actually spent may the guest learn that
 // movement remains possible. Do not expose the size/source of hidden range.
 if(crows&&!master&&e.clock&&(e.day?.spent??0)>0&&!movementExhausted){
  const publicDay=pace({...result,steps:0,segments:[],routeDelta:undefined}).day;
  if(publicDay?.ready&&publicDay.left===0){const actual=pace(expeditionView({...room,state:{...room.state,proposal:null,proposedRoute:undefined}})).day;if(actual?.ready&&actual.left>0)result.movementAvailable=true;}
 }
 return result;
}
export function readExpedition(e,cards,inventory,roster){
 if(e===undefined)return;
 const hero=h=>cards.some(c=>c.id===h),seen=new Set(cards.map(c=>c.id));
 const fresh=h=>id(h)&&!seen.has(h)&&seen.add(h);
 if(!e||(e.returnXp!==undefined&&!validReturnXp(e.returnXp))||(e.navigation!==undefined&&(!validCrowNavigation(e.navigation)||e.procedure&&(e.navigation.sinceSerial>e.procedure.serial||e.navigation.recovery?.serial>e.procedure.serial)))||(e.treasures!==undefined&&!validTreasureLedger(e.treasures))||(e.procedure!==undefined&&!validDayProcedure(e.procedure))||(e.miles!==undefined&&typeof e.miles!=="boolean")||(e.day!==undefined&&!dayValid(e.day))||(e.costs!==undefined&&(!Array.isArray(e.costs)||e.costs.length>128||!e.costs.every(c=>name(c.terrain)&&num(c.factor,10,0.1))))||!(e.manual===0||num(e.manual,200,0.1))||!num(e.km,500,0.01)||typeof e.visible!=='boolean'||typeof e.clock!=='boolean'||
 !Array.isArray(e.profiles)||!Array.isArray(e.stores)||!Array.isArray(e.assets)||occupiedSharedStashCount(e,inventory,roster)>MAX_SHARED_STASHES||e.stores.filter(s=>s.legacyShared).length>1||e.assets.length>1000||
 !e.profiles.every(p=>hero(p.id)&&(p.wounds===undefined||count(p.wounds,10))&&num(p.pace,200,0.1)&&count(p.load,10000)&&count(p.limit,10000)&&typeof p.away==='boolean'&&palette.includes(p.color))||
 !e.stores.every(s=>fresh(s.id)&&name(s.name)&&(s.owner===''||hero(s.owner))&&
    (s.home===undefined||(s.home===true&&cards.some(c=>c.id===s.owner&&c.crow)))&&
    (s.legacyShared===undefined||(s.legacyShared===true&&!s.home&&!s.owner))&&
    (s.harvestBody===undefined||id(s.harvestBody)&&!s.owner&&!s.home&&stashHex(s.location))&&
    (s.thrownWeapons===undefined||(s.thrownWeapons===true&&!s.home&&!s.legacyShared&&!s.owner&&stashHex(s.location)))&&
    (s.location===undefined||stashHex(s.location)))||
 // One generated historical holder per actual hex, reused on future throws.
 // This prevents repeated recovery at one location from growing the save.
 new Set(e.stores.filter(s=>s.thrownWeapons).map(s=>`${s.location.q},${s.location.r}`)).size!==e.stores.filter(s=>s.thrownWeapons).length||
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
 if(away!==h.away&&room.roster){
  const r=room.roster, futureAway=id=>id===h.id?away:Boolean(v.heroes.find(hero=>hero.id===id)?.away);
  // A vehicle and its attached occupants/team must stay in the same location.
  // Keep the relationship intact; GM can unseat/unhitch first.
  // Shared legacy vehicles always remain with the party. Prevent a
  // departing hero from leaving their stock reserved on that carrier.
  // Limit this check to the changing holder so old inconsistent snapshots
  // can be recovered by returning the holder without blocking other heroes.
  if(away&&(r.cargo??[]).some(load=>load.vehicleId&&
    r.vehicles.some(vehicle=>vehicle.id===load.vehicleId&&!vehicle.ownerId&&!vehicle.stashId)&&
    room.inventory?.entries.some(row=>row.id===load.entryId&&row.holder===h.id)))return null;
  // The same co-location invariant also applies to carried pet cargo.
  // Distinct heroes at base are at distinct (possibly distant) homes.
  // A parked pet and stash remain exactly where they are; only the
  // participant changing attendance may introduce a new separation.
  const futureHeroLocation=heroId=>futureAway(heroId)?'hero:'+heroId:'party';
  if((r.cargo??[]).some(load=>{
    const pet=r.pets?.find(p=>p.id===load.petId&&!p.stashId);
    const holder=room.inventory?.entries.find(row=>row.id===load.entryId)?.holder;
    if(!pet||!holder||(holder!==h.id&&pet.heroId!==h.id))return false;
    const stockLocation=v.heroes.some(hero=>hero.id===holder)?futureHeroLocation(holder):
      holder==='shared'&&!localStashes(room)?'party':'stash:'+holder;
    return stockLocation!==futureHeroLocation(pet.heroId);
  }))return null;
  if(r.vehicles.some(vehicle=>vehicle.ownerId&&!vehicle.stashId&&
    [...r.members.filter(m=>m.vehicleId===vehicle.id).map(m=>m.heroId),
     ...(r.pets??[]).filter(p=>p.vehicleId===vehicle.id).map(p=>p.heroId),
     ...(r.cargo??[]).filter(p=>p.vehicleId===vehicle.id).map(p=>room.inventory?.entries.find(row=>row.id===p.entryId)?.holder).filter(id=>v.heroes.some(hero=>hero.id===id))]
      .some(id=>futureAway(id)!==futureAway(vehicle.ownerId))))return null;
 }
 const savedPace=v.day?(e.profiles.find(p=>p.id===id)?.pace??5):pace;
 e.profiles=[...e.profiles.filter(p=>p.id!==id),{id,pace:savedPace,load,limit,color,away}];
 // Before anyone's daytime checks have committed, a departed member
 // cannot occupy a role or be the target of an obsolete support assignment.
 // Once results exist, keep the day's historical decisions unchanged.
 if(v.day&&away&&!h.away&&e.procedure&&!e.procedure.checks.length&&!e.procedure.roles.some(r=>r.tier!==undefined||r.roleChoice!==undefined)){
  const roles=e.procedure.roles.filter(r=>r.hero!==id).map(r=>r.targets.includes(id)?{...r,targets:r.targets.filter(target=>target!==id)}:r)
    .filter(r=>!['supportAll','supportMiasma'].includes(r.task)||r.targets.length>0);
  e.procedure={...e.procedure,roles};
 }
 }else if(a.op==='day'&&v.master&&v.day){
 const day={...v.day};
 if(a.mode!==undefined&&a.mode!==day.mode&&(day.spent>0||e.procedure&&(e.procedure.checks.length||e.procedure.roles.some(r=>r.tier!==undefined||r.roleChoice!==undefined)||e.procedure.interrupted||e.procedure.rest)))return null;
 for(const k of ['mode','base','guide','terrain','current','boat','manualRange'])if(Object.hasOwn(a,k))day[k]=a[k];
 if(Object.hasOwn(a,'clock')){
  if(typeof a.clock!=='boolean')return null;
  e.clock=a.clock;
 }
 if(!dayValid(day))return null;
 e.day=day;
 }else if(a.op==='rest'&&v.master&&v.day){
 if(pendingTrackedAfterTravel(room,e.procedure)||pendingCrowRoleChoice(room,e.procedure))return null;
 if(e.procedure){const settled=clearNavigationPlan(finishNavigationDay(room,e.procedure));if(settled.expedition.navigation)e.navigation=settled.expedition.navigation;}
 e.day={...dawn,base:v.day.base};
 if(e.procedure){const last=e.procedure.last;e.procedure={...emptyProcedure(e.procedure.serial+1,defaultMiasma(room)),...(last&&{last})};}

 }else if(a.op==='settings'&&v.master){
 if(v.day&&(a.manual!==undefined||a.km!==undefined||a.costs!==undefined))return null;
 if(a.costs!==undefined){
  if(!Array.isArray(a.costs)||!a.costs.every(c=>c&&v.segments.some(s=>s.terrain===c.terrain)))return null;
  e.costs=[...(e.costs??[]).filter(old=>!a.costs.some(c=>c.terrain===old.terrain)),...a.costs.map(({terrain,factor})=>({terrain,factor}))];
 }
 for(const prop of Object.keys(defaults))if(Object.hasOwn(a,prop))e[prop]=a[prop];
 }else if(a.op==='store'&&(h||!a.hero)){
 const position=room.state.position;
 if(localStashes(room)){
   if(!position||(!v.master&&!h)||a.location!==undefined&&(!stashHex(a.location)||a.location.q!==position.q||a.location.r!==position.r))return null;
 }else if(a.location!==undefined&&(!v.day||(!v.master&&!h)||!stashHex(a.location)||!canPlaceStash(a.location)))return null;
 const storeId=a.storeId??crypto.randomUUID();
 if(!id(storeId)||e.stores.some(s=>s.id===storeId)||room.heroCards?.some(c=>c.id===storeId))return null;
 e.stores=[...e.stores,{id:storeId,owner:h?.id||'',name:a.name,...(localStashes(room)?{location:{q:position.q,r:position.r}}:a.location!==undefined&&{location:a.location})}];
 }else if(a.op==='locate-store'&&v.day&&!localStashes(room)){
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
 try{return readExpedition(e,room.heroCards??[],room.inventory,room.roster)}catch{return null}
}
