import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nextRoom,exportCrowHero} from '../scripts/vtt-preview/room-model.mjs';
import {applyCrowStock} from '../scripts/vtt-preview/inventory.mjs';
import {readCrow} from '../src/crowsHero.ts';
const uuid=()=>crypto.randomUUID();
const hero=uuid(),ration=uuid(),owner=uuid(),another=uuid(),digest='a'.repeat(64),bDigest='b'.repeat(64);
const profile={version:1,edition:'PT3',slotEntry1:ration,stamina:3,maxStamina:7,effort:1,maxEffort:2};
const entry={id:ration,holder:hero,name:'Ration',quantity:5,gear:{itemId:'crow-pt3-item-ration',catalogue:'Ration',width:1,stack:6}};
const start=()=>({state:{mapMode:'crows',revision:0,position:{q:0,r:0}},heroCards:[{id:hero,revision:0,name:'Orin',description:'Original description',crow:profile}],inventory:{version:1,entries:[entry],receipts:[]},
 heroAccess:{revision:1,players:[{id:owner,name:'Owner',digest},{id:another,name:'Other',digest:bDigest}],assignments:{[hero]:owner}}});
const opts={sharedHeroControl:true,heroAccessToken:'c'.repeat(64),digestMap:async()=>digest};
const command=(r,patch={})=>({kind:'inventory-replenish',entryId:ration,quantity:1,requestId:uuid(),revision:r.state.revision,...patch});

test('one ration replenishes the typed carried stack, never overfills, maintains slot and receipt',async()=>{
 const room=start(),action=command(room);
 const result=await nextRoom(room,action,false,opts);
 assert.ok(result);assert.equal(result.inventory.entries.length,1);assert.equal(result.inventory.entries[0].quantity,6);
 assert.equal(result.heroCards[0].crow.slotEntry1,ration);
 assert.equal(await nextRoom(result,action,false,opts),result);
 assert.equal(await nextRoom(result,command(result),false,opts),null);
 assert.equal(await nextRoom(room,command(room,{quantity:2}),false,opts),null);
 assert.equal(await nextRoom(room,command(room),false,{...opts,digestMap:async()=>bDigest}),null);
 assert.equal(await nextRoom(room,command(room),true,opts)!==null,true);
 const fullProfile={...profile};for(let n=2;n<=10;n++)fullProfile['slotEntry'+n]=uuid();
 const fullStock=[entry,...Object.keys(fullProfile).filter(key=>/^slotEntry/.test(key)&&key!=='slotEntry1').map(key=>({id:fullProfile[key],holder:hero,name:key,quantity:1}))];
 const stockResult=applyCrowStock({version:1,entries:fullStock,receipts:[]},[{...room.heroCards[0],crow:fullProfile}],[],action,'master',()=>true,0);
 assert.ok(stockResult);assert.equal(stockResult.inventory.entries.length,10);
 assert.equal(stockResult.inventory.entries[0].quantity,6,'replenish needs no new slot');
});

test('quick increment denies hand stack, non-ration, provenance mixing and reserved pet cargo',()=>{
 const room=start();const act=command(room);
 for(const [row,crow,roster] of [
   [{...entry,quantity:1},{...profile,slotEntry1:undefined,handEntry1:ration}],
   [{...entry,gear:undefined},profile],
   [{...entry,dungeonFind:{dungeonId:uuid(),turn:1}},profile],
   [{...entry,treasureFind:{id:uuid()}},profile],
   [entry,profile,{cargo:[{entryId:ration,quantity:1}]}]
 ]){
  assert.equal(applyCrowStock({version:1,entries:[row],receipts:[]},[{...room.heroCards[0],crow}],[],act,'master',()=>true,0,undefined,roster),null);
 }
});

test('personal effect is a persisted manual note only; owner and master can edit, unauthorized guest cannot',async()=>{
 const room=start(),text='+2 к атаке до конца боя';
 const command={kind:'edit-assigned-hero',id:hero,requestId:uuid(),cardRevision:0,crowChange:{values:{'crow.temporaryEffects':text},positions:{}}};
 const result=await nextRoom(room,command,false,opts);
 assert.ok(result);assert.deepEqual(result.heroCards[0].crow,{...profile,temporaryEffects:text});
 assert.equal(result.inventory,room.inventory);
 assert.equal(await nextRoom(room,command,false,{...opts,digestMap:async()=>bDigest}),null);
 const bundle=await exportCrowHero(result,hero,true,undefined,opts.digestMap);
 assert.equal(bundle.hero.crow.temporaryEffects,text);
 assert.equal(readCrow({...profile,temporaryEffects:'x'.repeat(501)}),null);
 const clear=await nextRoom(result,{...command,kind:'edit-hero',requestId:uuid(),cardRevision:1,crowChange:{values:{'crow.temporaryEffects':null},positions:{}}},true,opts);
 assert.ok(clear);assert.equal(clear.heroCards[0].crow.temporaryEffects,undefined);
});
