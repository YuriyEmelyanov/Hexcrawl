import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nextRoom,roomHeroView} from '../scripts/vtt-preview/room-model.mjs';
import {readStoredHeroCards} from '../src/vttHeroCards.ts';
import {crowExpertises} from '../scripts/vtt-preview/crow-pt3.mjs';
const actor={id:crypto.randomUUID(),name:'Дозорный',digest:'a'.repeat(64)};
const other={id:crypto.randomUUID(),name:'Чужой',digest:'b'.repeat(64)};
const hero=crypto.randomUUID(),token='c'.repeat(64),at={q:0,r:0};
const roomFor=crow=>({
 state:{position:at,mapMode:'crows',revision:0},
 heroCards:[{id:hero,revision:0,name:'Мира',description:'',crow:{edition:'PT3',version:1,maxStamina:7,stamina:4,maxEffort:2,
   agility:2,mind:1,strength:0,...crow}}],
 heroAccess:{revision:1,players:[actor,other],assignments:{[hero]:actor.id}},
 cells:new Map([['0,0',{...at,height:1}]]),pois:new Map(),marks:[],routes:[],history:['0,0']});
const opts=(player=actor)=>({sharedHeroControl:true,heroAccessToken:token,digestMap:async()=>player.digest});
const command=(room,change)=>({kind:'crow-progression',id:hero,cardRevision:room.heroCards[0].revision,
 requestId:crypto.randomUUID(),...change});
const send=(room,a,player)=>nextRoom(room,a,false,opts(player));
const first=crowExpertises[0].id;

test('a permissioned level action requires eligible XP and a confirmed rest, is atomic and does not debit XP',async()=>{
 const room=roomFor({level:1,xp:99,restedXP:0});
 assert.equal(await send(room,command(room,{op:'apply',level:2,expertise:first})),null);
 const staged={...room,heroCards:[{...room.heroCards[0],crow:{...room.heroCards[0].crow,xp:100}}]};
 const advance=command(staged,{op:'apply',level:2,expertise:first});
 assert.equal(await send(staged,advance),null,'threshold alone cannot apply');
 assert.equal(await send(staged,command(staged,{op:'record-rest',completed:false})),null);
 assert.equal(await send(staged,command(staged,{op:'record-rest',completed:true}),other),null);
 const rested=await send(staged,command(staged,{op:'record-rest',completed:true}));
 assert.equal(rested.heroCards[0].crow.restedXP,100);
 assert.equal(rested.heroCards[0].crow.stamina,4,'rest event does not pretend to heal automatically');
 assert.equal(await send(rested,advance),null,'stale revision cannot apply');
 assert.equal(await send(rested,command(rested,{op:'apply',level:2,expertise:'invalid'})),null);
 const receipt=command(rested,{op:'apply',level:2,expertise:first});
 const levelled=await send(rested,receipt);
 assert.equal(await send(levelled,receipt),levelled);
 assert.equal(await send(levelled,receipt,other),null);
 assert.deepEqual(levelled.heroCards[0].crow.rules.skills,[first]);
 assert.equal(levelled.heroCards[0].crow.level,2);
 assert.equal(levelled.heroCards[0].crow.maxStamina,9);
 assert.equal(levelled.heroCards[0].crow.xp,100);
 const restored={...levelled,heroCards:readStoredHeroCards(structuredClone(levelled.heroCards))};
 const projected=await roomHeroView(restored,token,opts().digestMap,true);
 assert.equal(projected.cards[0].crow.level,2);
 assert.equal(projected.cards[0].crow.xp,100);
 assert.equal(await send(levelled,{kind:'edit-assigned-hero',id:hero,cardRevision:levelled.heroCards[0].revision,requestId:crypto.randomUUID(),
   crowChange:{values:{'crow.level':5},positions:{}}}),null);
});

test('legacy level declaration changes no stats, higher thresholds require choice if available',async()=>{
 const room=roomFor({xp:2250,restedXP:0});
 const declared=await send(room,command(room,{op:'establish',level:4}));
 assert.deepEqual(declared.heroCards[0].crow,{...room.heroCards[0].crow,level:4});
 const rested=await send(declared,command(declared,{op:'record-rest',completed:true}));
 assert.equal(await send(rested,command(rested,{op:'apply',level:5,expertise:first})),null);
 const advanced=await send(rested,command(rested,{op:'apply',level:5,expertise:first,characteristic:'mind'}));
 assert.equal(advanced.heroCards[0].crow.mind,2);
 assert.equal(advanced.heroCards[0].crow.maxEffort,3);
 assert.equal(advanced.heroCards[0].crow.xp,2250);
});

test('one completed rest records XP and recharges the same carried book, not a stashed one',async()=>{
 const carried=crypto.randomUUID(), stashed=crypto.randomUUID();
 const room=roomFor({level:1,xp:100,restedXP:0,handEntry1:carried});
 const gear={catalogue:'Spellbook · minor healing',width:1,stack:1,usageDice:0};
 room.inventory={version:1,entries:[
  {id:carried,holder:hero,name:'Spellbook · minor healing',quantity:1,gear},
  {id:stashed,holder:'shared',name:'Spellbook · minor healing',quantity:1,gear}
 ],receipts:[]};
 const rested=await send(room,command(room,{op:'record-rest',completed:true}));
 assert.ok(rested);
 assert.equal(rested.heroCards[0].crow.restedXP,100);
 assert.equal(rested.inventory.entries[0].gear.usageDice,undefined);
 assert.equal(rested.inventory.entries[1].gear.usageDice,0);
 assert.equal(rested.heroCards[0].crow.stamina,4,'a recorded rest is not a script that silently applies all healing');
});
