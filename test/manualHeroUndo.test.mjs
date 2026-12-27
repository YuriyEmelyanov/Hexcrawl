import test from 'node:test';
import assert from 'node:assert/strict';
import {nextRoom,roomHeroView} from '../scripts/vtt-preview/room-model.mjs';
import {readStoredHeroCards} from '../src/vttHeroCards.ts';
const fixture=mode=>{
 const id=crypto.randomUUID(), owner={id:crypto.randomUUID(),name:'Mira',digest:'a'.repeat(64)},
  other={id:crypto.randomUUID(),name:'Tiss',digest:'b'.repeat(64)}, unrelated={id:crypto.randomUUID(),name:'Guest',digest:'d'.repeat(64)};
 const room={state:{revision:7,mapMode:mode},
  heroCards:[{id,name:'Mira',description:'Original text',revision:0,...(mode==='crows'&&{crow:{version:1,edition:'PT3',notes:'Personal old note',stamina:5,maxStamina:5}})}],
  heroAccess:{revision:1,players:[owner,other,unrelated],assignments:{[id]:[owner.id,other.id]}}};
 const opts=player=>({sharedHeroControl:true,heroAccessToken:'c'.repeat(64),digestMap:async()=>player.digest});
 const apply=(r,a,p=owner,master=false)=>nextRoom(r,a,master,opts(p));
 const project=(r,p=owner)=>roomHeroView(r,opts(p).heroAccessToken,opts(p).digestMap,true);
 const undo=(r,revision=r.heroCards[0].revision)=>({kind:'undo-manual-hero-edit',id,cardRevision:revision});
 const edit=(r,values,p=owner,master=false,manual=true)=>apply(r,
 {kind:master?'edit-hero':'edit-assigned-hero',id,revision:r.state.revision,cardRevision:r.heroCards[0].revision,
  ...(mode==='classic'?{card:{name:r.heroCards[0].name,description:r.heroCards[0].description,...values}}:
   {requestId:crypto.randomUUID(),crowChange:{values,positions:{}}}),
  ...(manual&&{manualHeroEdit:true})},p,master);
 return {id,owner,other,unrelated,room,apply,project,undo,edit};
};
test('Crows note deletion: only the author sees undo, persists across loading, one-click restoration',async()=>{
 const {room,id,owner,other,unrelated,apply,project,undo,edit}=fixture('crows');
 const removed=await edit(room,{'crow.notes':null,description:''});
 assert.equal(removed.heroCards[0].crow.notes,undefined);
 assert.equal(removed.heroCards[0].description,'');
 const fresh={...removed,heroCards:readStoredHeroCards(JSON.parse(JSON.stringify(removed.heroCards)))};
 assert.equal((await project(fresh)).cards[0].manualUndoRevision,1);
 for(const p of [owner,other,unrelated]){
  const projection=await project(fresh,p);assert.ok(!JSON.stringify(projection).includes('Personal old note'));assert.ok(!JSON.stringify(projection).includes('Original text'));
  assert.equal(projection.cards[0]?.manualUndo,undefined);
  if(p!==owner)assert.equal(projection.cards[0]?.manualUndoRevision,undefined);
 }
 assert.equal(await apply(fresh,undo(fresh),other),null);
 assert.equal(await apply(fresh,undo(fresh),unrelated),null);
 assert.equal(await apply(fresh,undo(fresh),owner,true),null);
 const restored=await apply(fresh,undo(fresh));
 assert.equal(restored.heroCards[0].description,'Original text');
 assert.equal(restored.heroCards[0].crow.notes,'Personal old note');
 assert.equal(restored.heroCards[0].crow.stamina,5);
 assert.equal((await project(restored)).cards[0].manualUndoRevision,undefined);
 assert.equal(await apply(restored,undo(fresh)),null);
 assert.equal(await apply(restored,undo(restored)),null);
});
test('Crows same hero conflicts, automatic and vital edits cannot be undone',async()=>{
 const {room,other,owner,apply,project,undo,edit}=fixture('crows');
 const after=await edit(room,{'crow.notes':'first'});
 const opponent=await edit(after,{'crow.notes':'second'},other);
 assert.equal((await project(opponent)).cards[0].manualUndoRevision,undefined);
 assert.equal(await apply(opponent,undo(after)),null);
 assert.equal(await apply(opponent,undo(opponent)),null);
 const gm=await edit(after,{'crow.notes':'GM'},owner,true);
 assert.equal(await apply(gm,undo(after)),null);
 assert.equal(gm.heroCards[0].crow.notes,'GM');
 const damaged=await edit(after,{'crow.stamina':2},owner,false,false);
 assert.equal((await project(damaged)).cards[0].manualUndoRevision,undefined);
 assert.equal(await apply(damaged,undo(damaged)),null);
 const forged=await edit(damaged,{'crow.stamina':1},owner);
 assert.equal((await project(forged)).cards[0].manualUndoRevision,undefined);
});
test('Classic user-created field removal restored, current combat maximum value excluded',async()=>{
 const {room,apply,edit,project,undo}=fixture('classic');
 const id=crypto.randomUUID(), hp=crypto.randomUUID();
 const fields=[{id,name:'Lore',kind:'text',value:'Secrets'},{id:hp,name:'HP',kind:'maximum',maximum:5,current:5}];
 room.heroCards[0].classicFields=fields;
 const deleted=await edit(room,{classicFields:[fields[1]]});
 assert.equal((await project(deleted)).cards[0].manualUndoRevision,1);
 const restored=await apply(deleted,undo(deleted));
 assert.deepEqual(restored.heroCards[0].classicFields,fields);
 const hurt=await edit(restored,{classicFields:[fields[0],{...fields[1],current:1}]});
 assert.equal((await project(hurt)).cards[0].manualUndoRevision,undefined);
 assert.equal(await apply(hurt,undo(hurt)),null);
});
