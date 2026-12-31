import {defaults} from '../../src/expedition.ts';

// Storage is physical in the two sheet-based expedition modes. Keep the
// legacy generic inventory modes isolated rather than changing their policy.
export const localStashes=room=>['crows','classic'].includes(room.state?.mapMode);
const same=(a,b)=>a&&b&&a.q===b.q&&a.r===b.r;
const pointId=p=>p.noteId??(p.visibilityKey?'legacy:'+p.visibilityKey:undefined);

// Generated recoverable-weapon holders keep their IDs for historical inventory
// receipts. Only a holder with physical contents consumes a shared stash slot.
// Ordinary named/personal stashes count even when empty.
export const MAX_SHARED_STASHES=100;
export function stashHasContents(store,expedition,inventory,roster){
  return (inventory?.entries??[]).some(row=>row.holder===store.id&&row.quantity>0)||
    (expedition?.assets??[]).some(asset=>asset.holder===store.id)||
    [...(roster?.pets??[]),...(roster?.vehicles??[])].some(pet=>pet.stashId===store.id);
}
export function occupiedSharedStashCount(expedition,inventory,roster){
  const occupied=new Set([...(inventory?.entries??[]).filter(row=>row.quantity>0).map(row=>row.holder),
    ...(expedition?.assets??[]).map(asset=>asset.holder),...[...(roster?.pets??[]),...(roster?.vehicles??[])].map(pet=>pet.stashId)]);
  return (expedition?.stores??[]).filter(store=>!store.home&&!store.legacyShared&&
    (!store.thrownWeapons||occupied.has(store.id))).length;
}


function linkedHome(room,store){
  const village=room.heroCards?.find(card=>card.id===store.owner)?.crow?.villageId;
  if(!village)return undefined;
  return [...(room.pois?.values()??[])].flat().find(p=>pointId(p)===village);
}

export const stashLocation=(room,store)=>store.location??(store.home?linkedHome(room,store):undefined);
export const stashHere=(room,store)=>Boolean(same(stashLocation(room,store),room.state.position));

// Only the saved, real party position grants players access. A route proposal,
// overview-relative coordinate or selected tile cannot grant remote access.
// A trusted master (no controlled-player list) may manually manage any active
// stash, without changing its physical location. Archive ownership is separate.
export function accessibleStashes(room,controlled){
  const stores=room.expedition?.stores??[];
  const readable=s=>!s.owner||(!controlled
    ? (room.heroCards??[]).some(c=>c.id===s.owner&&!c.archived)
    : controlled.some(c=>c.id===s.owner&&!c.archived));
  if(!localStashes(room))return [{id:'shared',name:'Общий схрон',owner:''},...stores.filter(readable)];
  return stores.filter(s=>readable(s)&&(!controlled||stashHere(room,s)));
}

function legacySharedId(room,e){
  const used=new Set([...e.stores,...e.assets,...(room.heroCards??[]),...(room.inventory?.entries??[]),
    ...(room.roster?.pets??[]),...(room.roster?.vehicles??[])].map(row=>row.id));
  for(let n=1;n<100000;n++){
    const id='00000000-0000-4000-8000-'+n.toString(16).padStart(12,'0');
    if(!used.has(id))return id;
  }
  throw Error('Cannot allocate migrated stash identity');
}

// Normalize old saves without moving any already located store. New homes
// use their linked village; legacy homes whose village was only free text,
// and older unnamed coordinates, are pinned once at the saved party hex.
// A room without a placed party keeps every record in an inaccessible,
// unlocated store until the first placement. No new virtual shared store is
// created if no old property exists. All item/asset/cargo identities survive.
export function locateLegacyStashes(room){
  if(!localStashes(room))return room;
  const stock=room.inventory,roster=room.roster;
  const shared=(stock?.entries??[]).some(row=>row.holder==='shared')||
    (room.expedition?.assets??[]).some(row=>row.holder==='shared')||
    (roster?.pets??[]).some(row=>row.stashId==='shared');
  if(!room.expedition&&!shared)return room;
  let e=room.expedition??{...defaults,miles:true,profiles:[],assets:[],stores:[]};
  const pos=room.state.position;
  let changed=false,stores=e.stores.map(store=>{
    if(store.location)return store;
    const here=(store.home?linkedHome(room,store):undefined)??pos;
    if(!here)return store;
    changed=true;return {...store,location:{q:here.q,r:here.r}};
  });
  let inventory=stock,nextRoster=roster,assets=e.assets;
  if(shared){
    const id=legacySharedId(room,e);
    stores=[...stores,{id,owner:'',name:'Прежний общий схрон',legacyShared:true,...(pos&&{location:{q:pos.q,r:pos.r}})}];
    assets=assets.map(row=>row.holder==='shared'?{...row,holder:id}:row);
    if(roster){
      const formerStock=new Set((stock?.entries??[]).filter(row=>row.holder==='shared').map(row=>row.id));
      // A reservation on an active vehicle/pet cannot keep consuming a load
      // from an abandoned location. Release that old reservation *into the
      // same migrated physical store*, preserving the entire stock quantity.
      // Cargo of a pet already stored there keeps its exact reservation.
      const parked=new Set((roster.pets??[]).filter(row=>row.stashId==='shared').map(row=>row.id));
      nextRoster={...roster,pets:(roster.pets??[]).map(row=>row.stashId==='shared'?{...row,stashId:id}:row),
        cargo:(roster.cargo??[]).filter(load=>!formerStock.has(load.entryId)||parked.has(load.petId))};
    }
    if(stock){
      const entries=stock.entries.map(row=>row.holder==='shared'?{...row,holder:id}:row);
      // Preserve slot addresses for Classic and receipts' historical source.
      let slots=stock.slots;
      if(slots&&Object.hasOwn(slots,'shared')){const {shared:count,...rest}=slots;slots={...rest,[id]:count};}
      inventory={...stock,entries,...(slots&&{slots})};
    }
    changed=true;
  }
  // Only an empty obsolete default slot configuration can be discarded.
  if(!shared&&inventory?.slots&&Object.hasOwn(inventory.slots,'shared')){
    const {shared:_old,...slots}=inventory.slots;inventory={...inventory,slots};changed=true;
  }
  return changed?{...room,expedition:{...e,stores,assets},...(inventory&&{inventory}),...(nextRoster&&{roster:nextRoster})}:room;
}
