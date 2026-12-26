import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nextRoom,roomHeroView} from '../scripts/vtt-preview/room-model.mjs';
import {crowPlacement,crowPlaces,setCrowPlace} from '../scripts/vtt-preview/crow-packing.mjs';
import {emptyProcedure} from '../src/crowsProcedure.ts';
import {campPreview} from '../scripts/vtt-preview/crow-day-procedure.mjs';
import {readStoredInventory} from '../scripts/vtt-preview/inventory.mjs';

const uid=()=>crypto.randomUUID();
const firstVisibleName=(projection,id)=>projection.expedition.heroes.find(hero=>hero.id===id)?.name;
function fixture({quantity=1, filled=[], width=1}={}){
  const first={id:uid(),name:'Игрок A',digest:'a'.repeat(64)};
  const second={id:uid(),name:'Игрок B',digest:'b'.repeat(64)};
  const spectator={id:uid(),name:'Зритель',digest:'c'.repeat(64)};
  const sender=uid(), receiver=uid(), archive=uid(), entry=uid();
  const source={id:entry,holder:sender,name:'Crows trade object',quantity,gear:{width,stack:quantity}};
  const personal={id:uid(),holder:receiver,name:'Hidden receiver stock',quantity:1};
  const items=filled.map(()=>({id:uid(),holder:receiver,name:'Occupant',quantity:1}));
  const receiverSheet=items.reduce((crow,row,i)=>setCrowPlace(crow,row.id,filled[i]),
    {edition:'PT3',version:1,maxStamina:37});
  const position={q:0,r:0};
  const room={
    state:{position,mapMode:'crows',revision:4},
    heroCards:[{id:sender,revision:0,name:'Sender',description:'',crow:{edition:'PT3',version:1,slotEntry1:entry}},
      {id:receiver,revision:0,name:'Hidden receiver name',description:'Hidden receiver profile',crow:receiverSheet},
      {id:archive,revision:0,name:'Hidden archive',description:'',crow:{edition:'PT3',version:1},archived:true}],
    heroAccess:{revision:1,players:[first,second,spectator],assignments:{[sender]:first.id,[receiver]:second.id,[archive]:second.id}},
    cells:new Map([['0,0',{...position,height:1}]]),pois:new Map(),marks:[],routes:[],history:['0,0'],
    inventory:{version:1,entries:[source,personal,...items],receipts:[]},
    expedition:{profiles:[],assets:[],stores:[]},
    roster:{version:1,passengerSlots:10,cargo:[],receipts:[],members:[],vehicles:[]}
  };
  const action={kind:'inventory-transfer',entryId:entry,holder:receiver,quantity,revision:4,requestId:uid(),recipientPlayerId:second.id};
  const options=actor=>({sharedHeroControl:true,heroAccessToken:'d'.repeat(64),digestMap:async()=>actor?.digest??'e'.repeat(64)});
  const submit=(before,partial={},actor=first,extra={})=>nextRoom(before,{...action,...partial},false,{...options(actor),...extra});
  const project=(before,actor)=>roomHeroView(before,options(actor).heroAccessToken,options(actor).digestMap,true);
  return {room,first,second,spectator,sender,receiver,archive,entry,source,action,submit,project};
}

test('two actual guest projections trade one item without exposing the recipient sheet',async()=>{
  const {room,first,second,spectator,sender,receiver,archive,entry,source,submit,project}=fixture();
  const initial=await project(room,first);
  assert.deepEqual(initial.inventoryTradeRecipients,[{
    id:receiver,playerId:second.id,playerName:'Игрок B',heroName:'Hidden receiver name'
  }]);
  assert.equal(firstVisibleName(initial,receiver),initial.inventoryTradeRecipients[0].heroName,
    'foreign name is already shared in Party, not read from a private sheet');
  assert.deepEqual((await project(room,spectator)).inventoryTradeRecipients,[]);
  assert.equal((await project(room,undefined)).inventoryTradeRecipients,undefined);
  assert.doesNotMatch(JSON.stringify(initial),/Hidden receiver stock|Hidden receiver profile|maxStamina/);
  assert.equal(await submit(room,{recipientPlayerId:undefined}),null,'ordinary transfer still requires destination control');
  assert.equal(await submit(room,{recipientPlayerId:spectator.id}),null,'not assigned to recipient');
  assert.equal(await submit(room,{holder:archive}),null,'archive is not a receiving hero');
  assert.equal(await submit(room,{place:'hand:1'}),null,'the sender does not place into recipient private slots');
  assert.equal(await submit(room,{},spectator),null,'another connected spectator cannot use sender stock');
  assert.equal(await submit(room,{holder:sender,recipientPlayerId:first.id},second),null,'recipient cannot take the sender stock');
  const reassigned={...room,heroAccess:{...room.heroAccess,assignments:{...room.heroAccess.assignments,[receiver]:spectator.id}}};
  assert.equal(await submit(reassigned),null,'recipient must still control the hero at submission');
  const sent=await submit(room);
  assert.ok(sent);
  assert.equal(sent.state.revision,5);
  assert.equal(sent.heroCards[0].crow.slotEntry1,undefined);
  assert.equal(sent.heroCards[1].crow.slotEntry1,entry);
  assert.deepEqual(sent.inventory.entries.find(row=>row.id===entry),{...source,holder:receiver});
  assert.equal((await project(sent,first)).inventory.some(row=>row.id===entry),false);
  assert.equal((await project(sent,second)).inventory.some(row=>row.id===entry),true);
  assert.equal(await submit(sent),sent,'same receipt survives changed room revision');
  assert.equal(await submit(sent,{recipientPlayerId:spectator.id}),null,'receipt does not authorize rewriting target');
  const restored={...sent,inventory:readStoredInventory(structuredClone(sent.inventory),sent.heroCards)};
  assert.equal(await submit(restored),restored,'exact retry works after persistence');
});

test('auto-placement chooses first fitting pack, belt, then a hand; full layout changes nothing',async()=>{
  const packs=crowPlaces.filter(place=>place.startsWith('pack:'));
  const belts=crowPlaces.filter(place=>place.startsWith('belt:'));
  for(const [filled,target] of [[packs,'belt:1'],[[...packs,...belts],'hand:1'],[crowPlaces,null]]){
    const {room,receiver,entry,submit}=fixture({filled});
    let failure;
    const before=structuredClone(room);
    const result=await submit(room,{},undefined,{rejected:code=>{failure=code;}});
    assert.deepEqual(room,before,'source transition never mutates prior room');
    if(!target){assert.equal(result,null);assert.equal(failure,'crow-trade-no-space');continue;}
    const received=result.inventory.entries.filter(row=>row.holder===receiver);
    assert.equal(crowPlacement(result.heroCards[1].crow,received).anchors.get(entry),target);
  }
  const {room,submit}=fixture({filled:[...packs,...belts],quantity:2});
  assert.equal(await submit(room),null,'a multi-item stack does not fit in the two free hands as one hand item');
});

test('an optional partial quantity conserves the original stack and does not change hidden assignments',async()=>{
  const {room,entry,receiver,sender,submit,action}=fixture({quantity:3});
  const next=await submit(room,{quantity:1});
  assert.ok(next);
  assert.deepEqual(next.inventory.entries.filter(row=>row.id===entry||row.id===action.requestId).map(({id,quantity,holder})=>[id,quantity,holder]),
    [[entry,2,sender],[action.requestId,1,receiver]]);
  assert.equal(next.heroCards[0].crow.slotEntry1,entry);
  assert.equal(next.heroCards[1].crow.slotEntry1,action.requestId);
  assert.equal(await submit(next,{quantity:2}),null,'receipt binds quantity');
  assert.equal(await submit(next,{quantity:1}),next,'exact partial transfer replay cannot split or debit stock twice');
});

test('R6 authorized ration transfer updates the same rest draft, exact replay is idempotent',async()=>{
 const {room,entry,receiver,sender,submit,action}=fixture({quantity:3});
 room.inventory.entries=room.inventory.entries.map(row=>row.id===entry?{...row,name:'Ration',gear:{width:1,stack:6,itemId:'crow-pt3-item-ration'}}:row);
 room.expedition.procedure={...emptyProcedure(),rest:{phase:'draft',draftId:uid(),position:room.state.position,elapsed:0,plan:{},requester:sender}};
 const draft=room.expedition.procedure.rest.draftId;
 assert.equal(campPreview(room).heroRows.find(r=>r.id===receiver).foodOk,false);
 const next=await submit(room,{quantity:1});assert.ok(next);
 assert.equal(next.expedition.procedure.rest.draftId,draft);
 assert.equal(next.expedition.procedure.rest.phase,'draft');
 assert.equal(campPreview(next).heroRows.find(r=>r.id===receiver).foodOk,true);
 assert.equal(next.inventory.entries.find(row=>row.id===entry).quantity,2);
 assert.equal(next.inventory.entries.find(row=>row.id===action.requestId).quantity,1);
 assert.equal(await submit(next,{quantity:1}),next);
});
