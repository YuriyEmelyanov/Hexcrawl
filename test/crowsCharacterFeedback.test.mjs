import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nextRoom,exportCrowHero} from '../scripts/vtt-preview/room-model.mjs';
import {applyCrowStock} from '../scripts/vtt-preview/inventory.mjs';
import {crowNotesLength,readCrow} from '../src/crowsHero.ts';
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

test('legacy temporary note stays in old JSON and ordinary note editing retires it without changing gameplay',async()=>{
 const room=start(),text='+2 к атаке до конца боя',notes='Old character note';
 const legacy={...profile,notes,temporaryEffects:text};
 room.heroCards[0]={...room.heroCards[0],crow:legacy};
 const {crowInlineValue,crowInlineChange,crowUnifiedNotes}=await import('../scripts/vtt-preview/crow-sheet-edit.mjs');
 const legacyBundle=await exportCrowHero(room,hero,true,undefined,opts.digestMap);
 assert.equal(legacyBundle.hero.crow.temporaryEffects,text);
 assert.deepEqual(readCrow(JSON.parse(JSON.stringify(legacyBundle.hero.crow))),{...legacy,slotEntry1:legacyBundle.items[0].id});
 const seen='Original description\n\n'+notes+'\n\n'+text;
 assert.equal(crowInlineValue(room.heroCards[0],'crow.notes',true),seen);
 assert.equal(crowUnifiedNotes('',notes+'\n\n'+text,text),notes+'\n\n'+text);
 assert.equal(crowUnifiedNotes('',text,text),text);
 const limit={...profile,notes:'n'.repeat(10000),temporaryEffects:'e'.repeat(500)};
 assert.deepEqual(readCrow(JSON.parse(JSON.stringify(limit))),limit,'maximum-length legacy data is never truncated');
 assert.equal(crowUnifiedNotes('',limit.notes,limit.temporaryEffects).length,10502);
 assert.equal(readCrow({...profile,temporaryEffects:'x'.repeat(501)}),null);
 const change=crowInlineChange(room.heroCards[0],legacy,'crow.notes',seen+'!');
 assert.deepEqual(change.values,{description:'','crow.notes':seen+'!','crow.temporaryEffects':null});
 const command={kind:'edit-assigned-hero',id:hero,requestId:uuid(),cardRevision:0,crowChange:change,manualHeroEdit:true};
 assert.equal(await nextRoom(room,command,false,{...opts,digestMap:async()=>bDigest}),null);
 const result=await nextRoom(room,command,false,opts);
 assert.ok(result);assert.deepEqual(result.heroCards[0].crow,{...profile,notes:seen+'!'});
 assert.equal(result.inventory,room.inventory);
 const undone=await nextRoom(result,{kind:'undo-manual-hero-edit',id:hero,revision:result.state.revision,cardRevision:1},false,opts);
 assert.ok(undone);assert.equal(crowInlineValue(undone.heroCards[0],'crow.notes',true),seen);
 assert.equal(undone.heroCards[0].crow.temporaryEffects,text);
 const bundle=await exportCrowHero(result,hero,true,undefined,opts.digestMap);
 assert.equal(bundle.hero.crow.temporaryEffects,undefined);
 assert.equal(readCrow(JSON.parse(JSON.stringify(bundle.hero.crow))).notes,seen+'!');
 const cleared=await nextRoom(result,{...command,kind:'edit-hero',manualHeroEdit:undefined,requestId:uuid(),cardRevision:1,crowChange:crowInlineChange(result.heroCards[0],result.heroCards[0].crow,'crow.notes',null)},true,opts);
 assert.equal(cleared.heroCards[0].crow.notes,undefined);assert.equal(cleared.heroCards[0].crow.temporaryEffects,undefined);
 assert.equal(crowInlineValue(cleared.heroCards[0],'crow.notes',true),undefined);
});


test('maximum valid v52 description, notes and retired effect fit an ordinary edit and undo',async()=>{
 const room=start(),description='d'.repeat(4000),notes='n'.repeat(10000),temporaryEffects='e'.repeat(500);
 const old={...profile,notes,temporaryEffects};room.heroCards[0]={...room.heroCards[0],description,crow:old};
 const {crowInlineValue,crowInlineChange}=await import('../scripts/vtt-preview/crow-sheet-edit.mjs');
 const legacy=crowInlineValue(room.heroCards[0],'crow.notes',true);
 assert.equal(legacy.length,14504);assert.equal(crowNotesLength,legacy.length);
 const edited='X'+legacy.slice(1);
 const change=crowInlineChange(room.heroCards[0],old,'crow.notes',edited);
 const action={kind:'edit-assigned-hero',id:hero,requestId:uuid(),cardRevision:0,crowChange:change,manualHeroEdit:true};
 const next=await nextRoom(room,action,false,opts);assert.ok(next);
 assert.equal(next.heroCards[0].crow.notes,edited);assert.equal(next.heroCards[0].description,'');
 assert.equal(next.heroCards[0].crow.temporaryEffects,undefined);assert.equal(next.inventory,room.inventory);
 const {readStoredHeroCards}=await import('../src/vttHeroCards.ts');const restored={...next,heroCards:readStoredHeroCards(JSON.parse(JSON.stringify(next.heroCards)))};
 assert.equal(restored.heroCards[0].crow.notes,edited);
 const undone=await nextRoom(restored,{kind:'undo-manual-hero-edit',id:hero,revision:next.state.revision,cardRevision:1},false,opts);
 assert.ok(undone);assert.equal(crowInlineValue(undone.heroCards[0],'crow.notes',true),legacy);
 assert.equal(undone.heroCards[0].crow.temporaryEffects,temporaryEffects);
 assert.equal(readCrow({...profile,notes:'x'.repeat(crowNotesLength+1)}),null);
 assert.equal(readCrow({...profile,temporaryEffects:'x'.repeat(501)}),null);
 assert.equal(readCrow({...profile,feature:'x'.repeat(501)}),null,'other text field limit is unchanged');
});

test('unified capacity applies to mixed legacy imports and authority edits without discarding existing notes',async()=>{
 const room=start(),{readStoredHeroCards,applyHeroCardAction}=await import('../src/vttHeroCards.ts');
 const {readCrowPortable}=await import('../scripts/vtt-preview/crow-portable.mjs');
 const {crowInlineValue,crowInlineChange}=await import('../scripts/vtt-preview/crow-sheet-edit.mjs');
 const notes='n'.repeat(crowNotesLength);
 const card={...room.heroCards[0],description:'',crow:{...profile,notes}};
 room.heroCards[0]=card;
 const exported=await exportCrowHero(room,hero,true,undefined,opts.digestMap);
 assert.equal(readCrowPortable(exported).hero.crow.notes,notes);
 assert.equal(readStoredHeroCards([card])[0].crow.notes,notes);
 for(const [description,temporaryEffects] of [['legacy',undefined],['','effect'],['legacy','effect']]){
  const mixed={...card,description,crow:{...card.crow,...(temporaryEffects&&{temporaryEffects})}};
  const portable={...exported,hero:{...exported.hero,description,crow:{...exported.hero.crow,...(temporaryEffects&&{temporaryEffects})}}};
  assert.equal(readStoredHeroCards([mixed]),null,'invalid mixed saved card is rejected, not truncated');
  assert.equal(readCrowPortable(portable),null,'invalid mixed portable input is rejected');
  for(const master of [true,false])assert.equal(await nextRoom(room,{kind:'import-crow-hero',requestId:uuid(),bundle:portable},master,opts),null,'authority refuses entire invalid import');
  assert.equal(applyHeroCardAction([card],{kind:'edit-hero',id:hero,cardRevision:0,card:mixed}),null);
  const values={description,...(temporaryEffects&&{'crow.temporaryEffects':temporaryEffects})};
  assert.equal(await nextRoom(room,{kind:'edit-assigned-hero',id:hero,requestId:uuid(),cardRevision:0,crowChange:{values,positions:{}},manualHeroEdit:true},false,opts),null);
  assert.equal(room.heroCards[0].crow.notes,notes,'original card is unchanged');
 }
 const effect='legacy',prefix='description',body=prefix+'\n\n'+ 'x'.repeat(crowNotesLength-prefix.length-effect.length-4)+'\n\n'+effect;
 const duplicate={...card,description:prefix,crow:{...profile,notes:body,temporaryEffects:effect}};
 assert.equal(body.length,crowNotesLength);
 assert.equal(crowInlineValue(duplicate,'crow.notes',true),body);
 assert.ok(readStoredHeroCards([duplicate]),'deduplicated mixed input fits exactly');
 const old={...card,description:'d'.repeat(4000),crow:{...profile,notes:'n'.repeat(10000),temporaryEffects:'e'.repeat(500)}};
 assert.ok(readStoredHeroCards([old]),'all prior valid maxima still fit');
 const oldBundle={...exported,hero:{...exported.hero,description:old.description,crow:{...exported.hero.crow,notes:old.crow.notes,temporaryEffects:old.crow.temporaryEffects}}};
 assert.ok(readCrowPortable(oldBundle));
 const next=await nextRoom(room,{kind:'edit-assigned-hero',id:hero,requestId:uuid(),cardRevision:0,crowChange:crowInlineChange(card,card.crow,'crow.notes','X'+notes.slice(1)),manualHeroEdit:true},false,opts);
 assert.ok(next);assert.equal(next.heroCards[0].crow.notes.length,crowNotesLength);
});
