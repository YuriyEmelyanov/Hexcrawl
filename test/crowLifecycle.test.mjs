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
