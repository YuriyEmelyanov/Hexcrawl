import test from 'node:test';
import assert from 'node:assert/strict';
import {changeCrowDay,validDayProcedure,procedureFor} from '../scripts/vtt-preview/crow-day-procedure.mjs';
import {changeBattleScene,projectBattleScene,readBattleWorkspace} from '../scripts/vtt-preview/battle-scene.mjs';
import {emptyExpedition,readExpedition} from '../scripts/vtt-preview/expedition.mjs';
import {dawn} from '../src/crowsDay.ts';
const uuid=()=>crypto.randomUUID();
const setup=()=>{
 const one=uuid(),two=uuid(),hench=uuid(),away=uuid(),archived=uuid(),pet=uuid(),stashed=uuid(),awayPet=uuid(),stashId=uuid();
 const base={version:1,edition:'PT3',stamina:3,maxStamina:7,effort:0,maxEffort:2,speed:5,mind:2,agility:1,strength:1};
 const heroCards=[
  {id:one,name:'Мира',revision:0,crow:{...base}},
  {id:two,name:'Род',revision:0,crow:{...base}},
  {id:hench,name:'Наёмник',revision:0,crow:{...base,hirelingProfile:'illusionist-power-5'}},
  {id:away,name:'Дома',revision:0,crow:{...base}},
  {id:archived,name:'Архив',revision:0,archived:true,crow:{...base}}
 ];
 const expedition={...emptyExpedition(),day:{...dawn},profiles:heroCards.map(({id})=>({id,away:id===away,pace:5,load:0,limit:10,color:'#ff947b'})),assets:[],stores:[]};
 const room={state:{mapMode:'crows',position:{q:0,r:0},revision:0},heroCards,expedition,roster:{version:1,pets:[{id:pet,heroId:one,type:'elephant',label:'Слон',stamina:4},{id:stashed,heroId:one,type:'ox',label:'В схроне',stamina:10,stashId},{id:awayPet,heroId:away,type:'donkey',label:'В деревне',stamina:5}],cargo:[],members:[],vehicles:[],receipts:[]},cells:new Map([['0,0',{q:0,r:0,biome:'plains_grasslands',height:1}],['1,0',{q:1,r:0,biome:'plain_deciduous_forest',height:1}]]),pois:new Map(),routes:[],marks:[],history:['0,0']};
 return {room,one,two,hench,away,archived,pet,stashed,awayPet};
};
const proc=r=>r.expedition.procedure;
const dayAction=(r,op,extra={},master=true,random=()=>0)=>changeCrowDay(r,{kind:'expedition',op,revision:r.state.revision,serial:proc(r)?.serial??1,...extra},master,[],{random});
const battleAction=(r,kind,extra={})=>changeBattleScene(r,{kind,sceneId:r.battleScene?.id,revision:r.battleScene?.revision,...extra},true);
test('rolled composition becomes an exact, private, editable encounter scene once, including traveling allies and the pet',async()=>{
 const {room,one,two,hench,away,archived,pet,stashed,awayPet}=setup();
 let r=await battleAction(room,'battle-create',{blank:{columns:10,rows:10}});
 const previous=r.battleScene.id;
 const sequence=[.01,.01,.45,.4,.4,.5,.5,.5,.5,.5,.5];
 r=dayAction(r,'crow-check',{kindOf:'travel'},true,()=>sequence.shift()??.5);
 const check=proc(r).checks[0];assert.equal(check.category,'monster');assert.ok(check.suggestion.actors.length>1);
 assert.deepEqual(check.hex,{q:0,r:0});
 // The check is placed at the actual encounter hex even if the party moves.
 r={...r,state:{...r.state,position:{q:1,r:0},revision:r.state.revision+1}};
 const req={kind:'expedition',op:'crow-check-battle',revision:r.state.revision,serial:proc(r).serial,index:0,ru:true};
 assert.equal(changeCrowDay(r,req,false,[r.heroCards[0]]),null);
 const prepared=changeCrowDay(r,req,true);const scene=prepared.battleScene;
 assert.ok(prepared);assert.equal(prepared.state.revision,r.state.revision+1);
 assert.equal(proc(prepared).checks[0].battleSceneId,scene.id);
 assert.equal(proc(prepared).checks[0].done,false);
 assert.equal(scene.status,'paused');assert.deepEqual(scene.hex,check.hex);assert.equal(projectBattleScene(prepared,false),undefined);
 assert.equal(prepared.battleSceneArchive[previous].status,'paused');
 assert.deepEqual(scene.participants.filter(p=>p.kind==='hero').map(p=>p.heroId),[one,two,hench]);
 assert.deepEqual(scene.participants.filter(p=>p.petId).map(p=>p.petId),[pet]);
 assert.ok(!scene.participants.some(p=>[away,archived].includes(p.heroId)||[stashed,awayPet].includes(p.petId)));
 const counts=Object.fromEntries(check.suggestion.actors.map(x=>[x.id,x.n]));
 assert.deepEqual(scene.participants.filter(p=>p.kind==='opponent'&&!p.petId).reduce((sum,p)=>({...sum,[p.profileId]:(sum[p.profileId]??0)+1}),{}),counts);
 assert.ok(scene.participants.every(p=>p.position===null));
 assert.equal(new Set(scene.participants.map(p=>p.id)).size,scene.participants.length);
 // Reload restores identical links and roster. Replays are true no-ops.
 const saved=JSON.parse(JSON.stringify({expedition:prepared.expedition,battleScene:scene,battleSceneArchive:prepared.battleSceneArchive}));
 const restored={...prepared,expedition:readExpedition(saved.expedition,prepared.heroCards),...readBattleWorkspace(saved.battleScene,saved.battleSceneArchive,prepared.state.position)};
 assert.ok(validDayProcedure(proc(restored)));assert.equal(changeCrowDay(restored,req,true),restored);
 assert.equal(dayAction(restored,'crow-check-battle',{index:0}),restored);
 assert.equal(dayAction(restored,'crow-check-suggest',{index:0,option:'demon'}),null);
 let next=await battleAction(restored,'battle-move',{id:scene.participants[0].id,position:{col:1,row:1}});
 next=await battleAction(next,'battle-open');
 assert.equal(projectBattleScene(next,false).status,'active');
 assert.equal(projectBattleScene(next,false).participants.some(p=>p.kind==='opponent'&&!p.petId),false,'unplaced opponents remain secret even on shared board');
 // A manual scene archives the linked scene. Opening the link restores that
 // existing scene privately with GM edits and unchanged actor IDs.
 next=await battleAction(next,'battle-create',{blank:{columns:20,rows:15},private:true});
 const second=next.battleScene.id;
 assert.equal(changeCrowDay(next,req,true),null,'stale replay must not switch current scene');
 next=dayAction(next,'crow-check-battle',{index:0});
 assert.equal(next.battleScene.id,scene.id);assert.equal(next.battleSceneArchive[second].id,second);
 assert.equal(next.battleScene.status,'paused');assert.deepEqual(next.battleScene.participants[0].position,{col:1,row:1});
 assert.deepEqual(next.battleScene.participants.map(p=>p.id),scene.participants.map(p=>p.id));
 next=dayAction(next,'crow-check-done',{index:0,detail:'Ушли.'});
 assert.equal(dayAction(next,'crow-check-battle',{index:0}),next,'resolved linked battle can be reviewed');
 next=await battleAction(next,'battle-delete');
 assert.equal(dayAction(next,'crow-check-battle',{index:0}),null,'explicit deletion must not recreate linked scene');
 assert.equal(procedureFor(next,true).procedure.checks[0].battleSceneMissing,true); assert.equal(proc(next).checks[0].battleSceneMissing,undefined,'missing marker is master projection only');
});
test('no rolled actors or impossible capacity never creates a partial or duplicate encounter scene',()=>{
 let {room:r}=setup();
 r=dayAction(r,'crow-check',{kindOf:'travel',skip:true});
 assert.equal(dayAction(r,'crow-check-battle',{index:0}),null);
 r=dayAction(r,'crow-check',{kindOf:'travel'},true,()=>0);
 const failed={...r,expedition:{...r.expedition,procedure:{...proc(r),checks:proc(r).checks.map((c,i)=>i===1?{...c,suggestion:{...c.suggestion,actors:[{id:'wolf',n:65}]}}:c)}}};
 assert.equal(dayAction(failed,'crow-check-battle',{index:1}),null);
 assert.equal(failed.battleScene,undefined);assert.equal(proc(failed).checks[1].battleSceneId,undefined);
 const unknown={...failed,expedition:{...failed.expedition,procedure:{...proc(failed),checks:proc(failed).checks.map((c,i)=>i===1?{...c,suggestion:{...c.suggestion,actors:[{id:'not-a-profile',n:1}]}}:c)}}};
 assert.equal(dayAction(unknown,'crow-check-battle',{index:1}),null);
});
