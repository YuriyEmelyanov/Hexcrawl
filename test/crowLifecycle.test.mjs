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
