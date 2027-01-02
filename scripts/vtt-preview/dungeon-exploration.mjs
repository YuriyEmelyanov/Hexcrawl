// PT3 pp.13–16: DT = real table time. At each end, roll active DT usage
// dice and d10 vs EN; 1 immediate, 2+ sign then encounter next DT at Ref's
// choice. No invented elapsed fictional time, encounter composition or loot.
import {changeDungeonClock,dungeonElapsed,DUNGEON_TURN_MINUTES} from './dungeon-clock.mjs';
import {activeHeroCards} from './crow-lifecycle.mjs';
import {crowCarriedInventory,retainCrowEquipment} from './inventory.mjs';
import {crowPlacement} from './crow-packing.mjs';
import {crowPT3BaseItemById} from './crow-pt3-base-items.mjs';
import {prepareCrowEncounterBattle,openCrowEncounterBattle,changeBattleScene,bindDungeonBattleMap} from './battle-scene.mjs';
import {nextPlaybackRevision} from './room.mjs';
import {appendCrowRestEvent} from './crow-rest-chat.mjs';
import {crowRestBlocked} from './crow-wearables.mjs';
const key=p=>p&&`${p.q},${p.r}`;
const same=(a,b)=>a&&b&&key(a)===key(b);
const id=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s);
const pointId=p=>p.noteId??(p.visibilityKey?'legacy:'+p.visibilityKey:undefined);
const safePoint=s=>typeof s==='string'&&s.length>0&&s.length<512;
const int=(v,lo,hi)=>Number.isSafeInteger(v)&&v>=lo&&v<=hi;
const dice=(n,random)=>Math.min(n,Math.max(1,1+Math.floor(random()*n)));
// The private history is keyed by a stable POI, not by a visit UUID, scene
// name or hex. A migrated room cannot prove its earlier unrecorded visits.
export function readDungeonHistory(value){
 if(!value||typeof value.complete!=='boolean'||!Array.isArray(value.visited)||value.visited.length>100000||
    !value.visited.every(safePoint)||new Set(value.visited).size!==value.visited.length||
    Object.keys(value).some(k=>!['complete','visited'].includes(k)))return;
 return {complete:value.complete,visited:[...value.visited]};
}
export function dungeonHistoryOnRestore(value,dungeon){
 const history=readDungeonHistory(value);
 if(value!==undefined&&!history)throw new Error('Invalid dungeon history');
 if(!dungeon)return history;
 const remembered=history??{complete:false,visited:[]};
 return remembered.visited.includes(dungeon.pointId)?remembered:
   {...remembered,visited:[...remembered.visited,dungeon.pointId]};
}

// Only these canonical light sources have verified DT duration. A custom icon
// or an unlit spare in a backpack is not a timed effect.
const kinds=new Set(['crow-pt3-item-torch','crow-pt3-item-candle','crow-pt3-item-lantern']);
// Generated starter kit records carry a canonical catalogue key, not itemId.
// Resolve those trusted keys only, never a manually typed item name.
const starterLightIds={Torch:'crow-pt3-item-torch',Candle:'crow-pt3-item-candle',Lantern:'crow-pt3-item-lantern','Oil flask':'crow-pt3-item-oil-flask'};
const itemType=gear=>gear?.itemId??(gear?.catalogue&&Object.hasOwn(starterLightIds,gear.catalogue)?starterLightIds[gear.catalogue]:undefined);
export const dungeonLightCapacity=gear=>kinds.has(itemType(gear))?crowPT3BaseItemById(itemType(gear)).usageDice:undefined;
const lantern=gear=>itemType(gear)==='crow-pt3-item-lantern';
const lanternDice=(gear,lightDice)=>({...gear,itemId:'crow-pt3-item-lantern',catalogue:'Lantern',lightDice});
const party=room=>activeHeroCards(room).filter(c=>c.crow&&!room.expedition?.profiles?.find(p=>p.id===c.id)?.away);
const pointAt=(room,noteId,hex=room.state.position)=>(room.pois.get(key(hex))??[]).find(p=>pointId(p)===noteId);
export function dungeonEntryChoices(room){
 if(room.state.mapMode!=='crows'||!room.state.position||room.dungeon||room.dungeonClock||room.state.proposal!==null||room.expedition?.procedure?.rest||room.battleScene?.status==='active'||!party(room).length)return [];
 // A Ref may explore any existing POI room-by-room, e.g. a ruin, fortress,
 // cave, or occupied building. The Ref explicitly selects it, not by icon.
 return (room.pois.get(key(room.state.position))??[]).filter(p=>safePoint(pointId(p))).map(p=>({pointId:pointId(p),label:String(p.authorFields?.name??p.label??'').slice(0,120)}));
}
function candidates(room,d=room.dungeon){
 const stock=crowCarriedInventory(room.inventory,room.roster)?.entries??[];
 return party(room).filter(h=>d?.party.includes(h.id)).flatMap(h=>{
  const rows=stock.filter(r=>r.holder===h.id),anchors=crowPlacement(h.crow,rows).anchors;
  return rows.filter(r=>r.quantity===1&&anchors.get(r.id)?.startsWith('hand:')&&dungeonLightCapacity(r.gear)).map(r=>({id:r.id,holder:h.id,hero:h.name,gear:r.gear,name:r.name,remaining:r.gear.lightDice??dungeonLightCapacity(r.gear),lit:d.lights.includes(r.id)}));
 });
}
export function validDungeonContext(room,d=room.dungeon){
 return !d||(room.state.mapMode==='crows'&&same(room.state.position,d.hex)&&Boolean(pointAt(room,d.pointId,d.hex))&&!!room.dungeonClock&&(!dungeonRestActive(room)||room.dungeonClock.runningSince===null&&room.dungeonClock.elapsedMs===(room.dungeonClock.durationMinutes??DUNGEON_TURN_MINUTES)*60000)&&
  party(room).every(h=>d.party.includes(h.id))&&d.party.every(i=>party(room).some(h=>h.id===i))&&d.lights.every(i=>candidates(room,d).some(c=>c.id===i&&c.remaining>0)));
}
export function readDungeon(value){
 if(!value||!id(value.id)||(value.greedEligibility!==undefined&&!['first','return','unknown'].includes(value.greedEligibility))||(value.greedLocked!==undefined&&typeof value.greedLocked!=='boolean')||!safePoint(value.pointId)||!int(value.hex?.q,-1e9,1e9)||!int(value.hex?.r,-1e9,1e9)||!Array.isArray(value.party)||!value.party.length||value.party.length>100||!value.party.every(id)||new Set(value.party).size!==value.party.length||!int(value.en,1,5)||!Array.isArray(value.lights)||!value.lights.every(id)||new Set(value.lights).size!==value.lights.length||!Array.isArray(value.encounters)||value.encounters.length>100||!Array.isArray(value.results)||value.results.length>100)return;
 const check=c=>c&&id(c.id)&&int(c.turn,1,Number.MAX_SAFE_INTEGER)&&int(c.die,1,10)&&int(c.en,1,5)&&['turn','noise'].includes(c.reason);
 const encounter=c=>check(c)&&c.die<=c.en&&(c.sceneId===undefined||id(c.sceneId));
 if(!value.encounters.every(encounter)||new Set(value.encounters.map(c=>c.id)).size!==value.encounters.length||value.lastCheck!==undefined&&!check(value.lastCheck)||!value.results.every(r=>r&&id(r.id)&&int(r.turn,1,Number.MAX_SAFE_INTEGER)&&typeof r.name==='string'&&r.name.length<=100&&typeof r.hero==='string'&&r.hero.length<=80&&Array.isArray(r.rolls)&&r.rolls.length>=1&&r.rolls.length<=2&&r.rolls.every(n=>int(n,1,6))&&int(r.remaining,0,2)))return;
 return value;
}
// Only exact POI ownership (or a legacy encounter still linked in this
// dungeon) qualifies. The same hex may contain several distinct POIs.
const dungeonMapRows=(room,d)=>[room.battleScene,...Object.values(room.battleSceneArchive??{})].filter(s=>s&&same(s.hex,d.hex)).sort((a,b)=>(a.name??'').localeCompare(b.name??'')||a.id.localeCompare(b.id));
const belongsToDungeon=(scene,d)=>scene.dungeonPointId===d.pointId||scene.dungeonPointId===undefined&&d.encounters.some(c=>c.sceneId===scene.id);
const dungeonMapLabel=(room,d,s)=>({id:s.id,name:s.name??'',current:s.id===room.battleScene?.id,active:s.status==='active',encounterId:d.encounters.find(c=>c.sceneId===s.id)?.id});
const dungeonMaps=(room,d)=>dungeonMapRows(room,d).filter(s=>belongsToDungeon(s,d));
const attachableDungeonMaps=(room,d)=>dungeonMapRows(room,d).filter(s=>s.dungeonPointId===undefined&&!belongsToDungeon(s,d));
// Also recognize marked rows from the first revision of the provenance schema.
const greedLocked=(room,d)=>d.greedLocked===true||room.inventory?.entries.some(row=>row.dungeonFind?.dungeonId===d.id)===true||room.expedition?.treasures?.some(record=>record.dungeonFind?.dungeonId===d.id)===true;
export function projectDungeon(room){
 const d=room.dungeon;if(!d)return;
 const point=pointAt(room,d.pointId,d.hex);
 return {...d,greedLocked:greedLocked(room,d),label:String(point?.authorFields?.name??point?.label??'').slice(0,120),lightChoices:candidates(room,d).map(({gear,...r})=>({...r,nameEn:crowPT3BaseItemById(itemType(gear)).en,nameRu:crowPT3BaseItemById(itemType(gear)).ru,canRefuel:lantern(gear)&&r.remaining<2&&Boolean(oil(room,r.holder))})),
  maps:dungeonMaps(room,d).map(s=>dungeonMapLabel(room,d,s)),attachableMaps:attachableDungeonMaps(room,d).map(s=>dungeonMapLabel(room,d,s)),
  resting:dungeonRestActive(room),activeBattle:room.battleScene?.status==='active'&&belongsToDungeon(room.battleScene,d)};
}
// A player's sheet sees only their currently held light sources; no POI,
// encounter, hidden turn count, other heroes or master timer projection.
export function playerDungeonLights(room,heroIds){
 const d=room.dungeon;if(!d||dungeonRestActive(room)||!d.party.some(id=>heroIds.has(id)))return;
 return {dungeonId:d.id,rows:candidates(room,d).filter(r=>heroIds.has(r.holder)).map(r=>({id:r.id,holder:r.holder,lit:r.lit,remaining:r.remaining,canRefuel:lantern(r.gear)&&r.remaining<2&&Boolean(oil(room,r.holder))}))};
}
const oil=(room,hero)=>crowCarriedInventory(room.inventory,room.roster)?.entries.find(r=>r.holder===hero&&r.quantity>0&&itemType(r.gear)==='crow-pt3-item-oil-flask')?.id;
function rollLights(room,d,ids,random,turn){
 const choices=candidates(room,d),results=[];let inventory=room.inventory;let lights=[...d.lights];
 for(const row of choices.filter(r=>ids.includes(r.id)&&r.lit)){
  const rolls=Array.from({length:row.remaining},()=>dice(6,random)),remaining=row.remaining-rolls.filter(n=>n<=2).length;
  results.push({id:row.id,hero:row.hero,name:row.name,rolls,remaining,turn});
  inventory={...inventory,entries:inventory.entries.map(entry=>entry.id!==row.id?entry:lantern(row.gear)?{...entry,gear:lanternDice(entry.gear,remaining)}:remaining===0?{...entry,quantity:0}:entry)};
  if(remaining===0)lights=lights.filter(i=>i!==row.id);
 }
 let next={...room,inventory,heroCards:retainCrowEquipment(room.heroCards,crowCarriedInventory(inventory,room.roster),room.referenceLibrary),dungeon:{...d,lights,results}};
 for(const row of results)next=appendCrowRestEvent(next,{kind:'roll',visibility:'gm',text:{ru:`Подземелье · ход ${turn} · ${row.hero} · ${row.name}: осталось ${row.remaining}d6`,en:`Dungeon · turn ${turn} · ${row.hero} · ${row.name}: ${row.remaining}d6 left`},rolls:[{formula:row.rolls.length+'d6',faces:row.rolls}]});
 return next;
}
// PT3 p.11: wearing >3 wearable magical items causes direct wounds at
// each completed DT, not each check, tick or action. Apply a safe default
// placement in unused backpack cells first; the sheet remains editable so
// the character can make their permitted choice of wound slots.
// PT3 pp.12,15: a default Blessing expires at the end of a DT (or at
// the midpoint of a dungeon rest). The Ref can explicitly keep a differently
// timed blessing under manual adjudication. Never touch non-participants.
export function expireDungeonBlessed(room,members=room.dungeon?.party??[]){
 if(!room.dungeon)return room;
 const participants=new Set(members),dungeonParty=new Set(room.dungeon.party);
 let changed=false;
 const heroCards=(room.heroCards??[]).map(card=>{
  if(!participants.has(card.id)||!dungeonParty.has(card.id)||card.archived||
     room.expedition?.profiles?.find(p=>p.id===card.id)?.away||
     card.crow?.Blessed!==1||card.crow.blessedManual===1)return card;
  changed=true;
  const crow={...card.crow,Blessed:0};delete crow.blessedManual;
  return {...card,crow,revision:card.revision+1};
 });
 return changed?{...room,heroCards}:room;
}
export function applyDungeonMagicOverflow(room,random){
 const d=room.dungeon;if(!d)return room;
 const stock=crowCarriedInventory(room.inventory,room.roster)?.entries??[];
 let next=room;
 const heroCards=room.heroCards.map(card=>{
  if(!d.party.includes(card.id)||!card.crow||!crowRestBlocked(card.crow))return card;
  const crow={...card.crow},roll=dice(6,random);
  const {occupied}=crowPlacement(crow,stock.filter(row=>row.holder===card.id));
  const slots=Array.from({length:10},(_,i)=>i+1).filter(i=>!crow['wound'+i])
   .sort((a,b)=>Number(occupied.has('pack:'+a))-Number(occupied.has('pack:'+b)));
  const added=slots.slice(0,roll);
  for(const slot of added)crow['wound'+slot]=1;
  next=appendCrowRestEvent(next,{kind:'roll',visibility:'gm',text:{ru:`${card.name} · Перенасыщение магией: ${roll} ран · Ход ${room.dungeonClock.turn}${added.length<roll?' · свободных ячеек '+added.length:''}`,en:`${card.name} · Magic overload: ${roll} wounds · DT ${room.dungeonClock.turn}${added.length<roll?' · '+added.length+' available slots':''}`},rolls:[{formula:'1d6',faces:[roll]}]});
  return added.length?{...card,crow,revision:card.revision+1}:card;
 });
 return next===room?room:{...next,heroCards};
}
function checkEncounter(room,reason,random){
 const d=room.dungeon,turn=room.dungeonClock.turn;
 const check={id:crypto.randomUUID(),turn,die:dice(10,random),en:d.en,reason};
 if(check.die<=check.en&&d.encounters.length>=100)return null;
 return appendCrowRestEvent({...room,dungeon:{...d,lastCheck:check,encounters:check.die<=check.en?[...d.encounters,check]:d.encounters}},{kind:'roll',visibility:'gm',text:{ru:`Подземелье · ход ${turn} · EN ${d.en} · ${check.die<=check.en?'Встреча':'Нет встречи'}`,en:`Dungeon · turn ${turn} · EN ${d.en} · ${check.die<=check.en?'Encounter':'No encounter'}`},rolls:[{formula:'1d10',faces:[check.die]}]});
}
// Rest is a separate procedure, but retains the dungeon identity and turn counter.
export const dungeonRestActive=room=>!!room.dungeon&&!!room.expedition?.procedure?.rest&&room.expedition.procedure.rest.phase!=='draft';
export function expireDungeonRestLights(room){
 const d=room.dungeon;if(!d?.lights.length)return room;
 const ids=new Set(d.lights);
 const inventory={...room.inventory,entries:room.inventory.entries.map(e=>!ids.has(e.id)?e:lantern(e.gear)?{...e,gear:lanternDice(e.gear,0)}:{...e,quantity:0})};
 return {...room,inventory,heroCards:retainCrowEquipment(room.heroCards,crowCarriedInventory(inventory,room.roster),room.referenceLibrary),dungeon:{...d,lights:[],results:[]}};
}
const dungeonRestOps=new Set(['crow-camp-request','crow-camp-cancel','crow-camp-set','crow-harvest-disclose','crow-camp-plan','crow-confirm-camp','crow-camp-continue','crow-interrupt','crow-check-done','crow-check-battle','crow-resist-aid','crow-resist-item','crow-resist-ack','crow-wages-pay']);
// GM treasure tables are a dungeon interaction too, but do not modify the
// party's loot while a committed rest is suspended on its own procedure.
const dungeonTreasureOps=new Set(['crow-treasure-roll','crow-treasure-settle']);
const blockedMovement=new Set(['place-party','relocate-party','confirm','propose','propose-route','undo','redo','finish-route-expedition','enter-village','leave-village','complete-village-cycle','archive-hero','delete-hero','delete-crow-hero','archive-crow-hero']);
export const dungeonBlocks=(room,action)=>!!room.dungeon&&(blockedMovement.has(action.kind)||action.kind==='expedition'&&(['hero','day','rest','settings'].includes(action.op)||String(action.op).startsWith('crow-')&&!dungeonRestOps.has(action.op)&&!(dungeonTreasureOps.has(action.op)&&!dungeonRestActive(room))));
export async function changeDungeon(room,action,master,{now=Date.now,random=Math.random,rejected}={}){
 if(!master||room.state.mapMode!=='crows'||action.revision!==room.state.revision)return null;
 const d=room.dungeon,configured=room.dungeonTurnMinutes??DUNGEON_TURN_MINUTES;
 const commit=(next,patch={})=>({...next,...patch,state:nextPlaybackRevision(room.state)});
 if(action.op==='enter'){
  if(!dungeonEntryChoices(room).some(c=>c.pointId===action.pointId))return null;
  const dungeonClock={...changeDungeonClock(undefined,'start',now(),configured),shared:false};
  const history=room.dungeonHistory??{complete:false,visited:[]};
  const known=history.visited.includes(action.pointId);
  const greedEligibility=known?'return':history.complete?'first':'unknown';
  const dungeonHistory=known?history:{...history,visited:[...history.visited,action.pointId]};
  return commit(room,{routeInputRevision:room.state.revision+1,villageVisit:undefined,dungeonHistory,dungeon:{id:crypto.randomUUID(),pointId:action.pointId,hex:{...room.state.position},party:party(room).map(h=>h.id),greedEligibility,en:3,lights:[],encounters:[],results:[]},dungeonClock});
 }
 if(!d||action.dungeonId!==d.id||!validDungeonContext(room)||dungeonRestActive(room))return null;
 if(room.expedition?.procedure?.rest&&action.op==='exit')return null;
 if(action.op==='greed-classify'){
  const value=action.greedEligibility;
  // Classification affects subsequent acquisitions only; never revise loot
  // that already exists or re-enable a bonus by removing a found item.
  if(!['first','return'].includes(value)||greedLocked(room,d)||room.dungeonClock.turn>3)return null;
  return value===d.greedEligibility?room:commit(room,{dungeon:{...d,greedEligibility:value}});
 }
 if(action.op==='en')return int(action.en,1,5)?commit(room,{dungeon:{...d,en:action.en}}):null;
 if(action.op==='light'||action.op==='douse'||action.op==='refuel'){
  const row=candidates(room).find(r=>r.id===action.entryId);if(!row)return null;
  if(action.op==='light')return row.remaining>0&&!row.lit?commit(room,{dungeon:{...d,lights:[...d.lights,row.id]}}):null;
  if(action.op==='douse'){
   if(!row.lit)return null;
   const next=rollLights(room,d,[row.id],random,room.dungeonClock.turn);
   return commit(next,{dungeon:{...next.dungeon,lights:next.dungeon.lights.filter(i=>i!==row.id)}});
  }
  const oilId=oil(room,row.holder);if(row.lit||!lantern(row.gear)||!oilId||row.remaining===2)return null;
  const inventory={...room.inventory,entries:room.inventory.entries.map(e=>e.id===row.id?{...e,gear:lanternDice(e.gear,2)}:e.id===oilId?{...e,quantity:e.quantity-1}:e)};
  return commit(room,{inventory,heroCards:retainCrowEquipment(room.heroCards,crowCarriedInventory(inventory,room.roster),room.referenceLibrary)});
 }
 if(action.op==='noise'){
  const next=checkEncounter(room,'noise',random);return next?commit(next):null;
 }
 if(action.op==='next'){
  if(action.turn!==room.dungeonClock.turn)return null;
  if(action.auto===true&&(room.dungeonClock.runningSince===null||dungeonElapsed(room.dungeonClock,now())<(room.dungeonClock.durationMinutes??DUNGEON_TURN_MINUTES)*60000))return null;
  let next=d.lights.length?rollLights(room,d,d.lights,random,room.dungeonClock.turn):{...room,dungeon:{...d,results:[]}};
  next=checkEncounter(next,'turn',random);if(!next)return null;
  next=expireDungeonBlessed(applyDungeonMagicOverflow(next,random));
  return commit(next,{dungeonClock:changeDungeonClock(room.dungeonClock,'next',now(),configured)});
 }
 if(action.op==='exit'){
  if(room.battleScene?.status==='active'||d.encounters.some(c=>c.sceneId))return null;
  if(d.lights.length||d.encounters.length||room.battleScene?.status==='active'&&belongsToDungeon(room.battleScene,d))return null; // explicit douse/resolve first; never silently lose due results
  return commit(room,{routeInputRevision:room.state.revision+1,dungeon:undefined,dungeonClock:undefined});
 }
 if(action.op==='map-attach'||action.op==='map-open'){
  const available=action.op==='map-attach'?attachableDungeonMaps(room,d):dungeonMaps(room,d);
  if(!available.some(s=>s.id===action.sceneId))return null;
  const bound=bindDungeonBattleMap(room,action.sceneId,d.pointId,d.hex);if(!bound)return null;
  const next=action.op==='map-open'?openCrowEncounterBattle(bound,action.sceneId):bound;
  return next?commit(next):null;
 }
 const encounter=d.encounters.find(c=>c.id===action.encounterId);if(!encounter)return null;
 if(action.op==='battle'){
  const selected=action.sceneId;
  if(selected!==undefined&&(encounter.sceneId!==undefined&&encounter.sceneId!==selected||!dungeonMaps(room,d).some(s=>s.id===selected)||d.encounters.some(c=>c!==encounter&&c.sceneId===selected)))return null;
  const sceneId=encounter.sceneId??selected;
  let next=sceneId?openCrowEncounterBattle(room,sceneId):prepareCrowEncounterBattle(room,[],d.hex,(action.ru?'Подземелье · ход ':'Dungeon · DT ')+encounter.turn,{allowEmpty:true});
  if(!next)return null;
  next=bindDungeonBattleMap(next,next.battleScene.id,d.pointId,d.hex);if(!next)return null;
  return commit(next,{dungeon:{...d,encounters:d.encounters.map(c=>c===encounter?{...c,sceneId:next.battleScene.id}:c)}});
 }
 if(action.op==='resolve'){
  let next=room;
  if(encounter.sceneId&&room.battleScene?.id===encounter.sceneId&&room.battleScene.status==='active'){
   next=await changeBattleScene(room,{kind:'battle-pause',sceneId:room.battleScene.id,revision:room.battleScene.revision},true,{rejected});if(!next)return null;
  }
  if(encounter.sceneId&&dungeonMaps(next,d).some(s=>s.id===encounter.sceneId)){next=bindDungeonBattleMap(next,encounter.sceneId,d.pointId,d.hex);if(!next)return null;}
  return commit(next,{dungeon:{...d,encounters:d.encounters.filter(c=>c!==encounter)}});
 }
 return null;
}
