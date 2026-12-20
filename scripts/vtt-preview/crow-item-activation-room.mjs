import {crowItemActivationPlan, resolveCrowItemActivation} from './crow-item-activation.mjs';
import {crowCarriedInventory} from './inventory.mjs';
import {crowPlacement} from './crow-packing.mjs';
import {archivedRoll} from './roll-history.mjs';
import {parseChatDice, rollChatDice} from '../../src/vttDice.ts';
import {changeCrowSheet} from '../../src/vttHeroCards.ts';
import {nextPlaybackRevision} from './room.mjs';
import {findHeroPlayer,controlsHero} from './hero-access.mjs';

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const bookKey='Spellbook · minor healing';
export const isCrowActivationGear=(gear)=>gear?.catalogue===bookKey&&gear.stack===1;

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
  const {id,entryId,requestId,stat,mode}=action;
  if(room.state.mapMode!=='crows'||![id,entryId,requestId].every(value=>typeof value==='string'&&uuid.test(value))||
      Object.keys(action).some(k=>!['kind','id','entryId','requestId','revision','stat','mode'].includes(k)))return null;
  const player=master?undefined:await findHeroPlayer(room.heroAccess,heroAccessToken,digestMap);
  if(!master&&(!player||!controlsHero(room.heroAccess,id,player.id)))return null;
  const hero=room.heroCards?.find(card=>card.id===id&&!card.archived&&card.crow?.edition==='PT3');
  if(!hero)return null;
  const actor=master?'master':player.id;
  const eventId=await digestMap(['crow-item-activation',actor,requestId]);
  const change=await digestMap([id,entryId,stat??null,mode??null]);
  const receipt=room.rollHistory?.find(entry=>entry.id===eventId);
  if(receipt)return receipt.activationRequest===change?room:null;
  if(action.revision!==room.state.revision)return null;
  const row=crowCarriedInventory(room.inventory,room.roster)?.entries.find(row=>row.id===entryId);
  const plan=crowItemActivationPlan(hero,row,action);
  if(!plan||(plan.kind==='heal'&&(stat!==undefined||mode!==undefined||!isCrowActivationGear(row.gear)||
      !Number.isSafeInteger(hero.crow.stamina)||!Number.isSafeInteger(hero.crow.maxStamina))))return null;
  const outcome=resolveCrowItemActivation(plan,roll);
  if(!outcome)return null;
  const {effect,tier,critical,doom,remainingUsageDice,rolls}=outcome;
  const bonus=effect==='healing'&&hero.crow.rules?.trait?.includes('crow-pt3-starter-trait-12')?Math.max(1,hero.crow.mind):0;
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
  if(remainingUsageDice===0)inventory={...inventory,entries:inventory.entries.map(entry=>entry.id===entryId?
    {...entry,gear:{...entry.gear,usageDice:0}}:entry)};
  const history=archivedRoll({at:now(),kind:'crow-item',rolls},eventId,undefined,{actor:{role:master?'master':'player',name:hero.name},positions:[]});
  if(!history)return null;
  const activation={hero:hero.name,item:plan.key,role:master?'master':'player',effect,tier,critical,doom,
    ...(plan.mode&&{mode:plan.mode}),...(amount!==undefined&&{amount}),...(applied!==undefined&&{applied}),
    ...(remainingUsageDice!==undefined&&{remainingUsageDice})};
  return {...room,inventory,heroCards,state:nextPlaybackRevision(room.state),
    rollHistory:[...(room.rollHistory??[]),{...history,activation,activationRequest:change}]};
}
