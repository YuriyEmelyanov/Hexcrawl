// October PT3 Rules pp15,36; Characters p22; Reference p55.
import {getCrowOpponent} from './crow-opponents-catalog.mjs';
import {crowPT3CreaturePartItems} from './crow-pt3-base-items.mjs';
import {crowOwnedTraits} from './crow-traits.mjs';
import {crowItemStarterKey} from './crow-item-catalogue.mjs';
import {crowCarriedInventory,retainCrowEquipment} from './inventory.mjs';
import {crowPlacement,crowAvailablePlaces,setCrowPlace} from './crow-packing.mjs';
import {occupiedSharedStashCount,MAX_SHARED_STASHES,stashHere} from './stash-access.mjs';
import {nextPlaybackRevision} from './room.mjs';
const same=(a,b)=>a&&b&&a.q===b.q&&a.r===b.r;
const sizes={tiny:1,small:1,medium:1,large:2,huge:3,'holy-shit':4};
export const harvestFamilies=crowPT3CreaturePartItems.map(({partType})=>partType);
const familyFor=p=>{const profile=getCrowOpponent(p.profileId);return profile?.category==='animal'?'animal':profile?.category==='monster'&&profile.family==='blood creature'?'blood-creature':profile?.category==='monster'?profile.family:undefined;};
const diceFor=p=>sizes[getCrowOpponent(p.profileId)?.sizeClass??p.sizeClass];
const local=(room,s)=>same(s?.hex,room.state.position)&&(room.dungeon?s.dungeonPointId===room.dungeon.pointId:!s.dungeonPointId);
const corpse=p=>p?.kind==='opponent'&&!!p.position&&!p.petId&&!p.worldNpcId&&!p.classicPetId&&p.stats?.stamina===0&&p.category!=='human'&&getCrowOpponent(p.profileId)?.category!=='human'&&getCrowOpponent(p.templateId)?.category!=='human'&&!!diceFor(p);
const candidates=room=>room.state.mapMode!=='crows'?[]:[room.battleScene,...Object.values(room.battleSceneArchive??{})].filter(s=>local(room,s)).flatMap(s=>s.participants.filter(corpse).map(p=>({p,s,known:familyFor(p),dice:diceFor(p)})));
export function harvestCandidates(room){
 return candidates(room).map(({p,s,known,dice})=>({id:p.id,scene:s.id,name:p.name,nameI18n:p.nameI18n,sceneName:s.name??'',family:known??p.harvestFamily??'',known:!!known,dice,disclosed:!!p.harvestFamily}));
}
// Player projections include only GM-disclosed body ID, public name, family and dice;
// never scene IDs, private scene names, hidden participants or stats.
export function harvestChoices(room,p,hero,active){
 return candidates(room).filter(({p:body,known})=>harvestFamilies.includes(body.harvestFamily)&&(!known||known===body.harvestFamily)&&!Object.entries(p.camp.activities).some(([id,activity])=>id!==hero&&active.has(id)&&activity==='harvest'&&p.camp.activityTarget?.[id]===body.id)).map(({p:body,dice})=>({id:body.id,name:body.name,nameI18n:body.nameI18n,family:body.harvestFamily,dice}));
}
const changeScene=(room,s,next)=>room.battleScene?.id===s.id?{...room,battleScene:next}:{...room,battleSceneArchive:{...room.battleSceneArchive,[s.id]:next}};
export function discloseHarvestBody(room,action){
 const found=candidates(room).find(({p,s})=>p.id===action.corpseId&&s.id===action.sceneId);
 if(!found||found.s.revision>=Number.MAX_SAFE_INTEGER)return null;
 const {p,s,known}=found; const family=action.family;
 if(family!==''&&(!harvestFamilies.includes(family)||known&&family!==known))return null;
 const {harvestFamily:_,...old}=p;
 const next={...s,revision:s.revision+1,participants:s.participants.map(x=>x===p?{...old,...(family&&{harvestFamily:family})}:x)};
 return {...changeScene(room,s,next),state:nextPlaybackRevision(room.state)};
}
const freeId=()=>crypto.randomUUID();
const maxPartCount=(dice,bonus)=>dice*6+bonus;
// Material stacks are carried only in actual free physical slots. Existing
// typed unreserved ordinary stacks may be topped off, but not treasure-tagged
// or remote cargo. Overflow gets a physical local stash named for this body.
function packParts(room,hero,body,base,total,{simulate=false}={}){
 let inventory=room.inventory??{version:1,entries:[],receipts:[]},cards=room.heroCards;
 const c=cards.find(x=>x.id===hero);
 if(!c||!c.crow||c.revision>=Number.MAX_SAFE_INTEGER)return null;
 let remaining=total,crow=c.crow,entries=[...inventory.entries];
 const current=()=>crowCarriedInventory({...inventory,entries},room.roster).entries.filter(x=>x.holder===hero);
 for(const row of current()){
  const original=entries.find(x=>x.id===row.id);
  if(!original||row.quantity!==original.quantity||!row.quantity||row.gear?.itemId!==base.id||row.quantity>=base.stack||row.cardId||row.treasureFind||row.dungeonFind||row.xpFindId||row.containedIn||row.gear.width!==base.slots||row.gear.stack!==base.stack)continue;
  const place=crowPlacement(crow,current()).anchors.get(row.id);
  if(!place||place.startsWith('hand:'))continue;
  const add=Math.min(remaining,base.stack-row.quantity);
  entries=entries.map(x=>x.id===row.id?{...x,quantity:x.quantity+add}:x);remaining-=add;if(!remaining)break;
 }
 const entry=(holder,n)=>({id:freeId(),holder,name:base.en,quantity:n,gear:{width:base.slots,stack:base.stack,itemId:base.id,...(crowItemStarterKey(base.id)&&{catalogue:crowItemStarterKey(base.id)})}});
 while(remaining>0){
  // Pack whole stacks first, then a smaller single item if only a hand is free.
  let row=entry(hero,Math.min(base.stack,remaining)),places=crowAvailablePlaces(crow,current(),row);
  if(!places.length&&row.quantity>1){row={...row,quantity:1};places=crowAvailablePlaces(crow,current(),row);}
  if(!places.length)break;
  entries.push(row);crow=setCrowPlace(crow,row.id,places[0]);remaining-=row.quantity;
 }
 const overflow=remaining,packed=total-overflow;let stores=room.expedition.stores??[];
 let stash;
 if(overflow){
  // Prefer one shared local overflow holder; never a remote inspected hex,
  // home storage or another player's personal stash.
  stash=stores.find(s=>!s.owner&&!s.home&&stashHere(room,s)&&s.harvestBody===body.id);
  if(!stash&&occupiedSharedStashCount(room.expedition,inventory,room.roster)>=MAX_SHARED_STASHES)
   stash=stores.find(s=>!s.owner&&!s.home&&!s.thrownWeapons&&stashHere(room,s));
  if(!stash){
   if(occupiedSharedStashCount(room.expedition,inventory,room.roster)>=MAX_SHARED_STASHES)return null;
   stash={id:freeId(),owner:'',name:('Добыча: '+body.name).slice(0,80),location:{...room.state.position},harvestBody:body.id};
   stores=[...stores,stash];
  }
  while(remaining>0){const row=entry(stash.id,Math.min(base.stack,remaining));entries.push(row);remaining-=row.quantity;}
 }
 if(simulate)return true;
 inventory={...inventory,entries};
 cards=retainCrowEquipment(cards.map(x=>x===c?{...x,crow,revision:x.revision+1}:x),crowCarriedInventory(inventory,room.roster),room.referenceLibrary);
 return {room:{...room,inventory,heroCards:cards,expedition:{...room.expedition,stores}},packed,overflow,...(stash&&{stashId:stash.id})};
}
export function harvestCorpse(room,hero,target,random){
 const c=room.heroCards.find(x=>x.id===hero&&x.crow&&!x.archived&&!x.crow.hirelingProfile&&x.crow.miasmaPermanent!==1);
 const selected=candidates(room).find(({p,known})=>p.id===target&&harvestFamilies.includes(p.harvestFamily)&&(!known||known===p.harvestFamily));
 if(!c||!selected||selected.s.revision>=Number.MAX_SAFE_INTEGER)return {room,applied:false,reason:'invalid'};
 const {p:body,s,dice}=selected,base=crowPT3CreaturePartItems.find(x=>x.partType===body.harvestFamily);
 if(!base)return {room,applied:false,reason:'invalid'};
 const bonus=crowOwnedTraits(c.crow).some(t=>t.id==='trait-leverage-7')?Math.max(0,c.crow.mind??0):0;
 // Do not roll if worst-case physical packing is impossible. No body is lost
 // when the global stash cap makes overflow impossible, nor does the rest lock.
 if(!packParts(room,hero,body,base,maxPartCount(dice,bonus),{simulate:true}))return {room,applied:false,reason:'space'};
 const faces=Array.from({length:dice},()=>1+Math.floor(random()*6));
 if(faces.some(x=>!Number.isInteger(x)||x<1||x>6))return {room,applied:false,reason:'invalid'};
 const total=faces.reduce((n,x)=>n+x,bonus),result=packParts(room,hero,body,base,total);
 if(!result)return {room,applied:false,reason:'space'};
 const order=s.order.filter(id=>id!==body.id),activeParticipantId=s.activeParticipantId===body.id?order[s.order.indexOf(body.id)]??order[0]??null:s.activeParticipantId;
 const next={...s,revision:s.revision+1,participants:s.participants.filter(x=>x.id!==body.id),order,activeParticipantId,...(!order.length&&{phase:'setup',round:0})};
 return {...result,room:changeScene(result.room,s,next),applied:true,target:body.id,amount:total,harvest:{body:body.name,family:base.partType,faces,bonus,packed:result.packed,overflow:result.overflow,...(result.stashId&&{stashId:result.stashId})}};
}
