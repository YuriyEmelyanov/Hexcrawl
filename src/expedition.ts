import type {TreasureResult} from './CrowsTreasure';
import type {CrowNavigationView} from './crowsNavigation.ts';
import {travelDay,type Day} from './crowsDay.ts'
import type {DayProcedure,Assignment,RestActivity,RestActivityResult} from './crowsProcedure.ts'
export const palette=['#ff947b','#5ce5c0','#c8abff','#ffd06a','#86caff','#ff9fc6','#d5ec82','#e3c4a4']
export const kinds=['horse','pet','cart','boat','pack'] as const
export type Kind=typeof kinds[number]
export type Asset={rationUnits?:number[],id:string,name:string,holder:string,kind:Kind,catalogue?:string,creatureId?:string,mountSeats?:number,speed:number,seats:number,legacy?:boolean,typedPet?:boolean,quantity?:number}
export type StashHex={q:number,r:number}
export type Stash={id:string,name:string,owner:string,home?:boolean,legacyShared?:boolean,thrownWeapons?:true,location?:StashHex,remote?:boolean}
export type StashAction={op:'store',storeId:string,hero:string,name:string,location?:StashHex}
  | {op:'locate-store',storeId:string,location:StashHex}
export type Profile={id:string,away:boolean,wounds?:number,pace:number,load:number,limit:number,color:string}
export type Hero=Profile & {name:string,editable:boolean,gear:number,publicWalk?:number,unknownPace?:boolean,avatar?:string,roleGroup?:'none'|'support'|'guide'|'scout'|'tracker',roleOutcome?:number|'safe'|'hidden',roleToolEligible?:true,thisWayEligible?:true,roleChoicePending?:true,roleCanRoll?:boolean,roleCommitted?:boolean,roleCheckPending?:boolean,roleRequired?:false,roleWaitFor?:string}
export type Settings={manual:number,clock:boolean,visible:boolean,km:number}
export type ScoutFinding={visibilityKey:string,q:number,r:number,icon:string,label?:string,name?:string};
export type Journey=Settings & {trackPosition?:import('./crowsProcedure').TrackHex;trackOptions?:Record<2|3,import('./crowsProcedure').TrackOption[]>;navigation?:CrowNavigationView;movementExhausted?:true;movementAvailable?:true;guideOutcomePrivate?:true;treasureResults?:TreasureResult[];dungeonInside?:boolean;crowTravel?:{assignments:{id:string,mode:'foot'|'mount'|'vehicle',speed?:number|null}[],animalSpeed?:number|null,legacySeats?:number,legacySpeed?:number};localStashes?:boolean;stashContext?:{basis:number;placed:boolean};scoutFindings?:ScoutFinding[];procedure?:DayProcedure;procedureRoles?:Assignment[];procedureLocked?:boolean;procedureRoleOpen?:boolean;procedurePaceLocked?:boolean;procedureSerial?:number;procedureRestBasis?:number;procedureRestArrival?:number;procedureRest?:{crafting?:import('./crowsProcedure').CraftWork[],craftPending?:boolean,phase:'draft'|'event'|'miasma',draftId?:string,hours?:number,elapsed?:number;canCancel?:boolean;requester?:string;own?:{id:string,name:string,activity:RestActivity,hireling?:boolean,activityTarget?:string,craftChoice?:string,craftChoices?:any[],craftUnavailable?:import('./crowsProcedure').CraftUnavailable[],craftSurplus?:boolean,harvestChoices?:any[],activityPending?:boolean,activityHours?:number,repairChoices?:{id:string,name:string,current:number,max:number}[],watchHours:number,sleep:number,foodOk:boolean,need:number,plannedRations:number,freshRations?:number,planEligible?:boolean,meal?:{stock:number,fresh:number,provided:number,hearty:number},recoveryWounds?:number,recoveryBreakdown?:{ordinary:number,hunger:number,exhaustion:number},half?:boolean,ok:boolean,magicBlocked?:boolean,choice?:'stock'|'equivalent'|'none',ordinary?:number[],wound?:number,wound2?:number,healTwo?:boolean,canFullRation?:boolean,fullRation?:boolean,rationChoices?:string[],preference?:string,heartyWounds?:number[],lodgings?:string[],lodging?:string,lodgingVisit?:string,lodgingPaid?:boolean,lodgingGold?:number,lodgingInvalid?:boolean}[]};procedureRestInterrupted?:{elapsed:number,own:{id:string,name:string,paid:number,provided:number}[]};procedureRestLast?:{serial?:number;elapsed?:number;own:{id:string,name:string,recovered:boolean,reason?:'food'|'sleep'|'magic',rations:number,recoveryWounds?:number,recoveryBreakdown?:{ordinary:number,hunger:number,exhaustion:number},meal?:{stock:number,fresh:number,provided:number,hearty:number,healed:number},activity?:RestActivityResult,miasmaPair?:number}[]};procedureCamp?:any;procedureStats?:{id:string;mind?:number;agility?:number;strength?:number;cruelty?:number;miasmaMask?:number;miasmaPermanent?:number;miasmaEdges?:number;miasmaJealousOf?:string}[];roleGuide?:number;thisWayBonus?:number;roleEncounterDelta?:number;metric?:boolean,routeDelta?:number,calendarActive?:boolean,heroes:Hero[],assets:Asset[],stores:Stash[],master:boolean,day?:Day,weather?:string,steps:number,time?:string,segments:{terrain:string,factor:number,road?:boolean,exposed?:boolean,bridge?:boolean}[]}
export function partyRoleReadiness(active:Hero[]){
 const eligible=active.filter(h=>h.roleRequired!==false);
 const unsetRoles=eligible.filter(h=>!h.roleGroup||h.roleGroup==='none');
 return {unsetRoles,eligibleRoleCount:eligible.length,hasAllRoles:active.length>0&&unsetRoles.length===0};
}
export const travelPaceLocked=(j:Journey)=>!!(j.day?.spent||j.procedure?.checks.length||j.procedure?.roles.some(r=>r.tier!==undefined||r.roleChoice!==undefined)||j.procedureLocked||j.procedurePaceLocked||j.procedure?.interrupted||j.procedure?.rest||j.procedureRest);
export const canChooseDailyPace=(j:Journey)=>!!j.day&&!travelPaceLocked(j)&&j.heroes.some(h=>!h.away&&(j.master||h.editable&&(!j.procedureStats||j.procedureStats.some(c=>c.id===h.id&&c.miasmaPermanent!==1))));
export const defaults:Settings={manual:0,clock:false,visible:true,km:9.656064}
export function movementLabel(j:Journey,ru:boolean){
 const s=pace(j)
 if(j.day?.base!=null||j.day?.manualRange!=null||j.manual)return ru?'Вручную':'Manual'
 if(!s.active.length)return ru?'Нет героев':'No heroes'
 if(s.unknownPace)return ru?'Уточнить скорость':'Set walking speed'
 if(s.mounted){
  if(s.vehicleTravel||s.assets.some(a=>a.kind==='cart'&&a.seats))return ru?'Едем':'Riding'
  return ru?'Верхом':'Mounted'
 }
 if(s.day&&s.day.change<0)return ru?'Замедлены':'Slowed'
 return ru?'Пешком':'On foot'
}
export function pace(j:Journey){
 const active=j.heroes.filter(h=>!h.away)
 const assets=j.assets.filter(a=>active.some(h=>h.id===a.holder))
 const usable=assets.filter(a=>a.seats>0&&(a.kind==='horse'||a.kind==='cart'))
 const typed=j.day?j.crowTravel:undefined
 const rides=typed?.assignments.filter(a=>a.mode!=='foot'&&active.some(h=>h.id===a.id))??[]
 const seats=typed?rides.length+(typed.legacySeats??0):usable.reduce((s,a)=>s+a.seats,0)
 const walking=active.filter(h=>!typed||!rides.some(a=>a.id===h.id)).map(h=>{
   const over=j.day?h.wounds??0:Math.max(0,h.load+h.gear-h.limit)
   return {...h,over,walk:h.publicWalk??Math.max(0,h.pace-over)}
 }).sort((a,b)=>a.walk-b.walk)
 const mounted=!!active.length && seats>=active.length
 const slow=typed?Math.min(...rides.map(a=>a.speed??Infinity),typed.animalSpeed??Infinity,typed.legacySpeed??Infinity):Math.min(...usable.map(a=>a.speed))
 const auto=!active.length||!j.day&&j.segments.some(r=>r.terrain==='lake'||r.terrain==='sea')?0:mounted?slow:Math.min(walking[0]?.walk??Infinity,slow)
 const unknownPace=Boolean(j.day&&(typed?(rides.some(a=>a.speed==null)||typed.animalSpeed===null||!mounted&&walking.some(h=>h.unknownPace)):!mounted&&walking.some(h=>h.unknownPace)))
 const vehicleTravel=rides.some(a=>a.mode==='vehicle')
 const animalLimit=typed&&typeof typed.animalSpeed==='number'&&typed.animalSpeed===slow
 const rideLimiter=typed&&rides.find(a=>a.speed===slow)
 const rideLimitHero=active.find(h=>h.id===rideLimiter?.id)
 const calculated=unknownPace||!Number.isFinite(auto)?null:auto
 const day=j.day?travelDay(j,calculated):undefined
 const speed=day?day.base:j.manual||auto
 const km=Math.round(j.steps*j.km*100)/100
 const distance=(j.segments.length&&!j.manual?j.segments.reduce((sum,row)=>sum+row.factor*j.km,0):j.km*j.steps)/(j.metric?1:1.609344)
 const mins=!day&&speed&&km?Math.max(1,Math.round(distance*60/speed)):0
 const [hour,min]=(j.time||'0:0').split(':').map(Number)
 const end=hour*60+min+mins
 const arrival=j.time&&mins?[Math.floor(end/60)%24,end%60].map(n=>String(n).padStart(2,'0')).join(':'):''
 return {day,active,assets,seats,walking,mounted,vehicleTravel,animalLimit,rideLimitHero,auto,calculated,unknownPace,speed,km,mins,arrival,days:Math.floor(end/1440),slow}
}
