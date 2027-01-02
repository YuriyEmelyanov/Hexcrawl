import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
const load=p=>import('../'+p);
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
for(const mode of ['manual','automatic','rest-completed','rest-interrupted-before-midpoint','rest-interrupted-at-midpoint','rest-interrupted-after-midpoint'])test(mode,async()=>{
 const f=fixture();let r=await start(f);const before=observed(r,f);assert.equal(before.blessed,1);assert.equal(before.rollModifier,4);assert.equal(before.attackBonus,2);assert.equal(before.weakened,1);assert.equal(before.awayBlessed,1);
 let calls=0,random=()=>{calls++;return .99};
 assert.equal(await cmd(r,'next',{turn:1},false,1000,random),null);assert.equal(calls,0);
 assert.equal(await cmd(r,'next',{turn:1,auto:true},true,1000,random),null);assert.equal(calls,0);
 const clock=(r,op)=>nextRoom(r,{kind:'dungeon-clock',op,revision:r.state.revision},true,{now:()=>1000,digestMap:hash,sharedHeroControl:true});
 const paused=await clock(r,'pause');assert.ok(paused);assert.equal(status(paused,f.a).Blessed,1);assert.equal(await cmd(paused,'next',{turn:1,auto:true},true,1000+60*60000,random),null);assert.equal(calls,0);
 r=await clock(paused,'resume');assert.ok(r);assert.equal(status(r,f.a).Blessed,1);
 r=await cmd(r,'noise',{},true,1000,random);assert.ok(r);assert.equal(r.dungeonClock.turn,1);assert.equal(status(r,f.a).Blessed,1);assert.equal(calls,1);
 let atRestElapsed=null;
 if(mode==='manual'||mode==='automatic'){
  r=await cmd(r,'next',{turn:1,...(mode==='automatic'&&{auto:true})},true,mode==='automatic'?1000+30*60000:1000,random);assert.ok(r);assert.equal(r.dungeonClock.turn,2);assert.equal(calls,2);
  assert.equal(await cmd(r,'next',{turn:1},true,1000,random),null);assert.equal(calls,2);
 } else {
  r=await rest(r,'crow-camp-request');assert.ok(r);assert.equal(status(r,f.a).Blessed,1);
  if(mode!=='rest-completed'){const minute=mode.includes('before')?60:mode.includes('at-midpoint')?180:240;r=await rest(r,'crow-camp-set',{field:'dungeonCheckMinute',value:minute});assert.ok(r);r=await rest(r,'crow-confirm-camp',{requestId:uuid()},()=>0);assert.ok(r);assert.equal(r.expedition.procedure.rest.phase,'event');atRestElapsed=r.expedition.procedure.rest.elapsed;assert.equal(atRestElapsed,minute);assert.equal(status(r,f.a).Blessed,minute<180?1:0);r=await rest(r,'crow-interrupt');assert.ok(r);assert.equal(r.dungeonClock.turn,2);}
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
 assert.equal(after.blessed,expectedBlessed);
 assert.equal(after.rollModifier,expectedBlessed?4:2);assert.equal(after.attackBonus,expectedBlessed?2:0);
});
test('GM-only explicit duration persists across DT and rest; removing condition retires override',async()=>{
 const f=fixture();let r=await start(f);
 const edit=(r,values,master=true,token=t)=>nextRoom(r,{kind:master?'edit-hero':'edit-assigned-hero',id:f.a,cardRevision:r.heroCards.find(c=>c.id===f.a).revision,requestId:uuid(),crowChange:{values,positions:{}}},master,{digestMap:async x=>x,sharedHeroControl:true,heroAccessToken:token});
 assert.equal(await edit(r,{'crow.blessedManual':1},false),null);
 assert.equal(await edit(r,{'crow.blessedManual':1},false,u),null);
 r=await edit(r,{'crow.blessedManual':1});assert.equal(status(r,f.a).blessedManual,1);
 r=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(r))),paths);
 r=await cmd(r,'next',{turn:1});assert.equal(status(r,f.a).Blessed,1);
 r=await rest(r,'crow-camp-request');r=await rest(r,'crow-confirm-camp',{requestId:uuid()},()=>.99);
 assert.equal(status(r,f.a).Blessed,1);assert.equal(status(r,f.a).blessedManual,1);
 r=await edit(r,{'crow.Blessed':0},false);assert.equal(status(r,f.a).blessedManual,undefined);
 r=await edit(r,{'crow.Blessed':1},false);assert.equal(status(r,f.a).blessedManual,undefined);
 r=await cmd(r,'next',{turn:r.dungeonClock.turn});assert.equal(status(r,f.a).Blessed,0);
});

test('portable guest copy defaults to normal duration; approved GM import and master save retain special duration',async()=>{
 const f=fixture(),bundle={schema:'hexcrawl-crows-hero',version:1,edition:'PT3',hero:{name:'Blessed copy',description:'',crow:{version:1,edition:'PT3',Blessed:1,blessedManual:1}},items:[],pets:[],cargo:[]};
 const portableCopyKind='import-crow-hero';
 const imp=(master)=>nextRoom(f.room,{kind:portableCopyKind,requestId:uuid(),bundle},master,{digestMap:async x=>typeof x==='string'?x:hash(x),sharedHeroControl:true,heroAccessToken:t});
 const guest=await imp(false),gm=await imp(true);
 assert.ok(guest);assert.ok(gm);
 assert.equal(guest.heroCards.find(c=>c.name==='Blessed copy').crow.blessedManual,undefined);
 assert.equal(gm.heroCards.find(c=>c.name==='Blessed copy').crow.blessedManual,1);
 const {readCrow}=await load('src/crowsHero.ts');
 assert.equal(readCrow({version:1,edition:'PT3',Blessed:0,blessedManual:1}),null);
 assert.equal(readCrow({version:1,edition:'PT3',Blessed:1,blessedManual:2}),null);
});
