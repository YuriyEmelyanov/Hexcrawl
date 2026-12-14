import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rollCrow,readCrow} from '../src/crowsHero.ts';
import {backgrounds} from '../src/crowsPT3.ts';
import {nextRoom} from '../scripts/vtt-preview/room-model.mjs';
import {readStoredHeroCards,heroCardBundle} from '../src/vttHeroCards.ts';
import {readStoredInventory,applyInventoryAction} from '../scripts/vtt-preview/inventory.mjs';

test('PT3 ordered pairs, kit and fixed statistics',()=>{
  assert.equal(new Set(backgrounds.map(b=>b.name)).size,36);
  assert.equal(backgrounds[1].name,'Acolyte of the Healer');
  assert.equal(backgrounds[6].name,'Apprentice Mage');
  for(let i=0;i<36;i++) {
    const row=backgrounds[i];
    for(const n of [0,.28,.55,.99]) {
      const dice=[Math.floor(i/6)/6,i%6/6];
      const {card:{crow},kit}=rollCrow(false,()=>dice.shift()??n);
      assert.equal(crow.background,row.name);
      assert.deepEqual(readCrow(crow),crow);
      assert.ok(row.boost.some(key=>crow[key]===2));
      assert.equal(crow.agility+crow.mind+crow.strength,3);
      assert.equal(crow.maxEffort,2);
      assert.equal(crow.speed,5);
      assert.equal(kit.find(item=>item.name==='gc').quantity,crow.rolls.slice(2).reduce((a,b)=>a+b)+([25,27].includes(i)?50:0));
      assert.ok(kit.some(item=>item.name==='Ration' && item.quantity===6));
    }
  }
});

test('one committed creation, empty balance survives restoration and replay',async()=>{
  const id=crypto.randomUUID();
  const action={kind:'create-hero',id,generateCrow:true,ru:false};
  const apply=(room,cmd=action)=>nextRoom(room,cmd,true,{sharedHeroControl:true});
  assert.equal(await apply({state:{mapMode:'classic'}}),null);
  const room=await apply({state:{mapMode:'crows',revision:0}});
  assert.equal(await apply(room),room);
  const ration=room.inventory.entries.find(e=>e.name==='Ration');
  const spent=applyInventoryAction(room.inventory,{kind:'inventory-spend',requestId:crypto.randomUUID(),
    revision:1,quantity:6,entryId:ration.id},'master',room.heroCards,()=>true,1);
  const heroCards=readStoredHeroCards(structuredClone(room.heroCards));
  const restored={...room,heroCards,inventory:readStoredInventory(spent,heroCards)};
  assert.equal(await apply(restored),restored);
  assert.equal(restored.inventory.entries.find(e=>e.id===ration.id).quantity,0);
  assert.deepEqual(restored.heroCards,room.heroCards);
  assert.equal(heroCardBundle(heroCards).cards[0].crow,undefined);
});
