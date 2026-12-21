import test from 'node:test';
import assert from 'node:assert/strict';
import {applyHeroCardAction, heroCardBundle, readHeroCardBundle, readStoredHeroCards} from '../src/vttHeroCards.ts';

const id='11111111-1234-4234-8234-111111111111';
const hit='22222222-1234-4234-8234-222222222222';
const base={id,name:'Iris',description:'Old save',revision:0};
const fields=[
  {id:hit,name:'Hits',kind:'maximum',current:12,maximum:8},
  {id:'33333333-1234-4234-8234-333333333333',name:'Defense',kind:'number',value:2.5},
  {id:'44444444-1234-4234-8234-444444444444',name:'Oath',kind:'text',value:'North road'}
];
const withEdit=(cards, revision, patch)=>applyHeroCardAction(cards,{kind:'edit-hero',id,cardRevision:revision,
  card:{name:base.name,description:base.description,...patch}});

test('Classic typed parameters preserve stable IDs and permit independent values above maximum',()=>{
  assert.deepEqual(readStoredHeroCards([base]),[base]);
  const current=withEdit([base],0,{classicFields:fields});
  assert.deepEqual(current[0].classicFields,fields);
  assert.deepEqual(readStoredHeroCards(current),current);
  assert.deepEqual(readHeroCardBundle(heroCardBundle(current)).cards[0].classicFields,fields);
  assert.equal(withEdit(current,0,{classicFields:fields}),current,'same replay is idempotent');
  assert.equal(withEdit(current,0,{classicFields:[{...fields[0],current:4}]}),null);
  const rename=withEdit(current,1,{name:'Iris North'});
  assert.deepEqual(rename[0].classicFields,fields,'legacy edit cannot erase Classic fields');
  assert.deepEqual(withEdit(rename,2,{classicFields:[]})[0].classicFields,[]);
});

test('Classic field validation rejects ambiguous/scalar conversions and bad snapshots',()=>{
  const current=withEdit([base],0,{classicFields:fields});
  assert.equal(withEdit(current,1,{classicFields:[{id:hit,kind:'text',name:'Hits',value:'8'}]}),null);
  assert.equal(withEdit(current,1,{classicFields:[fields[0],fields[0]]}),null);
  assert.equal(withEdit(current,1,{classicFields:[{...fields[0],current:NaN}]}),null);
  assert.equal(withEdit(current,1,{classicFields:[{...fields[0],current:'5'}]}),null);
  assert.equal(withEdit(current,1,{classicFields:[{...fields[0],name:'  '}]}),null);
  assert.equal(withEdit([{...current[0],archived:true}],1,{classicFields:[]}),null);
  assert.equal(readStoredHeroCards([{...base,classicFields:null}]),null);
});

test('room actions enforce Classic mode and existing guest ownership',async()=>{
  const {nextRoom,roomHeroView}=await import('../scripts/vtt-preview/room-model.mjs');
  const owner={id:crypto.randomUUID(),name:'Owner',digest:'a'.repeat(64)};
  const other={id:crypto.randomUUID(),name:'Other',digest:'b'.repeat(64)};
  const opts=player=>({sharedHeroControl:true,heroAccessToken:'c'.repeat(64),digestMap:async()=>player.digest});
  const initial={state:{mapMode:'classic',position:{q:0,r:0},revision:0},
    heroCards:[base],heroAccess:{revision:1,players:[owner,other],assignments:{[id]:[owner.id]}}};
  const action={kind:'edit-assigned-hero',id,cardRevision:0,card:{name:'Iris',description:'Old save',classicFields:fields}};
  assert.equal(await nextRoom(initial,action,false,opts(other)),null);
  const updated=await nextRoom(initial,action,false,opts(owner));
  assert.deepEqual(updated.heroCards[0].classicFields,fields);
  const project=player=>roomHeroView(updated,opts(player).heroAccessToken,opts(player).digestMap,true);
  assert.deepEqual((await project(owner)).cards[0].classicFields,fields);
  assert.deepEqual((await project(other)).cards,[]);
  for(const mode of ['crows','knave','mythic']){
    const room={...initial,state:{...initial.state,mapMode:mode}};
    assert.equal(await nextRoom(room,action,false,opts(owner)),null);
    assert.equal(await nextRoom(room,{...action,kind:'edit-hero',revision:0},true,opts(owner)),null);
  }
});
