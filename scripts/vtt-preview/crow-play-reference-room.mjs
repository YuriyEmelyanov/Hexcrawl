import {crowPlayReferences} from './crow-play-reference.mjs';
import {readRollHistory} from './roll-history.mjs';
import {nextPlaybackRevision} from './room.mjs';
import {findHeroPlayer,controlsHero} from './hero-access.mjs';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
export async function announceCrowReference(room,action,master,{digestMap,heroAccessToken,now=Date.now}){
 const {id,requestId,referenceId}=action;
 if(room.state.mapMode!=='crows'||![id,requestId].every(v=>typeof v==='string'&&uuid.test(v))||
    typeof referenceId!=='string'||Object.keys(action).some(k=>!['kind','id','requestId','referenceId','revision'].includes(k)))return null;
 const player=master?undefined:await findHeroPlayer(room.heroAccess,heroAccessToken,digestMap);
 if(!master&&(!player||!controlsHero(room.heroAccess,id,player.id)))return null;
 const hero=room.heroCards?.find(card=>card.id===id&&!card.archived&&card.crow?.edition==='PT3');
 if(!hero)return null;
 const eventId=await digestMap(['crow-play-reference',master?'master':player.id,requestId]);
 const change=await digestMap([id,referenceId]);
 const previous=room.rollHistory?.find(entry=>entry.id===eventId);
 if(previous)return previous.opponentRequest===change?room:null;
 if(action.revision!==room.state.revision)return null;
 const reference=crowPlayReferences(hero.crow).find(value=>value.id===referenceId);
 if(!reference)return null;
 const role=master?'master':'player';
 const prefix=reference.kind==='trait'?{ru:'Черта',en:'Trait'}:{ru:'Выгода связи',en:'Connection benefit'};
 const row=readRollHistory([{id:eventId,at:now(),visibility:'public',rolls:[],context:{actor:{role},calendar:room.calendar},
  opponentAction:{role,actor:{ru:hero.name,en:hero.name},action:{ru:prefix.ru+' · '+reference.label.ru,en:prefix.en+' · '+reference.label.en},effect:reference.description},opponentRequest:change}])?.[0];
 return row?{...room,state:nextPlaybackRevision(room.state),rollHistory:[...(room.rollHistory??[]),row]}:null;
}
