import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nextRoom,roomHeroView} from '../scripts/vtt-preview/room-model.mjs';
import {readStoredHeroCards} from '../src/vttHeroCards.ts';

const id=()=>crypto.randomUUID();
const actor={id:id(),name:'Дозорный',digest:'a'.repeat(64)};
const token='c'.repeat(64);
const options={sharedHeroControl:true,heroAccessToken:token,digestMap:async()=>actor.digest};
const move=(room,action)=>nextRoom(room,action,false,options);
const project=room=>roomHeroView(room,token,options.digestMap,true);
function fixture(){
  const places=[['Скрытая рядом',0,0],['Видимая дальше',2,0],['Видимая ближе',0,1],['Равноудалённая',1,0]]
    .map(([name,q,r],i)=>({q,r,icon:'/poi/v2/land/village.svg',fill:'#112233',visibilityKey:'poi:poi:'+(i+1)+':'+q+','+r+':village',noteId:id(),authorFields:{name,description:'Secret notes'}}));
  const [secret,far,near,tie]=places;
  const room={state:{mapMode:'crows',revision:0,position:{q:0,r:0}},pois:new Map(places.map(p=>[p.q+','+p.r,[p]])),
    cells:new Map(places.map(p=>[p.q+','+p.r,{q:p.q,r:p.r,height:0}])),marks:[],routes:[],history:['0,0'],
    heroCards:[],heroAccess:{revision:1,players:[actor],assignments:{}},
    visibilityOverrides:Object.fromEntries(places.map(p=>[p.visibilityKey,'show'])),
    personalPointFields:{[near.noteId]:{name:[actor.id]}},
    fieldPermissions:{[far.noteId]:['name'],[tie.noteId]:['name']}};
  return {room,secret,far,near,tie};
}

test('generating binds the nearest disclosed village, and an owner replaces it through the authorized field patch',async()=>{
  const {room,secret,far,near,tie}=fixture();
  const hero=id();
  const generate={kind:'create-player-hero',id:hero,generateCrow:true,ru:false};
  const created=await move(room,generate);
  assert.equal(created.heroCards[0].crow.villageId,near.noteId,'q then r tie-break; undisclosed closer name excluded');
  assert.equal(await move(created,generate),created,'retry does not reset or duplicate the hero');
  const first=await project(created);
  assert.equal(first.cards[0].villageChoiceId,near.noteId);
  assert.equal(first.cards[0].crow.villageId,undefined,'never forward the raw link');
  assert.deepEqual(new Set(first.heroVillages.map(v=>v.id)),new Set([far.noteId,near.noteId,tie.noteId]));
  assert.ok(!JSON.stringify(first).includes(secret.noteId));
  assert.doesNotMatch(JSON.stringify(first),/Скрытая рядом|Secret notes/);
  const edit=value=>({kind:'edit-assigned-hero',id:hero,cardRevision:created.heroCards[0].revision,
    requestId:id(),crowChange:{values:{'crow.villageId':value},positions:{}}});
  assert.equal(await move(created,edit(secret.noteId)),null);
  const edited=await move(created,edit(far.noteId));
  assert.equal(edited.heroCards[0].crow.villageId,far.noteId);
  const rewire={...edited,heroCards:readStoredHeroCards(structuredClone(edited.heroCards))};
  assert.equal((await project(rewire)).cards[0].villageChoiceId,far.noteId);
  const hidden={...edited,fieldPermissions:{}};
  const projected=await project(hidden);
  assert.equal(projected.cards[0].villageChoiceId,undefined);
  assert.equal(projected.cards[0].villageName,undefined);
  assert.ok(!JSON.stringify(projected).includes(far.noteId));
  assert.equal(await move(hidden,edit(null)),null,'blank option cannot silently clear a hidden link');
  assert.equal((await move(hidden,edit(near.noteId))).heroCards[0].crow.villageId,near.noteId,'player may choose another visible village');
});

test('no visible names leaves a generated hero unset, manual entries remain intact',async()=>{
  const {room,far,secret}=fixture();
  const hidden={...room,fieldPermissions:{},personalPointFields:{}};
  const created=await move(hidden,{kind:'create-player-hero',id:id(),generateCrow:true,ru:false});
  assert.equal(created.heroCards[0].crow.villageId,undefined);
  assert.deepEqual((await project(created)).heroVillages,[]);
  const manual={kind:'create-player-hero',id:id(),card:{name:'Ручной',description:'',crow:{version:1,edition:'PT3',village:'Старая запись'}}};
  assert.deepEqual((await move(room,manual)).heroCards[0].crow,manual.card.crow);
  assert.equal(await move(room,{...manual,card:{...manual.card,crow:{...manual.card.crow,villageId:secret.noteId}}}),null);
  assert.equal((await move(room,{...manual,card:{...manual.card,crow:{...manual.card.crow,villageId:far.noteId}}})).heroCards[0].crow.villageId,far.noteId);
});

test('manual creation uses the same disclosed village default on the host', async()=>{
  const {room,tie,near}=fixture();
  const manual={kind:'create-player-hero',id:id(),card:{name:'Ручной',description:''}};
  const created=await move(room,manual);
  assert.equal(created.heroCards[0].crow.villageId,near.noteId,'guest sees their personal named reveal');
  const gm=await nextRoom(room,{...manual,kind:'create-hero',revision:room.state.revision,card:{
    ...manual.card,crow:{edition:'PT3',version:1,notes:'custom'}
  }},true,options);
  assert.equal(gm.heroCards[0].crow.villageId,tie.noteId,'GM default uses publicly named map, not guest-only/GM-only names');
  const noNames={...room,fieldPermissions:{},personalPointFields:{}};
  assert.equal((await move(noNames,manual)).heroCards[0].crow.villageId,undefined);
  const noNamesAfterCreate={...created,fieldPermissions:{},personalPointFields:{}};
  assert.equal(await move(noNamesAfterCreate,manual),noNamesAfterCreate,'retry uses the originally stored default');
});
