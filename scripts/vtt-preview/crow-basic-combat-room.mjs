import {useMiasmaEdges,miasmaEdgeCount} from '../../src/crowsMiasma.ts';
import {crowBasicActions,resolveCrowBasicAction} from './crow-basic-combat.mjs';
import {crowCarriedInventory} from './inventory.mjs';
import {readRollHistory} from './roll-history.mjs';
import {parseChatDice,rollChatDice} from '../../src/vttDice.ts';
import {nextPlaybackRevision} from './room.mjs';
import {findHeroPlayer,controlsHero} from './hero-access.mjs';
import {battleHeroActionVisibility} from './battle-scene.mjs';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
export async function activateCrowCombat(room,action,master,{digestMap,heroAccessToken,now=Date.now,roll=(formula)=>rollChatDice(parseChatDice(formula))}){
 const {id,requestId,actionId,entryId,battleSceneId,battleSceneStatus}=action;
 if(room.state.mapMode!=='crows'||![id,requestId,battleSceneId].every(v=>typeof v==='string'&&uuid.test(v))||
    Object.keys(action).some(k=>!['kind','id','actionId','entryId','requestId','revision','battleSceneId','battleSceneStatus'].includes(k)))return null;
 const player=master?undefined:await findHeroPlayer(room.heroAccess,heroAccessToken,digestMap);
 if(!master&&(!player||!controlsHero(room.heroAccess,id,player.id)))return null;
 const hero=room.heroCards?.find(card=>card.id===id&&!card.archived&&card.crow?.edition==='PT3');
 if(!hero)return null;
 const eventId=await digestMap(['crow-basic-combat',master?'master':player.id,requestId]);
 const change=await digestMap([id,actionId,entryId??null,battleSceneId,battleSceneStatus]);
 const previous=room.rollHistory?.find(entry=>entry.id===eventId);
 if(previous)return previous.opponentRequest===change?room:null;
 if(action.revision!==room.state.revision)return null;
 const visibility=battleHeroActionVisibility(room,action,master,id);
 if(!visibility)return null;
 const stock=crowCarriedInventory(room.inventory,room.roster)?.entries??[];
 const definition=crowBasicActions(hero,stock,'en').find(a=>a.id===actionId&&a.entryId===entryId);
 if(!definition)return null;
 const outcome=resolveCrowBasicAction(definition,hero,roll);
 if(!outcome)return null;
 const {rolls,...result}=outcome;
 const role=master?'master':'player';
 const row=readRollHistory([{id:eventId,at:now(),visibility,rolls,context:{actor:{role},calendar:room.calendar},
  opponentAction:{role,actor:{ru:hero.name,en:hero.name},action:definition.name,...result},opponentRequest:change}])?.[0];
 const heroCards=rolls.length&&miasmaEdgeCount(hero.crow)?room.heroCards.map(c=>c===hero?{...c,crow:useMiasmaEdges(hero.crow),revision:c.revision+1}:c):room.heroCards;
 return row?{...room,heroCards,state:nextPlaybackRevision(room.state),rollHistory:[...(room.rollHistory??[]),row]}:null;
}
