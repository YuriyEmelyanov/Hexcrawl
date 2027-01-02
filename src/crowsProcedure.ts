// Crows PT3 rules pp. 24–29, 15–17: mechanics, independent UI vocabulary.
// Keep Ref choices (location, actual creature, consequences) distinct from dice.
export const travelTasks = {
  none:{group:'none',stats:[],ru:'Без роли',en:'No role'},
  supportMiasma:{group:'support',stats:[],ru:'Поддержать против Миазмы',en:'Support against Miasma'},
  supportAll:{group:'support',stats:['mind','strength'],ru:'Поддержать до трёх союзников',en:'Support allies'},
  normalRoute:{group:'guide',stats:[],ru:'Обычный путь',en:'Normal route'},
  secretPath:{group:'guide',stats:['agility','mind'],ru:'Тайный путь',en:'Secret path'},
  shortcut:{group:'guide',stats:['agility','mind'],ru:'Срезать путь',en:'Shortcut'},
  backOnTrack:{group:'guide',stats:['mind'],ru:'Восстановить ориентировку',en:'Back on track'},
  scoutDanger:{group:'scout',stats:[],ru:'Разведать опасности',en:'Scout for danger'},
  scoutPlaces:{group:'scout',stats:[],ru:'Искать места',en:'Scout for places'},
  scoutShelter:{group:'scout',stats:['agility','mind'],ru:'Искать укрытие',en:'Scout for shelter'},
  treasure:{group:'scout',stats:['mind','strength'],ru:'Искать сокровища',en:'Treasure hunt'},
  forage:{group:'tracker',stats:[],ru:'Собирать пищу',en:'Forage'},
  hunt:{group:'tracker',stats:['agility','strength'],ru:'Охотиться',en:'Hunt'},
  track:{group:'tracker',stats:['agility','mind'],ru:'Выслеживать существо',en:'Track creature'},
} as const;
export type Task=keyof typeof travelTasks;
export type TrackHex={q:number,r:number};
export type TrackEncounter={id?:string;hex?:TrackHex;anchor?:TrackHex;timing?:string;done?:true;declined?:true};
export type TrackOption={hex:TrackHex;anchor?:TrackHex};
export const trackAwaiting=(a:{task:string;trackApproval?:'approved'|'rejected';tier?:number})=>a.task==='track'&&a.tier===undefined&&a.trackApproval!=='approved';
export type RoleTrial={faces:number[];total:number;tier:number;weatherBanes?:1|2};
export type RoleChoice={id:string;options:RoleTrial[];recovery?:RoleTrial[];selected?:0|1};
export const roleChoicePending=(a:{roleChoice?:RoleChoice})=>!!a.roleChoice&&a.roleChoice.selected===undefined;
export type Assignment={thisWayIntent?:true;thisWayAtTest?:true;thisWayAward?:true;roleRequestId?:string;roleChoice?:RoleChoice;roleChoiceWaiting?:true;trackJourneyStarted?:true;trackRequestId?:string;trackApproval?:'approved'|'rejected';trackEncounter?:TrackEncounter;hero:string,task:Task,stat?:string,targets:string[],targetText:string,modifier:number,edge:number,tier?:number,faces?:number[],total?:number,weatherBanes?:1|2,food?:number,parts?:number,claimed?:number,claimedParts?:number};
export type Encounter={kind:'travel'|'camp'|'shelter',die:number,en:number,typeRoll?:number,category?:string,detail?:string,hex?:{q:number,r:number},plannedFrom?:{q:number,r:number},cancelled?:boolean,battleSceneId?:string,battleSceneMissing?:boolean,suggestion?:{ru:string,en:string,treasureReward?:'minor'|'major',actors?:{id:string,n:number}[],weatherOptions?:import('./vttWeather').VttWeatherId[],weatherClimates?:{climate:import('./vttCalendar').VttClimate,weather:import('./vttWeather').VttWeatherId}[],weatherAuto?:true},weatherApplied?:import('./vttWeather').VttWeatherId,done:boolean,skipped?:boolean};
export type RestAudience='master'|'all';
export type RestPlanChoice={enabled:boolean,audience:RestAudience};
export type CraftUnavailable=({key:string,recipe:string}&({reason:'expertise',expertise:string}|{reason:'tool',tool:string}|{reason:'stat',stat:'mind'|'strength'|'agility',actual:number,required:number}|{reason:'materials',material:string,missing:number}|{reason:'space'}))|{key:string,recipe?:never,reason:'resume-missing'|'help-unavailable'};
export type CraftWork={hero:string,owner:string,recipe:string,surplus:boolean,project?:string,points:number,name:string,stat:'mind'|'agility'|'strength',critical:number,multiplier:number,quota:number,rolls:{faces:number[],total:number,doom:boolean,crit:boolean,points:number,effort:boolean}[],pending?:{faces:number[],total:number,doom:boolean,crit:boolean},done:boolean,skipped?:true,effort?:number,goal?:number};
export type RestState={crafting?:CraftWork[],phase:'draft'|'event'|'miasma',elapsed:number,plan:Record<string,RestPlanChoice>,draftId?:string,requestId?:string,requester?:string,position?:{q:number,r:number},debit?:{id:string;owner:string;quantity:number;kind:string}[],members?:string[],pets?:string[],fed?:string[],petFed?:string[],magicBlocked?:string[],usedKeys?:string[],eventIndex?:number};
export const restActivities = ['none','watch','heal','manual','goodSleep','repair','tend','seclude','craft','harvest'] as const;
export type RestActivity=typeof restActivities[number];
export type RestActivityResult={id:string;activity:RestActivity;applied:boolean;target?:string;amount?:number;craft?:{recipe:string,made:number,progress:number,points:number,reason?:string};harvest?:{body:string,family:string,faces:number[],bonus:number,packed:number,overflow:number,stashId?:string};harvestReason?:'invalid'|'space'};
export type CampChoice={fullRation?:Record<string,boolean>,rationPreference?:Record<string,string>,heartyWounds?:Record<string,number[]>,dungeonCheckMinute?:number;foodDefault?:'stock'|'equivalent'|'none',lodging?:Record<string,{kind:'inn'|'home'|'guild',visitId:string}>,afterThreeDT?:boolean,advanceDate?:boolean,outdoors:boolean,miasma:boolean,miasmaChosen?:boolean,hours:number,sleep:number,conceal:boolean,feed:'forage'|'stock',food:Record<string,'stock'|'equivalent'|'none'>,wounds:Record<string,number>,wages:Record<string,string>,activities:Record<string,RestActivity>,activityTarget?:Record<string,string>,craftChoice?:Record<string,string>,craftSurplus?:Record<string,boolean>,watchHours?:Record<string,number>,miasmaWound2?:Record<string,number>,resist:Record<string,{tier:number,faces:number[],total:number,skipped?:boolean,effectSkipped?:boolean,effect?:number,ack?:boolean,choice?:'wound'|'destroy'|'npc',item?:string,target?:string,aid?:string,spentEdge?:boolean}>};
export type MiasmaEvent={hero:string,trigger:'stress'|'laziness'|'jealousHelp',amount:number};
export type DayProcedure={dayFood?:Record<string,{stock:number,fresh:number,provided:number,hearty:number}>,lodgingPaid?:Record<string,string[]>,dayInnMeals?:string[],dayLodgingDebits?:{id:string;owner:string;quantity:number;kind:string}[],rest?:RestState;interrupted?:{requestId:string,checks:Encounter[],elapsed:number,food:number,feed:number};dayMeals?:string[];dayPetMeals?:string[];miasmaEvent?:MiasmaEvent,miasmaLog?:Array<MiasmaEvent&{wounds:number[],stamina:number}>,serial:number,roles:Assignment[],checks:Encounter[],scoutedHexes?:string[],adjustTravel:number,adjustRest:number,camp:CampChoice,last?:{serial:number,requestId:string,text:string,miasma?:Array<{id:string,pair:number,effect:number,choice?:string,target?:string,item?:string}>,miasmaLog?:Array<MiasmaEvent&{wounds:number[],stamina:number}>,food:number,feed:number,gold:number,rested:number,unpaid:number,endedAt?:number,endedDay?:number,dungeonRest?:{id:string,turn:number},activities?:RestActivityResult[],elapsed?:number,members?:string[],recovered?:string[],missed?:{id:string,name:string,reason?:'food'|'sleep'|'magic'}[],wagePending?:{id:string;amount:number;payer:string;manual:boolean;deferred?:true}[],roles?:Assignment[],checks?:Encounter[],recoveryWounds?:Record<string,number>,recoveryBreakdown?:Record<string,{ordinary:number,hunger:number,exhaustion:number}>,meals?:Record<string,{stock:number,fresh:number,provided:number,hearty:number,healed:number}>,resources?:{id:string;owner:string;quantity:number;kind:string;halfUnits?:number;rationType?:string}[],wages?:{id:string;amount:number;payer:string;manual:boolean;payment?:'external'}[]},};
export const taskGroup=(t:Task)=>travelTasks[t]?.group;
export const roleOrder=['none','support','guide','scout','tracker'];
export const defaultCamp=(miasma=false):CampChoice=>({advanceDate:true,outdoors:true,miasma,hours:6,sleep:4,conceal:false,feed:'forage',food:{},wounds:{},miasmaWound2:{},wages:{},activities:{},activityTarget:{},watchHours:{},resist:{}});
export const emptyProcedure=(serial=1,miasma=false):DayProcedure=>({serial,roles:[],checks:[],adjustTravel:0,adjustRest:0,camp:defaultCamp(miasma)});
export const encounterCategories={
  monster:['Бродячие чудовища','Wandering monsters'],nearby:['Из ближайшего логова','Nearby monsters'],weather:['Непогода','Bad weather'],merchant:['Торговцы','Merchants'],touched:['Миазменные люди','Miasma-touched'],strong:['Сильная Миазма','Strong Miasma'],traveler:['Путники','Travelers'],animal:['Дикие звери','Wild animals']
} as const;
export const encounterCategory=(d:number)=>d<=20?'monster':d<=40?'nearby':d<=45?'weather':d<=50?'merchant':d<=70?'touched':d<=75?'strong':d<=80?'traveler':'animal';
export function procedureEffects(p:DayProcedure,mode:number,previewActive?:ReadonlySet<string>,privateGuide=false){
 const result={guide:0,travel:0,rest:0,travelChecks:2,campChecks:1,food:0,parts:0,shelter:false,lost:false,backOnTrack:0,places:false,treasures:0,support:{} as Record<string,number>,miasmaSupport:{} as Record<string,number>};
 if(p.roles.some(a=>a.thisWayAward))result.guide++;
 for(const a of p.roles){
  if(privateGuide&&taskGroup(a.task)==='guide')continue;
  // Planning reveals only the two deterministic numeric modifiers. The
  // assignments stay editable and consume no dice until normal resolution.
  const t=a.tier??(previewActive?.has(a.hero)&&['normalRoute','scoutDanger'].includes(a.task)?3:undefined);
  if(t===undefined)continue;
  const add=(record:Record<string,number>,n:number)=>{for(const id of a.targets)record[id]=(record[id]??0)+n;};
  switch(a.task){
   case 'supportMiasma':add(result.miasmaSupport,1);break;
   case 'supportAll':add(result.support,t===1?-1:t===2?1:2);break;
   case 'normalRoute':result.guide+=1;break;
   case 'secretPath':if(t===1)result.lost=true;else if(t===2){result.guide--;result.travel--;}else result.travel-=2;break;
   case 'shortcut':if(t===1)result.lost=true;else if(t===2){result.guide++;result.travel++;}else result.guide+=2;break;
   case 'backOnTrack':result.backOnTrack=t;break;
   case 'scoutDanger':result.travel--;break;
   case 'scoutPlaces':result.places=true;break;
   case 'scoutShelter':if(t===1)result.campChecks++;else if(t===2){result.rest--;result.travel++;}else result.shelter=true;break;
   case 'treasure':if(t<=2)result.travelChecks++;if(t>=2)result.treasures++;break;
   case 'forage':result.food+=Math.max(0,1-(a.claimed??0));break;
   case 'hunt':if(t===1)result.travelChecks++;else {if(t===2)result.travel++;result.food+=Math.max(0,(a.food??0)-(a.claimed??0));result.parts+=Math.max(0,(a.parts??0)-(a.claimedParts??0));}break;
   case 'track':if(t===1)result.travelChecks++;break;
  }
 }
 return {...result,travelEN:Math.max(1,mode*2+result.travel+p.adjustTravel),campEN:Math.max(1,mode*2+result.rest+p.adjustRest-Number(p.camp.conceal||Object.entries(p.camp.activities).some(([hero,action])=>action==='seclude'&&p.camp.hours>Math.min(p.camp.sleep,Math.max(0,p.camp.hours-(p.camp.watchHours?.[hero]??0))))))};
}
export function orderedRoles(p:DayProcedure){return [...p.roles].sort((a,b)=>roleOrder.indexOf(taskGroup(a.task))-roleOrder.indexOf(taskGroup(b.task)));}
