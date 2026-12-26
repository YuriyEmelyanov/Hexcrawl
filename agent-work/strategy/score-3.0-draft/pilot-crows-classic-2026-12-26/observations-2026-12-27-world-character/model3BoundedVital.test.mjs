import assert from 'node:assert/strict';
import {test} from 'node:test';
import {crowInlineChange,crowInlineIntent,crowInlineValue,crowSaveIntent,crowSheetChanges} from '../scripts/vtt-preview/crow-sheet-edit.mjs';
import {nextRoom, roomHeroView} from '../scripts/vtt-preview/room-model.mjs';
import {readStoredHeroCards} from '../src/vttHeroCards.ts';
import {readCrow,rollCrow} from '../src/crowsHero.ts';
import {generatedProfileBit,localCrowProfile} from '../src/crowsProfileLocale.ts';
import {crowWalking} from '../scripts/vtt-preview/crow-walking.mjs';

const fixture = () => {
  const hero = crypto.randomUUID(), item = crypto.randomUUID(), occupied = crypto.randomUUID();
  const player = {id:crypto.randomUUID(),name:'Mira',digest:'a'.repeat(64)};
  const second = {id:crypto.randomUUID(),name:'Tiss',digest:'b'.repeat(64)};
  const card = {id:hero,name:'Tiss',description:'Original',revision:0,
    crow:{version:1,edition:'PT3',mind:1,speed:5,wound8:1,slotEntry8:item,slotEntry2:occupied}};
  const room = {heroCards:[card],state:{revision:7,mapMode:'crows'},
    heroAccess:{version:1,players:[player,second],assignments:{[hero]:[player.id]}},
    inventory:{version:1,entries:[item,occupied].map(id=>({id,holder:hero,name:'Rope',quantity:1})),receipts:[]}};
  const action = (values,positions={},cardRevision=0,master=false) => ({
    kind:master?'edit-hero':'edit-assigned-hero',id:hero,requestId:crypto.randomUUID(),cardRevision,crowChange:{values,positions}
  });
  const apply = (current,command,master=false,digest='a'.repeat(64)) => nextRoom(current,command,master,{
    sharedHeroControl:true,heroAccessToken:'c'.repeat(64),digestMap:async()=>digest
  });
  return {room,card,hero,item,occupied,player,action,apply};
};

test('Crows independent draft fields and identical-field writes converge in server save order',async()=>{
  const {room,card,hero,action,apply} = fixture();
  const master = action({'crow.mind':3},{},0,true);
  const old = action({'crow.mind':4,'crow.notes':'Kept after the GM saves'});
  const guestNotes = action({'crow.notes':'Separate note'});
  const afterMaster = await apply(room,master,true);
  const merged = await apply(afterMaster,guestNotes);
  assert.equal(merged.heroCards[0].crow.mind,3);
  assert.equal(merged.heroCards[0].crow.notes,'Separate note');
  const late = await apply(merged,old);
  assert.equal(late.heroCards[0].crow.mind,4);
  const restored = {...late,heroCards:readStoredHeroCards(JSON.parse(JSON.stringify(late.heroCards)))};
  assert.equal(await apply(restored,master,true),restored);
  assert.equal(await apply(restored,old),restored);
  const guestView = await roomHeroView(restored,'c'.repeat(64),async()=> 'a'.repeat(64),true);
  assert.equal(guestView.cards[0].id,hero);
  assert.equal(guestView.cards[0].crow.mind,4);
  assert.equal(guestView.cards[0].crowEdit,undefined);
  assert.deepEqual(crowSheetChanges(card,{...card,crow:{...card.crow,notes:'New note'}}),
    {values:{'crow.notes':'New note'},positions:{}});
});

test('Crows positional move is atomic, preserves wound and stock, and rejects stale or revoked commands',async()=>{
  const {room,hero,item,occupied,action,apply} = fixture();
  const command = action({'crow.slotEntry8':null,'crow.slotEntry10':item},{slotEntry8:item,slotEntry10:null});
  const result = await apply(room,command);
  const {crow} = result.heroCards[0];
  assert.equal(crow.slotEntry8,undefined);
  assert.equal(crow.slotEntry10,item);
  assert.equal(crow.wound8,1);
  assert.equal(crowWalking(room.heroCards[0].crow).speed,4);
  assert.equal(crowWalking(crow).speed,5);
  assert.equal(result.inventory,room.inventory);
  assert.equal(await apply(result,command),result);
  assert.equal(await apply(room,action({'crow.slotEntry8':null,'crow.slotEntry2':item},{slotEntry8:item,slotEntry2:null})),null);
  assert.equal(await apply(result,{...command,requestId:crypto.randomUUID()}),null);
  assert.equal(await apply(room,command,false,'b'.repeat(64)),null);
  assert.equal(await apply({...room,heroAccess:{...room.heroAccess,assignments:{[hero]:[]}}},command),null);
  assert.equal(await apply(room,action({'crow.villageId':crypto.randomUUID()})),null);
  assert.equal(await apply(room,action({'crow.slotEntry8':occupied},{slotEntry8:item})),null);
});

test('Crows replay past the receipt window cannot overwrite a later save',async()=>{
  const {room,card,action,apply} = fixture();
  const early = action({'crow.mind':3},{},0,true);
  let current = await apply(room,early,true);
  for (let i=0;i<30;i++) current = await apply(current,action({'crow.mind':i},{},current.heroCards[0].revision,true),true);
  assert.equal(current.heroCards[0].crow.mind,29);
  assert.equal(await apply(current,early,true),null);
  assert.equal(current.heroCards[0].crowEdit.accepted.length,24);
  const oldDraft = {...card,crow:{...card.crow,notes:'New note after 30 other saves'}};
  const change = crowSheetChanges(card,oldDraft);
  const intent = crowSaveIntent(undefined,card.id,current.heroCards[0].revision,change);
  const updated = await apply(current,{kind:'edit-assigned-hero',id:card.id,cardRevision:intent.revision,
    requestId:intent.id,crowChange:change});
  assert.equal(updated.heroCards[0].crow.notes,'New note after 30 other saves');
  assert.equal(updated.heroCards[0].crow.mind,29);
  assert.equal(crowSaveIntent(intent,card.id,updated.heroCards[0].revision,change),intent,'retry uses the original revision');
});


test('Crows inline retry of ambiguous acknowledgement replays the original command, not a newer edit',async()=>{
  const {room,hero,action,apply}=fixture();
  const make=()=>({values:{'crow.mind':3},positions:{}});
  const first=crowInlineIntent(undefined,hero,0,3,make);
  const command=({intent,changes})=>({kind:'edit-assigned-hero',id:hero,
    requestId:intent.id,cardRevision:intent.revision,crowChange:changes});
  const accepted=await apply(room,command(first));
  const later=await apply(accepted,action({'crow.mind':6},{},accepted.heroCards[0].revision,true),true);
  const pending={...first,uncertain:true};
  const retry=crowInlineIntent(pending,hero,later.heroCards[0].revision,3,()=>assert.fail('retry must not create a new command'));
  assert.equal(retry,pending);
  assert.deepEqual(command(retry),command(first));
  assert.equal(await apply(later,command(retry)),later);
  assert.equal(later.heroCards[0].crow.mind,6);
  const deliberate=crowInlineIntent({...pending,uncertain:false},hero,later.heroCards[0].revision,3,make);
  assert.notEqual(deliberate.intent.id,first.intent.id);
  assert.equal((await apply(later,command(deliberate))).heroCards[0].crow.mind,3);
});

test('Crows worn quantities are independent editable fields, not one stale object',async()=>{
  const {room,card,item,occupied,action,apply} = fixture();
  const linked = {...room,inventory:{...room.inventory,entries:room.inventory.entries.map(row=>({...row,quantity:3,cardId:'wearable'}))},
    referenceLibrary:{cards:[{id:'wearable',type:'item',title:'Charm',text:'Magic charm',crowsEquipment:'wearable',public:true}]}};
  const first = action(crowSheetChanges(card,{...card,crow:{...card.crow,wornItems:{[item]:1}}}).values,{},0,true);
  const second = action(crowSheetChanges(card,{...card,crow:{...card.crow,wornItems:{[occupied]:1}}}).values,{},0,true);
  const after = await apply(await apply(linked,first,true),second,true);
  assert.deepEqual(after.heroCards[0].crow.wornItems,{[item]:1,[occupied]:1});
  const clear = action({['crow.wornItems.'+item]:null},{},2,true);
  assert.deepEqual((await apply(after,clear,true)).heroCards[0].crow.wornItems,{[occupied]:1});
});

test('Inline wearable intent filters changes to the chosen item and its original placement',()=>{
 const {card,item,occupied}=fixture();
 const path='crow.wornItems.'+item;
 const profile={...card.crow,wornItems:{[item]:3,[occupied]:2},mind:4};
 delete profile.slotEntry8;
 assert.equal(crowInlineValue(card,path),0);
 assert.deepEqual(crowInlineChange(card,profile,path,3),{
   values:{[path]:3,'crow.slotEntry8':null},positions:{slotEntry8:item}
 });
 assert.deepEqual(crowInlineChange(card,profile,'crow.wound8',2),{values:{'crow.wound8':2},positions:{}});
});


test('Only explicit generated profile fields localize; an equal English edit becomes literal',async()=>{
  const {room,card,action,apply}=fixture();
  const inputs=[0,.94,0,0,0];
  const generated=rollCrow(true,()=>inputs.shift()??0).card.crow;
  const before=readCrow(generated);
  assert.equal(before.background,'Alchemist');
  assert.equal(localCrowProfile(before,'background',true),'Алхимик');
  assert.equal(localCrowProfile(before,'trait',true),'Алхимия: Полуночное масло');
  assert.equal(localCrowProfile(before,'benefit',true),'Любитель животных');
  assert.equal(localCrowProfile(before,'feature',false),'Red streak');
  assert.equal(localCrowProfile(before,'relationship',false),'Friend');
  assert.equal(localCrowProfile(before,'npc',false),generated.npc);
  const old={...before};delete old.generatedText;delete old.rules;
  assert.equal(localCrowProfile(old,'background',true),'Alchemist');
  const current={...room,heroCards:[{...card,crow:before}],inventory:{...room.inventory,entries:[]}};
  const edited=await apply(current,action({'crow.background':'Alchemist'}));
  const crow=edited.heroCards[0].crow;
  assert.equal(crow.generatedText,before.generatedText&~generatedProfileBit('background'));
  assert.equal(localCrowProfile(crow,'background',true),'Alchemist');
  assert.equal(localCrowProfile(crow,'trait',true),'Алхимия: Полуночное масло');
  assert.deepEqual(crow.rolls,before.rolls);
  assert.equal(await apply(edited,action({'crow.generatedText':63},{},1)),null);
});

test('All 36 generated backgrounds have localized names, traits and every specialty',()=>{
  for(let a=1;a<=6;a++)for(let b=1;b<=6;b++){
    const inputs=[(a-.5)/6,(b-.5)/6,0,0,0];
    const {crow}=rollCrow(false,()=>inputs.shift()??0).card;
    for(const field of ['background','trait','skills']){
      assert.ok(!/[a-z]/i.test(localCrowProfile(crow,field,true)),`${a},${b} ${field}`);
      assert.equal(localCrowProfile(crow,field,false),crow[field]);
    }
  }
});


test('Rules metadata is atomic with its field and manual text can deliberately replace the selection',async()=>{
 const {room,action,apply}=fixture();
 const select=action({'crow.skills':'Моя школа, Magic Lore'});
 select.crowChange.rules={skills:['magic-lore']};
 const selected=await apply(room,select);
 assert.equal(localCrowProfile(selected.heroCards[0].crow,'skills',true),'Моя школа, Знание магии');
 assert.equal(localCrowProfile(selected.heroCards[0].crow,'skills',false),'Моя школа, Magic Lore');
 assert.equal(await apply(selected,select),selected);
 const forged=action({'crow.skills':'Нет такой школы'},{},1);
 forged.crowChange.rules={skills:['magic-lore']};
 assert.equal(await apply(selected,forged),null);
 const unrelated=action({'crow.notes':'Не менять навыки'},{},1);
 unrelated.crowChange.rules={skills:['magic-lore']};
 assert.equal(await apply(selected,unrelated),null);
 const typed=await apply(selected,action({'crow.skills':'Моя школа, Magic Lore'},{},1));
 assert.equal(typed.heroCards[0].crow.rules,undefined);
 assert.equal(localCrowProfile(typed.heroCards[0].crow,'skills',true),'Моя школа, Magic Lore');
});

test('Occupied names change no dice or starting game numbers',()=>{
 const used=new Set();
 const rolls=[];
 for(let i=0;i<20;i++){
  const {card}=rollCrow(true,()=>0,used);
  assert.equal(used.has(card.name),false);
  used.add(card.name);rolls.push(card.crow.rolls);
 }
 assert.equal(used.size,20);
 for(const dice of rolls)assert.deepEqual(dice,[1,1,1,1,1]);
});

test('Crows notes preserve legacy description and note before retiring the legacy field', async () => {
  const {crowInlineValue,crowInlineChange,crowUnifiedNotes}=await import('../scripts/vtt-preview/crow-sheet-edit.mjs');
  const description='d'.repeat(4000), oldNotes='n'.repeat(500);
  const card={description,crow:{notes:oldNotes}};
  const unified=description+'\n\n'+oldNotes;
  assert.equal(crowInlineValue(card,'crow.notes',true),unified);
  assert.equal(crowUnifiedNotes(description,unified),unified);
  assert.deepEqual(crowInlineChange(card,card.crow,'crow.notes',unified+'!').values,{description:'','crow.notes':unified+'!'});
});
test('Model3 Crows bounded vital writes reject invalid changes before persisting',async()=>{
 const {room,card,action,apply}=fixture();
 card.crow={...card.crow,stamina:2,maxStamina:7};
 const before=structuredClone(room.heroCards);
 for(const values of [{'crow.stamina':-1},{'crow.stamina':8},{'crow.maxStamina':1},{'crow.stamina':2.5}]){
  assert.equal(await apply(room,action(values)),null);
  assert.deepEqual(room.heroCards,before);
 }
 const updated=await apply(room,action({'crow.stamina':6}));assert.equal(updated.heroCards[0].crow.stamina,6);assert.equal(updated.heroCards[0].crow.maxStamina,7);
 const restored=readStoredHeroCards(JSON.parse(JSON.stringify(updated.heroCards)));assert.deepEqual(restored,updated.heroCards);
 assert.equal(await apply(updated,action({'crow.stamina':4}),false,'b'.repeat(64)),null);
});
