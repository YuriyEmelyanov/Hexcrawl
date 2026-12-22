import test from 'node:test';
import assert from 'node:assert/strict';
import {getHeroAvatarId,heroAvatarIds,heroAvatarSource} from '../scripts/vtt-preview/hero-identity.mjs';
import {applyHeroCardAction,heroCardBundle,readHeroCardBundle,readStoredHeroCards} from '../src/vttHeroCards.ts';
import {nextRoom,roomHeroView,exportCrowHero} from '../scripts/vtt-preview/room-model.mjs';
import {readCrowPortable} from '../scripts/vtt-preview/crow-portable.mjs';

const uid=()=>crypto.randomUUID();
const actor={id:uid(),name:'Fox',digest:'a'.repeat(64)}, stranger={id:uid(),name:'Owl',digest:'b'.repeat(64)};
const ownerToken='c'.repeat(64),strangerToken='d'.repeat(64);
const options=(heroAccessToken=ownerToken)=>({sharedHeroControl:true,heroAccessToken,digestMap:async token=>token===ownerToken?actor.digest:stranger.digest});
function fixture(mapMode){
  return {state:{mapMode,revision:0,position:{q:0,r:0}},pois:new Map(),cells:new Map(),marks:[],routes:[],history:[],heroCards:[],
    heroAccess:{revision:1,players:[actor,stranger],assignments:{}}};
}
test('legacy portrait is stable, creation adds a built-in selection drawing no game dice, portable retains the same image',()=>{
  const legacy={id:uid(),revision:0,name:'Scout',description:''};
  const action={kind:'create-hero',id:legacy.id,card:{name:legacy.name,description:legacy.description}};
  const random=Math.random;
  Math.random=()=>{throw new Error('drew game RNG');};
  try{
    const created=applyHeroCardAction([],action);
    const id=getHeroAvatarId(legacy);
    assert.ok(heroAvatarIds.includes(id));
    assert.equal(created[0].avatarId,id);
    assert.equal(applyHeroCardAction(created,action),created);
    assert.equal(heroAvatarSource(legacy),'/tokens/heroes/'+id+'.webp');
    assert.equal(readHeroCardBundle(heroCardBundle([legacy])).cards[0].avatarId,id);
    assert.equal(readStoredHeroCards([legacy])[0].avatarId,undefined);
    assert.equal(readStoredHeroCards([{...legacy,avatarId:'../../secret'}]),null);
    assert.equal(applyHeroCardAction([], {...action,card:{...action.card,avatarId:'hero-41'}}),null);
  }finally{Math.random=random;}
});
for(const mode of ['classic','crows'])test(mode+' recipient can replace avatar and reload, a different guest cannot',async()=>{
  const id=uid();
  const action={kind:'create-player-hero',id,...(mode==='crows'?{generateCrow:true,ru:false}:{card:{name:'Fox',description:'Original'}})};
  const state=await nextRoom(fixture(mode),action,false,options());
  const original=state.heroCards[0];
  const avatarId=heroAvatarIds.find(value=>value!==original.avatarId);
  const edit={kind:'edit-assigned-hero',id,cardRevision:0,...(mode==='crows'
    ?{requestId:uid(),crowChange:{values:{avatarId},positions:{}}}
    :{card:{name:original.name,description:original.description,avatarId}})};
  assert.equal(await nextRoom(state,edit,false,options(strangerToken)),null);
  const updated=await nextRoom(state,edit,false,options());
  const reloaded={...updated,heroCards:readStoredHeroCards(JSON.parse(JSON.stringify(updated.heroCards)))};
  assert.equal(reloaded.heroCards[0].avatarId,avatarId);
  assert.deepEqual(reloaded.heroCards[0].crow,original.crow);
  assert.equal((await roomHeroView(reloaded,ownerToken,options().digestMap,true)).cards[0].avatarId,avatarId);
  assert.equal((await roomHeroView(reloaded,strangerToken,options().digestMap,true)).cards.length,0);
  if(mode==='classic'){
    const bundle=readHeroCardBundle(heroCardBundle(reloaded.heroCards));
    assert.equal(applyHeroCardAction([], {kind:'import-heroes',id:uid(),bundle})[0].avatarId,avatarId);
    const rename={...edit,cardRevision:1,card:{name:'Owl',description:'Restored'}};
    assert.equal((await nextRoom(reloaded,rename,false,options())).heroCards[0].avatarId,avatarId);
  }else{
    const bundle=readCrowPortable(await exportCrowHero(reloaded,id,false,ownerToken,options().digestMap));
    assert.equal(bundle.hero.avatarId,avatarId);
    const imported=await nextRoom(reloaded,{kind:'import-crow-hero',requestId:uid(),bundle},false,options());
    assert.equal(imported.heroCards[1].avatarId,avatarId);
  }
});
