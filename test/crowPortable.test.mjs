import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readCrowPortable,remapCrowPortable} from '../scripts/vtt-preview/crow-portable.mjs';
const a='81000000-0000-0000-0000-000000000001', b='81000000-0000-0000-0000-000000000002';
const fixture=()=>({schema:'hexcrawl-crows-hero',version:1,edition:'PT3',hero:{name:'Scout',description:'',crow:{version:1,edition:'PT3',slotEntry1:a,mind:2}},
  items:[{id:a,name:'Coin purse',quantity:1,gear:{width:1,stack:1,coinPurse:true}},{id:b,name:'gc',quantity:25,containedIn:a}],pets:[],cargo:[]});
test('remaps canonical pocket and purse without copying IDs',()=>{
  const original=fixture(), copy=remapCrowPortable(original);
  assert.ok(copy);
  assert.notEqual(copy.items[0].id,a);
  assert.equal(copy.hero.crow.slotEntry1,copy.items[0].id);
  assert.equal(copy.items[1].containedIn,copy.items[0].id);
  assert.equal(copy.items[1].quantity,25);
  assert.deepEqual(original,fixture());
});
test('rejects unknown, credential and noncanonical placements',()=>{
  for(const mutate of [
    p=>p.hero.token='credential',p=>p.hero.crow.villageId=a,p=>p.items[0].holder='shared',
    p=>p.items[0].gear.secret='credential', p=>p.items[0].gear = [],
    p=>p.items[1].id=a,p=>p.items[1].containedIn='81000000-0000-0000-0000-000000000099',
    p=>p.hero.crow.slotEntry2=a,p=>p.hero.crow.slotEntry1=b,p=>p.items[1].quantity=501,
    p=>p.companions=[{id:b,type:'Dog',name:'Pup'}], p=>p.companions=[{id:a,type:'Unknown',name:'Pup'}]
  ]){
    const p=fixture();mutate(p);assert.equal(readCrowPortable(p),null);
  }
});
test('strict single legacy note imports without gifts',()=>{
  const p={schema:'hexcrawl-hero-cards',version:1,cards:[{name:' Scout ',description:''}]};
  assert.equal(readCrowPortable(p).hero.name,'Scout');
  assert.deepEqual(readCrowPortable(p).items,[]);
  assert.equal(readCrowPortable({...p,cards:[...p.cards,...p.cards]}),null);
  assert.equal(readCrowPortable({...p,cards:[{...p.cards[0],player:'secret'}]}),null);
});

test('all generated PT3 kits including Dog and Goat transfer without issuing a second starter kit',async()=>{
  const {exportCrowHero,nextRoom}=await import('../scripts/vtt-preview/room-model.mjs');
  const {createHash}=await import('node:crypto');
  const digestMap=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
  const options={sharedHeroControl:true,digestMap};
  const random=Math.random, companions=new Set();
  try {
    for(let i=0;i<36;i++){
      const expected=[Math.floor(i/6),i%6,5,5,5];
      Math.random=()=>((expected.shift()??0)+.25)/6;
      const id=crypto.randomUUID();
      const original=await nextRoom({state:{mapMode:'crows',revision:0}},{kind:'create-hero',id,generateCrow:true,ru:false},true,options);
      const bundle=await exportCrowHero(original,id,true);
      assert.ok(bundle,i);
      const {inventory,expedition,roster,heroCards}=await nextRoom(original,{kind:'import-crow-hero',requestId:crypto.randomUUID(),bundle},true,options);
      const copy=heroCards.find(card=>card.id!==id);
      assert.ok(copy,i);
      const counts=entries=>entries.map(({name,quantity})=>[name,quantity]);
      assert.deepEqual(counts(inventory.entries.filter(row=>row.holder===copy.id)),counts(original.inventory.entries));
      for(const row of bundle.pets.filter(row=>['dog','goat'].includes(row.type)))companions.add(row.type);
      assert.deepEqual(expedition.assets.filter(row=>row.holder===copy.id).map(row=>row.catalogue),(bundle.companions??[]).map(row=>row.type));
      assert.equal((roster?.pets??[]).filter(row=>row.heroId===copy.id).length,bundle.pets.length);
    }
  }finally{Math.random=random;}
  assert.deepEqual([...companions].sort(),['dog','goat']);
});

test('owned vehicle, its harness and cargo remap without copying foreign occupants or original IDs',()=>{
  const bundle=fixture(),v=crypto.randomUUID(),p=crypto.randomUUID(),r=crypto.randomUUID();
  bundle.items.push({id:r,name:'Rope',quantity:1,gear:{width:1,stack:1}});
  bundle.vehicles=[{id:v,type:'cart',label:'Old cart',stamina:22,cargoSlots:0}];
  bundle.pets=[{id:p,type:'draft-horse',label:'Dust',stamina:8,vehicleId:v}];
  bundle.cargo=[{entryId:r,vehicleId:v,quantity:1,stackSize:1,slotsPerStack:1}];
  const copy=remapCrowPortable(bundle);
  assert.ok(copy);
  assert.notEqual(copy.vehicles[0].id,v);
  assert.equal(copy.vehicles[0].stamina,22);
  assert.equal(copy.pets[0].vehicleId,copy.vehicles[0].id);
  assert.equal(copy.cargo[0].vehicleId,copy.vehicles[0].id);
  assert.notEqual(copy.cargo[0].entryId,r);
  assert.equal(readCrowPortable({...bundle,vehicles:[{...bundle.vehicles[0],ownerId:'foreign'}]}),null);
});

test('room import/export recreates owned vehicle with same cargo and harness relationships',async()=>{
  const {exportCrowHero,nextRoom}=await import('../scripts/vtt-preview/room-model.mjs');
  const {createHash}=await import('node:crypto');
  const digestMap=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
  const options={sharedHeroControl:true,digestMap};
  const bundle=fixture(),v=crypto.randomUUID(),p=crypto.randomUUID(),r=crypto.randomUUID();
  bundle.items.push({id:r,name:'Rope',quantity:1,gear:{width:1,stack:1}});
  bundle.vehicles=[{id:v,type:'cart',label:'Old cart',stamina:22,cargoSlots:0}];
  bundle.pets=[{id:p,type:'draft-horse',label:'Dust',stamina:8,vehicleId:v}];
  bundle.cargo=[{entryId:r,vehicleId:v,quantity:1,stackSize:1,slotsPerStack:1}];
  const base={state:{mapMode:'crows',revision:0}},action={kind:'import-crow-hero',requestId:crypto.randomUUID(),bundle};
  const room=await nextRoom(base,action,true,options);
  assert.ok(room);
  const owner=room.heroCards[0].id,vehicle=room.roster.vehicles[0],pet=room.roster.pets[0];
  assert.equal(vehicle.ownerId,owner);assert.notEqual(vehicle.id,v);
  assert.equal(pet.vehicleId,vehicle.id);assert.equal(pet.heroId,owner);
  assert.equal(room.roster.cargo[0].vehicleId,vehicle.id);
  assert.ok(room.inventory.entries.some(i=>i.id===room.roster.cargo[0].entryId&&i.holder===owner));
  assert.equal(await nextRoom(room,action,true,options),room);
  const exported=await exportCrowHero(room,owner,true);
  assert.ok(exported);
  assert.equal(exported.vehicles[0].stamina,22);
  assert.equal(exported.vehicles[0].id,exported.pets[0].vehicleId);
  assert.equal(exported.vehicles[0].id,exported.cargo[0].vehicleId);
  assert.ok(!('ownerId' in exported.vehicles[0]));
});
