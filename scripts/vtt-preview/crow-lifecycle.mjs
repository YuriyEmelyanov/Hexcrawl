import {nextPlaybackRevision} from './room.mjs';
import {withNewCrowAtBase} from './expedition.mjs';

export const isCrowLifecycle=kind=>kind==='archive-crow-hero'||kind==='restore-crow-hero';
export const activeHeroCards=room=>(room.heroCards??[]).filter(card=>!card.archived);
export function inactiveHeroHolders(room){
  const result=new Set((room.heroCards??[]).filter(card=>card.archived).map(card=>card.id));
  for(const store of room.expedition?.stores??[])if(result.has(store.owner))result.add(store.id);
  return result;
}
export function changeCrowLifecycle(room,action){
  const fail=reason=>({reason:'crow-lifecycle-'+reason});
  if(room.state.mapMode!=='crows'||!isCrowLifecycle(action.kind)||Object.keys(action).some(k=>!['kind','id','revision'].includes(k)))
    return fail('unavailable');
  const card=room.heroCards?.find(row=>row.crow&&row.id===action.id);
  if(!card)return fail('unavailable');
  const archive=action.kind==='archive-crow-hero';
  if(Boolean(card.archived)===archive)return {room};
  if(action.revision!==room.state.revision||card.revision>=Number.MAX_SAFE_INTEGER)return fail('stale');
  const roster=room.roster;
  const member=roster?.members.find(row=>row.heroId===card.id);
  if(archive&&member?.mode==='driver'&&roster.members.some(row=>row.vehicleId===member.vehicleId&&row.mode==='passenger'))
    return fail('driver-has-passengers');
  const ownPets=(roster?.pets??[]).filter(row=>row.heroId===card.id);
  if(archive&&ownPets.some(row=>row.vehicleId))return fail('pet-harnessed');
  const ownPetIds=new Set(ownPets.map(row=>row.id));
  const ownedHolders=new Set([card.id,...(room.expedition?.stores??[]).filter(row=>row.owner===card.id).map(row=>row.id)]);
  if(archive&&roster?.cargo?.some(row=>{
    const owned=ownedHolders.has(room.inventory?.entries.find(entry=>entry.id===row.entryId)?.holder);
    const carrier=ownPetIds.has(row.petId);
    return owned!==carrier;
  }))return fail('cargo-dependent');
  try {
    let expedition=withNewCrowAtBase(room.expedition,room.heroCards,card.id);
    expedition={...expedition,profiles:expedition.profiles.map(row=>row.id===card.id?{...row,away:true}:row)};
    const {archived:_archived,...previous}=card;
    const revision=card.revision+1;
    const next={...previous,...(archive&&{archived:true}),revision,crowEdit:{floor:revision,accepted:[]}};
    return {room:{...room,expedition,heroCards:room.heroCards.map(row=>row===card?next:row),
      ...(roster&&{roster:{...roster,members:roster.members.filter(row=>row.heroId!==card.id)}}),
      state:nextPlaybackRevision(room.state)}};
  } catch {return fail('recover-home');}
}
