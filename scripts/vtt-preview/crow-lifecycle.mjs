import {nextPlaybackRevision} from './room.mjs';
import {emptyExpedition,withNewCrowAtBase} from './expedition.mjs';
import {palette} from '../../src/expedition.ts';

export const isCrowLifecycle=kind=>kind==='archive-crow-hero'||kind==='restore-crow-hero'||kind==='delete-crow-hero';
export const activeHeroCards=room=>(room.heroCards??[]).filter(card=>!card.archived);
export function inactiveHeroHolders(room){
  const result=new Set((room.heroCards??[]).filter(card=>card.archived).map(card=>card.id));
  for(const store of room.expedition?.stores??[])if(result.has(store.owner))result.add(store.id);
  return result;
}
export function changeCrowLifecycle(room,action){
  const fail=reason=>({reason:'crow-lifecycle-'+reason});
  const permanent=action.kind==='delete-crow-hero';
  const classic=room.state.mapMode==='classic';
  if((room.state.mapMode!=='crows'&&(!classic||permanent))||!isCrowLifecycle(action.kind)||Object.keys(action).some(k=>
    !['kind','id','revision',...(permanent?['confirm']:[])].includes(k)))
    return fail('unavailable');
  const card=room.heroCards?.find(row=>(classic||row.crow)&&row.id===action.id);
  if(!card)return fail('unavailable');
  if(permanent){
    if(action.confirm!=='delete-crow-hero'||action.revision!==room.state.revision)return fail('stale');
    const stores=room.expedition?.stores??[];
    const owned=stores.filter(store=>store.owner===card.id);
    const holders=new Set([card.id,...owned.map(store=>store.id)]);
    const inventory=room.inventory;
    if(owned.some(store=>!store.home)||room.expedition?.assets.some(asset=>holders.has(asset.holder))||
      room.roster?.vehicles.some(v=>v.ownerId===card.id||holders.has(v.stashId))||room.roster?.members.some(member=>member.heroId===card.id)||room.roster?.pets?.some(pet=>pet.heroId===card.id||holders.has(pet.stashId))||
      inventory?.entries.some(entry=>holders.has(entry.holder)&&entry.quantity>0))return fail('delete-dependencies');
    const removedRows=new Set((inventory?.entries??[]).filter(entry=>holders.has(entry.holder)).map(entry=>entry.id));
    if(inventory?.entries.some(entry=>removedRows.has(entry.containedIn)&&!removedRows.has(entry.id))||
      room.roster?.cargo?.some(row=>removedRows.has(row.entryId)))return fail('delete-dependencies');
    const access=room.heroAccess;
    const {[card.id]:_removed,...assignments}=access?.assignments??{};
    if(access&&_removed&&access.revision>=Number.MAX_SAFE_INTEGER)return fail('stale');
    return {room:{...room,heroCards:room.heroCards.filter(row=>row!==card),
      ...(room.expedition&&{expedition:{...room.expedition,
        stores:stores.filter(store=>!holders.has(store.id)),profiles:room.expedition.profiles.filter(profile=>profile.id!==card.id)}}),
      ...(inventory&&{inventory:{...inventory,entries:inventory.entries.filter(entry=>!removedRows.has(entry.id)),
        receipts:inventory.receipts.filter(receipt=>!holders.has(receipt.source))}}),
      ...(access&&_removed&&{heroAccess:{...access,revision:(access.revision??0)+1,assignments}}),
      state:nextPlaybackRevision(room.state)}};
  }
  const archive=action.kind==='archive-crow-hero';
  if(Boolean(card.archived)===archive)return {room};
  if(action.revision!==room.state.revision||card.revision>=Number.MAX_SAFE_INTEGER)return fail('stale');
  if(classic){
    const {archived:_archived,...previous}=card;
    const updated={...previous,...(archive&&{archived:true}),revision:card.revision+1};
    const expedition=room.expedition??emptyExpedition();
    const profile=expedition.profiles.find(row=>row.id===card.id);
    // An unconfigured Classic hero is in the party by default. Keep the hero
    // out after restoration without touching stock, stores or any Crows fields.
    const profiles=profile ? expedition.profiles.map(row=>row===profile?{...row,away:true}:row)
      : [...expedition.profiles,{id:card.id,pace:5,load:0,limit:10,away:true,color:palette[room.heroCards.indexOf(card)%palette.length]}];
    return {room:{...room,expedition:{...expedition,profiles},heroCards:room.heroCards.map(row=>row===card?updated:row),
      state:nextPlaybackRevision(room.state)}};
  }
  const roster=room.roster;
  const member=roster?.members.find(row=>row.heroId===card.id);
  if(archive&&member?.mode==='driver'&&roster.members.some(row=>row.vehicleId===member.vehicleId&&row.mode==='passenger'))
    return fail('driver-has-passengers');
  const ownPets=(roster?.pets??[]).filter(row=>row.heroId===card.id);
  if(archive&&ownPets.some(row=>row.vehicleId))return fail('pet-harnessed');
  const ownVehicleIds=new Set((roster?.vehicles??[]).filter(v=>v.ownerId===card.id).map(v=>v.id));
  if(archive&&roster?.members.some(m=>ownVehicleIds.has(m.vehicleId)&&m.heroId!==card.id))return fail('driver-has-passengers');
  if(archive&&roster?.pets?.some(p=>ownVehicleIds.has(p.vehicleId)))return fail('pet-harnessed');
  const ownPetIds=new Set(ownPets.map(row=>row.id));
  const ownedHolders=new Set([card.id,...(room.expedition?.stores??[]).filter(row=>row.owner===card.id).map(row=>row.id)]);
  if(archive&&roster?.cargo?.some(row=>{
    const owned=ownedHolders.has(room.inventory?.entries.find(entry=>entry.id===row.entryId)?.holder);
    const carrier=ownPetIds.has(row.petId)||ownVehicleIds.has(row.vehicleId);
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
