import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {regionFixture} from './helpers/region-fixture.mjs';
import {candidateRoom,nextRoom,roomView} from '../scripts/vtt-preview/room-model.mjs';
import {anchorVttVillageCycle} from '../src/vttCalendar.ts';
import {rollCrowTreasure,resolveTreasureEnchant} from '../scripts/vtt-preview/crow-treasure-resolver.mjs';
import {createCrowTreasure,settleCrowTreasure,treasureFor,exchangeCrowTreasure,templeExchangeItems} from '../scripts/vtt-preview/crow-treasure-room.mjs';
import {changeCrowDay,prepareCrowTravelDay} from '../scripts/vtt-preview/crow-day-procedure.mjs';
import {emptyExpedition,readExpedition,expeditionView} from '../scripts/vtt-preview/expedition.mjs';
import {readStoredInventory,applyCrowStock} from '../scripts/vtt-preview/inventory.mjs';
import {emptyProcedure} from '../src/crowsProcedure.ts';
import {dawn} from '../src/crowsDay.ts';
import {crowPT3BaseItemById} from '../scripts/vtt-preview/crow-pt3-base-items.mjs';
const uid=()=>crypto.randomUUID(),rng=(...values)=>()=>values.shift()??.34;
const face=(n,s=100)=>(n-.5)/s;
function setup(){const a=uid(),b=uid(),base={version:1,edition:'PT3',stamina:3,maxStamina:7,effort:1,maxEffort:2,speed:5,mind:2,agility:1,strength:1},entries=[];const full={...base};for(const [zone,n] of [['slot',10],['belt',4],['hand',2]])for(let i=1;i<=n;i++){const id=uid();full[zone+'Entry'+i]=id;entries.push({id,holder:b,name:'Full '+zone+i,quantity:1,gear:{width:1,stack:1}});}
 const heroCards=[{id:a,name:'Ada',revision:0,description:'',crow:{...base}},{id:b,name:'Bora',revision:0,description:'',crow:full}];
 const room={state:{revision:1,position:{q:0,r:0},mapMode:'crows'},heroCards,inventory:{version:1,entries,receipts:[]},expedition:{...emptyExpedition(),day:{...dawn},procedure:emptyProcedure(),profiles:heroCards.map(({id})=>({id,away:false,pace:5,load:0,limit:10,color:'#ff947b'}))},cells:new Map([['0,0',{q:0,r:0,biome:'open_plains',height:1}]]),pois:new Map(),routes:[],marks:[],history:['0,0']};return {room,a,b};}
const cmd=(r,op,extra={},random=()=>.9,master=true,controlled=[])=>changeCrowDay(r,{kind:'expedition',op,revision:r.state.revision,serial:r.expedition.procedure?.serial??1,...extra},master,controlled,{random});
test('all 200 table results resolve with actual catalogue, 34 winter gear, cross table, 101+ without bonus carryover, independent secondary dice',()=>{
 for(const kind of ['minor','major'])for(let n=1;n<=100;n++){const r=rollCrowTreasure(kind,rng(face(n),.55));assert.ok(r.items.length,`${kind} ${n}`);for(const i of r.items)if(i.itemId)assert.ok(crowPT3BaseItemById(i.itemId));}
 assert.equal(rollCrowTreasure('minor',rng(face(34))).items[0].itemId,'crow-pt3-item-cold-weather-gear');
 const cross=rollCrowTreasure('minor',rng(face(100),face(3)));assert.deepEqual(cross.trace.map(x=>x.label),['minor','major']);assert.equal(cross.items[0].itemId,'crow-pt3-item-boom-wand');
 const split=rollCrowTreasure('minor',rng(face(99),face(34),face(8)),3);assert.equal(split.items.length,2);assert.deepEqual(split.trace.map(x=>x.formula),['1d100+3','1d100','1d100']);
 const ammo=rollCrowTreasure('minor',rng(face(21),face(4,10),face(6,10)));assert.equal(ammo.items[0].ammoRemaining,9);assert.equal(ammo.trace[1].formula,'2d10-1');
 const gem=rollCrowTreasure('minor',rng(face(33),face(76)));assert.equal(gem.items[0].value,10);assert.match(gem.items[0].en,/Ruby/);
 const spell=rollCrowTreasure('minor',rng(face(80),face(2,6)));assert.ok(spell.items[0].choices.every(id=>crowPT3BaseItemById(id).school==='Benefaction'));
 const enchanted=rollCrowTreasure('major',rng(face(99),face(1,6),face(1,6),face(1)));assert.equal(enchanted.items[0].enchantment,true);const result=resolveTreasureEnchant(enchanted.items[0],1,rng(face(18)));assert.equal(result.complete,true);assert.match(result.item.en,/Glow/);
});
test('successful scout role independent roll/auto award, projection scoped to owner; retry, save, transfer provenance and override',()=>{
 let {room:r,a,b}=setup();r=cmd(r,'crow-role',{hero:a,task:'treasure',stat:'mind'});assert.ok(r);
 const before=r;r=cmd(r,'crow-role-roll',{hero:a},rng(.9,.9,face(34)),false,[r.heroCards[0]]);assert.ok(r);const role=r.expedition.procedure.roles[0];assert.equal(role.tier,3);assert.equal(r.expedition.treasures.length,1);
 const found=r.expedition.treasures[0].items[0];assert.equal(found.status,'packed');const row=r.inventory.entries.find(x=>x.id===found.entryId);assert.equal(row.holder,a);assert.equal(row.gear.itemId,'crow-pt3-item-cold-weather-gear');assert.equal(row.treasureFind.id,found.id);assert.equal(r.rollHistory.at(-2).visibility,'gm');assert.equal(r.rollHistory.at(-2).rolls[0].groups[0].faces[0],34);
 assert.equal(treasureFor(r,false,[r.heroCards[0]]).treasureResults.length,1);assert.deepEqual(treasureFor(r,false,[r.heroCards[0]]).treasureResults[0].trace,r.expedition.treasures[0].trace);assert.equal(treasureFor(r,false,[r.heroCards[1]]).treasureResults.length,0);assert.ok(readExpedition(r.expedition,r.heroCards));assert.deepEqual(readStoredInventory(r.inventory,r.heroCards).entries.find(x=>x.id===row.id).treasureFind,row.treasureFind);
 assert.equal(cmd(r,'crow-role-roll',{hero:a},()=>{throw Error('rerolled')},false,[r.heroCards[0]]),null);assert.equal(cmd(r,'crow-role-override',{hero:a,tier:1}),null);const same=cmd(r,'crow-role-override',{hero:a,tier:2},()=>{throw Error('rerolled')});assert.equal(same.expedition.treasures.length,1);assert.equal(before.inventory.entries.length,16);
});
test('full backpack leaves stable pending record; GM can reassign same find and later day does not reroll or lose it',()=>{
 const {room,a,b}=setup();const id=uid();let r=createCrowTreasure(room,{kind:'minor',recipient:b,source:'gm:'+id,id,random:rng(face(34))});assert.ok(r);const find=r.expedition.treasures[0].items[0];assert.equal(find.status,'pending');assert.equal(r.inventory.entries.length,16);assert.equal(createCrowTreasure(r,{kind:'minor',recipient:b,source:'gm:'+id,id,random:()=>{throw Error('reroll')}}),r);
 assert.ok(readExpedition(r.expedition,r.heroCards));r={...r,expedition:{...r.expedition,procedure:emptyProcedure(2)}};r=settleCrowTreasure(r,{treasureId:id,findId:find.id,recipient:a});assert.ok(r);assert.equal(r.expedition.treasures[0].items[0].status,'packed');assert.equal(r.inventory.entries.length,17);assert.equal(settleCrowTreasure(r,{treasureId:id,findId:find.id,recipient:b}),r);
});
test('traveler rewards require explicit GM earned action; no automatic gift for a merely proposed encounter or replay',()=>{
 let {room:r,a}=setup();const check={kind:'travel',die:1,en:4,done:false,typeRoll:80,category:'traveler',suggestion:{ru:'Помощь',en:'Aid',treasureReward:'major'}};r.expedition.procedure.checks=[check];assert.ok(readExpedition(r.expedition,r.heroCards));assert.equal(r.expedition.treasures,undefined);
 assert.equal(cmd(r,'crow-treasure-traveler',{index:0,recipient:a},rng(face(3)),false,[r.heroCards[0]]),null);
 const next=cmd(r,'crow-treasure-traveler',{index:0,recipient:a},rng(face(3)));assert.ok(next);assert.equal(next.inventory.entries.find(x=>x.gear?.itemId==='crow-pt3-item-boom-wand').holder,a);assert.equal(cmd(next,'crow-treasure-traveler',{index:0,recipient:a},()=>{throw Error('reroll')}),next);
});
test('temple exchange selects only owned eligible magic, commits item debit with modified roll, awards without re-exchange',()=>{
 const {room,a,b}=setup(),noteId=uid(),visitId=uid(),locator='poi:1:0,0',entryId=uid();let r={...room,routeInputRevision:3,pois:new Map([['0,0',[{q:0,r:0,noteId,discovery:'passage',visibilityKey:'poi:'+locator+':village'}]]]),authorSave:{map:{crowsSettlements:{byPoi:{[locator]:{prosperity:5,buildings:[{type:'temple',level:2}]}}}}},villageVisit:{id:visitId,locator,noteId,position:{q:0,r:0}}};
 const added=applyCrowStock(r.inventory,r.heroCards,[],{kind:'inventory-add',requestId:entryId,holder:a,itemId:'crow-pt3-item-boom-wand',quantity:1,revision:r.state.revision},'master',()=>true,r.state.revision,undefined,undefined);r={...r,...added};assert.equal(templeExchangeItems(r,r.heroCards[0]).length,1);
 const action={id:a,entryId,village:noteId,villageVisitBasis:visitId,routeBasis:3,revision:r.state.revision,requestId:uid(),building:'temple',service:'exchange',level:2,detail:''};
 assert.equal(exchangeCrowTreasure(r,action,false,[r.heroCards[1]]),null);const next=exchangeCrowTreasure(r,action,false,[r.heroCards[0]],{random:rng(face(57))});assert.ok(next);const record=next.expedition.treasures[0];assert.equal(record.kind,'minor');assert.equal(record.modifier,7);assert.equal(record.trace[0].formula,'1d100+7');assert.equal(next.inventory.entries.find(i=>i.id===entryId).quantity,0);const reward=next.inventory.entries.find(i=>i.id===record.items[0].entryId);assert.equal(reward.gear.itemId,'crow-pt3-item-healing-potion');assert.equal(reward.treasureFind.exchange,true);assert.deepEqual(templeExchangeItems(next,next.heroCards[0]),[]);
});


test('mixed-owner treasure split redacts unrelated dice, keeps each final table result and master trace',()=>{
 let {room,a,b}=setup();const id=uid();let r=createCrowTreasure(room,{kind:'minor',source:'gm:'+id,id,modifier:3,random:rng(face(99),face(34),face(33),face(76))});assert.ok(r);
 const [first,second]=r.expedition.treasures[0].items;assert.equal(first.roll,34);assert.equal(second.roll,33);
 r=settleCrowTreasure(r,{treasureId:id,findId:first.id,recipient:a});r=settleCrowTreasure(r,{treasureId:id,findId:second.id,recipient:b});assert.ok(r);
 const ownerA=treasureFor(r,false,[r.heroCards[0]]).treasureResults[0],ownerB=treasureFor(r,false,[r.heroCards[1]]).treasureResults[0],gm=treasureFor(r,true).treasureResults[0];
 assert.deepEqual(ownerA.items.map(i=>i.roll),[34]);assert.deepEqual(ownerB.items.map(i=>i.roll),[33]);assert.deepEqual(ownerA.trace,[]);assert.deepEqual(ownerB.trace,[]);assert.doesNotMatch(JSON.stringify(ownerA),/Ruby/);assert.equal(gm.trace.length,4);assert.deepEqual(gm.items.map(i=>i.roll),[34,33]);
});

test('room dispatcher permits dungeon roll and pending settle, preserves dungeon provenance, blocks active rest and traveler rewards',async()=>{
 const {room:seed,a,b}=setup(),save=regionFixture(),icon='/poi/v2/land/tower.svg',paths=new Set([icon]);save.ui.crowsEnabled=true;
 const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
 const r0=candidateRoom({save,position:{q:2,r:0},routes:[],marks:[],pois:[{q:2,r:0,icon,fill:'#112233',visibilityKey:'poi:secret',authorFields:{name:'PRIVATE TOWER'},discovery:'interaction'}]},paths);
 let r={...r0,calendar:anchorVttVillageCycle({mode:'date-time',date:{year:2000,month:2,day:19},time:'17:42',parts:['date','time'],climate:'winter'}),masterKey:'m'.repeat(32),playerPath:'/play/'+'p'.repeat(22),mapDigest:hash([r0.state.mapMode,save.map]),retiredPlayerKeys:[],heroCards:seed.heroCards,inventory:seed.inventory,expedition:{...seed.expedition,clock:true}};
 const action=(room,fields,random=()=>.99,master=true)=>nextRoom(room,{revision:room.state.revision,...fields},master,{now:()=>1000,digestMap:hash,sharedHeroControl:true,random});
 const exp=(room,op,fields={},random=()=>.99,master=true)=>action(room,{kind:'expedition',op,serial:room.expedition.procedure?.serial??1,...fields},random,master);
 const point=r.pois.get('2,0')[0].noteId;
 r=await action(r,{kind:'dungeon',op:'enter',pointId:point});assert.ok(r);const dungeonId=r.dungeon.id,firstTurn=r.dungeonClock.turn;
 const onlyPending=await exp(r,'crow-treasure-roll',{table:'minor',recipient:b,requestId:uid()},rng(face(34)));assert.ok(onlyPending);assert.equal(onlyPending.expedition.treasures[0].items[0].status,'pending');assert.equal(await action(onlyPending,{kind:'dungeon',op:'greed-classify',dungeonId,greedEligibility:r.dungeon.greedEligibility==='first'?'return':'first'}),null,'finding treasure locks classification before packing');
 const requestId=uid();assert.equal(await exp(r,'crow-treasure-roll',{table:'minor',recipient:a,requestId},()=>{throw Error('unauthorized roll')},false),null);
 r=await exp(r,'crow-treasure-roll',{table:'minor',recipient:a,requestId},rng(face(34)));assert.ok(r);const record=r.expedition.treasures.find(x=>x.id===requestId),find=record.items[0];assert.equal(find.status,'packed');
 const item=r.inventory.entries.find(x=>x.id===find.entryId);assert.equal(item.holder,a);assert.equal(item.dungeonFind.dungeonId,dungeonId);assert.equal(item.dungeonFind.pointId,point);assert.equal(item.dungeonFind.turn,firstTurn);assert.equal(r.dungeon.greedLocked,true);
 assert.equal(await exp(r,'crow-treasure-roll',{table:'minor',recipient:a,requestId},()=>{throw Error('rerolled')}),r);
 const pendingId=uid();r=await exp(r,'crow-treasure-roll',{table:'minor',recipient:b,requestId:pendingId},rng(face(34)));assert.ok(r);const pending=r.expedition.treasures.find(x=>x.id===pendingId).items[0];assert.equal(pending.status,'pending');
 r=await exp(r,'crow-treasure-settle',{treasureId:pendingId,findId:pending.id,recipient:a});assert.ok(r);assert.equal(r.expedition.treasures.find(x=>x.id===pendingId).items[0].status,'packed');assert.equal(r.inventory.entries.find(x=>x.id===pending.id).dungeonFind.turn,firstTurn);
 assert.equal(await exp(r,'crow-treasure-settle',{treasureId:pendingId,findId:pending.id,recipient:b}),r);
 assert.equal(await exp(r,'crow-treasure-traveler',{index:0,recipient:a}),null);
 assert.doesNotMatch(JSON.stringify(roomView(r,false)),/PRIVATE TOWER/);
 r=await exp(r,'crow-camp-request');assert.ok(r);r=await exp(r,'crow-confirm-camp',{requestId:uid()},()=>0);assert.ok(r);assert.equal(r.expedition.procedure.rest.phase,'event');
 assert.equal(await exp(r,'crow-treasure-roll',{table:'minor',recipient:a,requestId:uid()},()=>{throw Error('resting roll')}),null);
 assert.equal(await exp(r,'crow-treasure-settle',{treasureId:pendingId,findId:pending.id,recipient:b}),null);
});
