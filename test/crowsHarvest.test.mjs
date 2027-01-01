import test from 'node:test';
import assert from 'node:assert/strict';
import {changeCrowDay,campPreview,validDayProcedure,procedureFor} from '../scripts/vtt-preview/crow-day-procedure.mjs';
import {prepareCrowEncounterBattle,readBattleScene,changeBattleScene} from '../scripts/vtt-preview/battle-scene.mjs';
import {harvestCandidates} from '../scripts/vtt-preview/crow-harvest.mjs';
import {readStoredInventory} from '../scripts/vtt-preview/inventory.mjs';
import {emptyExpedition,readExpedition} from '../scripts/vtt-preview/expedition.mjs';
import {emptyProcedure} from '../src/crowsProcedure.ts';
import {dawn} from '../src/crowsDay.ts';
const uuid=()=>crypto.randomUUID(),prefix='crow-pt3-item-';
function fixture({oneCell=false,trait=false,unknown=false}={}){
 const ada=uuid(),bram=uuid(),ration=uuid(),ration2=uuid(),base={version:1,edition:'PT3',stamina:3,maxStamina:7,effort:0,maxEffort:2,speed:5,mind:3,agility:1,strength:1,xp:0,level:1,restedXP:0};
 const cards=[{id:ada,name:'Ada',revision:0,description:'',crow:{...base,slotEntry1:ration,...(trait&&{purchasedTraits:['trait-leverage-7']})}},
  {id:bram,name:'Bram',revision:0,description:'',crow:{...base,slotEntry1:ration2}}];
 const entries=[{id:ration,holder:ada,name:'Ration',quantity:4,gear:{width:1,stack:6,itemId:prefix+'ration',catalogue:'Ration'}},{id:ration2,holder:bram,name:'Ration',quantity:4,gear:{width:1,stack:6,itemId:prefix+'ration',catalogue:'Ration'}}];
 if(oneCell)for(const key of [...Array.from({length:8},(_,i)=>'slotEntry'+(i+2)),...Array.from({length:4},(_,i)=>'beltEntry'+(i+1)),'handEntry1','handEntry2']){const id=uuid();cards[0].crow[key]=id;entries.push({id,holder:ada,name:'Filler',quantity:1,gear:{width:1,stack:1}});}
 const expedition={...emptyExpedition(),day:{...dawn},profiles:cards.map(({id})=>({id,away:false,pace:5,load:0,limit:10,color:'#ff947b'})),assets:[],stores:[]};
 let room={state:{mapMode:'crows',position:{q:0,r:0},revision:0},heroCards:cards,inventory:{version:1,entries,receipts:[]},expedition,roster:{version:1,pets:[],cargo:[],members:[],vehicles:[],receipts:[]},cells:new Map([['0,0',{q:0,r:0,biome:'open_plains',height:1}],['1,0',{q:1,r:0,biome:'open_plains',height:1}]]),pois:new Map(),routes:[],marks:[],history:['0,0']};
 room=prepareCrowEncounterBattle(room,[{id:'demon-g',n:1}],room.state.position,'Secret encounter');
 const body=room.battleScene.participants.find(x=>x.kind==='opponent');
 room={...room,battleScene:{...room.battleScene,participants:room.battleScene.participants.map(x=>x===body?{...x,position:{col:5,row:5},stats:{...x.stats,stamina:0},...(unknown&&{profileId:undefined,token:undefined,category:'monster',name:'Custom body'})}:x)}};
 return {room,ada,bram,body:body.id,scene:room.battleScene.id,ration};
}
const proc=r=>r.expedition.procedure??emptyProcedure();
const cmd=(r,op,extra={},who='master',random=()=>.999)=>changeCrowDay(r,{kind:'expedition',op,revision:r.state.revision,serial:proc(r).serial,...extra},who==='master',who==='master'?[]:r.heroCards.filter(c=>c.id===who),{random});
const owner=r=>r.heroCards[0].id;
const own=(r,id)=>procedureFor(r,false,r.heroCards.filter(c=>c.id===id)).procedureRest?.own?.[0];
const parts=(r,id)=>r.inventory.entries.filter(x=>x.holder===id&&x.gear?.itemId===prefix+'creature-part-demon'&&x.quantity>0);
const dice=(...faces)=>()=>{assert.ok(faces.length);return (faces.shift()-.5)/6;};
function draft(r){r=cmd(r,'crow-camp-request');r=cmd(r,'crow-camp-set',{field:'miasma',value:false});r=cmd(r,'crow-camp-set',{field:'outdoors',value:false});return r;}
function choose(r,id,body){r=cmd(r,'crow-camp-set',{hero:id,field:'activities',value:'harvest'},id);assert.ok(r);r=cmd(r,'crow-camp-set',{hero:id,field:'activityTarget',value:body},id);assert.ok(r);return r;}
test('local hidden defeated Demon G explicit disclosure, exclusive reservation and 4+3=7 typed parts; no repeat on retry or reload',()=>{
 let {room:r,ada,bram,body,scene}=fixture();r=draft(r);
 assert.equal(own(r,ada).harvestChoices.length,0);assert.ok(!JSON.stringify(procedureFor(r,false,[r.heroCards[0]])).includes('Secret encounter'));
 assert.equal(cmd(r,'crow-harvest-disclose',{corpseId:body,sceneId:scene,family:'demon'},ada),null);
 assert.equal(cmd(r,'crow-harvest-disclose',{corpseId:body,sceneId:scene,family:'angel'}),null);
 r=cmd(r,'crow-harvest-disclose',{corpseId:body,sceneId:scene,family:'demon'});assert.ok(r);
 assert.equal(own(r,ada).harvestChoices[0].dice,2);assert.equal(own(r,ada).harvestChoices[0].scene,undefined);
 r=choose(r,ada,body);
 assert.equal(own(r,bram).harvestChoices.length,0);
 r=cmd(r,'crow-camp-set',{hero:bram,field:'activities',value:'harvest'},bram);assert.ok(r);
 assert.equal(cmd(r,'crow-camp-set',{hero:bram,field:'activityTarget',value:body},bram),null);
 r=cmd(r,'crow-camp-set',{hero:bram,field:'activities',value:'none'},bram);
 r={...r,battleScene:readBattleScene(JSON.parse(JSON.stringify(r.battleScene))),expedition:readExpedition(JSON.parse(JSON.stringify(r.expedition)),r.heroCards,r.inventory,r.roster)};
 assert.equal(parts(r,ada).length,0);
 const requestId=uuid(),revision=r.state.revision,serial=proc(r).serial;
 const done=cmd(r,'crow-confirm-camp',{requestId},'master',dice(4,3));assert.ok(done);
 assert.deepEqual(parts(done,ada).map(x=>x.quantity),[5,2]);assert.equal(parts(done,bram).length,0);
 assert.equal(harvestCandidates(done).length,0);assert.ok(!done.battleScene.participants.some(x=>x.id===body));assert.ok(readBattleScene(done.battleScene));
 const receipt=procedureFor(done,false,[done.heroCards[0]]).procedureRestLast.own[0].activity;
 assert.deepEqual(receipt.harvest.faces,[4,3]);assert.equal(receipt.amount,7);assert.equal(receipt.harvest.overflow,0);
 assert.ok(validDayProcedure(proc(done)));assert.ok(readStoredInventory(done.inventory,done.heroCards));
 assert.equal(changeCrowDay(done,{kind:'expedition',op:'crow-confirm-camp',revision,serial,requestId},true,[],{random:()=>{throw Error('replay rolled');}}),done);
});
test('one slot leaves two recoverable parts in exact local corpse stash, no remote redirection',()=>{
 let {room:r,ada,body,scene}=fixture({oneCell:true});r=draft(r);
 const remote={id:uuid(),owner:'',name:'Remote',location:{q:1,r:0}};r.expedition.stores.push(remote);
 r=cmd(r,'crow-harvest-disclose',{corpseId:body,sceneId:scene,family:'demon'});
 r=choose(r,ada,body);
 r=cmd(r,'crow-confirm-camp',{requestId:uuid()},'master',dice(4,3));assert.ok(r);
 const h=proc(r).last.activities.find(x=>x.id===ada).harvest;
 assert.equal(h.packed,5);assert.equal(h.overflow,2);assert.deepEqual(parts(r,ada).map(x=>x.quantity),[5]);
 assert.deepEqual(parts(r,h.stashId).map(x=>x.quantity),[2]);assert.equal(parts(r,remote.id).length,0);
 assert.deepEqual(r.expedition.stores.find(x=>x.id===h.stashId).location,{q:0,r:0});
 const current=procedureFor(r,false,[r.heroCards[0]]).procedureRestLast.own[0].activity.harvest;assert.equal(current.stashId,h.stashId);
 const moved={...r,state:{...r.state,position:{q:1,r:0}}};
 const hidden=procedureFor(moved,false,[moved.heroCards[0]]).procedureRestLast.own[0].activity.harvest;
 assert.equal(hidden.stashId,undefined);assert.equal(hidden.overflow,2);assert.equal(proc(moved).last.activities.find(x=>x.id===ada).harvest.stashId,h.stashId);
 const empty={...r,inventory:{...r.inventory,entries:r.inventory.entries.map(x=>x.holder===h.stashId?{...x,quantity:0}:x)}};
 assert.equal(procedureFor(empty,false,[empty.heroCards[0]]).procedureRestLast.own[0].activity.harvest.stashId,undefined);
 const deleted={...empty,expedition:{...empty.expedition,stores:empty.expedition.stores.filter(x=>x.id!==h.stashId)},inventory:{...empty.inventory,entries:empty.inventory.entries.filter(x=>x.holder!==h.stashId)}};
 assert.equal(procedureFor(deleted,false,[deleted.heroCards[0]]).procedureRestLast.own[0].activity.harvest.stashId,undefined);

 assert.ok(readExpedition(r.expedition,r.heroCards,r.inventory,r.roster));assert.ok(readStoredInventory(r.inventory,[...r.heroCards,...r.expedition.stores]));
});
test('Organ Harvester adds Mind separately; unknown family explicitly mapped; invalid or moved body never awards',()=>{
 let {room:r,ada,body,scene}=fixture({trait:true,unknown:true});r=draft(r);
 assert.ok(readBattleScene(r.battleScene));assert.equal(harvestCandidates(r)[0].known,false);
 r=cmd(r,'crow-harvest-disclose',{corpseId:body,sceneId:scene,family:'demon'});
 r=choose(r,ada,body);
 const done=cmd(r,'crow-confirm-camp',{requestId:uuid()},'master',dice(4,3));
 assert.equal(proc(done).last.activities.find(x=>x.id===ada).harvest.bonus,3);assert.equal(parts(done,ada).reduce((n,x)=>n+x.quantity,0),10);
 const moved={...r,state:{...r.state,position:{q:1,r:0}}};assert.equal(own(moved,ada).harvestChoices.length,0);
 const living={...r,battleScene:{...r.battleScene,participants:r.battleScene.participants.map(x=>x.id===body?{...x,stats:{...x.stats,stamina:1}}:x)}};
 assert.equal(own(living,ada).harvestChoices.length,0);
 assert.equal(cmd(living,'crow-confirm-camp',{requestId:uuid()}),null);
});
test('interrupt rest before completion never yields parts; later reselect can harvest body once',()=>{
 let {room:r,ada,body,scene}=fixture();r=draft(r);r=cmd(r,'crow-harvest-disclose',{corpseId:body,sceneId:scene,family:'demon'});r=choose(r,ada,body);
 r=cmd(r,'crow-camp-set',{field:'outdoors',value:true});r=cmd(r,'crow-confirm-camp',{requestId:uuid()},'master',()=>0);
 assert.ok(r);assert.equal(proc(r).rest.phase,'event');assert.equal(parts(r,ada).length,0);
 r=cmd(r,'crow-interrupt');assert.ok(r);assert.equal(proc(r).rest,undefined);assert.equal(parts(r,ada).length,0);
 assert.equal(harvestCandidates(r).length,1);
});
test('full global stash cap preserves body and rest, no random award or silent loss',()=>{
 let {room:r,ada,body,scene}=fixture({oneCell:true});
 r.expedition.stores=Array.from({length:100},(_,i)=>({id:uuid(),owner:'',name:'Remote '+i,location:{q:1,r:0}}));
 r=draft(r);r=cmd(r,'crow-harvest-disclose',{corpseId:body,sceneId:scene,family:'demon'});r=choose(r,ada,body);
 r=cmd(r,'crow-confirm-camp',{requestId:uuid()},'master',()=>{throw Error('must preflight capacity before rolling');});
 assert.ok(r);assert.equal(proc(r).rest,undefined);assert.equal(proc(r).last.activities.find(x=>x.id===ada).harvestReason,'space');assert.equal(parts(r,ada).length,0);assert.equal(harvestCandidates(r).length,1);
});
test('disclosure is restricted to correct dungeon location and Classic is never eligible',()=>{
 const {room:r0,body,scene}=fixture(),r=draft(r0);
 assert.equal(harvestCandidates({...r,state:{...r.state,mapMode:'classic'}}).length,0);
 const d={...r,dungeon:{pointId:'test-dungeon',hex:r.state.position}};
 assert.equal(harvestCandidates(d).length,0);
 const bound={...d,battleScene:{...d.battleScene,dungeonPointId:'test-dungeon'}};
 assert.equal(harvestCandidates(bound).length,1);
 assert.equal(harvestCandidates({...bound,dungeon:undefined}).length,0);
});

test('combined craft pending prevents Tier-II Lost recovery and harvesting; skipping craft completes once with seven parts and no double debit',()=>{
 let {room:r,ada,bram,body,scene}=fixture();const tool=uuid(),part=uuid();
 r.heroCards[1].crow={...r.heroCards[1].crow,skills:'Alchemy',rules:{skills:['alchemy']},beltEntry1:tool,beltEntry2:part};
 r.inventory.entries.push({id:tool,holder:bram,name:'Alchemist’s Tools',quantity:1,gear:{width:1,stack:1,itemId:prefix+'alchemist-s-tools',catalogue:'Alchemist’s tools'}},{id:part,holder:bram,name:'Demon Part',quantity:1,gear:{width:1,stack:5,itemId:prefix+'creature-part-demon'}});
 r.expedition.navigation={lost:true,sinceSerial:1,recovery:{serial:1,hero:ada,tier:2,faces:[5,5],total:10}};
 r.expedition.day.spent=1;
 for(let i=0;i<2;i++){r=cmd(r,'crow-check',{kindOf:'travel',skip:true});assert.ok(r);}
 r=draft(r);r=cmd(r,'crow-harvest-disclose',{corpseId:body,sceneId:scene,family:'demon'});r=choose(r,ada,body);
 r=cmd(r,'crow-camp-set',{hero:bram,field:'activities',value:'craft'},bram);assert.ok(r);
 r=cmd(r,'crow-camp-set',{hero:bram,field:'craftChoice',value:'new:'+prefix+'oil-flask'},bram);assert.ok(r);
 const requestId=uuid(),revision=r.state.revision,serial=proc(r).serial;
 r=cmd(r,'crow-confirm-camp',{requestId},'master',()=>{throw Error('must not harvest before crafting is resolved')});assert.ok(r);
 assert.equal(proc(r).rest.crafting.length,1);assert.equal(r.expedition.navigation.lost,true);assert.equal(parts(r,ada).length,0);assert.equal(harvestCandidates(r).length,1);
 const done=cmd(r,'crow-craft-skip',{hero:bram,rollIndex:0},bram,dice(4,3));assert.ok(done);
 assert.equal(done.expedition.navigation.lost,false);assert.equal(done.expedition.navigation.reason,'end');
 assert.equal(parts(done,ada).reduce((n,x)=>n+x.quantity,0),7);assert.equal(parts(done,bram).reduce((n,x)=>n+x.quantity,0),1);
 assert.equal(harvestCandidates(done).length,0);assert.equal(proc(done).last.activities.find(x=>x.id===bram).craft.reason,'skipped');
 assert.equal(changeCrowDay(done,{kind:'expedition',op:'crow-confirm-camp',revision,serial,requestId},true,[],{random:()=>{throw Error('retry rolled');}}),done);
});

test('real custom NPC created from human template cannot be disclosed or harvested even if renamed or category metadata absent',async()=>{
 let {room:r,body}=fixture();
 // This is the actual create-NPC action used for user-created Crows opponents.
 r=await changeBattleScene(r,{kind:'battle-add-opponent',sceneId:r.battleScene.id,revision:r.battleScene.revision,name:'Village commoner',templateId:'commoner',position:{col:8,row:5}},true);assert.ok(r);
 const npc=r.battleScene.participants.at(-1);assert.equal(npc.templateId,'commoner');assert.equal(npc.category,'human');
 r=await changeBattleScene(r,{kind:'battle-update-opponent',sceneId:r.battleScene.id,revision:r.battleScene.revision,id:npc.id,changes:{stats:{...npc.stats,stamina:0}}},true);assert.ok(r);
 r=draft(r);assert.deepEqual(harvestCandidates(r).map(x=>x.id),[body]);
 assert.equal(cmd(r,'crow-harvest-disclose',{corpseId:npc.id,sceneId:r.battleScene.id,family:'demon'}),null);
 const legacy={...r,battleScene:{...r.battleScene,participants:r.battleScene.participants.map(x=>x.id===npc.id?{...x,name:'Unknown demon',category:undefined}:x)}};
 assert.deepEqual(harvestCandidates(legacy).map(x=>x.id),[body]);
 const ada=owner(r);
 r=cmd(r,'crow-camp-set',{hero:ada,field:'activities',value:'harvest'},ada);
 assert.equal(cmd(r,'crow-camp-set',{hero:ada,field:'activityTarget',value:npc.id},ada),null);
 r=cmd(r,'crow-confirm-camp',{requestId:uuid()});
 assert.ok(r);assert.equal(parts(r,ada).length,0);assert.ok(r.battleScene.participants.some(x=>x.id===npc.id));
});
