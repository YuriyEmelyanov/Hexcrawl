import {accessibleStashes} from './stash-access.mjs';
import {getClassicBasicAction,classicBasicActionText} from './classic-basic-actions.mjs';
import {crowPT3BaseItemById,crowPT3LooseGoldItem} from './crow-pt3-base-items.mjs';

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const isId = x => typeof x === 'string' && uuid.test(x);
export const classicSlotLimit = 2000;
const slotLimit = classicSlotLimit;
const isSlot = x => Number.isInteger(x) && x >= 0 && x < slotLimit;
const stock = {version:1, entries:[], receipts:[]};
export const isClassicInventoryAction = action => [
  'classic-inventory-resize','classic-inventory-add','classic-inventory-move','classic-inventory-wear','classic-inventory-transfer'
].includes(action?.kind);

// Classic already has neutral expedition pets. Do not copy Crows' roster
// pets (which carry a Crows stat block), or create another pet identifier.
export function classicHolders(cards, expedition, include = () => true, visibleStores=expedition?.stores??[]) {
  const active=new Set(cards.filter(card=>!card.archived&&include(card.id)).map(card=>card.id));
  const stores=visibleStores.filter(s=>!s.owner||active.has(s.owner));
  const parents=new Set([...active,...stores.map(s=>s.id)]);
  return [...cards.filter(card=>active.has(card.id)).map(c=>({id:c.id,name:c.name,kind:'pack'})),
    ...stores.map(s=>({id:s.id,name:s.name,owner:s.owner,kind:'stash',...(s.legacyShared&&{legacyShared:true}),...(typeof s.remote==='boolean'&&{remote:s.remote,...(s.location&&{location:s.location})})})),
    ...(expedition?.assets??[]).filter(a=>a.kind==='pet'&&parents.has(a.holder))
      .map(a=>({id:a.id,name:a.name,owner:a.holder,kind:'pet',...(a.creatureId&&{creatureId:a.creatureId,mountSeats:a.mountSeats})}))];
}

export function classicSlotView(inventory, holder) {
  const rows=(inventory?.entries??[]).filter(row=>row.holder===holder&&row.quantity>0);
  const assigned=new Map();
  for(const row of rows) if(isSlot(row.slot)&&!assigned.has(row.slot)) assigned.set(row.slot,row);
  const known=new Set(assigned.values());
  let next=0;
  for(const row of rows) if(!known.has(row)){
    while(assigned.has(next)) next++;
    assigned.set(next++,row);
  }
  const last=[...assigned.keys()].reduce((max,index)=>Math.max(max,index),-1);
  return {assigned,count:Math.max(last+1,inventory?.slots?.[holder]??(rows.length+2))};
}

export function readClassicSlotMetadata(value, holders, entries) {
  if(value===undefined){if(entries.some(entry=>entry.slot!==undefined))throw Error('Missing Classic slots');return undefined;}
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid Classic slots');
  const counts={};
  for(const [holder,count] of Object.entries(value)){
    if(!holders.has(holder)||!Number.isInteger(count)||count<0||count>slotLimit)
      throw Error('Invalid Classic slot count');
    const slots=new Set();
    for(const entry of entries) if(entry.holder===holder&&entry.quantity>0){
      if(!isSlot(entry.slot)||entry.slot>=count||slots.has(entry.slot)) throw Error('Invalid Classic slot assignment');
      slots.add(entry.slot);
    }
    counts[holder]=count;
  }
  if(entries.some(entry=>entry.slot!==undefined&&!Object.hasOwn(counts,entry.holder)))throw Error('Missing Classic slots');
  return counts;
}

export function readClassicEntry(entry, classic) {
  if(entry.definitionId===undefined&&entry.slot===undefined&&entry.worn===undefined)return {};
  const definition=crowPT3BaseItemById(entry.definitionId);
  if(!classic||entry.gear||entry.containedIn||!isSlot(entry.slot)||
    (entry.definitionId!==undefined&&(!definition||definition.id===crowPT3LooseGoldItem.id))||
    (entry.worn!==undefined&&(entry.worn!==true||definition?.kind!=='armor')))
    throw Error('Invalid Classic inventory entry');
  return {slot:entry.slot,...(definition&&{definitionId:definition.id}),...(entry.worn&&{worn:true})};
}

export function classicInventoryProjection(room, cards, projectedRows, visibleStores=accessibleStashes(room,cards)) {
  return classicHolders(cards,room.expedition,()=>true,visibleStores).map(holder=>{
    const {count,assigned}=classicSlotView({...room.inventory,entries:projectedRows},holder.id);
    return {...holder,slotCount:count,slots:[...assigned].map(([slot,entry])=>({slot,entry}))};
  });
}

export function applyClassicInventory(inventory=stock,action,actor,holders,revision,recipients=[]) {
  if(!isClassicInventoryAction(action)||!isId(action.requestId))return null;
  const {kind,holder,entryId,slot,definitionId,name,worn,quantity}=action;
  const prefixes={'classic-inventory-add':['holder','slot','definitionId','name','quantity'],
    'classic-inventory-transfer':['entryId','holder','quantity'],
    'classic-inventory-move':['entryId','holder','slot'],'classic-inventory-wear':['entryId','worn'],
    'classic-inventory-resize':['holder','slot']};
  if(Object.keys(action).some(k=>!['kind','requestId','revision',...prefixes[kind]].includes(k)))return null;
  const change=JSON.stringify([kind,...prefixes[kind].map(k=>action[k])]);
  const can=id=>holders.some(h=>h.id===id);
  const canTarget=id=>can(id)||kind==='classic-inventory-transfer'&&recipients.some(r=>r.id===id);
  const receipt=inventory.receipts.find(r=>r.id===action.requestId);
  if(receipt)return receipt.actor===actor&&receipt.change===change&&can(receipt.source)&&
    (holder===undefined||canTarget(holder))?inventory:null;
  if(action.revision!==revision)return null;
  const current=inventory.entries.find(row=>row.id===entryId&&row.quantity>0);
  const source=current?.holder??holder;
  if(!can(source)||(holder!==undefined&&!canTarget(holder))||current?.gear||current?.containedIn)return null;

  let entries=inventory.entries,slots={...inventory.slots};
  const touched=new Set([source,...(holder!==undefined?[holder]:[])]);
  // Legacy rows are placed only on the first edit, preserving whole stacks,
  // ownership, names, linked cards and their original identifiers.
  for(const id of touched){
    const view=classicSlotView({...inventory,entries},id);
    if(view.count>slotLimit)return null;
    slots[id]=view.count;
    const assignments=new Map([...view.assigned].map(([index,row])=>[row.id,index]));
    entries=entries.map(row=>assignments.has(row.id)?{...row,slot:assignments.get(row.id)}:row);
  }
  const lookup=(where,index)=>entries.find(row=>row.holder===where&&row.slot===index&&row.quantity>0);
  if(kind==='classic-inventory-add') {
    const definition=crowPT3BaseItemById(definitionId);
    const label=definition?.en??(typeof name==='string'&&name.trim());
    if(!isSlot(slot)||slot>=slots[holder]||lookup(holder,slot)||!label||label.length>80||
      (quantity!==undefined&&(definition||!Number.isSafeInteger(quantity)||quantity<1))||
      (definitionId!==undefined&&(!definition||definition.id===crowPT3LooseGoldItem.id||name!==undefined))||entries.some(row=>row.id===action.requestId))return null;
    entries=[...entries,{id:action.requestId,holder,slot,quantity:quantity??1,name:label,...(definition&&{definitionId:definition.id})}];
  } else if (kind==='classic-inventory-resize') {
    if(slot===undefined) {
      if(slots[holder]>=slotLimit)return null;
      slots[holder]++;
    } else {
      if(!isSlot(slot)||slot>=slots[holder]||lookup(holder,slot))return null;
      slots[holder]--;
      entries=entries.map(row=>row.holder===holder&&row.slot>slot?{...row,slot:row.slot-1}:row);
    }
  } else if (kind==='classic-inventory-wear') {
    if(!current||holders.find(h=>h.id===source)?.kind!=='pack'||typeof worn!=='boolean'||
      crowPT3BaseItemById(current.definitionId)?.kind!=='armor')return null;
    entries=entries.map(row=>{
      if(row.id!==entryId)return row;
      const {worn:_old,...item}=row;
      return {...item,...(worn&&{worn:true})};
    });
  } else if (kind==='classic-inventory-transfer'){
    if(!current||holder===source||!Number.isSafeInteger(quantity)||quantity<1||quantity>current.quantity||
      (current.definitionId&&quantity!==current.quantity))return null;
    const vacancy=Array.from({length:slots[holder]},(_,i)=>i).find(i=>!lookup(holder,i));
    if(vacancy===undefined||(quantity<current.quantity&&entries.some(row=>row.id===action.requestId)))return null;
    const split=quantity<current.quantity, {worn:_worn,...item}=current;
    const moved={...item,id:split?action.requestId:entryId,holder,slot:vacancy,quantity};
    entries=entries.map(row=>row.id!==entryId?row:split?{...row,quantity:row.quantity-quantity}:moved);
    if(split)entries.push(moved);
  } else {
    if(!current||!isSlot(slot)||slot>=slots[holder])return null;
    const target=lookup(holder,slot);
    if(target?.id!==entryId&&(target?.gear||target?.containedIn))return null;
    const sourceSlot=entries.find(row=>row.id===entryId).slot;
    entries=entries.map(row=>{
      if(row.id===entryId){
        const {worn,...item}=row;
        return {...item,holder,slot,...(worn&&source===holder&&{worn:true})};
      }
      if(target&&row.id===target.id){
        const {worn,...item}=row;
        return {...item,holder:source,slot:sourceSlot,...(worn&&source===holder&&{worn:true})};
      }
      return row;
    });
  }
  return {...inventory,entries,slots,receipts:[...inventory.receipts,{id:action.requestId,actor,source,change}]};
}

export function classicItemAnnouncement(inventory, action, actor, cards, revision, now=Date.now, sceneVisibility=()=>action.battleSceneId===undefined&&action.battleSceneStatus===undefined?'public':null) {
  const basic=action.basicActionId!==undefined,baseKeys=['kind','requestId','language','revision','battleSceneId','battleSceneStatus'];
  if(!isId(action.requestId)||!['ru','en'].includes(action.language)||
    (basic?(!getClassicBasicAction(action.basicActionId)||typeof action.heroId!=='string'||action.entryId!==undefined):(!inventory||!isId(action.entryId)))||
    Object.keys(action).some(k=>![...baseKeys,...(basic?['heroId','basicActionId']:['entryId'])].includes(k)))return null;
  const current=inventory??stock;
  const entry=basic?undefined:current.entries.find(row=>row.id===action.entryId&&row.quantity>0);
  const card=cards.find(card=>card.id===(basic?action.heroId:entry?.holder)&&!card.archived&&!card.crow);
  if(!card||!basic&&!entry)return null;
  const change=JSON.stringify([action.kind,...(basic?['classic-basic',card.id,action.basicActionId]:[entry.id]),action.language,...(action.battleSceneId!==undefined||action.battleSceneStatus!==undefined?[{battleSceneId:action.battleSceneId,battleSceneStatus:action.battleSceneStatus}]:[])]);
  const receipt=current.receipts.find(row=>row.id===action.requestId);
  if(receipt)return receipt.actor===actor&&receipt.change===change&&receipt.source===card.id?current:null;
  if(action.revision!==revision)return null;
  const visibility=sceneVisibility(card.id);
  if(!visibility||visibility==='gm'&&actor!=='master')return null;
  const item=basic?undefined:crowPT3BaseItemById(entry.definitionId);
  if(!basic&&(!item||!['weapon','spellbook','alchemy','light','magic','gear','supply'].includes(item.kind)))return null;
  const text=basic?classicBasicActionText(card.name,action.basicActionId,action.language):classicItemActionText(card.name,item,action.language);
  return {...current,receipts:[...current.receipts,{id:action.requestId,actor,source:card.id,change,announcement:{
    text,role:actor==='master'?'master':'player',at:now(),...(visibility==='gm'&&{visibility})
  }}]};
}

export function classicItemActionText(nameOfHero,item,language){
  const en=language==='en';
  const name=en?item.en:item.ru;
  const verb=item.kind==='weapon'?(en?'attacks with':name==='Меч'?'атакует мечом':'атакует оружием'):
    item.kind==='spellbook'?(en?'casts from':'применяет заклинание из'):(en?'uses':'использует');
  return !en&&item.kind==='weapon'&&name==='Меч'?`${nameOfHero} ${verb}`:`${nameOfHero} ${verb} «${name}»`;
}
