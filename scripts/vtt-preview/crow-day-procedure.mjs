import {craftAvailability,craftChoices,prepareCraftWork,validCraftChoice,validCraftWork,craftRoll,craftResolve,craftActorEligible,applyCraftPoints} from './crow-crafting.mjs';
import {crowCraftRecipe} from './crow-crafting-recipes.mjs';
import {privateGuideOnly} from '../../src/crowsNavigation.ts';
import {navigationFor,withNavigation,navigationalEffects,syncNavigationRoles,recoverNavigation,finishNavigationDay,clearNavigationPlan} from './crow-navigation.mjs';
import {harvestCandidates,harvestChoices,discloseHarvestBody,harvestCorpse,harvestFamilies} from './crow-harvest.mjs';
import {createCrowTreasure,settleCrowTreasure} from './crow-treasure-room.mjs';
import {villagePrepaid,consumeVillagePrepaid} from './crow-village-employment.mjs';
import {hasMiasma,miasmaBit,miasmaPair,miasmaPairs,normalizeMiasma,useMiasmaEdges,miasmaEdgeCount} from '../../src/crowsMiasma.ts';
import {crowOwnedTraits} from './crow-traits.mjs';
import {crowRationKind,rationUnits,consumeRationUnits,crowAvailablePlaces,setCrowPlace,crowPlacement} from './crow-packing.mjs';
import {occupiedSharedStashCount,MAX_SHARED_STASHES,stashHere,accessibleStashes} from './stash-access.mjs';
import {crowEquipment} from './crow-equipment.mjs';
import {crowPT3BaseItemById} from './crow-pt3-base-items.mjs';
import {generateTravelEncounter} from './crow-travel-encounters.mjs';
import {prepareCrowEncounterBattle,openCrowEncounterBattle} from './battle-scene.mjs';
import {travelTasks,taskGroup,roleOrder,procedureEffects,orderedRoles,emptyProcedure,defaultCamp,restActivities,encounterCategory,encounterCategories,trackAwaiting,roleChoicePending} from '../../src/crowsProcedure.ts';
import {nextPlaybackRevision,directions,routePositions} from './room.mjs';
import {institutionBeaconSources} from '../../src/crowsSettlements.ts';
import {activeCrowVillage} from './crow-institution-visits.mjs';
import {crowsPetCatalog} from '../../src/crowsTransport.ts';
import {crowCarriedInventory,retainCrowEquipment,applyCrowStock} from './inventory.mjs';
import {crowGoldRows,isLooseCrowGold,planCrowGoldDebit} from './crow-money.mjs';
import {spendCrowStock} from './crow-gold-lots.mjs';
import {hirelingWage} from './crow-hirelings.mjs';
import {rechargeCrowCarriedSpellbooks} from './crow-item-activation-room.mjs';
import {crowConditionRoll,crowAdjustedTier} from './crow-test-modifiers.mjs';
import {dawn} from '../../src/crowsDay.ts';
import {isVttWeatherId,crowsWeatherRoleBanes,weatherAt} from '../../src/vttWeather.ts';
import {advanceVttCalendar,vttCalendarMinute,isVttClimate} from '../../src/vttCalendar.ts';
import {appendCrowRestEvent} from './crow-rest-chat.mjs';
import {expireDungeonRestLights,applyDungeonMagicOverflow,expireDungeonBlessed} from './dungeon-exploration.mjs';
import {crowRestBlocked} from './crow-wearables.mjs';
import {changeDungeonClock} from './dungeon-clock.mjs';
import {syncVttEffects} from '../../src/vttTimedEffects.ts';
const id=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s);
const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const safeRecord=x=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length<=300;
const roll=(n,sides,random)=>Array.from({length:n},()=>1+Math.min(sides-1,Math.floor(random()*sides)));
const sum=a=>a.reduce((x,y)=>x+y,0);
const validTask=t=>Object.hasOwn(travelTasks,t);
const validEncounterHex=h=>h&&int(h.q,-1e7,1e7)&&int(h.r,-1e7,1e7);
const activeCards=room=>(room.heroCards??[]).filter(c=>c.crow&&!c.archived&&!room.expedition?.profiles?.find(p=>p.id===c.id)?.away);
const hasPositions=room=>!!room.state?.position;
export function defaultMiasma(room){
 const pos=room.state?.position,layer=room.authorSave?.map?.crowsSettlements;
 if(!pos||!layer)return true;
 return !institutionBeaconSources(layer).some(({q,r,radius})=>{const x=q-pos.q,y=r-pos.r;return Math.max(Math.abs(x),Math.abs(y),Math.abs(x+y))<=radius;});
}
export function clearLocalMiasma(room,positions=[room.state?.position]){
 if(room.state?.mapMode!=='crows'||!positions.some(position=>position&&!defaultMiasma({...room,state:{...room.state,position}})))return room;
 const active=new Set(activeCards(room).map(c=>c.id));let changed=false;
 const cards=(room.heroCards??[]).map(c=>{
  if(!active.has(c.id)||(!hasMiasma(c.crow,2)&&!hasMiasma(c.crow,5)))return c;
  const next=normalizeMiasma({...c.crow},true);changed=true;return {...c,crow:next,revision:c.revision+1};
 });
 return changed?{...room,heroCards:cards}:room;
}
// A successful Scout for Shelter finds a ruin outside the Miasma. Respect
// an explicit GM decision (including one made before resolving roles).
export const baseProcedure=room=>{
 let p=room.expedition?.procedure??emptyProcedure(1,defaultMiasma(room));
 if(!p.rest||p.rest.phase==='draft'){const members=new Set(activeCards(room).map(c=>c.id));const active=Object.entries(p.camp.activities).filter(([hero])=>members.has(hero));if(active.length!==Object.keys(p.camp.activities).length){p={...p,camp:{...p.camp,activities:Object.fromEntries(active),activityTarget:Object.fromEntries(Object.entries(p.camp.activityTarget??{}).filter(([hero])=>members.has(hero)))}};}}
 if(p.rest?.phase==='draft'&&(p.rest.position.q!==room.state.position.q||p.rest.position.r!==room.state.position.r))p={...p,rest:{...p.rest,position:{...room.state.position}},camp:{...p.camp,miasmaChosen:false}};
 return (p.rest&&p.rest.phase!=='draft')||p.camp.miasmaChosen?p:{...p,camp:{...p.camp,miasma:!room.dungeon&&!procedureEffects(p,room.expedition?.day?.mode??2).shelter&&defaultMiasma(room)}};
};
const cardBy=(room,hero)=>activeCards(room).find(c=>c.id===hero);
const unresolvedTrack=(r,room)=>r.task==='track'&&r.tier>=2&&!r.trackEncounter?.done&&cardBy(room,r.hero);
export const pendingTrackedAfterTravel=(room,p=room.expedition?.procedure)=>!!p?.roles.some(r=>unresolvedTrack(r,room)&&(r.trackJourneyStarted||(room.expedition?.day?.spent??0)>0));
const hexKeyValid=k=>typeof k==='string'&&k.length<=40&&/^-?\d+,-?\d+$/.test(k)&&k.split(',').every(n=>Number.isSafeInteger(Number(n)))&&k.split(',').map(Number).join(',')===k;
const dictionaryKeys=(x,values)=>safeRecord(x)&&Object.entries(x).every(([k,v])=>id(k)&&values(v));
const sameHex=(a,b)=>a&&b&&a.q===b.q&&a.r===b.r;
const validTrackEncounter=(x,t)=>x&&(x.id===undefined||id(x.id))&&[2,3].includes(t)&&(x.declined===true?t===2&&x.done===true&&x.hex===undefined&&x.anchor===undefined&&x.timing===undefined:validEncounterHex(x.hex)&&(t===2?validEncounterHex(x.anchor)&&directions.some(([q,r])=>x.anchor.q+q===x.hex.q&&x.anchor.r+r===x.hex.r):x.anchor===undefined)&&typeof x.timing==='string'&&x.timing.length<=160&&(x.done===undefined||x.done===true)&&x.declined===undefined);
function trackOptions(room,tier){
 const pos=room.state.position;if(!pos)return [];
 const requested=room.state.proposedRoute??(room.state.proposal==null?[]:[room.state.proposal]);
 const nav=navigationFor(room);const route=nav?.lost?(nav.plan?.route??[]):requested;
 const path=[pos,...routePositions(pos,route)].filter(h=>room.cells.has(h.q+','+h.r));
 const known=new Set(path.map(h=>h.q+','+h.r)),options=new Map();
 if(tier===3)return path.map(hex=>({hex}));
 for(const anchor of path)for(const [q,r] of directions){const hex={q:anchor.q+q,r:anchor.r+r},k=hex.q+','+hex.r;if(!known.has(k)&&room.cells.has(k)&&!options.has(k))options.set(k,{hex,anchor});}
 return [...options.values()];
}
const validRoleTrial=t=>t&&int(t.tier,1,3)&&Array.isArray(t.faces)&&t.faces.length===2&&t.faces.every(x=>int(x,1,10))&&int(t.total,-50,60)&&(t.weatherBanes===undefined||int(t.weatherBanes,1,2));
const validRoleChoice=(c,a)=>{
 if(!c||!id(c.id)||!['guide','scout'].includes(taskGroup(a.task))||!Array.isArray(c.options)||c.options.length!==2||!c.options.every(validRoleTrial))return false;
 const safe=!travelTasks[a.task].stats.length;
 if(c.recovery!==undefined&&!(taskGroup(a.task)==='guide'&&Array.isArray(c.recovery)&&c.recovery.length===2&&c.recovery.every(validRoleTrial)&&c.recovery.every((r,i)=>r.faces.every((f,k)=>f===c.options[i].faces[k]))))return false;
 if(safe)return !!c.recovery&&a.tier===3&&a.faces===undefined&&a.total===undefined&&(c.selected===undefined||int(c.selected,0,1));
 if(c.selected===undefined)return a.tier===undefined&&a.faces===undefined&&a.total===undefined;
 return int(c.selected,0,1)&&a.tier===c.options[c.selected].tier&&a.total===c.options[c.selected].total&&a.weatherBanes===c.options[c.selected].weatherBanes&&Array.isArray(a.faces)&&a.faces.every((f,i)=>f===c.options[c.selected].faces[i]);
};
const validateRole=a=>a&&id(a.hero)&&validTask(a.task)&&Array.isArray(a.targets)&&a.targets.length<=3&&a.targets.every(id)&&new Set(a.targets).size===a.targets.length&&typeof a.targetText==='string'&&a.targetText.length<=160&&(a.trackJourneyStarted===undefined||a.task==='track'&&a.trackJourneyStarted===true&&a.tier>=2)&&(a.trackRequestId===undefined||a.task==='track'&&id(a.trackRequestId))&&(a.trackApproval===undefined||a.task==='track'&&['approved','rejected'].includes(a.trackApproval))&&(a.trackEncounter===undefined||a.task==='track'&&validTrackEncounter(a.trackEncounter,a.tier))&&(a.roleRequestId===undefined||['guide','scout'].includes(taskGroup(a.task))&&id(a.roleRequestId))&&(a.roleChoice===undefined||validRoleChoice(a.roleChoice,a))&&(a.thisWayIntent===undefined||taskGroup(a.task)==='guide'&&a.thisWayIntent===true)&&(a.thisWayAtTest===undefined||a.thisWayIntent===true&&a.thisWayAtTest===true&&(a.tier!==undefined||roleChoicePending(a)))&&(a.thisWayAward===undefined||a.thisWayAtTest===true&&a.thisWayAward===true&&a.tier!==undefined&&!roleChoicePending(a))&&int(a.modifier,-12,12)&&int(a.edge,-2,2)&&
 (travelTasks[a.task].stats.length?travelTasks[a.task].stats.includes(a.stat):a.stat===undefined)&&
 (a.weatherBanes===undefined||int(a.weatherBanes,1,2)&&Array.isArray(a.faces))&&(a.tier===undefined||int(a.tier,1,3))&&(a.faces===undefined||Array.isArray(a.faces)&&a.faces.length===2&&a.faces.every(x=>int(x,1,10)))&&(a.total===undefined||int(a.total,-50,60))&&
 ['food','parts','claimed'].every(k=>a[k]===undefined||int(a[k],0,18))&&
 (a.claimedParts===undefined||a.task==='hunt'&&int(a.claimedParts,0,a.parts??0));
const validateCheck=c=>c&&(c.weatherApplied===undefined||c.category==='weather'&&c.done===true&&isVttWeatherId(c.weatherApplied))&&(c.plannedFrom===undefined||c.kind==='travel'&&validEncounterHex(c.plannedFrom))&&(c.cancelled===undefined||c.kind==='travel'&&c.cancelled===true&&c.done===true&&!c.battleSceneId)&&(c.hex===undefined||validEncounterHex(c.hex))&&(c.battleSceneId===undefined||id(c.battleSceneId))&&['travel','camp','shelter'].includes(c.kind)&&int(c.die,0,10)&&int(c.en,1,50)&&typeof c.done==='boolean'&&(c.skipped===undefined||typeof c.skipped==='boolean')&&(c.typeRoll===undefined||int(c.typeRoll,1,100))&&(c.category===undefined||c.category===encounterCategory(c.typeRoll))&&(c.detail===undefined||typeof c.detail==='string'&&c.detail.length<=500)&&(c.suggestion===undefined||c.suggestion&&['ru','en'].every(k=>typeof c.suggestion[k]==='string'&&c.suggestion[k].length<=500)&&(c.suggestion.treasureReward===undefined||c.category==='traveler'&&['minor','major'].includes(c.suggestion.treasureReward))&&(c.suggestion.weatherOptions===undefined||c.category==='weather'&&Array.isArray(c.suggestion.weatherOptions)&&c.suggestion.weatherOptions.length>0&&c.suggestion.weatherOptions.length<=3&&new Set(c.suggestion.weatherOptions).size===c.suggestion.weatherOptions.length&&c.suggestion.weatherOptions.every(isVttWeatherId))&&(c.suggestion.weatherClimates===undefined||c.category==='weather'&&Array.isArray(c.suggestion.weatherClimates)&&c.suggestion.weatherClimates.length===4&&new Set(c.suggestion.weatherClimates.map(x=>x?.climate)).size===4&&c.suggestion.weatherClimates.every(x=>x&&isVttClimate(x.climate)&&isVttWeatherId(x.weather)&&c.suggestion.weatherOptions?.includes(x.weather)))&&(c.suggestion.weatherAuto===undefined||c.category==='weather'&&c.suggestion.weatherAuto===true&&c.suggestion.weatherOptions?.length===1)&&(c.suggestion.actors===undefined||Array.isArray(c.suggestion.actors)&&c.suggestion.actors.length<=64&&c.suggestion.actors.every(x=>x&&typeof x.id==='string'&&x.id.length<=80&&int(x.n,1,100))));
const validMiasmaEvent=x=>x&&id(x.hero)&&['stress','laziness','jealousHelp'].includes(x.trigger)&&int(x.amount,1,x.trigger==='stress'?1:6);
const validMiasmaLog=x=>Array.isArray(x)&&x.length<=100&&x.every(v=>validMiasmaEvent(v)&&Array.isArray(v.wounds)&&v.wounds.length<=6&&new Set(v.wounds).size===v.wounds.length&&v.wounds.every(n=>int(n,1,10))&&int(v.stamina,0,6));
const lodgingKind=x=>['inn','home','guild'].includes(x);
const validCamp=c=>c&&(c.foodDefault===undefined||['stock','equivalent','none'].includes(c.foodDefault))&&(c.lodging===undefined||dictionaryKeys(c.lodging,v=>v&&id(v.visitId)&&lodgingKind(v.kind)))&&(c.dungeonCheckMinute===undefined||int(c.dungeonCheckMinute,0,1440))&&(c.afterThreeDT===undefined||typeof c.afterThreeDT==='boolean')&&(c.advanceDate===undefined||typeof c.advanceDate==='boolean')&&['outdoors','miasma','conceal'].every(k=>typeof c[k]==='boolean')&&(c.miasmaChosen===undefined||typeof c.miasmaChosen==='boolean')&&int(c.hours,0,24)&&int(c.sleep,0,24)&&c.sleep<=c.hours&&['forage','stock'].includes(c.feed)&&
 (c.fullRation===undefined||dictionaryKeys(c.fullRation,x=>typeof x==='boolean'))&&(c.rationPreference===undefined||dictionaryKeys(c.rationPreference,x=>['normal','hearty'].includes(x)))&&(c.heartyWounds===undefined||dictionaryKeys(c.heartyWounds,x=>Array.isArray(x)&&x.length<=2&&new Set(x).size===x.length&&x.every(n=>int(n,1,10))))&&(c.watchHours===undefined||dictionaryKeys(c.watchHours,x=>int(x,0,24)))&&dictionaryKeys(c.food,x=>['stock','equivalent','none'].includes(x))&&dictionaryKeys(c.wounds,x=>int(x,0,10))&&(c.miasmaWound2===undefined||dictionaryKeys(c.miasmaWound2,x=>int(x,0,10)))&&dictionaryKeys(c.wages,x=>x===''||x==='manual'||id(x))&&dictionaryKeys(c.activities,x=>restActivities.includes(x))&&(c.activityTarget===undefined||dictionaryKeys(c.activityTarget,x=>x===''||id(x)))&&(c.craftChoice===undefined||dictionaryKeys(c.craftChoice,validCraftChoice))&&(c.craftSurplus===undefined||dictionaryKeys(c.craftSurplus,x=>typeof x==='boolean'))&&Object.values(c.activities).filter(x=>x==='seclude').length<=1&&new Set(Object.entries(c.activityTarget??{}).filter(([hero,target])=>c.activities[hero]==='tend'&&target).map(([,target])=>target)).size===Object.entries(c.activityTarget??{}).filter(([hero,target])=>c.activities[hero]==='tend'&&target).length&&
 new Set(Object.entries(c.activityTarget??{}).filter(([hero,target])=>c.activities[hero]==='harvest'&&target).map(([,target])=>target)).size===Object.entries(c.activityTarget??{}).filter(([hero,target])=>c.activities[hero]==='harvest'&&target).length&&
 dictionaryKeys(c.resist,x=>x&&int(x.tier,1,3)&&Array.isArray(x.faces)&&x.faces.length===2&&x.faces.every(n=>int(n,1,10))&&int(x.total,-50,60)&&(x.effect===undefined||int(x.effect,1,30))&&(x.ack===undefined||typeof x.ack==='boolean')&&(x.effectSkipped===undefined||typeof x.effectSkipped==='boolean')&&(x.choice===undefined||['wound','destroy','npc'].includes(x.choice))&&['item','target','aid'].every(k=>x[k]===undefined||id(x[k]))&&(x.spentEdge===undefined||typeof x.spentEdge==='boolean'));
const idsValid=x=>Array.isArray(x)&&x.length<=1000&&x.every(id)&&new Set(x).size===x.length;
const restKey=k=>typeof k==='string'&&/^(?:camp:[0-9]{1,2}|shelter|miasma:[a-f0-9-]{36})(?::(?:category|detail|effect))?$/i.test(k);
const planChoice=x=>x&&typeof x.enabled==='boolean'&&['master','all'].includes(x.audience);
const ordinaryRecovery=h=>h.ok?new Set([h.wound,h.wound2,...(h.heartyWounds??[])].filter(n=>n&&h.ordinary.includes(n))).size:0;
const recoveryCounts=(card,h,dailyFood,validTiming=true)=>{
 if(!validTiming)return {ordinary:0,hunger:0,exhaustion:0};
 let hunger=0,exhaustion=0;for(let i=1;i<=10;i++){if(card?.crow?.['wound'+i]===2&&dailyFood>=2)hunger++;if(card?.crow?.['wound'+i]===3&&h.ok)exhaustion++;}
 return {ordinary:ordinaryRecovery(h),hunger,exhaustion};
};
const recoveryTotal=x=>x.ordinary+x.hunger+x.exhaustion;
const debitAmount=d=>d.kind==='food'&&d.halfUnits!==undefined?d.halfUnits/2:d.quantity;
const validMeal=m=>m&&['stock','fresh','provided','hearty'].every(k=>int(m[k],0,4))&&m.hearty<=m.stock&&m.stock+m.fresh+m.provided<=4;
const halfAmount=x=>Number.isSafeInteger(x*2)&&x>=0&&x<=10000000;
const restDebit=x=>Array.isArray(x)&&x.length<=5000&&x.every(r=>r&&id(r.id)&&id(r.owner)&&int(r.quantity,1,10000000)&&['food','feed','gold','destroy'].includes(r.kind)&&(r.halfUnits===undefined||r.kind==='food'&&int(r.halfUnits,1,4)&&r.quantity===Math.ceil(r.halfUnits/2))&&(r.rationType===undefined||r.kind==='food'&&['normal','hearty'].includes(r.rationType)));
const validRest=r=>r&&['draft','event','miasma'].includes(r.phase)&&int(r.elapsed,0,1440)&&safeRecord(r.plan)&&Object.entries(r.plan).every(([k,v])=>restKey(k)&&planChoice(v))&&
 (r.draftId===undefined||id(r.draftId))&&(r.requester===undefined||id(r.requester))&&validEncounterHex(r.position)&&(r.phase==='draft'?r.elapsed===0&&r.requestId===undefined:r.requestId&&id(r.requestId)&&restDebit(r.debit)&&r.debit.every(x=>['food','feed','gold'].includes(x.kind))&&idsValid(r.members)&&idsValid(r.pets)&&idsValid(r.fed)&&idsValid(r.petFed)&&r.fed.every(x=>r.members.includes(x))&&r.petFed.every(x=>r.pets.includes(x))&&(r.magicBlocked===undefined||idsValid(r.magicBlocked)&&r.magicBlocked.every(x=>r.members.includes(x)))&&
 (r.crafting===undefined||r.phase==='miasma'&&Array.isArray(r.crafting)&&r.crafting.length<=100&&r.crafting.every(validCraftWork)&&new Set(r.crafting.map(x=>x.hero)).size===r.crafting.length&&r.crafting.every(x=>r.members.includes(x.hero)&&r.members.includes(x.owner)))&&Array.isArray(r.usedKeys)&&r.usedKeys.length<=300&&r.usedKeys.every(restKey)&&new Set(r.usedKeys).size===r.usedKeys.length&&(r.phase!=='event'||int(r.eventIndex,0,199)));
export function validDayProcedure(p){
 if(!p||JSON.stringify(p).length>200000||!int(p.serial,1,10000000)||!Array.isArray(p.roles)||p.roles.length>100||!p.roles.every(validateRole)||new Set(p.roles.map(a=>a.hero)).size!==p.roles.length||p.roles.filter(a=>a.thisWayAtTest).length>1||
 (p.scoutedHexes!==undefined&&(!Array.isArray(p.scoutedHexes)||p.scoutedHexes.length>4096||!p.scoutedHexes.every(hexKeyValid)||new Set(p.scoutedHexes).size!==p.scoutedHexes.length))||
 (p.miasmaEvent!==undefined&&!validMiasmaEvent(p.miasmaEvent))||(p.miasmaLog!==undefined&&!validMiasmaLog(p.miasmaLog))||
 (p.rest!==undefined&&!validRest(p.rest))||(p.lodgingPaid!==undefined&&(!safeRecord(p.lodgingPaid)||!Object.entries(p.lodgingPaid).every(([k,v])=>id(k)&&idsValid(v))))||(p.dayInnMeals!==undefined&&!idsValid(p.dayInnMeals))||(p.dayLodgingDebits!==undefined&&(!restDebit(p.dayLodgingDebits)||p.dayLodgingDebits.some(x=>x.kind!=='gold')))||(p.dayFoodDay!==undefined&&!Number.isSafeInteger(p.dayFoodDay))||(p.dayFood!==undefined&&!dictionaryKeys(p.dayFood,validMeal))||(p.dayFoodDebits!==undefined&&(!restDebit(p.dayFoodDebits)||p.dayFoodDebits.some(x=>x.kind!=='food')))||(p.dayMeals!==undefined&&!idsValid(p.dayMeals))||(p.dayPetMeals!==undefined&&!idsValid(p.dayPetMeals))||
 !Array.isArray(p.checks)||p.checks.length>200||!p.checks.every(validateCheck)||!int(p.adjustTravel,-10,10)||!int(p.adjustRest,-10,10)||!validCamp(p.camp))return false;
 if(p.rest?.phase==='event'&&(!p.checks[p.rest.eventIndex]||p.checks[p.rest.eventIndex].done||p.checks[p.rest.eventIndex].kind==='travel'||p.rest.elapsed>p.camp.hours*60))return false;
 if(p.rest?.phase==='miasma'&&p.rest.elapsed!==p.camp.hours*60)return false;
 if(p.interrupted!==undefined&&(!safeRecord(p.interrupted)||!id(p.interrupted.requestId)||!Array.isArray(p.interrupted.checks)||p.interrupted.checks.length>200||!p.interrupted.checks.every(validateCheck)||!int(p.interrupted.elapsed,0,1440)||!halfAmount(p.interrupted.food)||!int(p.interrupted.feed,0,10000000)))return false;
 if(p.last!==undefined&&!safeRecord(p.last))return false;
 if(p.last?.dailyFoodDay!==undefined&&!Number.isSafeInteger(p.last.dailyFoodDay)||p.last?.dailyFood!==undefined&&(!Number.isSafeInteger(p.last.dailyFoodDay)||!dictionaryKeys(p.last.dailyFood,n=>int(n,0,4))))return false;
 if(p.last?.recoveryBreakdown!==undefined&&!dictionaryKeys(p.last.recoveryBreakdown,x=>x&&['ordinary','hunger','exhaustion'].every(k=>int(x[k],0,10))&&recoveryTotal(x)<=10))return false;
 if(p.last?.recoveryWounds!==undefined&&!dictionaryKeys(p.last.recoveryWounds,n=>int(n,0,10)))return false;
 if(p.last?.meals!==undefined&&!dictionaryKeys(p.last.meals,m=>validMeal(m)&&int(m.healed,0,2)))return false;
 if(p.last?.endedAt!==undefined&&(!Number.isSafeInteger(p.last.endedAt)||Math.abs(p.last.endedAt)>10000000000))return false;
 if(p.last?.endedDay!==undefined&&(!Number.isSafeInteger(p.last.endedDay)||Math.abs(p.last.endedDay)>10000000000))return false;
 if(p.last?.activities!==undefined&&(!Array.isArray(p.last.activities)||p.last.activities.length>100||p.last.activities.some(x=>!x||!id(x.id)||!restActivities.includes(x.activity)||typeof x.applied!=='boolean'||(x.target!==undefined&&!id(x.target))||(x.amount!==undefined&&!int(x.amount,0,9999))||(x.craft!==undefined&&(!crowCraftRecipe(x.craft.recipe)||!int(x.craft.made,0,2000)||!int(x.craft.progress,0,crowCraftRecipe(x.craft.recipe).goal-1)||!int(x.craft.points,0,100000)||x.craft.reason!==undefined&&!['invalid','space','materials','skipped'].includes(x.craft.reason)))||(x.harvest!==undefined&&(!x.harvest||typeof x.harvest.body!=='string'||x.harvest.body.length>120||!harvestFamilies.includes(x.harvest.family)||!Array.isArray(x.harvest.faces)||!int(x.harvest.faces.length,1,4)||!x.harvest.faces.every(n=>int(n,1,6))||!int(x.harvest.bonus,0,20)||!int(x.harvest.packed,0,44)||!int(x.harvest.overflow,0,44)||x.harvest.packed+x.harvest.overflow!==sum(x.harvest.faces)+x.harvest.bonus||x.harvest.overflow>0&&!id(x.harvest.stashId)))||(x.harvestReason!==undefined&&!['invalid','space'].includes(x.harvestReason)))))return false;

 if(p.last?.elapsed!==undefined&&!int(p.last.elapsed,0,1440))return false;
 if(p.last&&(p.last.members!==undefined||p.last.recovered!==undefined)&&(!idsValid(p.last.members)||!idsValid(p.last.recovered)||!p.last.recovered.every(x=>p.last.members.includes(x))||p.last.recovered.length!==p.last.rested))return false;
 if(p.last?.missed!==undefined&&(!Array.isArray(p.last.missed)||p.last.missed.length>100||p.last.missed.some(x=>!x||!id(x.id)||typeof x.name!=='string'||x.name.length>80||(x.reason!==undefined&&!['food','sleep','magic'].includes(x.reason)))))return false;
 if(p.last?.members&&(!p.last.missed||new Set(p.last.missed.map(x=>x.id)).size!==p.last.missed.length||p.last.missed.some(x=>!p.last.members.includes(x.id)||p.last.recovered.includes(x.id)||!x.reason)||p.last.recovered.length+p.last.missed.length!==p.last.members.length))return false;
 if(p.last?.roles!==undefined&&(!Array.isArray(p.last.roles)||p.last.roles.length>100||!p.last.roles.every(validateRole)||new Set(p.last.roles.map(a=>a.hero)).size!==p.last.roles.length))return false;
 if(p.last?.checks!==undefined&&(!Array.isArray(p.last.checks)||p.last.checks.length>200||!p.last.checks.every(validateCheck)))return false;
 if(p.last?.resources!==undefined&&!restDebit(p.last.resources))return false;
 if(p.last?.wagePending!==undefined&&(!Array.isArray(p.last.wagePending)||p.last.wagePending.length>100||!p.last.wagePending.every(x=>x&&id(x.id)&&int(x.amount,0,10000000)&&typeof x.manual==='boolean'&&(id(x.payer)||x.payer==='manual'||x.payer==='')&&(x.deferred===undefined||x.deferred===true))))return false;
 if(p.last?.wages!==undefined&&(!Array.isArray(p.last.wages)||p.last.wages.length>100||!p.last.wages.every(x=>x&&id(x.id)&&int(x.amount,0,10000000)&&typeof x.manual==='boolean'&&(id(x.payer)||x.payer==='manual'||x.payer==='')&&(x.payment===undefined||x.payment==='external'&&x.manual&&x.payer==='manual'))))return false;
 if(p.last?.miasma!==undefined&&(!Array.isArray(p.last.miasma)||p.last.miasma.length>100||p.last.miasma.some(x=>!x||!id(x.id)||!int(x.pair,1,7)||!int(x.effect,1,30)||x.pair!==miasmaPair(x.effect))))return false;
 if(p.last?.miasmaLog!==undefined&&!validMiasmaLog(p.last.miasmaLog))return false;
 if(p.last?.dungeonRest!==undefined&&(!id(p.last.dungeonRest.id)||!int(p.last.dungeonRest.turn,1,Number.MAX_SAFE_INTEGER)))return false;
 if(p.last&&(!int(p.last.serial,1,p.serial-1)||!id(p.last.requestId)||typeof p.last.text!=='string'||p.last.text.length>500||(!halfAmount(p.last.food)||!['feed','gold','rested','unpaid'].every(k=>int(p.last[k],0,10000000)))))return false;
 return true;
}
export function procedureFor(room,master,controlled=[]){
 const p=baseProcedure(room),mode=room.expedition?.day?.mode??2;
 if(master)return {...(p.roles.some(r=>r.task==='track'&&r.tier>=2&&!r.trackEncounter?.done&&cardBy(room,r.hero))&&{trackPosition:room.state.position,trackOptions:{2:trackOptions(room,2),3:trackOptions(room,3)}}),procedure:{...p,checks:p.checks.map(c=>c.battleSceneId&&room.battleScene?.id!==c.battleSceneId&&!room.battleSceneArchive?.[c.battleSceneId]?{...c,battleSceneMissing:true}:c)},procedureCamp:{...campPreview(room,p),...(p.rest?.crafting&&{crafting:p.rest.crafting.map(w=>craftWorkView(room,p,w))})},procedureStats:activeCards(room).map(c=>({id:c.id,mind:c.crow.mind,agility:c.crow.agility,strength:c.crow.strength,cruelty:c.crow.cruelty??0,miasmaMask:c.crow.miasmaMask,miasmaPermanent:c.crow.miasmaPermanent,miasmaEdges:c.crow.miasmaEdges,miasmaJealousOf:c.crow.miasmaJealousOf}))};
 // Only the owner's non-guide result is public to that owner. Guide outcomes
 // can disclose Lost and remain secret; other actors' rolls are never projected.
 const roles=p.roles.filter(a=>controlled.some(c=>c.id===a.hero)).map(({hero,task,stat,targets,targetText,modifier,edge,tier,faces,total,weatherBanes,food,parts,claimed,claimedParts,trackApproval,trackRequestId,roleChoice,roleRequestId,thisWayIntent})=>({hero,task,stat,targets,targetText,modifier,edge,...(thisWayIntent&&{thisWayIntent}),...(roleRequestId&&{roleRequestId}),...(roleChoice&&taskGroup(task)==='scout'&&{roleChoice}),...(roleChoice&&taskGroup(task)==='guide'&&travelTasks[task].stats.length&&roleChoice.selected===undefined&&{roleChoiceWaiting:true}),...(task==='track'&&{...(trackApproval&&{trackApproval}),...(trackRequestId&&{trackRequestId})}),...(taskGroup(task)!=='guide'&&tier!==undefined&&{tier,...(faces&&{faces,total}),...(weatherBanes&&{weatherBanes}),...(food!==undefined&&{food}),...(parts!==undefined&&{parts}),...(claimed!==undefined&&{claimed}),...(claimedParts!==undefined&&{claimedParts})})}));
 const ownRest=p.rest&&campPreview(room,p).heroRows.filter(h=>controlled.some(c=>c.id===h.id)).map(h=>({
  id:h.id,name:h.name,activity:h.activity,...(h.hireling&&{hireling:true}),...(h.activityTarget&&{activityTarget:h.activityTarget}),...(p.rest.phase==='draft'&&h.activityPending&&{activityPending:true}),...(p.camp.watchHours?.[h.id]!==undefined&&{activityHours:p.camp.watchHours[h.id]}),...(p.rest.phase==='draft'&&h.repairChoices.length&&{repairChoices:h.repairChoices}),...(p.rest.phase==='draft'&&h.activity==='craft'&&{craftChoice:h.craftChoice,craftChoices:h.craftChoices,craftUnavailable:h.craftUnavailable,craftSurplus:h.craftSurplus}),...(p.rest.phase==='draft'&&{harvestChoices:h.harvestChoices}),watchHours:h.watchHours,sleep:h.sleep,foodOk:h.foodOk,need:h.need,ok:h.ok,...(h.magicBlocked&&{magicBlocked:true}),
  ...((room.dungeon||h.heartyWounds.length)&&p.rest.phase==='draft'&&{choice:h.choice,ordinary:h.ordinary,wound:h.wound,wound2:h.wound2,healTwo:h.healTwo}),...(p.rest.phase==='draft'&&{rationChoices:h.rationChoices,preference:h.preference,heartyWounds:h.heartyWounds,canFullRation:h.canFullRation,fullRation:h.fullRation}),
  lodgings:h.lodgings,lodging:h.lodging,lodgingVisit:h.lodgingVisit,lodgingPaid:h.lodgingPaid,lodgingGold:h.lodgingGold,lodgingInvalid:h.lodgingInvalid,
  ...(p.rest.phase==='draft'&&{meal:h.meal,freshRations:h.food,planEligible:h.planEligible,recoveryWounds:h.recoveryWounds,recoveryBreakdown:h.recoveryBreakdown,half:h.half}),
  plannedRations:(p.rest.phase==='draft'?h.used:(p.rest.debit??[]).filter(d=>d.owner===h.id&&d.kind==='food')).reduce((n,d)=>n+debitAmount(d),0)
 }));
 const ownLast=p.last?.members&&p.last.recovered&&controlled.filter(c=>!c.archived&&c.crow&&c.crow.miasmaPermanent!==1&&p.last.members.includes(c.id)).map(c=>{
  const recovered=p.last.recovered.includes(c.id),reason=p.last.missed?.find(x=>x.id===c.id)?.reason;
  const rations=(p.last.resources??[]).filter(d=>d.owner===c.id&&d.kind==='food').reduce((n,d)=>n+debitAmount(d),0);
  const meal=p.last.meals?.[c.id];
  const activity=p.last.activities?.find(x=>x.id===c.id);
  const harvest=activity?.harvest&&(()=>{const {stashId,...facts}=activity.harvest;const accessible=stashId&&accessibleStashes(room,controlled).some(s=>s.id===stashId)&&room.inventory?.entries.some(row=>row.holder===stashId&&row.quantity>0);return {...facts,...(accessible&&{stashId})};})();
  const miasma=p.last.miasma?.find(x=>x.id===c.id);
  return {id:c.id,name:c.name,recovered,...(!recovered&&reason&&{reason}),rations,...(meal&&{meal}),...(p.last.recoveryWounds?.[c.id]!==undefined&&{recoveryWounds:p.last.recoveryWounds[c.id]}),...(p.last.recoveryBreakdown?.[c.id]&&{recoveryBreakdown:p.last.recoveryBreakdown[c.id]}),...(miasma&&{miasmaPair:miasma.pair}),...(activity&&{activity:{id:activity.id,activity:activity.activity,applied:activity.applied,...(activity.amount!==undefined&&{amount:activity.amount}),...(activity.craft&&{craft:activity.craft}),...(harvest&&{harvest}),...(activity.harvestReason&&{harvestReason:activity.harvestReason})}})};
 });
 const ownInterrupted=p.interrupted&&!p.rest&&controlled.filter(c=>p.dayFood?.[c.id]||p.dayMeals?.includes(c.id)).map(c=>({id:c.id,name:c.name,paid:((p.dayFood?.[c.id]?.stock??0)+(p.dayFood?.[c.id]?.fresh??0))/2,provided:(p.dayFood?.[c.id]?.provided??0)/2}));
 return {procedureRoles:roles,procedureSerial:p.serial,...(ownInterrupted?.length&&{procedureRestInterrupted:{elapsed:p.interrupted.elapsed,own:ownInterrupted}}),...(ownLast?.length&&{procedureRestLast:{serial:p.last.serial,...(p.last.elapsed!==undefined&&{elapsed:p.last.elapsed}),own:ownLast}}),...(p.rest&&{procedureRest:{phase:p.rest.phase,...(p.rest.phase==='draft'&&{hours:p.camp.hours,...(p.rest.draftId&&{draftId:p.rest.draftId})}),...(p.rest.phase!=='draft'&&{elapsed:p.rest.elapsed}),canCancel:p.rest.phase==='draft'&&controlled.some(c=>c.id===p.rest.requester),...(p.rest.phase==='draft'&&controlled.some(c=>c.id===p.rest.requester)&&{requester:p.rest.requester}),own:ownRest,...(p.rest.crafting&&{crafting:p.rest.crafting.filter(w=>controlled.some(c=>c.id===w.hero)).map(w=>{const view=craftWorkView(room,p,w);if(w.hero!==w.owner)delete view.project;return view;}),craftPending:p.rest.crafting.some(w=>!w.done)})}}),procedurePaceLocked:!!p.interrupted,procedureLocked:p.checks.length>0||p.roles.some(x=>x.tier!==undefined||roleChoicePending(x)),procedureRoleOpen:p.checks.length===0&&p.roles.some(x=>x.tier!==undefined||roleChoicePending(x))&&!room.expedition?.day?.spent,procedureStats:controlled.filter(c=>c.crow&&!c.archived).map(c=>({id:c.id,mind:c.crow.mind,agility:c.crow.agility,strength:c.crow.strength,cruelty:c.crow.cruelty??0,miasmaMask:c.crow.miasmaMask,miasmaPermanent:c.crow.miasmaPermanent,miasmaEdges:c.crow.miasmaEdges,miasmaJealousOf:c.crow.miasmaJealousOf}))};
}
const roleValid=(roles,room)=>{
 const guides=roles.filter(r=>taskGroup(r.task)==='guide'),scouts=roles.filter(r=>taskGroup(r.task)==='scout');
 return guides.length<=1&&scouts.length<=2&&(scouts.length<2||scouts.filter(r=>r.task==='scoutPlaces').length===1)&&
 roles.every(r=>!!cardBy(room,r.hero)&&r.targets.every(t=>t!==r.hero&&!!cardBy(room,t)));
};
export const pendingCrowRoleChoice=(room,p=room.expedition?.procedure)=>!!p?.roles.some(r=>cardBy(room,r.hero)&&roleChoicePending(r));
const allRolesResolved=(p,room)=>p.roles.filter(r=>cardBy(room,r.hero)).every(r=>r.tier!==undefined&&!roleChoicePending(r));
export function dualRoleEligible(room,a,actualTask=a.task){
 const group=taskGroup(actualTask),id=group==='guide'?'trait-travel-2':group==='scout'?'trait-travel-1':null;
 const item=group==='guide'?'crow-pt3-item-compass':'crow-pt3-item-spyglass',card=cardBy(room,a.hero);
 return !!id&&!!travelTasks[actualTask].stats.length&&!!card&&crowOwnedTraits(card.crow).some(t=>t.id===id)&&!!crowCarriedInventory(room.inventory,room.roster)?.entries.some(r=>r.holder===a.hero&&r.quantity>0&&r.gear?.itemId===item);
}
export function thisWayEligible(room,hero){const card=cardBy(room,hero);return !!card&&crowOwnedTraits(card.crow).some(t=>t.id==='trait-travel-11')&&!!crowCarriedInventory(room.inventory,room.roster)?.entries.some(r=>r.holder===hero&&r.quantity>0&&r.gear?.itemId==='crow-pt3-item-compass');}
const thisWayResult=(role,qualifies)=>{const {thisWayAward,...r}=role;return {...r,...(r.thisWayAtTest&&qualifies&&{thisWayAward:true})};};
export const safeGuidePreflight=(room,p=room.expedition?.procedure)=>!!p?.roles.some(r=>r.task==='normalRoute'&&r.tier===undefined&&cardBy(room,r.hero)&&dualRoleEligible(room,r,'backOnTrack'));
const trialOf=r=>({faces:r.faces,total:r.total,tier:r.tier,...(r.weatherBanes&&{weatherBanes:r.weatherBanes})});
function resolveRole(room,p,a,random,tierOverride,fixedFaces,privateNoRoll=false){
 if(trackAwaiting(a))return null;
 const card=cardBy(room,a.hero),mode=room.expedition?.day?.mode??2;
 const effects=procedureEffects(p,mode);
 let faces,total,tier,weatherBanes=0;
 if(tierOverride!==undefined)tier=tierOverride;
 else if(!travelTasks[a.task].stats.length)tier=3;
 else{
  const stat=card.crow[a.stat];if(!Number.isFinite(stat))return null;
  const sources=[a.edge,mode===1?1:mode===3?-1:0,privateNoRoll?0:miasmaEdgeCount(card.crow)];
  const edge=sum(sources);
  const weather=room.weather?.enabled?weatherAt(room.weather,vttCalendarMinute(room.calendar),room.calendar?.climate)?.current:null;
  weatherBanes=crowsWeatherRoleBanes(weather,taskGroup(a.task));
  const modifier=stat+a.modifier+(effects.support[a.hero]??0);
  // PT3 caps edges and banes separately before cancellation. In weather,
  // keep every existing source separate so a third edge cannot cancel a double bane.
  const edges=weatherBanes?sources.reduce((n,x)=>n+Math.max(0,x),0):Math.max(0,edge);
  const banes=weatherBanes?sources.reduce((n,x)=>n+Math.max(0,-x),weatherBanes):Math.max(0,-edge);
  const {rollModifier,tierShift}=crowConditionRoll(card.crow,{edges,banes,modifier});
  faces=fixedFaces??roll(2,10,random);total=sum(faces)+rollModifier;
  tier=crowAdjustedTier({groups:[{faces}],total},tierShift).tier;
 }
 const next={...a,tier,...(faces&&{faces,total,...(weatherBanes&&{weatherBanes})})};
 if(a.task==='hunt'){
  next.food=tier===1?0:sum(roll(tier===2?1:3,6,random));
  next.parts=tier===3?sum(roll(1,6,random)):0;
 }
 return next;
}
// On a subsequent day, the actual Guide task is only Back on Track.
// Retain the guest's role intent and projected planning values; a private
// Mind test is the actual rules result. A risky intent already supplied
// hidden dice, so reuse those faces rather than rolling twice. The hidden
// roll for a no-roll intent must not mutate public condition resources.
function resolveNavigationCheck(room,p,random,guide=p.roles.find(a=>taskGroup(a.task)==='guide'&&a.tier!==undefined&&cardBy(room,a.hero))){
 const n=navigationFor(room);
 if(!n?.lost||n.sinceSerial>=p.serial||n.recovery?.serial===p.serial||!guide||room.expedition?.day?.spent||room.dungeon)return room;
 const trial=guide.task==='backOnTrack'?guide:resolveRole(room,p,{hero:guide.hero,task:'backOnTrack',stat:'mind',targets:[],targetText:'',modifier:guide.modifier,edge:guide.edge},random,undefined,guide.faces,!guide.faces);
 if(!trial?.faces||!trial.tier)return room;
 return commitNavigationTrial(room,p,guide.hero,trial);
}
function commitNavigationTrial(room,p,hero,trial,frozen=false){
 const n=navigationFor(room);if(!n||(!n.lost&&!frozen)||n.sinceSerial>=p.serial||n.recovery?.serial===p.serial)return room;
 const recovery={serial:p.serial,hero,tier:trial.tier,faces:trial.faces,total:trial.total};
 const changed=withNavigation(room,{...n,recovery});
 const settled=n.lost&&trial.tier===3?recoverNavigation(changed,changed.expedition.navigation,'start'):changed;
 // The actual guide result is strictly GM-only, including the dice.
 return restEvent(settled,'roll','Восстановить ориентировку · '+['','I','II','III'][trial.tier],'Back on track · '+['','I','II','III'][trial.tier],'gm',[rollRecord(2,10,trial.faces,trial.total-sum(trial.faces))]);
}
const itemKind=row=>{
 const k=row.gear?.itemId??row.gear?.catalogue;
 if(k==='crow-pt3-item-ration'||k==='crow-pt3-item-hearty-ration'||['Ration','Hearty ration','Hearty Ration','Рацион','Паёк','Паек','Сытный рацион','Сытный паёк','Сытный паек'].includes(k))return 'food';
 if(k==='crow-pt3-item-animal-feed'||k==='Animal feed'||k==='Animal Feed')return 'feed';
 if(row.name==='gc'&&row.containedIn||isLooseCrowGold(row))return 'gold';
};
const petSize=s=>s==='Large'?2:s==='Huge'?4:s==='Holy Shit'?8:1;
function campMembers(room){
 const cards=activeCards(room),heroes=new Set(cards.map(c=>c.id));
 const typed=(room.roster?.pets??[]).filter(p=>heroes.has(p.heroId)&&!p.stashId).map(p=>({id:p.id,name:p.label||crowsPetCatalog[p.type]?.name?.ru||p.type,owner:p.heroId,need:petSize(crowsPetCatalog[p.type]?.size),typed:true,stamina:p.stamina,maxStamina:crowsPetCatalog[p.type]?.stamina??p.stamina}));
 const legacy=(room.expedition?.assets??[]).filter(p=>heroes.has(p.holder)&&['pet','horse'].includes(p.kind)&&!typed.some(t=>t.id===p.id)).map(p=>({id:p.id,name:p.name,owner:p.holder,need:p.kind==='horse'?2:1,typed:false}));
 return {cards,pets:[...typed,...legacy]};
}
// Allocate exact quantities from the live carried party inventory. No mutation,
// no private stash or reserved pet cargo, and never rely on user-facing labels.

const effectiveTiers=p=>{
 const records=p.camp.resist,tier=Object.fromEntries(Object.entries(records).map(([id,x])=>[id,x.tier])),used=new Set();
 let changed=true;
 while(changed){changed=false;for(const [id,x] of Object.entries(records))if(tier[id]===3&&x.aid&&tier[x.aid]&&!used.has(id)){used.add(id);tier[x.aid]=Math.min(3,tier[x.aid]+1);changed=true;}}
 return tier;
};
const effectiveTier=(p,hero)=>effectiveTiers(p)[hero]??0;
function dropInvalidAids(p){
 const tiers=effectiveTiers(p);p.camp.resist=Object.fromEntries(Object.entries(p.camp.resist).map(([id,r])=>{if(!r.aid||tiers[id]===3&&p.camp.resist[r.aid])return [id,r];const {aid:_,...next}=r;return [id,next];}));
}
const remainingItems=room=>crowCarriedInventory(room.inventory,room.roster)?.entries??[];
// Use only unambiguous ordinary catalogue stock in occupied backpack slots.
// Custom/heirloom/magical items and currency containers are never guessed.
// The Ref may choose the ordinary wound rather than destroy the proposed item.
function mundaneRows(room,c,already=[]){
 const ids=new Set(Object.entries(c.crow).filter(([key])=>/^slotEntry(10|[1-9])$/.test(key)).map(([,id])=>id));
 return remainingItems(room).flatMap(row=>{
  if(row.holder!==c.id||!ids.has(row.id)||row.containedIn||row.cardId||row.gear?.usageDice!==undefined||(c.crow.wornItems?.[row.id]??0)>0)return [];
  const item=crowPT3BaseItemById(row.gear?.itemId);
  if(!item||!['gear','weapon','shield','armor','ammunition','supply','light','materials'].includes(item.kind))return [];
  const quantity=row.quantity-already.reduce((n,x)=>n+(x.id===row.id?x.quantity:0),0);
  return quantity>0?[{id:row.id,name:row.name,quantity}]:[];
 });
}

// A repair is tied to a carried, single-instance armor or shield with a known
// catalogue AD. Unidentified/custom caps and other owners' property are not
// guessed or implicitly repaired.
const repairChoices=(room,hero)=>remainingItems(room).flatMap(row=>{
 const cap=crowEquipment(row.gear)?.defense,current=row.gear?.defenseRemaining??cap;
 return row.holder===hero&&row.quantity===1&&!row.containedIn&&Number.isInteger(cap)&&Number.isInteger(current)&&current<cap&&current>=0?[{id:row.id,name:row.name,current,max:cap}]:[];
});
const countWounds=c=>Array.from({length:10},(_,i)=>c.crow['wound'+(i+1)]).filter(Boolean).length;
// The pending-target check and the write path must agree: a target reserved
// by another active tender is not selectable, even if they cannot recover.
const tendTargetReserved=(p,ids,actor,target)=>Object.entries(p.camp.activityTarget??{}).some(([hero,selected])=>hero!==actor&&ids.has(hero)&&p.camp.activities[hero]==='tend'&&selected===target);
const dayStamp=calendar=>calendar?.date&&vttCalendarMinute({mode:'date',date:calendar.date});

function lodgingOptions(room,c,visit=activeCrowVillage(room)){
 if(!visit)return [];
 const b=visit.site.buildings,opts=[];
 if(b.some(x=>x.type==='inn'))opts.push('inn');
 if(!c.crow.hirelingProfile&&c.crow.miasmaPermanent!==1){
  if(visit.site.kind==='village'&&c.crow.villageId===visit.noteId)opts.push('home');
  if(b.some(x=>x.type==='crowsGuild'))opts.push('guild');
 }
 return opts;
}
export function campPreview(room,p=baseProcedure(room)){
 const members=campMembers(room),activeRest=p.rest&&p.rest.phase!=='draft',cards=activeRest?members.cards.filter(c=>p.rest.members.includes(c.id)):members.cards,pets=activeRest?members.pets.filter(c=>p.rest.pets.includes(c.id)):members.pets,ids=new Set(cards.map(x=>x.id)),effects=navigationalEffects(room,p);
 const carriedEntries=crowCarriedInventory(room.inventory,room.roster)?.entries??[];
 const carried=carriedEntries.filter(r=>r.quantity>0&&ids.has(r.holder)&&['food','feed'].includes(itemKind(r)));
 carried.push(...cards.flatMap(c=>crowGoldRows(room,c.id)));
 const remaining=new Map(carried.map(r=>[r.id,r.quantity]));let fresh=effects.food;
 const freshByHero=new Map(p.roles.filter(a=>a.tier!==undefined).map(a=>[a.hero,Math.max(0,(a.task==='forage'?1:a.task==='hunt'?a.food??0:0)-(a.claimed??0))]));
 const debit=[];
 const allocate=(kind,qty,owner,strict=true)=>{
  let left=qty;const found=[];
  const rows=carried.filter(r=>itemKind(r)===kind&&(!strict||r.holder===owner)).sort((a,b)=>Number(b.holder===owner)-Number(a.holder===owner));
  for(const r of rows){const amount=Math.min(left,remaining.get(r.id)??0);if(amount){left-=amount;remaining.set(r.id,remaining.get(r.id)-amount);found.push({id:r.id,owner:r.holder,quantity:amount,kind});}if(!left)break;}
  if(left){for(const x of found)remaining.set(x.id,remaining.get(x.id)+x.quantity);return {ok:false,used:[]};}
  debit.push(...found);return {ok:true,used:found};
 };
 const visit=activeCrowVillage(room);
 const heroRows=cards.map(c=>{
  const lodgings=lodgingOptions(room,c,visit),reservation=p.camp.lodging?.[c.id],lodging=reservation?.visitId===visit?.id&&lodgings.includes(reservation?.kind)?reservation.kind:undefined,paid=!!visit&&!!p.lodgingPaid?.[visit.id]?.includes(c.id);
  const choice=p.camp.food[c.id]??p.camp.foodDefault??'stock',half=crowOwnedTraits(c.crow).some(t=>t.id==='trait-leverage-8'),ravenous=p.camp.miasma&&hasMiasma(c.crow,2),fullRation=p.camp.fullRation?.[c.id]===true,needUnits=ravenous?4:half&&!fullRation?1:2,need=needUnits/2;
  let food=0,provided=0,ok=false,used=[];
  const pay=(!activeRest&&lodging==='inn'&&!paid)?allocate('gold',5,c.id):{ok:true,used:[]};
  const lodgingInvalid=!!reservation&&(!lodging||!pay.ok||p.camp.outdoors);
  const old=p.dayFood?.[c.id]??(p.dayMeals?.includes(c.id)?{stock:0,fresh:0,provided:Math.max(2,needUnits),hearty:0}:{stock:0,fresh:0,provided:0,hearty:0});
  const meal={...old};
  const total=()=>meal.stock+meal.fresh+meal.provided;
  const fullSize=r=>room.inventory?.entries.find(x=>x.id===r.id)?.quantity??r.quantity;
  const allStock=carried.filter(r=>r.holder===c.id&&itemKind(r)==='food');
  const stock=allStock.filter(r=>needUnits!==1||fullSize(r)<=500);
  const hearty=r=>crowRationKind(r)==='hearty';
  const stockUnits=type=>stock.filter(r=>hearty(r)===(type==='hearty')).reduce((n,r)=>n+rationUnits(r),0);
  const preference=p.camp.rationPreference?.[c.id]??'normal';
  const freshUnits=(freshByHero.get(c.id)??0)*2;
  let rationChoices=[];
  const canFullRation=!activeRest&&half&&!ravenous&&choice==='stock'&&(fullRation||total()+freshUnits+allStock.reduce((n,r)=>n+Math.min(4,rationUnits(r)),0)>=2)&&old.provided<2;
  if(activeRest){ok=p.rest.fed.includes(c.id);}
  else{
   if(lodging==='inn'&&pay.ok&&!p.dayInnMeals?.includes(c.id))meal.provided=Math.min(4-total(),2)+meal.provided;
   if(choice==='equivalent'&&total()<needUnits)meal.provided+=Math.max(2,needUnits)-total();
   let left=Math.max(0,needUnits-total());
   if(choice==='stock'&&left&&stockUnits('hearty')&&(freshUnits||stockUnits('normal')))rationChoices=['normal','hearty'];
   if(choice==='stock'&&left&&stockUnits('hearty')+stockUnits('normal')+freshUnits>=left){
    const before={...meal};
    const takeStock=type=>{
     for(const row of stock.filter(r=>hearty(r)===(type==='hearty'))){
      const available=rationUnits(row),n=fullSize(row)>500?Math.min(left-left%2,available):Math.min(left,available);if(!n)continue;left-=n;meal.stock+=n;if(type==='hearty')meal.hearty+=n;
      used.push({id:row.id,owner:c.id,quantity:Math.ceil(n/2),kind:'food',...(n%2||type==='hearty'||row.rationUnits?{halfUnits:n,rationType:type}:{})});if(!left)break;
     }
    };
    if(preference==='hearty')takeStock('hearty');
    let takeFresh=Math.min(left,freshUnits);if(takeFresh%2&&!canStoreFreshHalf(room,c.id))takeFresh--;left-=takeFresh;meal.fresh+=takeFresh;food=takeFresh/2;fresh-=Math.ceil(food);
    takeStock('normal');if(preference!=='hearty')takeStock('hearty');
    if(left){Object.assign(meal,before);fresh+=Math.ceil(food);food=0;used=[];}else debit.push(...used);
   }
   ok=total()>=needUnits;
  }
  provided=meal.provided/2;
  const activity=p.camp.activities[c.id]??'none',activityTarget=p.camp.activityTarget?.[c.id],choices=repairChoices(room,c.id);
  const foodOk=ok,watchHours=activity==='goodSleep'?0:(p.camp.watchHours?.[c.id]??(activity==='watch'?2:0));
  const sleep=Math.min(p.camp.sleep,Math.max(0,p.camp.hours-watchHours));
  const magicBlocked=crowRestBlocked(c.crow)||activeRest&&p.rest.magicBlocked?.includes(c.id)===true;ok=foodOk&&sleep>=4&&!magicBlocked;
  const ordinary=[];for(let i=1;i<=10;i++)if(c.crow['wound'+i]===1)ordinary.push(i);
  const selectedWound=p.camp.wounds[c.id],wound=ordinary.includes(selectedWound)?selectedWound:ordinary[0]??0;
  const healTwo=p.camp.miasma&&hasMiasma(c.crow,5);
  const selectedWound2=p.camp.miasmaWound2?.[c.id],wound2=healTwo?(ordinary.includes(selectedWound2)&&selectedWound2!==wound?selectedWound2:ordinary.find(n=>n!==wound)??0):0;
  return {id:c.id,name:c.name,choice,need,ok,foodOk,...(magicBlocked&&{magicBlocked:true}),lodgings,lodging:reservation?.kind??'',lodgingVisit:visit?.id,lodgingPaid:paid,lodgingInvalid,lodgingGold:pay.used.reduce((n,x)=>n+x.quantity,0),activity,activityTarget,meal,half,planEligible:ok&&p.camp.hours>=6&&p.camp.sleep>=4,fullRation,canFullRation,preference,rationChoices,repairChoices:choices,harvestChoices:harvestChoices(room,p,c.id,ids),watchHours,sleep,food,provided,used,ordinary,wound,wound2,healTwo,stamina:c.crow.stamina,maxStamina:c.crow.maxStamina,effort:c.crow.effort,maxEffort:c.crow.maxEffort,hireling:!!c.crow.hirelingProfile,cruelty:c.crow.cruelty??0,miasmaMask:c.crow.miasmaMask??0,miasmaPermanent:c.crow.miasmaPermanent===1,miasmaEdges:c.crow.miasmaEdges??0,miasmaJealousOf:c.crow.miasmaJealousOf};
 });
 // Tend Wounds gives a second wound removal, not an extra bonus stacked
 // onto another 'two instead of one' condition. Both actors must finish.
 for(const row of heroRows){
  if(row.activity==='harvest')row.harvest=row.ok&&!row.hireling&&!row.miasmaPermanent&&p.camp.hours>row.sleep?row.harvestChoices.find(x=>x.id===row.activityTarget):undefined;
  if(row.activity==='repair')row.repair= row.ok&&!row.hireling&&p.camp.hours>row.sleep?row.repairChoices.find(x=>x.id===row.activityTarget):undefined;
  if(row.activity==='tend'&&row.ok&&!row.hireling&&p.camp.hours>row.sleep){
   const target=heroRows.find(h=>h.id===row.activityTarget&&h.id!==row.id&&h.ok);
   if(target&&countWounds(cardBy(room,target.id))>=2&&!target.tendedBy){
    target.tendedBy=row.id;row.tendApplied=true;row.tendExtra=Number(target.ordinary.length>1&&!target.healTwo);target.healTwo=true;
    const w=p.camp.miasmaWound2?.[target.id];target.wound2=target.ordinary.includes(w)&&w!==target.wound?w:target.ordinary.find(n=>n!==target.wound)??0;
   }
  }
 }
 for(const h of heroRows){
  const available=h.ordinary.filter(n=>n!==h.wound&&n!==h.wound2);
  const chosen=(p.camp.heartyWounds?.[h.id]??[]).filter(n=>available.includes(n));
  h.heartyWounds=h.ok?[...chosen,...available.filter(n=>!chosen.includes(n))].slice(0,Math.floor(h.meal.hearty/2)):[];
  const mealDay=p.dayFoodDay??(room.expedition?.clock?dayStamp(room.calendar):undefined);
  const priorFood=Number.isFinite(mealDay)&&p.last?.dailyFoodDay===mealDay?p.last.dailyFood?.[h.id]??0:0;
  h.recoveryBreakdown=recoveryCounts(cardBy(room,h.id),h,priorFood+h.meal.stock+h.meal.fresh+h.meal.provided,p.camp.hours>=6&&p.camp.sleep>=4);
  h.recoveryWounds=recoveryTotal(h.recoveryBreakdown);
 }
 // Only a selected, feasible activity needs preparation. Default rest, or a
 // member who cannot recover, never waits for a new acknowledgment. A GM may
 // deliberately clear the activity in the draft; ordinary confirmation must
 // not silently discard a player's pending choice.
 if(p.rest?.phase==='draft')for(const row of heroRows){
  if(row.activity==='craft'){
   row.craftChoice=p.camp.craftChoice?.[row.id]??'';row.craftSurplus=p.camp.craftSurplus?.[row.id]===true;
   const availability=craftAvailability(room,p,row.id,new Set(heroRows.filter(h=>h.ok&&p.camp.hours>h.sleep).map(h=>h.id)));
   row.craftChoices=availability.choices;row.craftUnavailable=availability.unavailable;
   if(row.ok&&!row.hireling&&p.camp.hours>row.sleep&&!row.craftChoices.some(o=>o.key===row.craftChoice))row.activityPending=true;
  }
  if(!row.ok||row.hireling||p.camp.hours<=row.sleep)continue;
  if(row.activity==='harvest'&&!row.harvest&&(row.harvestChoices.length||row.activityTarget))row.activityPending=true;
  if(row.activity==='repair'&&!row.repair&&row.repairChoices.length)row.activityPending=true;
  if(row.activity==='tend'&&!row.tendApplied&&heroRows.some(h=>h.id!==row.id&&h.ok&&!tendTargetReserved(p,ids,row.id,h.id)&&countWounds(cardBy(room,h.id))>=2))row.activityPending=true;
 }
 const petRows=pets.map(pet=>{const forage=p.camp.feed==='forage'&&p.camp.outdoors;const res=activeRest?{ok:p.rest.petFed.includes(pet.id),used:[]}:forage||p.dayPetMeals?.includes(pet.id)?{ok:true,used:[]}:allocate('feed',pet.need,pet.owner);return {...pet,forage,ok:res.ok,used:res.used};});
 const wages=cards.filter(c=>c.crow.hirelingProfile&&!villagePrepaid(room,c.id)).map(c=>{
  const amount=hirelingWage(c.crow.hirelingProfile),payer=p.camp.wages[c.id]??'',manual=payer==='manual',valid=cards.some(h=>h.id===payer&&!h.crow.hirelingProfile);
  const res={ok:false,used:[]};
  const available=carried.filter(r=>itemKind(r)==='gold'&&r.holder===payer).reduce((s,r)=>s+r.quantity,0);
  return {id:c.id,name:c.name,amount,payer,manual,available,ok:valid&&available>=amount,used:res.used};
 });
 const eligible=heroRows.filter(h=>h.ok&&!h.miasmaPermanent),miasmaEffects=[];
 let needMiasma=p.camp.miasma&&eligible.some(h=>!p.camp.resist[h.id]&&restChoice(p,'miasma:'+h.id).enabled);
 if(p.camp.miasma)for(const h of eligible){
  const rr=p.camp.resist[h.id],effective=effectiveTier(p,h.id);
  if(!rr)continue;
  h.effectiveTier=effective;
  if(effective!==1)continue;
  const pair=miasmaPair(rr.effect),c=cardBy(room,h.id);
  if(rr.effectSkipped)continue;
  if(!rr.ack||!rr.effect){needMiasma=true;continue;}
  if(pair===7&&rr.choice!=='npc'){needMiasma=true;continue;}
  if(pair===3){
   if(rr.choice==='destroy'){
    const selected=mundaneRows(room,c,debit).find(x=>x.id===rr.item);
    if(!selected){needMiasma=true;continue;}
    debit.push({id:selected.id,owner:h.id,quantity:1,kind:'destroy'});
   }else if(rr.choice!=='wound'||!Array.from({length:10},(_,i)=>i+1).some(n=>!c.crow['wound'+n]||n===h.wound||n===h.wound2||h.heartyWounds.includes(n)||c.crow['wound'+n]===3||c.crow['wound'+n]===2&&h.meal.stock+h.meal.fresh+h.meal.provided>=2)){needMiasma=true;continue;}
  }
  if(pair===4&&(!rr.target||rr.target===h.id||!(room.heroCards??[]).some(x=>x.id===rr.target&&x.crow&&!x.archived&&!x.crow.hirelingProfile&&x.crow.miasmaPermanent!==1))){needMiasma=true;continue;}
  miasmaEffects.push({id:h.id,pair,effect:rr.effect,choice:rr.choice,target:rr.target,item:rr.item});
 }
 if(p.camp.miasma)for(const h of eligible)if(effectiveTier(p,h.id)===1&&miasmaPair(p.camp.resist[h.id]?.effect)===3){
   h.mundane=mundaneRows(room,cardBy(room,h.id),debit.filter(d=>d.kind!=='destroy'||d.owner!==h.id));
 }
 const miasmaValidWounds=heroRows.every(h=>!h.ok||(!h.wound||h.ordinary.includes(h.wound))&&(!h.wound2||h.wound2!==h.wound&&h.ordinary.includes(h.wound2))&&(!h.healTwo||h.ordinary.length<2||h.wound&&h.wound2));
 needMiasma=!!needMiasma||!miasmaValidWounds;
 const travelChecks=p.checks.filter(c=>c.kind==='travel'),campChecks=p.checks.filter(c=>c.kind==='camp');
 const shelterChecks=p.checks.filter(c=>c.kind==='shelter');
 const checksReady=travelChecks.length>=effects.travelChecks&&travelChecks.every(c=>c.done)&&(!effects.shelter||shelterChecks.length===1&&shelterChecks[0].done)&&(!p.camp.outdoors||campChecks.length>=effects.campChecks&&campChecks.every(c=>c.done));
 const enough=true;
 const timing=p.camp.hours>=6&&p.camp.sleep>=4;
 const stationary=(room.expedition?.day?.spent??0)===0&&p.roles.length===0&&travelChecks.length===0;
 const travelReady=stationary||travelChecks.length>=effects.travelChecks&&travelChecks.every(c=>c.done);
 const minute=room.calendar?.mode==='date-time'&&room.expedition?.clock?vttCalendarMinute(room.calendar):undefined;
 const priorUseful=!!p.last&&(Number.isInteger(p.last.elapsed)||p.last.endedAt!==undefined||p.last.rested>0);
 const trackedDT=!!room.dungeon&&p.last?.dungeonRest?.id===room.dungeon.id,threeDT=trackedDT&&room.dungeonClock.turn-p.last.dungeonRest.turn>=3;
 const cooldown=threeDT?0:priorUseful&&minute!==undefined&&p.last?.endedAt!==undefined?Math.max(0,360-(minute-p.last.endedAt)):0;
 // No manufactured hours in date-only/off mode. A date at least two days
 // later proves six hours; otherwise the Ref can attest six hours or 3 DT.
 const currentDay=room.expedition?.clock?dayStamp(room.calendar):undefined,endedDay=p.last?.endedDay??(p.last?.endedAt!==undefined?Math.floor(p.last.endedAt/1440)*1440:undefined);
 const cooldownUnknown=!threeDT&&priorUseful&&(minute===undefined||p.last.endedAt===undefined)&&!(currentDay!==undefined&&endedDay!==undefined&&currentDay-endedDay>=2880);
 const plan=deriveRestPlan(room,p,heroRows);
 const pendingMiasma=pendingMiasmaIds(p,heroRows);
 const pendingTrack=pendingTrackedAfterTravel(room,p);
 const ready=p.rest?.phase==='draft'&&!p.miasmaEvent&&!!cards.length&&timing&&(room.dungeon?!room.dungeon.encounters.length&&room.battleScene?.status!=='active':travelReady&&allRolesResolved(p,room)&&!pendingTrack)&&heroRows.every(h=>!h.lodgingInvalid&&!h.activityPending)&&heroRows.some(h=>!h.magicBlocked);
 return {heroRows,harvestCandidates:harvestCandidates(room),petRows,wages,debit:activeRest?[...p.rest.debit,...debit]:debit,miasmaEffects,fresh,checksReady:!!room.dungeon||travelReady,dungeonCooldownTracked:trackedDT&&!cooldownUnknown,enough,timing,cooldown,cooldownUnknown,needMiasma,plan,pendingMiasma,
 ...(!room.dungeon&&pendingTrack&&{trackPending:true}),lastInterrupted:p.interrupted,eventIndex:p.rest?.eventIndex,canContinue:p.rest?.phase==='event',
 wagePending:(p.last?.wagePending??[]).map(w=>({...w,payers:cards.filter(c=>!c.crow.hirelingProfile).map(c=>({id:c.id,name:c.name,available:carried.filter(r=>itemKind(r)==='gold'&&r.holder===c.id).reduce((n,r)=>n+r.quantity,0)})),name:room.heroCards.find(c=>c.id===w.id)?.name??'NPC',available:carried.filter(r=>itemKind(r)==='gold'&&r.holder===w.payer).reduce((n,r)=>n+r.quantity,0),ok:!!w.payer&&w.payer!=='manual'&&carried.filter(r=>itemKind(r)==='gold'&&r.holder===w.payer).reduce((n,r)=>n+r.quantity,0)>=w.amount})),
 miasmaDamage:p.miasmaEvent&&(()=>{const c=cardBy(room,p.miasmaEvent.hero);if(!c)return undefined;const stamina=Math.min(p.miasmaEvent.amount,c.crow.stamina);const empty=Array.from({length:10},(_,i)=>i+1).filter(n=>!c.crow['wound'+n]);return {...p.miasmaEvent,name:c.name,stamina,empty,needed:Math.min(empty.length,p.miasmaEvent.amount-stamina),lethal:empty.length<=p.miasmaEvent.amount-stamina};})(),
 canConfirm:ready&&((!cooldown&&!cooldownUnknown)||p.camp.afterThreeDT===true&&!(trackedDT&&!cooldownUnknown)),
 canConfirmWithTimeAttestation:ready&&cooldownUnknown};
}
function spentStock(room,preview){
 if(!room.inventory)return room.inventory;
 const totals=new Map(),food=new Map();for(const d of preview.debit){
  if(d.kind==='food')food.set(d.id,(food.get(d.id)??0)+debitAmount(d)*2);
  else totals.set(d.id,(totals.get(d.id)??0)+d.quantity);
 }
 const carried=new Map((crowCarriedInventory(room.inventory,room.roster)?.entries??[]).map(r=>[r.id,r.quantity]));
 const entries=room.inventory.entries.map(row=>food.has(row.id)?consumeRationUnits(row,food.get(row.id),carried.get(row.id)??0):row);
 if(entries.some(x=>!x))return null;
 return spendCrowStock({...room.inventory,entries},totals);
}
function canStoreFreshHalf(room,hero){
 const inventory=room.inventory??{version:1,entries:[],receipts:[]},stores=room.expedition.stores??[];
 const card=room.heroCards.find(c=>c.id===hero);
 const stock=crowCarriedInventory(inventory,room.roster).entries.filter(r=>r.holder===hero);
 const row={id:'fresh-half-preview',holder:hero,quantity:1,gear:{width:1,stack:6,itemId:'crow-pt3-item-ration'}};
 if(stock.some(r=>r.gear?.itemId===row.gear.itemId&&r.quantity>0&&r.quantity<6&&!r.cardId&&!r.xpFindId&&!r.treasureFind&&!r.dungeonFind&&inventory.entries.find(x=>x.id===r.id)?.quantity===r.quantity&&crowPlacement(card.crow,stock).anchors.get(r.id)?.startsWith('pack:')))return true;
 return !!crowAvailablePlaces(card.crow,stock,row).length||stores.some(s=>!s.owner&&!s.home&&!s.thrownWeapons&&stashHere(room,s))||occupiedSharedStashCount(room.expedition,inventory,room.roster)<MAX_SHARED_STASHES;
}
function storeFreshHalf(room,hero){
 let inventory=room.inventory??{version:1,entries:[],receipts:[]},stores=room.expedition.stores??[];
 const card=room.heroCards.find(c=>c.id===hero);
 const stock=()=>crowCarriedInventory(inventory,room.roster).entries.filter(r=>r.holder===hero);
 const row={id:crypto.randomUUID(),holder:hero,name:'Ration',quantity:1,rationUnits:[1],gear:{width:1,stack:6,itemId:'crow-pt3-item-ration',catalogue:'Ration'}};
 for(const r of stock()){
  if(r.gear?.itemId!==row.gear.itemId||r.quantity>=6||!r.quantity||r.cardId||r.xpFindId||r.treasureFind||r.dungeonFind||inventory.entries.find(x=>x.id===r.id)?.quantity!==r.quantity)continue;
  const at=crowPlacement(card.crow,stock()).anchors.get(r.id);if(!at||at.startsWith('hand:'))continue;
  return {...room,inventory:{...inventory,entries:inventory.entries.map(x=>x.id===r.id?{...x,quantity:x.quantity+1,rationUnits:[...(x.rationUnits??Array(x.quantity).fill(2)),1]}:x)}};
 }
 const places=crowAvailablePlaces(card.crow,stock(),row);
 if(places.length)return {...room,inventory:{...inventory,entries:[...inventory.entries,row]},heroCards:room.heroCards.map(c=>c===card?{...c,crow:setCrowPlace(c.crow,row.id,places[0]),revision:c.revision+1}:c)};
 let stash=stores.find(s=>!s.owner&&!s.home&&!s.thrownWeapons&&stashHere(room,s));
 if(!stash){if(occupiedSharedStashCount(room.expedition,inventory,room.roster)>=MAX_SHARED_STASHES)return null;stash={id:crypto.randomUUID(),owner:'',name:'Рационы',location:{...room.state.position}};stores=[...stores,stash];}
 return {...room,inventory:{...inventory,entries:[...inventory.entries,{...row,holder:stash.id}]},expedition:{...room.expedition,stores}};
}
const addWound=(crow,type)=>{for(let i=1;i<=10;i++)if(!crow['wound'+i]){crow['wound'+i]=type;return true;}return false;};
function restoreCard(card,row,camp,p){
 const crow={...card.crow};
 if(row.priorHunger)addWound(crow,2);
 if(row.ok){
  // Expire the previous extra point at this completed rest. It is not
  // included in maxEffort and may be earned again, including in the Miasma.
  delete crow.restEffort;
  if(row.activity==='goodSleep'&&!row.hireling)crow.restEffort=1;
  for(let i=1;i<=10;i++)if(crow['wound'+i]===3||crow['wound'+i]===2&&row.dailyFood>=2)crow['wound'+i]=0;
  if(row.wound&&crow['wound'+row.wound]===1)crow['wound'+row.wound]=0;
  else if(row.wound&&row.ordinary.length)return null;
  if(row.wound2&&crow['wound'+row.wound2]===1)crow['wound'+row.wound2]=0;
  for(const n of row.heartyWounds)if(crow['wound'+n]===1)crow['wound'+n]=0;
  if(row.settleDay&&row.dailyFood<2)addWound(crow,2);
  if(Number.isFinite(crow.maxStamina))crow.stamina=crow.maxStamina;
  if((!camp.miasma||crow.miasmaPermanent===1)&&Number.isFinite(crow.maxEffort))crow.effort=crow.maxEffort;
  if(!crow.hirelingProfile&&Number.isSafeInteger(crow.xp)){crow.restedXP=crow.xp;if(crow.level===undefined&&crow.xp<100)crow.level=1;}
  const rr=camp.resist[row.id];
  if(rr?.spentEdge){delete crow.miasmaEdges;crow.miasmaMask=Number(crow.miasmaMask??0)&~miasmaBit(3);}
  const tier=effectiveTier(p,row.id);
  if(!camp.miasma)crow.cruelty=0;
  else if(crow.miasmaPermanent!==1&&tier===1){
   crow.cruelty=Math.min(20,(crow.cruelty??0)+1);
   const pair=rr.effectSkipped?0:miasmaPair(rr.effect);
   if(pair===7){
    crow.miasmaPermanent=1;crow.cruelty=0;
    // PT3 p.28 says expertise uses return; p.7 defines shared Effort
    // as their only consumption counter. No second resource is invented.
    if(Number.isFinite(crow.maxEffort))crow.effort=crow.maxEffort;
   }else if(pair){
    crow.miasmaMask=Number(crow.miasmaMask??0)|miasmaBit(pair);
    if(pair===3){crow.miasmaEdges=Number(crow.miasmaEdges??0)|1;if(rr.choice==='wound'&&!addWound(crow,1))return null;}
    if(pair===4)crow.miasmaJealousOf=rr.target;
   }
  }else if(crow.miasmaPermanent!==1&&tier===3&&!rr?.aid)crow.cruelty=0;
  normalizeMiasma(crow,!camp.miasma);
 }else{
  if(row.dailyFood>=2){for(let i=1;i<=10;i++)if(crow['wound'+i]===2)crow['wound'+i]=0;}else if(row.settleDay)addWound(crow,2);
  addWound(crow,3);
 }
 return JSON.stringify(crow)===JSON.stringify(card.crow)?card:{...card,crow,revision:card.revision+1};
}
// R4. Only plan settings are persisted before the master confirms. Once
// started, the authoritative snapshot retains the consumed food and members;
// subsequent recovery never re-allocates or re-debits those provisions.
const restChoice=(p,key)=>p.rest?.plan[key]??{enabled:true,audience:'master'};
function deriveRestPlan(room,p,rows=campMembers(room).cards.map(c=>({id:c.id,miasmaPermanent:c.crow.miasmaPermanent===1}))){
 const e=navigationalEffects(room,p),plan=[];
 const push=(key,kind,extra={})=>plan.push({key,kind,...restChoice(p,key),...extra});
 function event(key,kind){
  push(key,kind);
  push(key+':category','category',{conditional:true});
  push(key+':detail','detail',{conditional:true});
 }
 if(room.dungeon)push('camp:0','camp');
 else if(e.shelter)push('shelter','shelter');
 if(!room.dungeon&&p.camp.outdoors)for(let i=0;i<e.campChecks;i++)event('camp:'+i,'camp');
 if(p.camp.miasma)for(const h of rows.filter(x=>!x.miasmaPermanent)){
  const key='miasma:'+h.id;
  push(key,'miasma',{hero:h.id,conditional:true});
  push(key+':effect','effect',{hero:h.id,conditional:true});
 }
 return plan;
}
function pendingMiasmaIds(p,rows){
 if(p.rest?.phase!=='miasma')return [];
 const candidates=rows.filter(h=>h.ok&&!h.miasmaPermanent&&p.camp.resist[h.id]);
 const pending=[];
 for(const h of candidates){
  const rr=p.camp.resist[h.id],tier=effectiveTier(p,h.id);
  if(tier===3&&!rr.ack&&candidates.some(other=>other.id!==h.id&&effectiveTier(p,other.id)<3))pending.push(h.id);
  if(tier===1&&rr.effect&&!rr.effectSkipped&&[3,4,7].includes(miasmaPair(rr.effect))&&!rr.ack)pending.push(h.id);
 }
 return pending;
}
const isRestActive=p=>!!p.rest&&p.rest.phase!=='draft';
const rollRecord=(n,s,faces,modifier=0)=>({formula:n+'d'+s+(modifier?modifier>0?'+'+modifier:String(modifier):''),faces,total:sum(faces)+modifier});
const restEvent=(room,kind,ru,en,visibility='public',rolls=[])=>appendCrowRestEvent(room,{kind,text:{ru,en},visibility,rolls});
const privateRoll=(room,p,k,ru,en,rolls)=>restEvent(room,'roll',ru,en,restChoice(p,k).audience==='all'?'public':'gm',rolls);
function stepRestClock(room,p,minute,finish=false){
 const midpoint=p.camp.hours*30;
 if(room.dungeon&&p.rest.elapsed<midpoint&&minute>=midpoint){
  room=stepRestCalendar(room,p,midpoint);if(!room)return null;
  room=expireDungeonBlessed(expireDungeonRestLights(room),p.rest.members);room=restEvent(room,'encounter','Подземелье · половина отдыха: активный свет и обычное благословение закончились; прочие эффекты хода учесть вручную','Dungeon · halfway through rest: active lights and default blessings expire; adjudicate other turn effects','gm');
 }
 return stepRestCalendar(room,p,minute,finish);
}
function stepRestCalendar(room,p,minute,finish=false){
 const delta=minute-p.rest.elapsed;
 if(delta<0)return null;
 p.rest={...p.rest,elapsed:minute};
 if(room.expedition.clock&&room.calendar&&room.calendar.mode!=='off'){
  const dateOnly=room.calendar.mode==='date';
  const after=dateOnly?(finish&&p.camp.advanceDate!==false?advanceVttCalendar(room.calendar,1,'days'):room.calendar):delta?advanceVttCalendar(room.calendar,delta,'minutes'):room.calendar;
  if(!after)return null;
  if(after!==room.calendar)return {...room,calendar:after,...(room.timedEffects&&{timedEffects:syncVttEffects(room.timedEffects,after)})};
 }
 return room;
}
function restState(room,p){
 return validDayProcedure(p)?{...room,expedition:{...room.expedition,procedure:p},state:nextPlaybackRevision(room.state)}:null;
}
function recordRestKey(p,key){
 p.rest={...p.rest,usedKeys:[...p.rest.usedKeys,key]};
}
function prepareResistance(room,p,h,random,effects){
 const c=cardBy(room,h.id),key='miasma:'+h.id;
 if(!c||!Number.isFinite(c.crow.mind)||!restChoice(p,key).enabled)return room;
 const modifier=c.crow.mind-(c.crow.cruelty??0)+(effects.miasmaSupport[h.id]??0),spentEdge=miasmaEdgeCount(c.crow)>0;
 const condition=crowConditionRoll(c.crow,{modifier,edges:miasmaEdgeCount(c.crow)}),faces=roll(2,10,random),total=sum(faces)+condition.rollModifier,tier=crowAdjustedTier({groups:[{faces}],total},condition.tierShift).tier;
 const row={tier,faces,total,...(spentEdge&&{spentEdge:true}),...(tier===2&&{ack:true})};
 room=privateRoll(room,p,key,'Миазма · '+c.name,'Miasma · '+c.name,[rollRecord(2,10,faces,condition.rollModifier)]);
 p.camp={...p.camp,resist:{...p.camp.resist,[h.id]:row}};
 return room;
}
function advanceMiasma(room,p,random){
 const rows=campPreview(room,p).heroRows;
 const aidPending=rows.filter(h=>h.ok&&effectiveTier(p,h.id)===3&&!p.camp.resist[h.id]?.ack&&rows.some(other=>other.id!==h.id&&other.ok&&[1,2].includes(effectiveTier(p,other.id))));
 if(aidPending.length)return restState(room,p);
 for(const h of rows.filter(h=>h.ok&&effectiveTier(p,h.id)===1)){
  const rr=p.camp.resist[h.id],c=cardBy(room,h.id);
  if(rr.effect||rr.effectSkipped)continue;
  const effectKey='miasma:'+h.id+':effect';let row={...rr};
  if(!restChoice(p,effectKey).enabled)row.effectSkipped=true;
  else{
   const nextCruelty=Math.min(20,Number(c.crow.cruelty??0)+1),mask=Number(c.crow.miasmaMask??0)&~(rr.spentEdge?miasmaBit(3):0);
   const legal=Array.from({length:10},(_,i)=>i+1).filter(face=>miasmaPair(face+nextCruelty)===7||!(mask&miasmaBit(miasmaPair(face+nextCruelty))));
   if(!legal.length)row.effectSkipped=true;
   else{
    // One unbiased draw among the admissible die faces, equivalent to
    // repeated d10 rejection. Record the selected face and modifier.
    const face=legal[Math.min(legal.length-1,Math.floor(random()*legal.length))];
    row.effect=face+nextCruelty;
    room=privateRoll(room,p,effectKey,'Эффект Миазмы · '+c.name,'Miasma effect · '+c.name,[rollRecord(1,10,[face],nextCruelty)]);
    const pair=miasmaPair(row.effect);
    if(pair===4&&!activeCards(room).some(x=>x.id!==h.id&&!x.crow.hirelingProfile&&x.crow.miasmaPermanent!==1)){
     // Jealousy needs another eligible adventurer; leave the outcome for
     // the GM but don't block a lone PC forever or store an invalid target.
     row.effectSkipped=true;delete row.effect;
    }else if(![3,4,7].includes(pair))row.ack=true;
   }
  }
  p.camp={...p.camp,resist:{...p.camp.resist,[h.id]:row}};
 }
 return finishRest(room,p,random);
}
function resumeDungeonAfterRest(room){
 if(!room.dungeon)return room;
 const clock=changeDungeonClock(room.dungeonClock,'next',Date.now(),room.dungeonTurnMinutes??room.dungeonClock.durationMinutes);
 return clock?{...room,dungeonClock:clock}:room;
}
function craftRestCard(room,p,id){
 const h=campPreview(room,p).heroRows.find(x=>x.id===id),c=cardBy(room,id);
 return h&&c&&restoreCard(c,h,p.camp,p);
}
function craftWorkView(room,p,w){
 const c=craftRestCard(room,p,w.hero);
 return {...w,goal:crowCraftRecipe(w.recipe).goal,effort:Math.max(0,(c?.crow.effort??0)-w.rolls.filter(r=>r.effort).length)};
}
function finishRest(room,p,random=Math.random){
 // Only snapshot-fed members can recover. Newly acquired food after the
 // start is not charged implicitly; transfer/recovery is a GM decision.
 const preview=campPreview(room,p);
 if(preview.pendingMiasma.length||preview.needMiasma)return restState(room,p);
 const priorHeroCards=room.heroCards;
 // Half Portions changes the benefits of the rest, not the daily food need.
 // A completed overland day settles food even without a calendar. In a
 // tracked day, accumulate rest meals until midnight; clockless
 // dungeon rests don't invent a date or charge a starvation wound per rest.
 const mealDay=p.dayFoodDay,priorDay=p.last?.dailyFoodDay===mealDay?p.last?.dailyFood??{}:{};
 const knownMeals={...p.dayFood,...Object.fromEntries(preview.heroRows.map(h=>[h.id,h.meal]))};
 const dailyFood={...priorDay,...Object.fromEntries(Object.entries(knownMeals).map(([id,m])=>[id,Math.min(4,(priorDay[id]??0)+m.stock+m.fresh+m.provided)]))};
 const trackedDay=Number.isFinite(mealDay)&&room.expedition.clock;
 const settleDay=trackedDay?dayStamp(room.calendar)>mealDay:!room.dungeon;
 for(const h of preview.heroRows){h.dailyFood=dailyFood[h.id];h.settleDay=settleDay;h.priorHunger=trackedDay&&Number.isFinite(p.last?.dailyFoodDay)&&p.last.dailyFoodDay<mealDay&&p.last.dailyFood?.[h.id]!==undefined&&p.last.dailyFood[h.id]<2;}
 let heroCards=room.heroCards.map(c=>{const row=preview.heroRows.find(x=>x.id===c.id);return row?restoreCard(c,row,p.camp,p):c;});
 if(heroCards.some(c=>!c))return null;
 const destruction=preview.debit.filter(d=>d.kind==='destroy');
 let inventory=spentStock(room,{debit:destruction});if(inventory===null)return null;
 const completed={...room,heroCards:retainCrowEquipment(heroCards,crowCarriedInventory(inventory,room.roster),room.referenceLibrary),inventory};
 if(!p.rest.crafting){
  const work=prepareCraftWork(completed,p,preview.heroRows);
  if(work.length){p.rest={...p.rest,crafting:work};return restState(room,p);}
 }
 if(p.rest.crafting?.some(w=>!w.done))return restState(room,p);
 let crafted=completed;
 const craftResults=new Map();
 for(const w of p.rest.crafting??[]){
  if(w.hero!==w.owner)continue;
  const group=p.rest.crafting.filter(x=>x.owner===w.owner);
  const active=group.filter(x=>!x.skipped);
  const spendable=!w.skipped&&active.every(x=>{
    const actor=crafted.heroCards.find(c=>c.id===x.hero);
    return actor&&craftActorEligible(crafted,x)&&x.rolls.filter(r=>r.effort).length<=(actor.crow.effort??0);
  });
  const result=spendable?applyCraftPoints(crafted,w,active.reduce((n,x)=>n+x.rolls.reduce((a,r)=>a+r.points,0),0)):
    {room:crafted,applied:false,reason:w.skipped?'skipped':'invalid',made:0,progress:w.points,points:0};
  crafted=result.room;
  if(result.applied){
   crafted={...crafted,heroCards:crafted.heroCards.map(c=>{
    const entry=active.find(x=>x.hero===c.id),effort=entry?.rolls.filter(r=>r.effort).length??0;
    const edge=entry?.rolls.some(r=>r.miasma);
    return effort||edge?{...c,revision:c.revision+1,crow:{...(edge?useMiasmaEdges(c.crow):c.crow),effort:c.crow.effort-effort}}:c;
   })};
  }
  for(const x of group){const skipped=x.skipped||w.skipped;craftResults.set(x.hero,{applied:!skipped&&result.applied,craft:{recipe:w.recipe,made:!skipped&&x.hero===w.owner?result.made:0,progress:result.progress,points:skipped?0:x.hero===w.owner?result.points:x.rolls.reduce((n,r)=>n+r.points,0),...(skipped?{reason:'skipped'}:result.reason&&{reason:result.reason})}});}
 }
 heroCards=crafted.heroCards;inventory=crafted.inventory;
 const harvestResults=new Map(),harvestRows=preview.heroRows.filter(h=>h.activity==='harvest');
 if(harvestRows.length){
  let completed=crafted;
  for(const h of harvestRows){
   if(!h.harvest){harvestResults.set(h.id,{applied:false,harvestReason:'invalid'});continue;}
   const result=harvestCorpse(completed,h.id,h.harvest.id,random);
   completed=result.room;
   if(result.applied){
    const {faces,bonus}=result.harvest;
    completed=restEvent(completed,'roll',h.name+' · Разделка: '+result.amount+' частей',h.name+' · Harvest: '+result.amount+' parts','gm',[rollRecord(faces.length,6,faces,bonus)]);
    harvestResults.set(h.id,{applied:true,target:result.target,amount:result.amount,harvest:result.harvest});
   }else harvestResults.set(h.id,{applied:false,harvestReason:result.reason});
  }
  room=completed;heroCards=completed.heroCards;inventory=completed.inventory;
 }
 const activities=preview.heroRows.filter(h=>['goodSleep','repair','tend','seclude','manual','heal','craft','harvest'].includes(h.activity)).map(h=>{
  if(h.activity==='harvest')return {id:h.id,activity:h.activity,...harvestResults.get(h.id)};
  let applied=false,amount,target;
  if(h.activity==='craft')return {id:h.id,activity:h.activity,...(craftResults.get(h.id)??{applied:false})};
  if(h.activity==='goodSleep'){applied=h.ok&&!h.hireling;if(applied)amount=1;}
  if(h.activity==='tend'){applied=!!h.tendApplied;if(applied){target=h.activityTarget;amount=h.tendExtra;}}
  if(h.activity==='seclude')applied=!h.hireling&&!h.magicBlocked&&p.camp.hours>h.sleep;
  if(h.activity==='repair'&&h.repair&&inventory){
   const entry=inventory.entries.find(x=>x.id===h.repair.id&&x.holder===h.id&&x.quantity===1);
   if(entry){const cap=crowEquipment(entry.gear)?.defense;if(cap===h.repair.max){
    inventory={...inventory,entries:inventory.entries.map(x=>x===entry?{...x,gear:{...x.gear,defenseRemaining:cap}}:x)};
    applied=true;target=entry.id;amount=cap-h.repair.current;
   }}
  }
  return {id:h.id,activity:h.activity,applied,...(target&&{target}),...(amount!==undefined&&{amount})};
 });
 for(const c of heroCards)if(preview.heroRows.some(r=>r.id===c.id&&r.ok))inventory=rechargeCrowCarriedSpellbooks(inventory,c,room.roster);
 if(inventory)heroCards=retainCrowEquipment(heroCards,crowCarriedInventory(inventory,room.roster),room.referenceLibrary);
 let roster=room.roster;if(roster)roster={...roster,pets:(roster.pets??[]).map(x=>preview.petRows.some(r=>r.id===x.id&&r.ok)?{...x,stamina:crowsPetCatalog[x.type].stamina}:x)};
 const receiptDebit=[...preview.debit.filter(d=>!['gold','food'].includes(d.kind)),...(p.dayFoodDebits??preview.debit.filter(d=>d.kind==='food')),...(p.dayLodgingDebits??preview.debit.filter(d=>d.kind==='gold'))];
 const totals=k=>receiptDebit.filter(d=>d.kind===k).reduce((s,d)=>s+debitAmount(d),0);
 let heroAccess=room.heroAccess;
 const converted=new Set(heroCards.filter(c=>c.crow?.miasmaPermanent===1&&!priorHeroCards.find(r=>r.id===c.id)?.crow?.miasmaPermanent).map(c=>c.id));
 if(heroAccess&&converted.size&&Object.keys(heroAccess.assignments??{}).some(k=>converted.has(k))){
  if((heroAccess.revision??0)>=Number.MAX_SAFE_INTEGER)return null;
  heroAccess={...heroAccess,revision:(heroAccess.revision??0)+1,assignments:Object.fromEntries(Object.entries(heroAccess.assignments).filter(([key])=>!converted.has(key)))};
 }
 for(const [id,result] of craftResults){
  const c=heroCards.find(x=>x.id===id),base=crowPT3BaseItemById(result.craft.recipe);
  if(c&&base){const {made,progress,points,reason}=result.craft;
   room=restEvent(room,'encounter',c.name+' · Ремесло: '+base.ru+' · '+(reason?'Не применено':points+' очков; готово '+made+'; прогресс '+progress),c.name+' · Craft: '+base.en+' · '+(reason?'Not applied':points+' points; completed '+made+'; progress '+progress),'gm');
  }
 }
 room=clearNavigationPlan(finishNavigationDay(room,p));
 room=resumeDungeonAfterRest(room);
 const outstanding=new Map((p.last?.wagePending??[]).map(w=>[w.id,{...w}]));
 for(const w of preview.wages.filter(()=>!room.dungeon||!p.last||room.expedition?.clock&&Number.isFinite(p.last.endedDay)&&room.calendar?.date&&dayStamp(room.calendar)!==p.last.endedDay)){const old=outstanding.get(w.id);outstanding.set(w.id,{id:w.id,amount:Math.min(10000000,w.amount+(old?.amount??0)),payer:w.payer||old?.payer||'',manual:false,...(old?.deferred&&{deferred:true})});}
 const last={serial:p.serial,requestId:p.rest.requestId,text:'Camp completed',...(!settleDay&&Number.isFinite(mealDay)&&{dailyFoodDay:mealDay,dailyFood}),...(room.dungeon&&{dungeonRest:{id:room.dungeon.id,turn:room.dungeonClock.turn}}),...(room.calendar?.mode==='date-time'&&room.expedition.clock&&{endedAt:vttCalendarMinute(room.calendar)}),...(room.expedition.clock&&room.calendar?.date&&{endedDay:dayStamp(room.calendar)}),...(activities.length&&{activities}),recoveryWounds:Object.fromEntries(preview.heroRows.map(h=>[h.id,recoveryTotal(recoveryCounts(priorHeroCards.find(c=>c.id===h.id),h,h.dailyFood))])),recoveryBreakdown:Object.fromEntries(preview.heroRows.map(h=>[h.id,recoveryCounts(priorHeroCards.find(c=>c.id===h.id),h,h.dailyFood)])),meals:Object.fromEntries(preview.heroRows.map(h=>[h.id,{...h.meal,healed:h.heartyWounds.length}])),elapsed:p.rest.elapsed,members:preview.heroRows.map(h=>h.id),recovered:preview.heroRows.filter(h=>h.ok).map(h=>h.id),missed:preview.heroRows.filter(h=>!h.ok).map(h=>({id:h.id,name:h.name,reason:h.magicBlocked?'magic':h.foodOk?'sleep':'food'})),roles:p.roles,checks:p.checks,resources:receiptDebit,wages:[],wagePending:[...outstanding.values()],food:totals('food'),feed:totals('feed'),gold:totals('gold'),rested:preview.heroRows.filter(r=>r.ok).length,unpaid:outstanding.size,miasma:preview.miasmaEffects,miasmaLog:p.miasmaLog??[]};
 if(!room.dungeon||!p.last||room.expedition?.clock&&Number.isFinite(p.last.endedDay)&&room.calendar?.date&&dayStamp(room.calendar)!==p.last.endedDay)room=consumeVillagePrepaid(room,preview.heroRows.map(h=>h.id));
 const next=emptyProcedure(p.serial+1,defaultMiasma(room));next.last=last;
 // A dungeon rest may cross a calendar date, but is not adjudication of a
 // creature guaranteed during the outdoor journey. Keep only the actual
 // unresolved successful tracker results (not other daily role modifiers);
 // once outside, Ref can resolve or decline the pending detour.
 if(room.dungeon)next.roles=p.roles.filter(r=>unresolvedTrack(r,room)||roleChoicePending(r)&&cardBy(room,r.hero)).map(r=>({...r,...(r.task==='track'&&(r.trackJourneyStarted||(room.expedition?.day?.spent??0)>0)&&{trackJourneyStarted:true})}));
 return {...room,heroCards,inventory,roster,...(heroAccess&&{heroAccess}),expedition:{...room.expedition,procedure:next,day:{...dawn,base:room.expedition?.day?.base??null}},state:nextPlaybackRevision(room.state)};
}
function installEncounterWeather(room,weather){
 const start=vttCalendarMinute(room.calendar);
 return {...room,weather:{enabled:room.weather?.enabled??true,current:weather,format:room.weather?.format??'both',...(start!==undefined&&{startsAt:start,expiresAt:start+1440})}};
}
function autoWeather(room,check){
 const weather=check.suggestion?.weatherAuto===true&&check.suggestion.weatherOptions?.[0];
 if(!weather)return room;
 check.weatherApplied=weather;check.done=true;
 return installEncounterWeather(room,weather);
}
function continueRest(room,p,random){
 if(!isRestActive(p))return null;
 const blocked=id=>p.rest.magicBlocked?.includes(id)||crowRestBlocked(cardBy(room,id)?.crow);
 const effects=navigationalEffects(room,{...p,camp:{...p.camp,activities:Object.fromEntries(Object.entries(p.camp.activities).filter(([hero])=>!blocked(hero)))}});
 if(p.rest.phase==='miasma')return advanceMiasma(room,p,random);
 // A previously resolved role can add another camp test; schedule checks
 // at two-hour increments (bounded by the actual camp duration).
 const length=p.camp.hours*60,secluded=p.camp.conceal||Object.entries(p.camp.activities).some(([hero,action])=>action==='seclude'&&!blocked(hero)&&p.camp.hours>Math.min(p.camp.sleep,Math.max(0,p.camp.hours-(p.camp.watchHours?.[hero]??0)))),events=room.dungeon?[{key:'camp:0',kind:'camp',minute:Math.min(length,p.camp.dungeonCheckMinute??length/2),en:Math.max(1,room.dungeon.en-Number(secluded))}]:[...(effects.shelter?[{key:'shelter',kind:'shelter',minute:0,en:1}]:[]),...(p.camp.outdoors?Array.from({length:effects.campChecks},(_,i)=>({key:'camp:'+i,kind:'camp',minute:Math.min(length,(i+1)*120),en:effects.campEN})):[])];
 for(const ev of events){
  if(p.rest.usedKeys.includes(ev.key))continue;
  recordRestKey(p,ev.key);
  if(!room.dungeon&&!restChoice(p,ev.key).enabled){p.checks.push({kind:ev.kind,die:0,en:ev.en,done:true,skipped:true,hex:{...room.state.position}});continue;}
  room=stepRestClock(room,p,ev.minute);if(!room)return null;
  const die=roll(1,10,random)[0],hit=die<=ev.en;
  room=privateRoll(room,p,ev.key,room.dungeon?'Проверка встречи при отдыхе в подземелье':ev.kind==='shelter'?'Обитатели укрытия':'Проверка встречи лагеря',room.dungeon?'Dungeon rest encounter check':ev.kind==='shelter'?'Shelter occupants':'Camp encounter check',[rollRecord(1,10,[die])]);
  const check={kind:ev.kind,die,en:ev.en,hex:{...room.state.position},done:!hit};
  if(hit){
   if(room.dungeon)check.suggestion={ru:'Мастер определяет встречу по подземелью и решает, прерывает ли она отдых.',en:'GM determines a dungeon encounter and whether it interrupts rest.'};
   else if(ev.kind==='shelter')check.suggestion={ru:'В укрытии есть обитатели — мастер определяет кто.',en:'The shelter is inhabited — the GM determines by whom.'};
   else if(restChoice(p,ev.key+':category').enabled){
    check.typeRoll=roll(1,100,random)[0];check.category=encounterCategory(check.typeRoll);
    room=privateRoll(room,p,ev.key+':category','Тип встречи','Encounter category',[rollRecord(1,100,[check.typeRoll])]);
    if(restChoice(p,ev.key+':detail').enabled){
     const rolls=[],trace=()=>random();trace.record=r=>rolls.push(r);check.suggestion=generateTravelEncounter(room,check.category,trace);
     for(const r of rolls)room=privateRoll(room,p,ev.key+':detail','Таблица встречи','Encounter table',[r]);
    }
   }
   room=autoWeather(room,check);
   if(check.done){p.checks.push(check);continue;}
   p.checks.push(check);p.rest={...p.rest,phase:'event',eventIndex:p.checks.length-1};return restState(room,p);
  }
  p.checks.push(check);
 }
 room=stepRestClock(room,p,length,true);if(!room)return null;
 room=restEvent(room,'finish','Отдых завершён · '+length+' мин.','Rest completed · '+length+' min');
 p.rest={...p.rest,phase:'miasma'};delete p.rest.eventIndex;
 // All eligible completion rolls take place only after the actual interval.
 if(p.camp.miasma)for(const h of campPreview(room,p).heroRows.filter(h=>h.ok&&!h.miasmaPermanent)){
  const key='miasma:'+h.id;if(p.rest.usedKeys.includes(key))continue;
  recordRestKey(p,key);room=prepareResistance(room,p,h,random,effects);
 }
 return advanceMiasma(room,p,random);
}

const campKeyAllowed=new Set(['afterThreeDT','advanceDate','outdoors','miasma','hours','sleep','conceal','feed','foodDefault']);
const recordKeys=new Set(['food','wounds','miasmaWound2','wages','activities','activityTarget','watchHours','craftChoice','craftSurplus','rationPreference','heartyWounds','fullRation']);

// At the start of actual travel, roll the day's complete encounter schedule
// after role consequences. Positive rolls are private plans, not encounters
// anchored to a location until the GM actually stages or resolves them.
export function prepareCrowTravelDay(room,{random=Math.random,deferSafeGuide=false}={}){
 if(!room.expedition||!activeCards(room).length)return room;
 const initial=baseProcedure(room);
 if(isRestActive(initial))return null;
 let next=room;
 if(!allRolesResolved(initial,room)){
  if(pendingCrowRoleChoice(room,initial))return room;
  next=changeCrowDay(room,{op:'crow-roles-all',revision:room.state.revision,serial:initial.serial},true,[],{random});if(!next)return null;
 }
 if(pendingCrowRoleChoice(next)||deferSafeGuide)return next;
 if((room.expedition.day?.spent??0)>0)return next;
 let p=baseProcedure(next);
 next=resolveNavigationCheck(next,p,random);
 const effects=navigationalEffects(next,p);
 const count=p.checks.filter(c=>c.kind==='travel').length;
 if(count>=effects.travelChecks)return next;
 p={...p,checks:[...p.checks]};
 for(let i=count;i<effects.travelChecks;i++){
  const en=effects.travelEN,die=roll(1,10,random)[0],hit=die<=en;
  next=restEvent(next,'roll','Дневная встреча '+(i+1)+' · EN '+en,'Daily encounter '+(i+1)+' · EN '+en,'gm',[rollRecord(1,10,[die])]);
  const check={kind:'travel',die,en,done:!hit};
  if(hit){
   const typeRoll=roll(1,100,random)[0],category=encounterCategory(typeRoll);
   next=restEvent(next,'roll','Тип дневной встречи '+(i+1),'Daily encounter category '+(i+1),'gm',[rollRecord(1,100,[typeRoll])]);
   const rolls=[],trace=()=>random();trace.record=r=>rolls.push(r);
   const suggestion=generateTravelEncounter(next,category,trace);
   for(const r of rolls)next=restEvent(next,'roll','Таблица дневной встречи '+(i+1),'Daily encounter table '+(i+1),'gm',[r]);
   Object.assign(check,{typeRoll,category,suggestion,plannedFrom:{...room.state.position}});
   next=autoWeather(next,check);
  }
  p.checks.push(check);
 }
 return validDayProcedure(p)?{...next,expedition:{...next.expedition,procedure:p},state:nextPlaybackRevision(next.state)}:null;
}
const roleOps=new Set(['crow-role-this-way','crow-role-choose','crow-track-approval','crow-track-plan','crow-track-done','crow-navigation-recover','crow-navigation-end','crow-navigation-override','crow-pace','crow-miasma-draft','crow-miasma-apply','crow-miasma-cancel','crow-miasma-edge','crow-miasma-spend-edge','crow-role-reset','crow-role','crow-role-roll','crow-roles-all','crow-role-override','crow-role-claim','crow-check','crow-check-all','crow-check-suggest','crow-check-battle','crow-check-done','crow-adjust','crow-camp-set','crow-craft-roll','crow-craft-resolve','crow-craft-skip','crow-harvest-disclose','crow-interrupt','crow-resist','crow-resist-ack','crow-resist-aid','crow-resist-item','crow-confirm-camp','crow-camp-request','crow-camp-cancel','crow-camp-plan','crow-camp-continue','crow-wages-pay','crow-treasure-roll','crow-treasure-settle','crow-treasure-traveler']);
export const isCrowDayAction=a=>a.kind==='expedition'&&roleOps.has(a.op);
export function changeCrowDay(room,a,master,controlled=[],{random=Math.random,now=Date.now}={}){
 if(!hasPositions(room)||room.state.mapMode!=='crows'||!room.expedition)return null;
 const current=baseProcedure(room);
 // A Tier-II recovery must be triggered by actual end of travel/rest, not by a free-standing action.
 if(a.op==='crow-navigation-end')return null;
 if(a.op==='crow-navigation-override'){
  const n=navigationFor(room),r=n?.recovery;
  if(!master||room.dungeon||isRestActive(current)||a.serial!==current.serial||a.revision!==room.state.revision||!r||r.serial!==current.serial||
    room.expedition.day?.spent||!int(a.tier,1,3)||!n.lost&&n.reason!=='start')return null;
  const {plan:_plan,...ongoing}=n;
  const next=withNavigation(room,{...ongoing,recovery:{...r,tier:a.tier},lost:a.tier!==3,...(a.tier===3?{reason:'start'}:{reason:undefined})});
  const roles=current.roles.map(role=>role.hero===r.hero?thisWayResult(role,a.tier===3):role);
  return {...next,expedition:{...next.expedition,procedure:{...current,roles}},state:nextPlaybackRevision(room.state)};
 }
 if(a.op==='crow-navigation-recover'){
  const n=navigationFor(room);
  if(!master||!n?.lost||room.dungeon||isRestActive(current)||a.serial!==current.serial||a.revision!==room.state.revision)return null;
  if(!['map','landmark','npc','gm'].includes(a.reason))return null;
  const next=recoverNavigation(room,n,a.reason);
  return {...next,state:nextPlaybackRevision(room.state)};
 }
 if(['crow-treasure-roll','crow-treasure-settle','crow-treasure-traveler'].includes(a.op)){
  if(!master||a.revision!==room.state.revision||a.serial!==current.serial)return null;
  let next;
  if(a.op==='crow-treasure-settle')next=settleCrowTreasure(room,a,{random});
  else if(a.op==='crow-treasure-traveler'){
   const check=current.checks[a.index];
   if(!check||check.cancelled||!['minor','major'].includes(check.suggestion?.treasureReward)||!int(a.index,0,current.checks.length-1))return null;
   next=createCrowTreasure(room,{kind:check.suggestion.treasureReward,recipient:a.recipient,source:'traveler:'+current.serial+':'+a.index,random});
  }else if(id(a.requestId))next=createCrowTreasure(room,{kind:a.table,recipient:a.recipient,source:'gm:'+a.requestId,id:a.requestId,random});
  return next&&next!==room?{...next,state:nextPlaybackRevision(room.state)}:next;
 }
 if(a.op==='crow-pace'){
  const day=room.expedition.day??dawn;
  if(a.revision!==room.state.revision||a.serial!==current.serial||![1,2,3].includes(a.mode)||a.pacePrevious!==day.mode||day.spent||current.checks.length||current.roles.some(r=>r.tier!==undefined||roleChoicePending(r))||current.interrupted||current.rest)return null;
  const eligible=activeCards(room).filter(c=>c.crow.miasmaPermanent!==1);
  if(master?!activeCards(room).length:!id(a.paceRequester)||!eligible.some(c=>c.id===a.paceRequester&&controlled.some(x=>x.id===c.id)))return null;
  const manualRange=master?null:day.manualRange;
  if(day.mode===a.mode&&day.manualRange===manualRange)return room;
  return {...room,expedition:{...room.expedition,day:{...day,mode:a.mode,manualRange}},state:nextPlaybackRevision(room.state)};
 }
 if(a.op==='crow-confirm-camp' &&master&&id(a.requestId)&&((current.last?.requestId===a.requestId&&current.last.serial===a.serial)||(current.interrupted?.requestId===a.requestId&&current.serial===a.serial)||(current.rest?.requestId===a.requestId&&current.serial===a.serial)))return room;
 const requestedHero=a.op==='crow-camp-request'?a.restRequester:undefined;
 const guestHero=master?undefined:activeCards(room).find(c=>controlled.some(x=>x.id===c.id)&&
   (requestedHero===undefined||c.id===requestedHero));
 if(a.op==='crow-camp-request'&&requestedHero!==undefined&&(master||!id(requestedHero)||!guestHero))return null;
 if(a.op==='crow-camp-request'&&current.rest&&a.serial===current.serial&&(master||guestHero))return room;
 // Scene creation and its encounter link must commit atomically. Replaying a
 // request cannot duplicate participants or create another scene.
 if(a.op==='crow-check-battle'){
  if(!master||a.serial!==current.serial||!int(a.index,0,current.checks.length-1)||room.dungeon&&(!isRestActive(current)||current.rest.eventIndex!==a.index))return null;
  const check=current.checks[a.index];
  if(check.battleSceneId){
   if(room.battleScene?.id===check.battleSceneId)return room;
   if(a.revision!==room.state.revision)return null;
   return openCrowEncounterBattle(room,check.battleSceneId);
  }
  if(a.revision!==room.state.revision||check.done||(!room.dungeon&&!check.suggestion?.actors?.length)||room.dungeon&&(!isRestActive(current)||current.rest.eventIndex!==a.index))return null;
  const category=encounterCategories[check.category];
  const ru=a.ru!==false,name=(ru?'Встреча ':'Encounter ')+current.serial+'.'+(a.index+1)+(category?' · '+category[ru?0:1]:'');
  const prepared=prepareCrowEncounterBattle(room,check.suggestion?.actors??[],check.hex??room.state.position,name,room.dungeon?{allowEmpty:true}:undefined);
  if(!prepared)return null;
  const p={...current,checks:current.checks.map((c,i)=>i===a.index?{...c,hex:c.hex??{...room.state.position},battleSceneId:prepared.battleScene.id}:c)};
  return validDayProcedure(p)?{...prepared,expedition:{...room.expedition,procedure:p}}:null;
 }

 if(a.revision!==room.state.revision||a.serial!==current.serial)return null;
 if(a.op==='crow-harvest-disclose')return master&&current.rest?.phase==='draft'?discloseHarvestBody(room,a):null;
 if(a.op==='crow-check-all'){
  if(!master||room.dungeon||isRestActive(current)||!activeCards(room).length||
    current.roles.some(r=>r.tier===undefined&&cardBy(room,r.hero)&&travelTasks[r.task].stats.length))return null;
  return prepareCrowTravelDay(room,{random});
 }
 if(!master&&!['crow-role','crow-role-roll','crow-role-this-way','crow-role-choose','crow-camp-request','crow-camp-cancel','crow-camp-set','crow-craft-roll','crow-craft-resolve','crow-craft-skip'].includes(a.op))return null;
 if(!master&&a.op==='crow-camp-set'&&!(current.rest?.phase==='draft'&&(['activities','activityTarget','watchHours','lodging','craftChoice','craftSurplus','rationPreference','heartyWounds','fullRation'].includes(a.field)||!!room.dungeon&&['food','wounds','miasmaWound2'].includes(a.field))&&controlled.some(c=>c.id===a.hero)))return null;
 if(!master&&['crow-camp-request','crow-camp-cancel'].includes(a.op)&&!guestHero)return null;
 if(isRestActive(current)&&!['crow-camp-continue','crow-interrupt','crow-check-suggest','crow-check-done','crow-resist-aid','crow-resist-item','crow-resist-ack','crow-camp-set','crow-craft-roll','crow-craft-resolve','crow-craft-skip'].includes(a.op))return null;
 let p={...current,roles:[...current.roles],checks:[...current.checks],camp:{...current.camp}};
 const mode=room.expedition?.day?.mode??2;let effects=navigationalEffects(room,p);
 const heroIds=new Set(activeCards(room).map(c=>c.id));
 const updateCrow=(c,next)=>{room={...room,heroCards:room.heroCards.map(x=>x.id===c.id?{...x,crow:next,revision:x.revision+1}:x)};};
 // Actual role dice are GM-only: guide failure can reveal that the party is lost.
 const recordRole=(c,r)=>{if(!r.faces)return;const tier=['','I','II','III'][r.tier],task=travelTasks[r.task];const ru=r.weatherBanes===2?' · двойная помеха: погода':r.weatherBanes===1?' · помеха: погода':'',en=r.weatherBanes===2?' · double bane: weather':r.weatherBanes===1?' · bane: weather':'';room=restEvent(room,'roll',c.name+' · '+task.ru+' · '+tier+ru,c.name+' · '+task.en+' · '+tier+en,'gm',[rollRecord(2,10,r.faces,r.total-sum(r.faces))]);};
 const unresolved=()=>orderedRoles(p).filter(x=>x.tier===undefined&&cardBy(room,x.hero));
 const scoutTreasure=resolved=>{if(resolved.task!=='treasure'||resolved.tier<2)return true;const next=createCrowTreasure(room,{kind:'minor',recipient:resolved.hero,source:'scout:'+p.serial+':'+resolved.hero,random});if(!next)return false;room=next;return true;};
 const applyRole=(target,resolved,option)=>{p.roles=p.roles.map(x=>x===target?resolved:x);const c=cardBy(room,target.hero),privateGuide=taskGroup(resolved.task)==='guide'&&privateGuideOnly(navigationFor(room),p);if(!privateGuide)recordRole(c,resolved);if(taskGroup(resolved.task)==='guide'){if(option)room=commitNavigationTrial(room,p,resolved.hero,option,true);else room=resolveNavigationCheck(room,p,random,resolved);const recovery=navigationFor(room)?.recovery;const qualifies=privateGuide?recovery?.serial===p.serial&&recovery.tier===3:travelTasks[resolved.task].stats.length>0&&resolved.tier>=2;resolved=thisWayResult(resolved,qualifies);p.roles=p.roles.map(x=>x.hero===resolved.hero?resolved:x);}return scoutTreasure(resolved);};
 const resolveOne=target=>{
  if(roleChoicePending(target))return true;
  const privateGuide=taskGroup(target.task)==='guide'&&privateGuideOnly(navigationFor(room),p)&&navigationFor(room)?.recovery?.serial!==p.serial;
  const actualTask=privateGuide?'backOnTrack':target.task, safe=!travelTasks[target.task].stats.length,c=cardBy(room,target.hero);
  const thisWayAtTest=target.thisWayIntent&&thisWayEligible(room,target.hero)&&travelTasks[actualTask].stats.length>0;
  if(dualRoleEligible(room,target,actualTask)){
   const opts=[],recovery=[];
   for(let i=0;i<2;i++){
    const intent=resolveRole(room,p,target,random);if(!intent)return false;
    if(privateGuide){const actual=resolveRole(room,p,{hero:target.hero,task:'backOnTrack',stat:'mind',targets:[],targetText:'',modifier:target.modifier,edge:target.edge},random,undefined,intent.faces,safe);if(!actual?.faces)return false;recovery.push(trialOf(actual));opts.push(safe?trialOf(actual):trialOf(intent));}
    else opts.push(trialOf(intent));
   }
   const next={...target,...(thisWayAtTest&&{thisWayAtTest:true}),...(safe&&{tier:3}),roleChoice:{id:crypto.randomUUID(),options:opts,...(privateGuide&&{recovery})}};
   p.roles=p.roles.map(x=>x===target?next:x);
   if(!safe&&miasmaEdgeCount(c.crow))updateCrow(c,useMiasmaEdges(c.crow));
   return true;
  }
  const resolved=resolveRole(room,p,target,random);if(!resolved)return false;
  const ok=applyRole(target,{...resolved,...(thisWayAtTest&&{thisWayAtTest:true})});if(resolved.faces&&miasmaEdgeCount(c.crow))updateCrow(c,useMiasmaEdges(c.crow));return ok;
 };
 const resolvePending=()=>{if(unresolved().some(trackAwaiting))return false;for(const target of unresolved()){if(!resolveOne(target))return false;const next=p.roles.find(x=>x.hero===target.hero);if(roleChoicePending(next)&&travelTasks[next.task].stats.length)break;}return true;};
 if(a.op==='crow-camp-request'){
  p.checks=p.checks.filter(c=>c.kind==='travel');p.camp={...p.camp,resist:{},...(room.dungeon&&{outdoors:false,conceal:false,miasma:false,miasmaChosen:true,advanceDate:false,feed:'stock',lodging:{},dungeonCheckMinute:p.camp.hours*30,afterThreeDT:false})};
  p.rest={phase:'draft',draftId:crypto.randomUUID(),elapsed:0,position:{...room.state.position},plan:{},...(guestHero&&{requester:guestHero.id})};
 }else if(a.op==='crow-camp-cancel'){
  if(p.rest?.phase!=='draft'||!master&&!controlled.some(c=>c.id===p.rest.requester))return null;
  delete p.rest;p.camp={...p.camp,resist:{}};
 }else if(a.op==='crow-camp-plan'){
  if(p.rest?.phase!=='draft'||(a.enabled!==undefined&&typeof a.enabled!=='boolean')||(a.audience!==undefined&&!['master','all'].includes(a.audience))||(a.enabled===undefined&&a.audience===undefined))return null;
  const keys=deriveRestPlan(room,p).map(x=>x.key);
  if(a.key!=='all'&&!keys.includes(a.key))return null;
  const selected=a.key==='all'?keys:[a.key],plan={...p.rest.plan};
  for(const key of selected)plan[key]={...restChoice(p,key),...(a.enabled!==undefined&&{enabled:room.dungeon&&key==='camp:0'?true:a.enabled}),...(a.audience!==undefined&&{audience:a.audience})};
  p.rest={...p.rest,plan};
 }else if(a.op==='crow-wages-pay'){
  if(!p.last?.wagePending?.some(x=>x.id===a.hero)||(!id(a.payer)&&!['manual','external','defer'].includes(a.payer)))return null;
  const due=p.last.wagePending.find(x=>x.id===a.hero);
  if(a.payer==='defer'){
   if(due.deferred)return room;
   p.last={...p.last,wagePending:p.last.wagePending.map(w=>w.id===due.id?{...w,deferred:true}:w)};
  }else{
  const payer=a.payer==='external'?'manual':a.payer,manual=payer==='manual',debit=[];
  if(!manual){
   if(!cardBy(room,payer)||cardBy(room,payer).crow.hirelingProfile)return null;
   const payment=planCrowGoldDebit(room,payer,due.amount);if(!payment)return null;debit.push(...payment);
  }
  const inventory=spentStock(room,{debit});
  room={...room,inventory,heroCards:retainCrowEquipment(room.heroCards,crowCarriedInventory(inventory,room.roster),room.referenceLibrary)};
  p.last={...p.last,wagePending:p.last.wagePending.filter(x=>x.id!==due.id),wages:[...(p.last.wages??[]),{id:due.id,amount:due.amount,payer,manual,...(a.payer==='external'&&{payment:'external'})}],resources:[...(p.last.resources??[]),...debit],gold:p.last.gold+(manual?0:due.amount),unpaid:p.last.wagePending.length-1};
  }
 }else if(a.op==='crow-miasma-draft'){
  const c=cardBy(room,a.hero),pair={stress:1,laziness:5,jealousHelp:4}[a.trigger];
  if(!c||!pair||!hasMiasma(c.crow,pair)||p.miasmaEvent)return null;
  p.miasmaEvent={hero:a.hero,trigger:a.trigger,amount:pair===1?1:roll(1,6,random)[0]};
 }else if(a.op==='crow-miasma-apply'){
  const event=p.miasmaEvent,c=event&&cardBy(room,event.hero);
  if(!event||!c||!Number.isSafeInteger(c.crow.stamina))return null;
  const stamina=Math.min(event.amount,c.crow.stamina);
  const empty=Array.from({length:10},(_,i)=>i+1).filter(n=>!c.crow['wound'+n]);
  const needed=Math.min(empty.length,event.amount-stamina);
  if(!Array.isArray(a.wounds)||a.wounds.length!==needed||new Set(a.wounds).size!==needed||a.wounds.some(n=>!empty.includes(n)))return null;
  const next={...c.crow,stamina:c.crow.stamina-stamina};
  for(const n of a.wounds)next['wound'+n]=1;
  updateCrow(c,next);
  p.miasmaLog=[...(p.miasmaLog??[]),{...event,stamina,wounds:[...a.wounds]}].slice(-100);
  delete p.miasmaEvent;
  // Jealous allies gain an edge whenever the nominated PC actually takes damage.
  for(const other of activeCards(room))if(hasMiasma(other.crow,4)&&other.crow.miasmaJealousOf===c.id){
    updateCrow(other,{...other.crow,miasmaEdges:Number(other.crow.miasmaEdges??0)|2});
  }
 }else if(a.op==='crow-miasma-cancel'){
  if(!p.miasmaEvent)return null;delete p.miasmaEvent;
 }else if(a.op==='crow-miasma-edge'){
  const c=cardBy(room,a.hero);
  if(!c||!hasMiasma(c.crow,4)||!c.crow.miasmaJealousOf)return null;
  updateCrow(c,{...c.crow,miasmaEdges:Number(c.crow.miasmaEdges??0)|2});
 }else if(a.op==='crow-miasma-spend-edge'){
  const c=cardBy(room,a.hero);if(!c||!miasmaEdgeCount(c.crow))return null;updateCrow(c,useMiasmaEdges(c.crow));
 }else if(a.op==='crow-role-reset'){
  // Once actual dice or deterministic results are committed, do not erase them to roll again. The GM may adjudicate an ordinary tier explicitly before travel checks.
  return null;
 }else if(a.op==='crow-role'){
  // The first committed check locks that actor, not unassigned or
  // unresolved members. Travel encounter checks close all assignments.
  if(p.checks.length||room.expedition?.day?.spent||p.roles.some(x=>x.hero===a.hero&&(x.tier!==undefined||roleChoicePending(x)))||!heroIds.has(a.hero)||!master&&!controlled.some(x=>x.id===a.hero))return null;
  if(a.task==='none'){p.roles=p.roles.filter(x=>x.hero!==a.hero);}
  else{
   const candidate={hero:a.hero,task:a.task,stat:a.stat,targets:a.targets??[],targetText:a.targetText??'',modifier:master?a.modifier??0:0,edge:master?a.edge??0:0};
   if(!validateRole(candidate))return null;
   // Support must precede the check it modifies; do not silently change
   // a committed result, even if a late helper is assigned before travel.
   if(candidate.task==='supportAll'&&candidate.targets.some(id=>p.roles.some(r=>r.hero===id&&(r.tier!==undefined||roleChoicePending(r)))))return null;
   if(candidate.task==='supportMiasma'&&candidate.targets.length!==1||candidate.task==='supportAll'&&candidate.targets.length<1||!['supportMiasma','supportAll'].includes(candidate.task)&&candidate.targets.length)return null;
   if(['guide','scout'].includes(taskGroup(candidate.task))&&travelTasks[candidate.task].stats.length||taskGroup(candidate.task)==='guide'&&thisWayEligible(room,candidate.hero))candidate.roleRequestId=crypto.randomUUID();
   if(candidate.task==='track'){
    candidate.targetText=candidate.targetText.trim();if(!candidate.targetText)return null;
    const previous=p.roles.find(x=>x.hero===a.hero&&x.task==='track'&&x.targetText===candidate.targetText);
    candidate.trackRequestId=previous?.trackRequestId??crypto.randomUUID();
    if(previous?.trackApproval)candidate.trackApproval=previous.trackApproval;
   }
   p.roles=[...p.roles.filter(x=>x.hero!==a.hero),candidate];
   if(!roleValid(p.roles,room))return null;
  }
 }else if(a.op==='crow-role-this-way'){
  const target=p.roles.find(x=>x.hero===a.hero);
  if(p.checks.length||room.expedition?.day?.spent||p.rest||room.dungeon||!target||taskGroup(target.task)!=='guide'||target.tier!==undefined||roleChoicePending(target)||!thisWayEligible(room,a.hero)||!master&&!controlled.some(c=>c.id===a.hero)||typeof a.enabled!=='boolean'||target.roleRequestId!==a.roleRequestId)return null;
  const {thisWayIntent,...rest}=target;if(!!thisWayIntent===a.enabled)return room;
  p.roles=p.roles.map(x=>x===target?{...rest,roleRequestId:crypto.randomUUID(),...(a.enabled&&{thisWayIntent:true})}:x);
 }else if(a.op==='crow-track-approval'){
  if(!master||p.checks.length||room.expedition?.day?.spent||p.rest||room.dungeon||!['approved','rejected'].includes(a.decision))return null;
  const target=p.roles.find(x=>x.hero===a.hero&&x.task==='track'&&x.tier===undefined&&x.targetText===a.targetText&&x.trackRequestId===a.trackRequestId&&cardBy(room,x.hero));if(!target||target.trackApproval===a.decision)return null;
  p.roles=p.roles.map(x=>x===target?{...x,trackRequestId:x.trackRequestId??crypto.randomUUID(),trackApproval:a.decision}:x);
 }else if(a.op==='crow-track-plan'||a.op==='crow-track-done'){
  if(!master||room.dungeon||isRestActive(p))return null;
  const target=p.roles.find(x=>x.hero===a.hero&&x.task==='track'&&x.tier>=2&&x.trackRequestId===a.trackRequestId&&cardBy(room,x.hero));if(!target||target.trackEncounter?.done||target.trackEncounter?.id!==a.planId)return null;
  let trackEncounter;
  if(a.op==='crow-track-plan'){
   if(!validEncounterHex(a.hex)||typeof a.timing!=='string'||a.timing.length>160)return null;
   const candidate=trackOptions(room,target.tier).find(o=>sameHex(o.hex,a.hex));if(!candidate)return null;
   trackEncounter={id:crypto.randomUUID(),...candidate,timing:a.timing.trim()};
  }else if(a.decline===true){
   if(target.tier!==2)return null;trackEncounter={id:crypto.randomUUID(),declined:true,done:true};
  }else {
   if(!target.trackEncounter?.hex||!sameHex(target.trackEncounter.hex,room.state.position))return null;
   trackEncounter={...target.trackEncounter,done:true};
  }
  p.roles=p.roles.map(x=>x===target?{...x,trackEncounter}:x);
 }else if(a.op==='crow-role-choose'){
  const target=p.roles.find(x=>x.hero===a.hero),choice=target?.roleChoice;
  if(!target||!cardBy(room,target.hero)||!roleChoicePending(target)||a.choiceId!==choice.id||!int(a.index,0,1)||p.checks.length||room.dungeon||(!master&&(taskGroup(target.task)==='guide'||!controlled.some(c=>c.id===target.hero))))return null;
  const safe=!travelTasks[target.task].stats.length,trial=choice.options[a.index];
  const resolved={...target,...(!safe&&trial),roleChoice:{...choice,selected:a.index}};
  if(!applyRole(target,resolved,choice.recovery?.[a.index]))return null;
 }else if(a.op==='crow-roles-all'){
  if(!master||p.checks.length)return null;
  if(allRolesResolved(p,room))return room;
  if(!resolvePending())return null;
 }else if(a.op==='crow-role-roll'||a.op==='crow-role-override'){
  if(p.checks.length)return null;
  const target=p.roles.find(x=>x.hero===a.hero); if(!target||target.claimed||target.claimedParts||!cardBy(room,target.hero))return null;
  if(a.op==='crow-role-roll'){
   if(!master&&!controlled.some(x=>x.id===a.hero)||target.tier!==undefined||roleChoicePending(target)||(dualRoleEligible(room,target,taskGroup(target.task)==='guide'&&privateGuideOnly(navigationFor(room),p)?'backOnTrack':target.task)||taskGroup(target.task)==='guide'&&(target.thisWayIntent||thisWayEligible(room,target.hero)))&&target.roleRequestId!==a.roleRequestId||target.task==='track'&&(target.trackApproval!=='approved'||target.trackRequestId!==a.trackRequestId))return null;
   // A risky role never jumps ahead of another pending risky role. The
   // safe predecessors are deterministic and consume no random values.
   const pending=unresolved(),index=pending.indexOf(target);
   if(index<0||pending.slice(0,index).some(r=>travelTasks[r.task].stats.length))return null;
   for(const role of pending.slice(0,index+1))if(!resolveOne(role))return null;
  }else{
   if(!master||target.roleChoice||taskGroup(target.task)==='guide'&&privateGuideOnly(navigationFor(room),p)||!int(a.tier,1,3)||target.tier===undefined||!target.faces||target.task==='treasure'&&a.tier===1&&target.tier>=2&&room.expedition?.treasures?.some(r=>r.source==='scout:'+p.serial+':'+target.hero))return null;
   if(target.task==='track'&&(target.trackEncounter?.done||target.trackJourneyStarted))return null;
   const resolved=resolveRole(room,p,target,random,a.tier);if(!resolved)return null;
   if(target.task==='track'&&a.tier!==target.tier)delete resolved.trackEncounter;
   p.roles=p.roles.map(x=>x===target?thisWayResult(resolved,taskGroup(resolved.task)==='guide'&&resolved.tier>=2):x);
   if(!scoutTreasure(resolved))return null;
  }
 }else if(a.op==='crow-role-claim'){
  const target=p.roles.find(x=>x.hero===a.hero);
  if(a.yield!==undefined&&!['food','parts'].includes(a.yield))return null;
  const part=a.yield==='parts',field=part?'claimedParts':'claimed';
  const earned=part?(target?.task==='hunt'&&target.tier===3?target.parts??0:0):target?.task==='forage'&&target.tier!==undefined?1:target?.food??0;
  const itemId=part?'crow-pt3-item-creature-part-animal':'crow-pt3-item-ration';
  if(!target||!id(a.requestId)||!int(a.quantity,1,part?5:6)||a.quantity>earned-(target[field]??0)||!heroIds.has(a.holder))return null;
  const result=applyCrowStock(room.inventory,room.heroCards,[{id:'shared'},...(room.expedition?.stores??[])],{kind:'inventory-add',requestId:a.requestId,holder:a.holder,itemId,quantity:a.quantity,revision:a.revision},'master',h=>heroIds.has(h),a.revision,room.referenceLibrary,room.roster);
  if(!result||result.inventory===room.inventory)return null;
  p.roles=p.roles.map(x=>x===target?{...x,[field]:(x[field]??0)+a.quantity}:x);
  room={...room,...result};
 }else if(a.op==='crow-adjust'){
  if(!['adjustTravel','adjustRest'].includes(a.field)||!int(a.value,-10,10)||a.field==='adjustTravel'&&p.checks.some(c=>c.kind==='travel'))return null;
  p[a.field]=a.value;
 }else if(a.op==='crow-check'){
  if(a.kindOf!=='travel'||p.checks.some(c=>c.kind===a.kindOf&&!c.done))return null;
  if(!allRolesResolved(p,room)){if(!resolvePending())return null;}
  if(pendingCrowRoleChoice(room,p)){if(!validDayProcedure(p))return null;return {...room,expedition:{...room.expedition,procedure:p},state:nextPlaybackRevision(room.state)};}
  room=syncNavigationRoles(room,p,current);room=resolveNavigationCheck(room,p,random);effects=navigationalEffects(room,p);
  const kind=a.kindOf, max=kind==='travel'?effects.travelChecks:kind==='camp'?effects.campChecks:effects.shelter?1:0;
  if(p.checks.filter(c=>c.kind===kind).length>=max||kind==='camp'&&(!p.camp.outdoors||p.checks.filter(c=>c.kind==='travel'&&c.done).length<effects.travelChecks))return null;
  if(kind==='camp'&&effects.shelter&&!p.checks.some(c=>c.kind==='shelter'&&c.done))return null;
  const en=kind==='travel'?effects.travelEN:kind==='camp'?effects.campEN:1,die=a.skip===true?0:roll(1,10,random)[0],hit=die>0&&die<=en;
  const typeRoll=hit?roll(1,100,random)[0]:undefined;
  const category=hit?encounterCategory(typeRoll):undefined;
  const check={kind,die,en,hex:{...room.state.position},...(hit&&{typeRoll,category,suggestion:generateTravelEncounter(room,category,random)}),done:!hit,...(a.skip===true&&{skipped:true})};
  room=autoWeather(room,check);p.checks.push(check);
 }else if(a.op==='crow-check-suggest'){
  const i=a.index;if(!int(i,0,p.checks.length-1)||p.checks[i].done||p.checks[i].battleSceneId||!p.checks[i].category)return null;
  if(isRestActive(p)&&(p.rest.phase!=='event'||p.rest.eventIndex!==i))return null;
  if(p.checks[i].category==='weather'&&p.checks[i].suggestion)return null;
  if(a.option!==undefined&&!['angel','blood-creature','demon','plant','undead','coast','cold','desert','forest','plains','highlands','swamp'].includes(a.option))return null;
  if(isRestActive(p)){
   const key=p.rest.usedKeys.at(-1)+':detail';
   if(!restChoice(p,key).enabled)return null;
   const rolls=[],trace=()=>random();trace.record=r=>rolls.push(r);
   p.checks[i]={...p.checks[i],suggestion:generateTravelEncounter(room,p.checks[i].category,trace,a.option)};
   for(const r of rolls)room=privateRoll(room,p,key,'Таблица встречи','Encounter table',[r]);
   room=autoWeather(room,p.checks[i]);if(p.checks[i].done)return continueRest(room,p,random);
  }else p.checks[i]={...p.checks[i],suggestion:generateTravelEncounter(room,p.checks[i].category,random,a.option)};
 }else if(a.op==='crow-check-done'){
  const i=a.index;if(!int(i,0,p.checks.length-1)||p.checks[i].done||typeof a.detail!=='string'||a.detail.length>500||a.share!==undefined&&a.share!==true||a.share&&!a.detail.trim()||a.share&&a.cancel)return null;
  const weatherCheck=p.checks[i];
  if(a.weather!==undefined){
   if(a.cancel||weatherCheck.category!=='weather'||!weatherCheck.suggestion?.weatherOptions?.length||!isVttWeatherId(a.weather))return null;
   room=installEncounterWeather(room,a.weather);
   p.checks[i]={...weatherCheck,weatherApplied:a.weather};
  }
  if(isRestActive(p)){
   if(p.rest.phase!=='event'||p.rest.eventIndex!==i||room.dungeon&&p.checks[i].battleSceneId)return null;
   p.checks[i]={...p.checks[i],done:true,detail:a.detail};
   if(a.share)room=restEvent(room,'encounter','Встреча: '+a.detail.trim(),'Encounter: '+a.detail.trim());
   return continueRest(room,p,random);
  }
  const check=p.checks[i];
  if(a.cancel===true){if(check.kind!=='travel'||check.battleSceneId)return null;p.checks[i]={...check,done:true,cancelled:true,detail:a.detail};}
  else {p.checks[i]={...check,done:true,detail:a.detail,...(check.kind==='travel'&&{hex:check.hex??{...room.state.position}})};
   // Only the exact text the GM explicitly shared; never include private roll, category, suggestion or coordinates.
   if(a.share)room=restEvent(room,'encounter','Встреча: '+a.detail.trim(),'Encounter: '+a.detail.trim());
  }
 }else if(a.op==='crow-camp-continue'){
  if(p.rest?.phase!=='event'||typeof a.detail!=='string'||a.detail.length>500||a.share!==undefined&&a.share!==true||a.share&&!a.detail.trim())return null;
  const i=p.rest.eventIndex;
  if(!p.checks[i]||p.checks[i].done||room.dungeon&&p.checks[i].battleSceneId)return null;
  p.checks[i]={...p.checks[i],done:true,detail:a.detail};
  if(a.share)room=restEvent(room,'encounter','Встреча: '+a.detail.trim(),'Encounter: '+a.detail.trim());
  return continueRest(room,p,random);
 }else if(a.op==='crow-craft-roll'||a.op==='crow-craft-resolve'||a.op==='crow-craft-skip'){
  if(p.rest?.phase!=='miasma'||!p.rest.crafting||!master&&!controlled.some(c=>c.id===a.hero))return null;
  const work=p.rest.crafting.find(x=>x.hero===a.hero);
  if(!work||work.done||a.rollIndex!==work.rolls.length)return null;
  // Skipping consumes no ingredients or Effort and can finish an already elapsed
  // rest even if an actor or a required tool is no longer available.
  if(a.op==='crow-craft-skip'){
   const abandoned=x=>{const {pending,...old}=x;return {...old,rolls:[],done:true,skipped:true};};
   p.rest={...p.rest,crafting:p.rest.crafting.map(x=>x.hero===work.hero||(work.hero===work.owner&&x.owner===work.owner)?abandoned(x):x)};
   return finishRest(room,p,random);
  }
  const c=craftRestCard(room,p,a.hero);
  if(!c||c.crow.miasmaPermanent===1)return null;
  let updated;
  if(a.op==='crow-craft-roll'){
   updated=craftRoll({...room,heroCards:room.heroCards.map(x=>x.id===c.id?c:x)},work,a.edge??0,random);
  }else{
   if(a.effort===true&&craftWorkView(room,p,work).effort<1)return null;
   updated=craftResolve(work,a.effort,a.stop??false);
   if(updated){
    const base=crowPT3BaseItemById(work.recipe),r=updated.rolls.at(-1),bonus=r.total-sum(r.faces)+(r.effort?4:0);
    room=restEvent(room,'roll',work.name+' · '+base.ru+' · '+r.points+' очков',work.name+' · '+base.en+' · '+r.points+' points','gm',[rollRecord(2,10,r.faces,bonus)]);
   }
  }
  if(!updated)return null;
  p.rest={...p.rest,crafting:p.rest.crafting.map(x=>x===work?updated:x)};
  return finishRest(room,p,random);
 }else if(a.op==='crow-camp-set'){
  const {field,value}=a;
  if(isRestActive(p)&&!(p.rest.phase==='miasma'&&['wounds','miasmaWound2'].includes(field)))return null;
  if(field==='lodging'&&heroIds.has(a.hero)&&p.rest?.phase==='draft'){
   const visit=activeCrowVillage(room),c=cardBy(room,a.hero);
   if(value!==''&&(!visit||a.visitId!==visit.id||!lodgingOptions(room,c,visit).includes(value)))return null;
   p.camp.lodging={...p.camp.lodging};
   if(value==='')delete p.camp.lodging[a.hero];else p.camp.lodging[a.hero]={kind:value,visitId:visit.id};
  }else if(field==='dungeonCheckMinute'&&room.dungeon&&p.rest?.phase==='draft'&&int(value,0,p.camp.hours*60)){p.camp.dungeonCheckMinute=value;
  }else if(campKeyAllowed.has(field)){
   if(room.dungeon&&(['outdoors','conceal'].includes(field)||field==='afterThreeDT'&&value===true&&campPreview(room,p).dungeonCooldownTracked))return null;
   if(field==='conceal'&&p.checks.some(x=>x.kind==='camp'))return null;
   if(['miasma','outdoors'].includes(field)&&p.checks.some(x=>x.kind==='camp'))return null;
   p.camp[field]=value;if(field==='foodDefault')p.camp.food={};if(field==='hours'&&int(value,0,24)){if(p.camp.sleep>value)p.camp.sleep=value;if(room.dungeon&&p.camp.dungeonCheckMinute>value*60)p.camp.dungeonCheckMinute=value*60;}if(field==='miasma'){p.camp.miasmaChosen=true;p.camp.resist={};}
  }else if(recordKeys.has(field)&&heroIds.has(a.hero)){
   const card=cardBy(room,a.hero);
   if(field==='activities'){
    if(!restActivities.includes(value)||card.crow.hirelingProfile&&!['none','watch','manual','heal'].includes(value))return null;
    if(value==='seclude'&&Object.entries(p.camp.activities).some(([hero,action])=>hero!==a.hero&&heroIds.has(hero)&&action==='seclude'))return null;
    p.camp.activityTarget={...p.camp.activityTarget};delete p.camp.activityTarget[a.hero];
    if(p.camp.craftChoice?.[a.hero]!==undefined){p.camp.craftChoice={...p.camp.craftChoice};delete p.camp.craftChoice[a.hero];}
    if(p.camp.craftSurplus?.[a.hero]!==undefined){p.camp.craftSurplus={...p.camp.craftSurplus};delete p.camp.craftSurplus[a.hero];}
    p.camp.watchHours={...p.camp.watchHours};if(value==='watch'){if(p.camp.watchHours[a.hero]===undefined)p.camp.watchHours[a.hero]=2;}else if(value==='goodSleep')delete p.camp.watchHours[a.hero];else if(p.camp.activities[a.hero]==='watch'&&p.camp.watchHours[a.hero]===undefined)p.camp.watchHours[a.hero]=2;
   }
   if(field==='fullRation'&&(typeof value!=='boolean'||!campPreview(room,p).heroRows.find(h=>h.id===a.hero)?.canFullRation))return null;
   if(field==='rationPreference'&&!campPreview(room,p).heroRows.find(h=>h.id===a.hero)?.rationChoices.includes(value))return null;
   if(field==='heartyWounds'){const h=campPreview(room,p).heroRows.find(h=>h.id===a.hero);if(!h||!Array.isArray(value)||value.length!==h.heartyWounds.length||new Set(value).size!==value.length||!value.every(n=>h.ordinary.includes(n)&&n!==h.wound&&n!==h.wound2))return null;}
   if(field==='craftSurplus'&&(p.camp.activities[a.hero]!=='craft'||typeof value!=='boolean'))return null;
   if(field==='craftChoice'&&(p.camp.activities[a.hero]!=='craft'||!validCraftChoice(value)||value!==''&&!craftChoices(room,p,a.hero).some(o=>o.key===value)))return null;
   if(field==='watchHours'&&(!int(value,0,24)||value>0&&p.camp.activities[a.hero]==='goodSleep'))return null;
   if(field==='activityTarget'&&value!==''){
    const kind=p.camp.activities[a.hero];
    if(kind==='repair'){if(!repairChoices(room,a.hero).some(x=>x.id===value))return null;}
    else if(kind==='tend'){if(value===a.hero||!heroIds.has(value)||tendTargetReserved(p,heroIds,a.hero,value))return null;}else if(kind==='harvest'){if(!harvestChoices(room,p,a.hero,heroIds).some(x=>x.id===value))return null;}else return null;
   }
   p.camp[field]={...p.camp[field],[a.hero]:value};
   if(field==='food'){p.camp.resist={...p.camp.resist};delete p.camp.resist[a.hero];dropInvalidAids(p);}
   if(['wounds','miasmaWound2'].includes(field)&&value!==0&&cardBy(room,a.hero)?.crow['wound'+value]!==1)return null;
   if(field==='miasmaWound2'&&p.camp.wounds[a.hero]===value)return null;
   if(field==='wounds'&&p.camp.miasmaWound2?.[a.hero]===value){p.camp.miasmaWound2={...p.camp.miasmaWound2};delete p.camp.miasmaWound2[a.hero];}
  }else return null;
 }else if(a.op==='crow-interrupt'){
  if(p.rest?.phase!=='event')return null;
  room=restEvent(room,'interrupt','Отдых прерван · '+p.rest.elapsed+' мин.','Rest interrupted · '+p.rest.elapsed+' min');
  // No finish or completion checks. Preserve the actual time and consumed
  // meals; a retry uses the same day's consumed-food record.
  p.interrupted={requestId:p.rest.requestId,checks:p.checks.filter(c=>c.kind!=='travel'),elapsed:p.rest.elapsed,food:p.rest.debit.filter(d=>d.kind==='food').reduce((n,d)=>n+debitAmount(d),0),feed:p.rest.debit.filter(d=>d.kind==='feed').reduce((n,d)=>n+d.quantity,0)};
  p.checks=p.checks.filter(c=>c.kind==='travel');p.camp={...p.camp,resist:{}};
  delete p.rest;room=resumeDungeonAfterRest(room);
 }else if(a.op==='crow-resist'){
  // Pre-roll and per-character roll buttons bypass R4; no longer commands.
  return null;
 }else if(a.op==='crow-resist-aid'){
  const rr=p.camp.resist[a.hero];const target=a.target;
  if(p.rest?.phase!=='miasma'||!rr||rr.ack||effectiveTier(p,a.hero)!==3||!cardBy(room,a.hero)||target===a.hero||target!==''&&(!p.camp.resist[target]||effectiveTier(p,target)>=3&&rr.aid!==target))return null;
  const {aid:_,...previous}=rr;
  p.camp.resist={...p.camp.resist,[a.hero]:{...previous,ack:true,...(target&&{aid:target})}};dropInvalidAids(p);return advanceMiasma(room,p,random);
 }else if(a.op==='crow-resist-item'){
  const rr=p.camp.resist[a.hero],c=cardBy(room,a.hero);
  if(p.rest?.phase!=='miasma'||!c||!rr||effectiveTier(p,a.hero)!==1||miasmaPair(rr.effect)!==3||rr.item)return null;
  const candidates=mundaneRows(room,c);
  if(!candidates.length)return null;
  const total=candidates.reduce((n,x)=>n+x.quantity,0),face=total===1?1:Math.floor(random()*total)+1;
  let index=face-1,item=candidates.at(-1)?.id;
  if(total>1)room=privateRoll(room,p,'miasma:'+a.hero+':effect','Случайный обычный предмет','Random mundane item',[rollRecord(1,total,[face])]);
  for(const entry of candidates){if(index<entry.quantity){item=entry.id;break;}index-=entry.quantity;}
  p.camp.resist={...p.camp.resist,[a.hero]:{...rr,item}};
 }else if(a.op==='crow-resist-ack'){
  const result=p.camp.resist[a.hero],c=cardBy(room,a.hero);if(p.rest?.phase!=='miasma'||!c||!result||result.ack||effectiveTier(p,a.hero)!==1)return null;
  const pair=miasmaPair(result.effect),next={...result,ack:true};
  if(pair===7){if(a.choice!=='npc')return null;next.choice='npc';}
  else if(pair===3){
   if(a.choice!=='wound'&&a.choice!=='destroy')return null;
   if(a.choice==='destroy'&&(!result.item||!mundaneRows(room,c).some(x=>x.id===result.item)))return null;
   next.choice=a.choice;
  }else if(pair===4){
   if(a.target===a.hero||!(room.heroCards??[]).some(x=>x.id===a.target&&x.crow&&!x.archived&&!x.crow.hirelingProfile&&x.crow.miasmaPermanent!==1))return null;
   next.target=a.target;
  }
  p.camp.resist={...p.camp.resist,[a.hero]:next};return finishRest(room,p,random);
 }else if(a.op==='crow-confirm-camp'){
  if(!id(a.requestId)||p.miasmaEvent||p.rest?.phase!=='draft')return null;
  if((a.draftId!==undefined||a.restBasis!==undefined)&&(a.draftId!==p.rest.draftId||a.restBasis!==(room.routeInputRevision??0)||!id(a.draftId)))return null;
  const preview=campPreview(room,p);if(!preview.canConfirm&&!(a.afterThreeDT===true&&preview.canConfirmWithTimeAttestation))return null;
  if(a.afterThreeDT===true&&preview.cooldownUnknown)p.camp={...p.camp,afterThreeDT:true};
  // Validate time endpoint before debiting or consuming any dice.
  if(room.expedition.clock&&room.calendar?.mode==='date-time'&&!advanceVttCalendar(room.calendar,p.camp.hours*60,'minutes'))return null;
  if(room.expedition.clock&&room.calendar?.mode==='date'&&p.camp.advanceDate!==false&&!advanceVttCalendar(room.calendar,1,'days'))return null;
  const debit=preview.debit.filter(d=>['food','feed','gold'].includes(d.kind)),fed=preview.heroRows.filter(h=>h.foodOk).map(h=>h.id),petFed=preview.petRows.filter(h=>h.ok).map(h=>h.id);
  // Mark the day's forage as consumed; it cannot be claimed again after an
  // interrupted night. Recorded meals survive a retry.
  p.roles=p.roles.map(r=>{const h=preview.heroRows.find(h=>h.id===r.hero);return h?.food?{...r,claimed:(r.claimed??0)+Math.ceil(h.food)}:r;});
  const visit=activeCrowVillage(room);
  if(visit){const paid=preview.heroRows.filter(h=>h.lodging==='inn'&&!h.lodgingInvalid).map(h=>h.id);if(paid.length){p.lodgingPaid={...p.lodgingPaid,[visit.id]:[...new Set([...(p.lodgingPaid?.[visit.id]??[]),...paid])]};p.dayInnMeals=[...new Set([...(p.dayInnMeals??[]),...paid])];p.dayLodgingDebits=[...(p.dayLodgingDebits??[]),...debit.filter(d=>d.kind==='gold')];}}
  if(p.dayFoodDay===undefined&&room.expedition.clock&&Number.isFinite(dayStamp(room.calendar)))p.dayFoodDay=dayStamp(room.calendar);
  p.dayFood={...p.dayFood,...Object.fromEntries(preview.heroRows.map(h=>[h.id,h.meal]))};
  p.dayFoodDebits=[...(p.dayFoodDebits??[]),...debit.filter(d=>d.kind==='food')];
  p.dayMeals=[...new Set([...(p.dayMeals??[]),...fed])];p.dayPetMeals=[...new Set([...(p.dayPetMeals??[]),...petFed])];
  p.rest={...p.rest,phase:'event',requestId:a.requestId,debit,members:preview.heroRows.map(h=>h.id),pets:preview.petRows.map(h=>h.id),fed,petFed,usedKeys:[],...(preview.heroRows.some(h=>h.magicBlocked)&&{magicBlocked:preview.heroRows.filter(h=>h.magicBlocked).map(h=>h.id)})};
  const inventory=spentStock(room,{debit});if(inventory===null)return null;
  const heroCards=inventory?retainCrowEquipment(room.heroCards,crowCarriedInventory(inventory,room.roster),room.referenceLibrary):room.heroCards;
  room={...room,inventory,heroCards};
  for(const h of preview.heroRows.filter(h=>h.food%1)){room=storeFreshHalf(room,h.id);if(!room)return null;}
  if(room.dungeon){const clock=room.dungeonClock;room=applyDungeonMagicOverflow(room,random);room={...room,dungeonClock:{...clock,runningSince:null,elapsedMs:(clock.durationMinutes??30)*60000}};}
  // A camp can be interrupted without ending this travel day. Resolve Tier II only in finishRest.
  room=restEvent(room,'start','Отдых начат','Rest started');
  return continueRest(room,p,random);

 }
 if(!validDayProcedure(p))return null;
 room=syncNavigationRoles(room,p,current);
 return {...room,expedition:{...room.expedition,procedure:p},state:nextPlaybackRevision(room.state)};
}
