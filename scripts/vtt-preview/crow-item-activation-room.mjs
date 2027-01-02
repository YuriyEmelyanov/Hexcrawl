import {useMiasmaEdges,miasmaEdgeCount} from '../../src/crowsMiasma.ts';
import {crowOwnedTraits,crowBowRangeTraits} from './crow-traits.mjs';
import {crowAmmoCapacity,crowAmmoId} from './crow-weapon-recipes.mjs';
import {crowItemActivationPlan, crowSpellbookRecipe, resolveCrowItemActivation,crowSpellEffortEligible,resolveCrowSpellOutcome} from './crow-item-activation.mjs';
import {crowCarriedInventory,retainCrowEquipment} from './inventory.mjs';
import {defaults} from '../../src/expedition.ts';
import {crowAdjustedTier} from './crow-test-modifiers.mjs';
import {crowPlacement} from './crow-packing.mjs';
import {archivedRoll} from './roll-history.mjs';
import {parseChatDice, rollChatDice} from '../../src/vttDice.ts';
import {changeCrowSheet} from '../../src/vttHeroCards.ts';
import {nextPlaybackRevision} from './room.mjs';
import {findHeroPlayer,controlsHero} from './hero-access.mjs';
import {battleHeroActionVisibility} from './battle-scene.mjs';
import {MAX_SHARED_STASHES,occupiedSharedStashCount,stashHasContents} from './stash-access.mjs';

const digest=/^[a-f0-9]{64}$/;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
export const isCrowActivationGear=(gear)=>Boolean(crowSpellbookRecipe(gear));

// Called only after a completed PT3 rest, not an expedition clock/day transition.
export function rechargeCrowCarriedSpellbooks(inventory,hero,roster) {
  const carried=crowCarriedInventory(inventory,roster)?.entries.filter(row=>row.holder===hero.id&&row.quantity>0);
  if(!carried?.length)return inventory;
  const {anchors}=crowPlacement(hero.crow,carried);
  const ready=new Set(carried.filter(row=>isCrowActivationGear(row.gear)&&row.gear.usageDice===0&&anchors.has(row.id)).map(row=>row.id));
  return ready.size?{...inventory,entries:inventory.entries.map(row=>{
    if(!ready.has(row.id))return row;
    const {usageDice,...gear}=row.gear;
    return {...row,gear};
  })}:inventory;
}

// Room writes commit result, resource expenditure, and actual self-heal atomically.
export async function activateCrowItem(room,action,master,{digestMap,heroAccessToken,now=Date.now,roll=(formula)=>rollChatDice(parseChatDice(formula))}) {
  if(action.pendingId!==undefined)return finishCrowCast(room,action,master,{digestMap,heroAccessToken,now,roll});
  const {id,entryId,requestId,stat,mode,reloaded}=action;
  if(room.state.mapMode!=='crows'||![id,entryId,requestId].every(value=>typeof value==='string'&&uuid.test(value))||
      (stat!==undefined&&stat!=='strength'&&stat!=='agility')||
      Object.keys(action).some(k=>!['kind','id','entryId','requestId','revision','stat','mode','reloaded','battleSceneId','battleSceneStatus'].includes(k)))return null;
  const player=master?undefined:await findHeroPlayer(room.heroAccess,heroAccessToken,digestMap);
  if(!master&&(!player||!controlsHero(room.heroAccess,id,player.id)))return null;
  const hero=room.heroCards?.find(card=>card.id===id&&!card.archived&&card.crow?.edition==='PT3');
  if(!hero)return null;
  const actor=master?'master':player.id;
  const eventId=await digestMap(['crow-item-activation',actor,requestId]);
  const requestParts=hint=>[id,entryId,hint,mode??null,...(reloaded===undefined?[]:[reloaded]),...(action.battleSceneId!==undefined||action.battleSceneStatus!==undefined?[{battleSceneId:action.battleSceneId,battleSceneStatus:action.battleSceneStatus}]:[])];
  // The chosen characteristic is now derived, not a change to the request.
  // Keep exact replay for archived receipts made by the old stat picker.
  const change=await digestMap(requestParts(null));
  const receipt=room.rollHistory?.find(entry=>entry.id===eventId);
  if(receipt) {
    if(receipt.activationRequest===change)return room;
    return stat!==undefined&&receipt.activationRequest===await digestMap(requestParts(stat))?room:null;
  }
  if(action.revision!==room.state.revision||room.rollHistory?.some(r=>r.activationHeroId===id&&r.castPending&&(master||r.visibility==='public')))return null;
  const visibility=battleHeroActionVisibility(room,action,master,id);
  if(!visibility)return null;
  const stock=crowCarriedInventory(room.inventory,room.roster)?.entries.filter(row=>row.holder===id)??[];
  const row=stock.find(row=>row.id===entryId);
  const {anchors,occupied}=crowPlacement(hero.crow,stock);
  const hand=anchors.get(entryId);
  if(!hand?.startsWith('hand:'))return null;
  const plan=crowItemActivationPlan(hero,row,action);
  if(!plan||(plan.kind==='heal'&&(!Number.isSafeInteger(hero.crow.stamina)||!Number.isSafeInteger(hero.crow.maxStamina))))return null;
  const weapon=plan.weapon;
  if(weapon?.hands===2&&!(occupied.get('hand:1')?.row.id===entryId&&occupied.get('hand:2')?.row.id===entryId))return null;
  const ammo=weapon?.ammo&&stock.find(item=>anchors.get(item.id)?.startsWith('belt:')&&crowAmmoId(item.gear)===weapon.ammo&&
    (item.gear.ammoRemaining??crowAmmoCapacity(item.gear))>0);
  if(weapon?.ammo&&!ammo)return null;
  // PT3 Rules, Making Attacks/Ranged Attacks: a ranged attack with a
  // thrown weapon commits the one thrown object even on a miss, but it
  // remains recoverable. There is no prescribed landing square. Use the
  // actual battle hex (or current party hex for a sheet attack), never a
  // route proposal, inspected location or fabricated target.
  let thrownStore,expedition=room.expedition;
  const thrown=weapon&&plan.mode==='ranged'&&!weapon.ammo;
  if(thrown){
    const hex=(action.battleSceneId!==undefined?room.battleScene?.hex:undefined)??room.state.position;
    if(!hex||!Number.isSafeInteger(hex.q)||!Number.isSafeInteger(hex.r)||room.cells&&!room.cells.has(hex.q+','+hex.r))return null;
    // Refuse an unavailable destination before rolling; never destroy stock.
    expedition=expedition??{...defaults,miles:true,profiles:[],assets:[],stores:[]};
    const stored=room.inventory.entries.find(entry=>entry.id===entryId);
    if(!stored||stored.holder!==id||stored.quantity<1||stored.quantity>1&&room.inventory.entries.some(entry=>entry.id===requestId))return null;
    thrownStore=expedition.stores.find(store=>store.thrownWeapons&&!store.owner&&
      store.location?.q===hex.q&&store.location?.r===hex.r);
    if((!thrownStore||!stashHasContents(thrownStore,expedition,room.inventory,room.roster))&&
      occupiedSharedStashCount(expedition,room.inventory,room.roster)>=MAX_SHARED_STASHES)return null;
    if(!thrownStore){
      const storeId=crypto.randomUUID();
      if([...(room.heroCards??[]),...expedition.stores,...expedition.assets,...room.inventory.entries,...(room.roster?.pets??[]),...(room.roster?.vehicles??[])].some(item=>item.id===storeId)||storeId===requestId)return null;
      thrownStore={id:storeId,owner:'',name:'Брошенное оружие',thrownWeapons:true,location:{q:hex.q,r:hex.r}};
      expedition={...expedition,stores:[...expedition.stores,thrownStore]};
    }
  }
  // PT3 expertise is an optional AFTER-roll choice. Do not resolve Tier I
  // chaos or apply healing while the caster can still raise the tier.
  let first;
  if(plan.spell&&crowSpellEffortEligible(hero.crow,plan.spell)){
    first=roll(plan.formula);
    if(!Array.isArray(first?.groups?.[0]?.faces)||first.groups[0].faces.length!==2)return null;
    const {tier,doom,critical}=crowAdjustedTier(first,plan.tierShift??0);
    if(!doom&&!critical&&tier<3){
      const usage=roll('1d6'),remainingUsageDice=usage.total<=2?0:1;
      const history=archivedRoll({at:now(),kind:'crow-item',visibility,rolls:[first,usage]},eventId,undefined,{actor:{role:master?'master':'player',name:hero.name},positions:[]});
      if(!history)return null;
      const activation={hero:hero.name,item:plan.key,role:master?'master':'player',effect:'spell-pending',tier,critical:false,doom:false,remainingUsageDice};
      const inventory=remainingUsageDice===0?{...room.inventory,entries:room.inventory.entries.map(entry=>entry.id===entryId?{...entry,gear:{...entry.gear,usageDice:0}}:entry)}:room.inventory;
      const heroCards=miasmaEdgeCount(hero.crow)?room.heroCards.map(c=>c.id===id?{...c,crow:useMiasmaEdges(c.crow),revision:c.revision+1}:c):room.heroCards;
      return {...room,inventory,heroCards,state:nextPlaybackRevision(room.state),rollHistory:[...(room.rollHistory??[]),{...history,activation,activationHeroId:id,activationRequest:change,castPending:{modifier:plan.modifier,tierShift:plan.tierShift??0,serial:room.expedition?.procedure?.last?.serial??0,healingBonus:plan.kind==='heal'&&crowOwnedTraits(hero.crow).some(t=>t.id==='trait-benefaction-2')?Math.max(1,hero.crow.mind):0}}]};
    }
  }
  const outcome=resolveCrowItemActivation(plan,first?formula=>formula===plan.formula?first:roll(formula):roll);
  if(!outcome)return null;
  const {effect,tier,critical,doom,remainingUsageDice,dismember,rolls}=outcome;
  const bonus=effect==='healing'&&crowOwnedTraits(hero.crow).some(t=>t.id==='trait-benefaction-2')?Math.max(1,hero.crow.mind):0;
  const amount=effect==='healing'?Math.max(0,outcome.amount+bonus):outcome.amount;
  let heroCards=room.heroCards,inventory=room.inventory,applied;
  if(effect==='healing') {
    applied=Math.max(0,Math.min(amount,hero.crow.maxStamina-hero.crow.stamina));
    if(applied) {
      heroCards=changeCrowSheet(heroCards,{id,requestId,cardRevision:hero.revision,
        crowChange:{positions:{},values:{'crow.stamina':hero.crow.stamina+applied}}},actor,()=>true);
      if(!heroCards||heroCards===room.heroCards)return null;
    }
  }
  const ammoRemaining=ammo?(ammo.gear.ammoRemaining??crowAmmoCapacity(ammo.gear))-1:undefined;
  if(ammo)inventory={...inventory,entries:inventory.entries.map(entry=>entry.id===ammo.id?
    {...entry,gear:{...entry.gear,ammoRemaining}}:entry)};
  if(thrownStore){
    const entry=inventory.entries.find(item=>item.id===entryId);
    // Keep a sole item's identity; a split preserves its metadata and the
    // other held/cargo copy. An exhausted hand is normalized atomically.
    const entries=entry.quantity===1?inventory.entries.map(item=>item===entry?{...item,holder:thrownStore.id}:item)
      :[...inventory.entries.map(item=>item===entry?{...item,quantity:item.quantity-1}:item),
        {...entry,id:requestId,holder:thrownStore.id,quantity:1}];
    inventory={...inventory,entries};
    heroCards=retainCrowEquipment(heroCards,crowCarriedInventory(inventory,room.roster),room.referenceLibrary);
  }
  if(remainingUsageDice===0)inventory={...inventory,entries:inventory.entries.map(entry=>entry.id===entryId?
    {...entry,gear:{...entry.gear,usageDice:0}}:entry)};
  const history=archivedRoll({at:now(),kind:'crow-item',visibility,rolls},eventId,undefined,{actor:{role:master?'master':'player',name:hero.name},positions:[]});
  if(!history)return null;
  const rangeTraits=crowBowRangeTraits(hero.crow,weapon,plan.mode).map(t=>t.id);
  const activation={...(plan.hirelingRange&&{hirelingRange:plan.hirelingRange}),...(rangeTraits.length&&{rangeTraits}),hero:hero.name,item:plan.key,role:master?'master':'player',effect,tier,critical,doom,
    ...(plan.mode&&{mode:plan.mode}),...(thrownStore&&{thrown:true}),...(ammo&&{ammoRemaining}),...(dismember&&{dismember}),...(amount!==undefined&&{amount}),...(applied!==undefined&&{applied}),
    ...(remainingUsageDice!==undefined&&{remainingUsageDice})};
  if(miasmaEdgeCount(hero.crow))heroCards=heroCards.map(c=>c.id===id?{...c,crow:useMiasmaEdges(c.crow),revision:c.revision+(c===hero?1:0)}:c);
  return {...room,inventory,heroCards,...(thrownStore&&{expedition}),state:nextPlaybackRevision(room.state),
    rollHistory:[...(room.rollHistory??[]),{...history,activation,activationHeroId:id,activationRequest:change}]};
}

// A pending roll has already committed the book's usage and casting test.
// A declined/stale expertise still resolves the rolled tier, even after the
// book was given away or the party moved. Only the current owner or GM can
// decide; the original visibility and original actor are retained.
async function finishCrowCast(room,action,master,{digestMap,heroAccessToken,now,roll}){
 const {id,requestId,pendingId,effort}=action;
 if(room.state.mapMode!=='crows'||![id,requestId].every(v=>typeof v==='string'&&uuid.test(v))||typeof pendingId!=='string'||!digest.test(pendingId)||typeof effort!=='boolean'||Object.keys(action).some(k=>!['kind','id','requestId','revision','pendingId','effort','battleSceneId','battleSceneStatus'].includes(k)))return null;
 const player=master?undefined:await findHeroPlayer(room.heroAccess,heroAccessToken,digestMap);
 if(!master&&(!player||!controlsHero(room.heroAccess,id,player.id)))return null;
 const actor=master?'master':player.id;
 const record=room.rollHistory?.find(r=>r.id===pendingId&&r.activationHeroId===id);
 if(!record||!master&&record.visibility!=='public')return null;
 const decision=await digestMap(['crow-cast-decision',actor,requestId,pendingId,effort]);
 if(record.castResolution)return record.castResolution===decision?room:null;
 if(!record.castPending||action.revision!==room.state.revision)return null;
 const hero=room.heroCards?.find(c=>c.id===id&&!c.archived&&c.crow?.edition==='PT3');
 const spell=crowSpellbookRecipe({itemId:record.activation.item=== 'Spellbook · minor healing'?'crow-pt3-item-spellbook-minor-healing':record.activation.item,stack:1});
 if(!spell||!hero)return null;
 const a=record.activation,p=record.castPending;
 if(effort&&(!crowSpellEffortEligible(hero.crow,spell)||hero.crow.Unconscious===1||hero.crow.miasmaPermanent===1||(room.expedition?.procedure?.last?.serial??0)!==p.serial))return null;
 const kind=a.item==='Spellbook · minor healing'?'heal':'cast';
 const outcome=resolveCrowSpellOutcome({kind,spell,modifier:p.modifier,usageDice:1},record.rolls[0],roll,{tier:a.tier+Number(effort),usageRoll:record.rolls[1]});
 if(!outcome)return null;
 const amount=outcome.effect==='healing'?Math.max(0,outcome.amount+p.healingBonus):undefined;
 const applied=amount!==undefined?Math.max(0,Math.min(amount,hero.crow.maxStamina-hero.crow.stamina)):undefined;
 const values={...(effort&&(hero.crow.restEffort===1?{'crow.restEffort':0}:{'crow.effort':hero.crow.effort-1})),...(applied>0&&{'crow.stamina':hero.crow.stamina+applied})};
 const heroCards=Object.keys(values).length?changeCrowSheet(room.heroCards,{id,requestId,cardRevision:hero.revision,crowChange:{positions:{},values}},actor,()=>true):room.heroCards;
 if(!heroCards||Object.keys(values).length&&heroCards===room.heroCards)return null;
 const activation={...a,tier:outcome.tier,effect:outcome.effect,...(effort&&{effortSpent:1,rolledTier:a.tier}),...(amount!==undefined&&{amount,applied})};
 const {castPending,...prior}=record;
 const history={...prior,at:now(),rolls:outcome.rolls,activation,castResolution:decision};
 return {...room,heroCards,state:nextPlaybackRevision(room.state),rollHistory:[...room.rollHistory.filter(row=>row!==record),history]};
}
