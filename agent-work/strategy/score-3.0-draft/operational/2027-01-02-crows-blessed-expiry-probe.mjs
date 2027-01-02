import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const path=process.argv[2];if(!['prod','candidate'].includes(path))throw Error('pass prod or candidate');
const load=p=>import(pathToFileURL(resolve(import.meta.dirname,path,p)).href);
const {regionFixture}=await load('test/helpers/region-fixture.mjs');
const {candidateRoom,nextRoom,roomView,roomHeroView,restoreRoom,serialiseRoom}=await load('scripts/vtt-preview/room-model.mjs');
const {emptyExpedition}=await load('scripts/vtt-preview/expedition.mjs');
const {crowConditionRoll}=await load('scripts/vtt-preview/crow-test-modifiers.mjs');
const {anchorVttVillageCycle}=await load('src/vttCalendar.ts');
const {dawn}=await load('src/crowsDay.ts');
const uuid=()=>crypto.randomUUID(),hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const icon='/poi/v2/land/tower.svg',paths=new Set([icon]),t='a'.repeat(64),u='b'.repeat(64);
function fixture(){
 const save=regionFixture();save.ui.crowsEnabled=true;
 const ids=[uuid(),uuid(),uuid()],players=[uuid(),uuid()], [a,b,away]=ids;
 const ration=uuid(),rationB=uuid(), card=(id,name,extra)=>({id,name,description:'',revision:0,crow:{version:1,edition:'PT3',stamina:3,maxStamina:7,effort:1,maxEffort:2,speed:5,mind:2,agility:1,strength:1,...extra}});
 const cards=[card(a,'Ada',{Blessed:1,slotEntry1:ration}),card(b,'Bram',{Weakened:1,slotEntry1:rationB}),card(away,'Away',{Blessed:1})];
 const rows=[{id:ration,holder:a,name:'Ration',quantity:2,gear:{width:1,stack:6,itemId:'crow-pt3-item-ration',catalogue:'Ration'}},{id:rationB,holder:b,name:'Ration',quantity:2,gear:{width:1,stack:6,itemId:'crow-pt3-item-ration',catalogue:'Ration'}}];
 const r=candidateRoom({save,position:{q:2,r:0},routes:[],marks:[],pois:[{q:2,r:0,icon,fill:'#112233',visibilityKey:'poi:secret',authorFields:{name:'PRIVATE TOWER'},discovery:'interaction'}]},paths);
 const room={...r,calendar:anchorVttVillageCycle({mode:'date-time',date:{year:2000,month:2,day:19},time:'17:42',parts:['date','time'],climate:'winter'}),masterKey:'m'.repeat(32),playerPath:'/play/'+'p'.repeat(22),mapDigest:hash([r.state.mapMode,save.map]),retiredPlayerKeys:[],heroCards:cards,heroAccess:{revision:1,players:[{id:players[0],name:'P1',digest:t},{id:players[1],name:'P2',digest:u}],assignments:{[a]:players[0],[b]:players[1],[away]:players[1]}},inventory:{version:1,entries:rows,receipts:[]},expedition:{...emptyExpedition(),clock:true,day:{...dawn},profiles:cards.map(c=>({id:c.id,away:c.id===away,pace:5,load:0,limit:10,color:'#ff947b'}))}};
 return {room,a,b,away,point:room.pois.get('2,0')[0].noteId};
}
const cmd=(r,op,fields={},master=true,now=1000,random=()=>.99)=>nextRoom(r,{kind:'dungeon',revision:r.state.revision,dungeonId:r.dungeon?.id,op,...fields},master,{now:()=>now,digestMap:hash,sharedHeroControl:true,random,heroAccessToken:t});
const rest=(r,op,fields={},random=()=>.99)=>nextRoom(r,{kind:'expedition',op,revision:r.state.revision,serial:r.expedition.procedure?.serial??1,...fields},true,{now:()=>1000,digestMap:hash,sharedHeroControl:true,random});
const status=(r,id)=>r.heroCards.find(c=>c.id===id).crow;
const observed=(r,f)=>({turn:r.dungeonClock?.turn,blessed:status(r,f.a).Blessed??0,rollModifier:crowConditionRoll(status(r,f.a),{attack:true,modifier:2}).rollModifier,attackBonus:crowConditionRoll(status(r,f.a),{attack:true,modifier:2}).attackBonus,weakened:status(r,f.b).Weakened??0,awayBlessed:status(r,f.away).Blessed??0});
async function start(f){const r=await cmd(f.room,'enter',{pointId:f.point});assert.ok(r);assert.deepEqual(r.dungeon.party,[f.a,f.b]);assert.equal(r.dungeonClock.turn,1);return r;}
for(const mode of ['manual','automatic','rest-completed','rest-interrupted-before-midpoint','rest-interrupted-after-midpoint']){
 const f=fixture();let r=await start(f);const before=observed(r,f);assert.equal(before.blessed,1);assert.equal(before.rollModifier,4);assert.equal(before.attackBonus,2);assert.equal(before.weakened,1);assert.equal(before.awayBlessed,1);
 let calls=0,random=()=>{calls++;return .99};
 assert.equal(await cmd(r,'next',{turn:1},false,1000,random),null);assert.equal(calls,0);
 assert.equal(await cmd(r,'next',{turn:1,auto:true},true,1000,random),null);assert.equal(calls,0);
 r=await cmd(r,'noise',{},true,1000,random);assert.ok(r);assert.equal(r.dungeonClock.turn,1);assert.equal(status(r,f.a).Blessed,1);assert.equal(calls,1);
 let atRestElapsed=null;
 if(mode==='manual'||mode==='automatic'){
  const prior=r; r=await cmd(r,'next',{turn:1,...(mode==='automatic'&&{auto:true})},true,mode==='automatic'?1000+30*60000:1000,random);assert.ok(r);assert.equal(r.dungeonClock.turn,2);assert.equal(calls,2);
  assert.equal(await cmd(r,'next',{turn:1},true,1000,random),null);assert.equal(calls,2);
 } else {
  r=await rest(r,'crow-camp-request');assert.ok(r);
  if(mode!=='rest-completed'){const minute=mode.includes('before')?60:240;r=await rest(r,'crow-camp-set',{field:'dungeonCheckMinute',value:minute});assert.ok(r);r=await rest(r,'crow-confirm-camp',{requestId:uuid()},()=>0);assert.ok(r);assert.equal(r.expedition.procedure.rest.phase,'event');atRestElapsed=r.expedition.procedure.rest.elapsed;assert.equal(atRestElapsed,minute);r=await rest(r,'crow-interrupt');assert.ok(r);assert.equal(r.dungeonClock.turn,2);}
  else {r=await rest(r,'crow-confirm-camp',{requestId:uuid()},()=>.99);assert.ok(r);assert.equal(r.dungeonClock.turn,2);atRestElapsed=r.expedition.procedure.last.elapsed;assert.equal(atRestElapsed,360);}
 }
 const after=observed(r,f);
 const guestA=await roomHeroView(r,t,async x=>x,true),guestB=await roomHeroView(r,u,async x=>x,true);assert.ok(guestA&&guestB);
 const ownA=guestA.heroCards??guestA.cards, ownB=guestB.heroCards??guestB.cards;
 assert.equal(ownA.find(c=>c.id===f.a)?.crow.Blessed??0,after.blessed);
 assert.ok(!ownA.some(c=>c.id===f.b));assert.ok(!ownB.some(c=>c.id===f.a));
 const saved=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(r))),paths);const reloaded=observed(saved,f);assert.deepEqual(reloaded,after);
 assert.equal(after.weakened,1);assert.equal(after.awayBlessed,1);
 const expectedBlessed=mode==='rest-interrupted-before-midpoint'?1:0;
 console.log(JSON.stringify({profile:path,mode,before,after,expectedBlessed,expectedRollModifier:expectedBlessed?4:2,expectedAttackBonus:expectedBlessed?2:0,conforms:after.blessed===expectedBlessed,atRestElapsed,guestPermissionRejected:true,earlyAutoRejected:true,noiseControlRetained:true,otherConditionUnchanged:true,awayUnchanged:true,ownProjectionOnly:true,reloadEqual:true,rng:calls}));
}
