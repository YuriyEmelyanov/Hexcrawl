import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const top=resolve(process.argv[2]??resolve(import.meta.dirname,'../v7-thisway-browser-sync'));
const load=p=>import(pathToFileURL(resolve(top,p)).href);
const {candidateRoom,nextRoom,roomView,roomHeroView,serialiseRoom,restoreRoom}=await load('scripts/vtt-preview/room-model.mjs');
const {emptyExpedition}=await load('scripts/vtt-preview/expedition.mjs');
const {anchorVttVillageCycle,vttCalendarMinute}=await load('src/vttCalendar.ts');
const {emptyProcedure}=await load('src/crowsProcedure.ts');
const {dawn}=await load('src/crowsDay.ts');
const {regionFixture}=await load('test/helpers/region-fixture.mjs');
const {activeCrowVillage}=await load('scripts/vtt-preview/crow-institution-visits.mjs');
const {crowPurchaseGold}=await load('scripts/vtt-preview/crow-institution-purchase.mjs');
const {campPreview}=await load('scripts/vtt-preview/crow-day-procedure.mjs');
const {hirelingWage}=await load('scripts/vtt-preview/crow-hirelings.mjs');
const {rollHistoryPage}=await load('scripts/vtt-preview/roll-history.mjs');
const uid=()=>crypto.randomUUID(),icon='/poi/v2/land/village.svg',icons=new Set([icon]),home='poi:1:0,0',ta='a'.repeat(64),tb='b'.repeat(64);
const digestMap=async x=>typeof x==='string'?x:createHash('sha256').update(JSON.stringify(x)).digest('hex');
const opts=(master,token=ta,random=()=>.99)=>({random,sharedHeroControl:true,heroAccessToken:master?undefined:token,digestMap});
const act=(r,kind,fields={},master=true,token=ta,random=()=>.99)=>nextRoom(r,{kind,revision:r.state.revision,...fields},master,opts(master,token,random));
const op=(r,op,fields={},master=true,token=ta,random=()=>.99)=>act(r,'expedition',{op,serial:r.expedition.procedure.serial,...fields},master,token,random);
const reload=r=>restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(r))),icons);
const settle=r=>r.travelMemory?{...r,travelMemory:{...r.travelMemory,startedAt:Date.now()-10000}}:r;
const food=(r,id)=>r.inventory.entries.filter(x=>x.holder===id&&x.gear?.itemId==='crow-pt3-item-ration').reduce((n,x)=>n+x.quantity,0);
const ownItems=(r,id)=>r.inventory.entries.filter(x=>x.holder===id).map(x=>[x.gear?.itemId,x.quantity]);
async function fixture(level,prosperity){
 const map=regionFixture();map.ui.crowsEnabled=true;map.map.regions[0].hexes=[0,1,2,3,4,5].map(q=>({q,r:0}));map.map.regions[0].heightLevel=1;map.map.regions[0].biomeId='open_plains';map.map.regions[0].pointsOfInterest=[{q:0,r:0}];map.map.regions[0].pointOfInterestKinds={'0,0':'village'};map.map.regions[0].suppressCentralPoi=true;map.map.regions[1].hexes=[{q:7,r:0}];map.map.regions[1].pointsOfInterest=[];map.map.regions[1].pointOfInterestKinds={};map.map.regions[1].suppressCentralPoi=true;map.map.biomeOverrideByHexKey={};map.map.roads=[];map.map.rivers=[];map.map.crowsSettlements={starterGranted:true,byPoi:{[home]:{home:true,prosperity,buildings:[{type:'barracks',level}]}}};
 const a=uid(),b=uid(),pa=uid(),pb=uid(),note=uid(),purse=uid(),cash=uid(),ra=uid(),rb=uid(),hench=uid();
 const point={q:0,r:0,icon,visibilityKey:'poi:'+home+':village',discovery:'passage',label:'Home',fill:'#112233',noteId:note};
 const base={version:1,edition:'PT3',stamina:3,maxStamina:7,effort:1,maxEffort:2,speed:5,mind:2,agility:1,strength:1,level:1,xp:0,restedXP:0,villageId:note};
 const ration=(id,holder)=>({id,holder,name:'Ration',quantity:3,gear:{width:1,stack:6,itemId:'crow-pt3-item-ration',catalogue:'Ration'}});
 let r={...candidateRoom({save:map,position:{q:0,r:0},routes:[],marks:[],pois:[point],connectedOverview:true},icons),masterKey:'m'.repeat(32),playerPath:'/play/'+'p'.repeat(22),mapDigest:await digestMap(['crows',map.map]),retiredPlayerKeys:[],calendar:anchorVttVillageCycle({mode:'date-time',date:{year:100,month:7,day:1},time:'20:00',parts:['date','time'],climate:'summer'}),heroCards:[{id:a,name:'Ada',revision:0,description:'',crow:{...base,slotEntry1:purse,slotEntry2:ra}},{id:b,name:'Bram',revision:0,description:'',crow:{...base,slotEntry1:rb}}],heroAccess:{revision:1,players:[{id:pa,name:'P1',digest:ta},{id:pb,name:'P2',digest:tb}],assignments:{[a]:pa,[b]:pb}},inventory:{version:1,entries:[{id:purse,holder:a,name:'Coin purse',quantity:1,gear:{width:1,stack:1,coinPurse:true,catalogue:'Coin purse',itemId:'crow-pt3-item-coin-purse'}},{id:cash,holder:a,name:'gc',quantity:100,containedIn:purse},ration(ra,a),ration(rb,b)],receipts:[]},expedition:{...emptyExpedition(),clock:true,day:{...dawn,manualRange:3},profiles:[a,b].map(id=>({id,away:false,pace:5,load:0,limit:10,color:'#ff947b'})),assets:[],stores:[],procedure:emptyProcedure()}};
 const n=roomView(r,true).villageVisitChoices[0].noteId;r={...r,heroCards:r.heroCards.map(h=>({...h,crow:{...h.crow,villageId:n}}))};r=await act(r,'enter-village',{noteId:n});assert.ok(r);return {r,a,b,pa,pb,hench,n};
}
const rows=[];
for(const [level,prosperity] of [[5,10],[5,9],[4,10]]){
 const f=await fixture(level,prosperity);let r=f.r;
 const guest=roomView(r,false,undefined,f.pa),other=roomView(r,false,undefined,f.pb);
 const hint=guest.villageServiceOptions.find(o=>o.type==='barracks'&&o.id==='hire');assert.ok(hint);assert.equal(hint.level,level);assert.equal(hint.hintRu.includes('12 личных пайков'),level===5&&prosperity===10);
 const visit=activeCrowVillage(r),request={kind:'crow-village-service-request',id:f.a,village:visit.noteId,villageVisitBasis:visit.id,routeBasis:r.routeInputRevision??0,building:'barracks',level,service:'hire',detail:'Факельщик',requestId:uid(),revision:r.state.revision};
 assert.equal(await nextRoom(r,request,false,opts(false,tb)),null);assert.equal(await nextRoom(r,{...request,level:1},false,opts(false,ta)),null);
 r=await nextRoom(r,request,false,opts(false,ta));assert.ok(r);assert.equal(r.heroCards.length,2);assert.equal(crowPurchaseGold(r,f.a),100);assert.ok(rollHistoryPage(r.rollHistory,null,true).rows.some(x=>x.restEvent?.text?.ru?.includes('Оплата не совершена')));assert.ok(!rollHistoryPage(r.rollHistory,null,false).rows.some(x=>x.restEvent?.text?.ru?.includes('Запрос услуги')));
 const req2={...request,revision:r.state.revision};assert.equal(await nextRoom(r,req2,false,opts(false,ta)),r);r=reload(r);assert.ok(r);assert.equal(r.heroCards.length,2);
 const command={kind:'create-hero',id:f.hench,hirelingProfile:'torchbearer',hirelingPlayerId:f.pa,hirelingName:'Torch companion',hirelingMaxPower:2*level,revision:r.state.revision};
 assert.equal(await nextRoom(r,command,false,opts(false,ta)),null);const beforeGold=crowPurchaseGold(r,f.a);r=await nextRoom(r,command,true,opts(true));assert.ok(r);
 const expected=level===5&&prosperity===10?12:0;const actual=food(r,f.hench);const kit=ownItems(r,f.hench);assert.equal(crowPurchaseGold(r,f.a),beforeGold);assert.equal(r.heroCards.filter(c=>c.id===f.hench).length,1);assert.equal(await nextRoom(r,command,true,opts(true)),r);
 const av=await roomHeroView(r,ta,async x=>x,true),bv=await roomHeroView(r,tb,async x=>x,true);assert.ok(av.cards.some(c=>c.id===f.hench));assert.ok(!bv.cards.some(c=>c.id===f.hench));assert.equal(av.cards.find(c=>c.id===f.hench).crow.xp,undefined);r=reload(r);assert.equal(food(r,f.hench),actual);assert.deepEqual(ownItems(r,f.hench),kit);assert.equal(r.expedition.profiles.find(p=>p.id===f.hench).away,false);
 // The party leaves, travels one hex and rests without manually adding provisions. Existing normal rest authority exposes lack of personal food.
 r=await act(r,'leave-village');assert.ok(r);r=await op(r,'crow-role',{hero:f.a,task:'normalRoute'});assert.ok(r);r=await op(r,'crow-role',{hero:f.b,task:'scoutDanger'});assert.ok(r);r=await op(r,'crow-role',{hero:f.hench,task:'supportAll',stat:'mind',targets:[f.a]});assert.ok(r);
 r=await op(r,'crow-roles-all',{},true,ta,()=>.9);assert.ok(r);r=await op(r,'crow-check-all');assert.ok(r);r=await act(r,'propose-route',{route:[0]},false);assert.ok(r);r=await act(r,'confirm');assert.ok(r);assert.equal(r.state.position.q,1);assert.equal(r.expedition.day.spent,1);
 r=await op(settle(r),'crow-camp-request',{},false);assert.ok(r);r=await op(r,'crow-camp-set',{field:'miasma',value:false});assert.ok(r);r=await op(r,'crow-camp-plan',{key:'all',enabled:false});assert.ok(r);
 let preview=campPreview(r),h=preview.heroRows.find(x=>x.id===f.hench);assert.ok(h);const foodOk=h.foodOk,personalFood=h.food,otherFood=food(r,f.a)+food(r,f.b),beforeStamina=r.heroCards.find(c=>c.id===f.hench).crow.stamina,beforeRest=vttCalendarMinute(r.calendar);assert.equal(actual,0,'document observed baseline, not expected rule');assert.equal(foodOk,false);
 let manualControl=null;if(expected===12){let m=r;for(let i=0;i<2;i++){m=await act(m,'inventory-add',{holder:f.hench,itemId:'crow-pt3-item-ration',quantity:6,requestId:uid()});assert.ok(m);}assert.equal(food(m,f.hench),12);assert.equal(campPreview(m).heroRows.find(x=>x.id===f.hench).foodOk,true);m=await op(m,'crow-confirm-camp',{requestId:uid()});assert.ok(m);assert.equal(food(m,f.hench),11);assert.ok(!m.expedition.procedure.last.missed.some(x=>x.id===f.hench&&x.reason==='food'));manualControl={quantityBefore:12,quantityAfter:11,foodOk:true,inventoryFit:true,notNewRuleImplementation:true};}
 const rest={kind:'expedition',op:'crow-confirm-camp',serial:r.expedition.procedure.serial,requestId:uid(),revision:r.state.revision};r=await nextRoom(r,rest,true,opts(true));assert.ok(r);let last=r.expedition.procedure.last;assert.ok(last.missed.some(x=>x.id===f.hench&&x.reason==='food'));assert.equal(last.wagePending.find(x=>x.id===f.hench).amount,hirelingWage('torchbearer'));assert.equal(crowPurchaseGold(r,f.a),100);assert.equal(food(r,f.a)+food(r,f.b),otherFood-2);const afterFood=food(r,f.hench),afterStamina=r.heroCards.find(c=>c.id===f.hench).crow.stamina;assert.equal(vttCalendarMinute(r.calendar)-beforeRest,360);
 const retry=await nextRoom(r,rest,true,opts(true));assert.ok(!retry||retry===r||vttCalendarMinute(retry.calendar)===vttCalendarMinute(r.calendar));assert.equal(await op(r,'crow-wages-pay',{hero:f.hench,payer:f.a},false),null);r=await op(r,'crow-wages-pay',{hero:f.hench,payer:f.a});assert.ok(r);assert.equal(crowPurchaseGold(r,f.a),90);assert.equal(await op(r,'crow-wages-pay',{hero:f.hench,payer:f.a}),null);r=reload(r);assert.equal(crowPurchaseGold(r,f.a),90);assert.equal(food(r,f.hench),0);assert.equal(r.expedition.procedure.last.wagePending.length,0);
 rows.push({level,prosperity,manualControl,hint:hint.hintRu,expectedBonus:expected,actualBonus:actual,hireKit:kit,serviceRequest:{authorizedOwner:true,wrongOwnerRejected:true,invalidLevelRejected:true,privateChat:true,noPayment:true,noAutomaticCreation:true,replaySafe:true},hire:{owner:true,foreignSheetHidden:true,replaySingleCard:true,noXp:true,assignedInParty:true},camp:{foodOk,personalFood,afterFood,beforeStamina,afterStamina,missedReason:'food',otherFoodBefore:otherFood,otherFoodAfter:food(r,f.a)+food(r,f.b),wage:10,goldBefore:100,goldAfter:90,replaySafe:true,reload:true},verdict:expected===actual?'control pass':'missing advertised capstone rations on existing hire workflow'});
}
console.log(JSON.stringify({profile:'Crows',rows,limits:'Existing player service request + GM manual creation, no actual UI browser. Manual hire is not bound to barracks source. No claim all manual hires should receive bonus.'}));
