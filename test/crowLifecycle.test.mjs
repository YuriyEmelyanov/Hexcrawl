import {test} from 'node:test';
import assert from 'node:assert/strict';
import {changeCrowLifecycle} from '../scripts/vtt-preview/crow-lifecycle.mjs';
import {withNewCrowAtBase} from '../scripts/vtt-preview/expedition.mjs';

test('archive refuses to split passenger, harness or custody dependencies',()=>{
 const id=crypto.randomUUID(), passenger=crypto.randomUUID(), vehicleId=crypto.randomUUID();
 const petId=crypto.randomUUID(), entryId=crypto.randomUUID();
 const heroCards=[{id,name:'Scout',description:'',crow:{edition:'PT3',version:1},revision:0}];
 const room={state:{mapMode:'crows',revision:4},heroCards,expedition:withNewCrowAtBase(undefined,heroCards,id)};
 const archive={kind:'archive-crow-hero',id,revision:4};
 const check=(patch,reason)=>{
   const target={...room,...patch}, before=structuredClone(target);
   assert.deepEqual(changeCrowLifecycle(target,archive),{reason:'crow-lifecycle-'+reason});
   assert.deepEqual(target,before);
 };
 check({roster:{members:[{heroId:id,mode:'driver',vehicleId},
     {heroId:passenger,mode:'passenger',vehicleId}]}},'driver-has-passengers');
 check({roster:{members:[],pets:[{heroId:id,id:petId,vehicleId}]}},'pet-harnessed');
 check({roster:{members:[],cargo:[{entryId,vehicleId}]},
     inventory:{entries:[{id:entryId,holder:id}]}},'cargo-dependent');
 check({roster:{members:[],pets:[{heroId:id,id:petId}],cargo:[{entryId,petId}]},
     inventory:{entries:[{id:entryId,holder:passenger}]}},'cargo-dependent');
 const roster={members:[{heroId:id,mode:'driver',vehicleId}],pets:[{heroId:id,id:petId}],cargo:[{entryId,petId}]};
 const inventory={entries:[{id:entryId,holder:id}]};
 const newRoom=changeCrowLifecycle({...room,roster,inventory},archive).room;
 assert.ok(newRoom);
 assert.deepEqual(newRoom.roster,{...roster,members:[]});
 assert.deepEqual(newRoom.inventory,inventory);
 assert.equal(newRoom.heroCards[0].archived,true);
});

test('owned archives are private and reversible; only GM deletes an empty hero with explicit intent',async()=>{
 const {nextRoom,roomHeroView}=await import('../scripts/vtt-preview/room-model.mjs');
 const hero=crypto.randomUUID(), owner={id:crypto.randomUUID(),name:'Дозорный',digest:'a'.repeat(64)};
 const other={id:crypto.randomUUID(),name:'Другой',digest:'b'.repeat(64)};
 const opts=(player=owner)=>({sharedHeroControl:true,heroAccessToken:'c'.repeat(64),digestMap:async()=>player.digest});
 const at={q:0,r:0},initial={state:{mapMode:'crows',position:at,revision:0},
  heroCards:[],heroAccess:{revision:1,players:[owner,other],assignments:{}},
  cells:new Map([['0,0',{...at,height:1}]]),pois:new Map(),marks:[],routes:[],history:['0,0']};
 const created=await nextRoom(initial,{kind:'create-player-hero',id:hero,card:{name:'Мира',description:''}},false,opts());
 const act=(room,kind,who,confirm)=>nextRoom(room,{kind,id:hero,revision:room.state.revision,...(confirm&&{confirm})},who==='master',opts(who==='master'?owner:who));
 const archive=await act(created,'archive-crow-hero',owner);
 const projection=(room,player)=>roomHeroView(room,opts(player).heroAccessToken,opts(player).digestMap,true);
 assert.deepEqual((await projection(archive,owner)).archivedHeroCards,[{id:hero,name:'Мира'}]);
 assert.deepEqual((await projection(archive,other)).archivedHeroCards,[]);
 assert.equal((await projection(archive,owner)).cards.length,0);
 assert.equal(await act(archive,'restore-crow-hero',other),null);
 assert.equal(await act(archive,'delete-crow-hero',owner,'delete-crow-hero'),null);
 const restored=await act(archive,'restore-crow-hero',owner);
 assert.equal(restored.heroCards[0].id,hero);
 assert.equal(await act(restored,'delete-crow-hero','master'),null);
 const row={holder:hero,id:crypto.randomUUID(),quantity:1,name:'Верёвка'};
 const stocked={...restored,inventory:{version:1,entries:[row],receipts:[]}};
 assert.equal(await act(stocked,'delete-crow-hero','master','delete-crow-hero'),null);
 const oldHome=restored.expedition.stores.find(store=>store.owner===hero);
 const deleted=await act(restored,'delete-crow-hero','master','delete-crow-hero');
 assert.equal(deleted.heroCards.length,0);
 assert.equal(deleted.expedition.stores.some(store=>store.id===oldHome.id),false);
 assert.ok(deleted.heroAccess.players.some(player=>player.id===owner.id),'never delete account or player controls');
 assert.deepEqual(deleted.heroAccess.assignments,{});
 assert.equal(deleted.cells,restored.cells);
});

test('Classic archives survive persisted card readback and keep canonical stock, history and permissions',async()=>{
 const {nextRoom,roomHeroView,roomView}=await import('../scripts/vtt-preview/room-model.mjs');
 const {readStoredHeroCards}=await import('../src/vttHeroCards.ts');
 const {expeditionView,readExpedition}=await import('../scripts/vtt-preview/expedition.mjs');
 const id=crypto.randomUUID()+':0', owner={id:crypto.randomUUID(),name:'Дозорный',digest:'a'.repeat(64)};
 const other={id:crypto.randomUUID(),name:'Другой',digest:'b'.repeat(64)};
 const opts=(player=owner)=>({sharedHeroControl:true,heroAccessToken:'c'.repeat(64),digestMap:async()=>player.digest});
 const at={q:0,r:0},initial={state:{mapMode:'classic',position:at,revision:0},
  heroCards:[{id,name:'Мира',description:'Нить пути',revision:4}],
  heroAccess:{revision:1,players:[owner,other],assignments:{[id]:[owner.id]}},
  inventory:{version:1,entries:[{holder:id,id:crypto.randomUUID(),quantity:1,name:'Верёвка'}],receipts:[]},
  cells:new Map([['0,0',{...at,height:1}]]),pois:new Map(),marks:[],routes:[],history:['0,0'],
  rollHistory:[{heroId:id}]};
 const action={kind:'archive-crow-hero',id,revision:0};
 assert.equal(await nextRoom(initial,action,false,opts(other)),null);
 assert.equal(await nextRoom(initial,{...action,revision:1},true,opts()),null);
 assert.equal(await nextRoom(initial,{...action,kind:'delete-crow-hero',confirm:'delete-crow-hero'},true,opts()),null);
 const archive=await nextRoom(initial,action,false,opts());
 assert.ok(archive);
 assert.equal(await nextRoom(archive,action,false,opts()),archive);
 assert.equal(archive.inventory,initial.inventory);
 assert.equal(archive.heroAccess,initial.heroAccess);
 assert.equal(archive.rollHistory,initial.rollHistory);
 assert.equal(archive.heroCards[0].crow,undefined);
 assert.equal(archive.heroCards[0].crowEdit,undefined);
 assert.ok(archive.heroCards[0].archived);
 assert.equal(readExpedition(archive.expedition,archive.heroCards).stores.length,0);
 assert.deepEqual(expeditionView(archive).heroes,[]);
 const projection=(room,player)=>roomHeroView(room,opts(player).heroAccessToken,opts(player).digestMap,true);
 assert.deepEqual((await projection(archive,owner)).archivedHeroCards,[{id,name:'Мира'}]);
 assert.deepEqual((await projection(archive,other)).archivedHeroCards,[]);
 assert.deepEqual((await projection(archive,owner)).inventory,[]);
 assert.deepEqual((await projection(archive,owner)).cards,[]);
 const full=roomView(archive,true,'https://example.test');
 assert.deepEqual(full.archivedHeroCards,[{id,name:'Мира'}]);
 assert.deepEqual(full.heroCards,[]);
 const restore={...action,kind:'restore-crow-hero',revision:archive.state.revision};
 assert.equal(await nextRoom(archive,restore,false,opts(other)),null);
 const readback=readStoredHeroCards(JSON.parse(JSON.stringify(archive.heroCards)));
 assert.deepEqual(readback,archive.heroCards);
 const restored=await nextRoom({...archive,heroCards:readback},restore,false,opts());
 assert.deepEqual(restored.heroCards,[{...initial.heroCards[0],revision:6}]);
 assert.equal(restored.inventory,initial.inventory);
 assert.equal(restored.heroAccess,initial.heroAccess);
 assert.equal(expeditionView(restored).heroes[0].away,true);
 assert.equal((await projection(restored,owner)).cards[0].id,id);
 assert.equal((await projection(restored,owner)).inventory[0].holder,id);
});

test('permanent deletion cannot remove a home holding another hero’s parked vehicle',async()=>{
 const {createHash}=await import('node:crypto');
 const {regionFixture}=await import('./helpers/region-fixture.mjs');
 const {candidateRoom,nextRoom,serialiseRoom,restoreRoom}=await import('../scripts/vtt-preview/room-model.mjs');
 const uid=()=>crypto.randomUUID(),homeOwner=uid(),vehicleOwner=uid(),vehicleId=uid();
 const save=regionFixture();save.ui.crowsEnabled=true;const at={q:2,r:0},paths=new Set();
 const base=candidateRoom({save,position:at,routes:[],marks:[],pois:[]},paths);
 const card=(id,name)=>({id,name,description:'',revision:0,crow:{version:1,edition:'PT3',stamina:5,maxStamina:7,effort:1,maxEffort:2,speed:5,mind:1,agility:1,strength:1}});
 const cards=[card(homeOwner,'Mira'),card(vehicleOwner,'Ren')];
 let expedition=withNewCrowAtBase(undefined,cards,homeOwner);expedition=withNewCrowAtBase(expedition,cards,vehicleOwner);
 expedition={...expedition,profiles:expedition.profiles.map(p=>({...p,away:false})),stores:expedition.stores.map(s=>({...s,location:at}))};
 let room={...base,masterKey:'m'.repeat(32),playerPath:'/play/'+'p'.repeat(22),mapDigest:createHash('sha256').update(JSON.stringify(save.map)).digest('hex'),retiredPlayerKeys:[],heroCards:cards,expedition,inventory:{version:1,entries:[],receipts:[]}};
 const act=(r,cmd,master=true,opts={})=>nextRoom(r,{requestId:uid(),revision:r.state.revision,...cmd},master,{sharedHeroControl:true,...opts});
 const home=expedition.stores.find(s=>s.owner===homeOwner).id;
 room=await act(room,{kind:'roster-add-vehicle',requestId:vehicleId,vehicleType:'canoe',ownerId:vehicleOwner});assert.ok(room);
 room=await act(room,{kind:'roster-set-vehicle-stash',vehicleId,stashId:home});assert.ok(room);
 assert.equal(room.roster.vehicles[0].stashId,home);
 const reopened=r=>restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(r))),paths);
 assert.equal(reopened(room).roster.vehicles[0].stashId,home);
 const del={kind:'delete-crow-hero',id:homeOwner,confirm:'delete-crow-hero'};
 // The lifecycle command has no request ID; use the actual API envelope.
 const remove=(r,who=true,rejected=()=>{})=>nextRoom(r,{...del,revision:r.state.revision},who,{sharedHeroControl:true,rejected});
 const before=JSON.stringify(serialiseRoom(room));let rejected;
 assert.equal(await remove(room,true,reason=>rejected=reason),null,'cannot delete a house with another owner’s parked vehicle');
 assert.equal(rejected,'crow-lifecycle-delete-dependencies','the GM receives the concrete dependency warning');
 assert.equal(JSON.stringify(serialiseRoom(room)),before,'rejection leaves campaign and boat intact');
 room=await act(room,{kind:'roster-set-vehicle-stash',vehicleId,stashId:null});assert.ok(room);
 const deleted=await remove(room);assert.ok(deleted);assert.deepEqual(deleted.heroCards.map(c=>c.id),[vehicleOwner]);
 assert.equal(deleted.expedition.stores.some(s=>s.id===home),false);
 assert.deepEqual(deleted.roster.vehicles.map(v=>({id:v.id,owner:v.ownerId,stashId:v.stashId})),[{id:vehicleId,owner:vehicleOwner,stashId:undefined}]);
 const loaded=reopened(deleted);assert.equal(loaded.roster.vehicles[0].id,vehicleId);assert.equal(loaded.roster.vehicles[0].ownerId,vehicleOwner);
});
