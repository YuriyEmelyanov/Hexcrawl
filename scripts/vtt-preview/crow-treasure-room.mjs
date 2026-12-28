import {activeCrowVillage,crowHeroAtInstitution} from './crow-institution-visits.mjs';
import {nextPlaybackRevision} from './room.mjs';
import {rollCrowTreasure,resolveTreasureEnchant} from './crow-treasure-resolver.mjs';
import {crowPT3BaseItemById} from './crow-pt3-base-items.mjs';
import {crowItemStarterKey} from './crow-item-catalogue.mjs';
import {applyCrowStock,crowCarriedInventory,retainCrowEquipment} from './inventory.mjs';
import {crowAvailablePlaces,setCrowPlace} from './crow-packing.mjs';
import {appendCrowRestEvent} from './crow-rest-chat.mjs';
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s);
const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const label=s=>typeof s==='string'&&s.length>0&&s.length<=150;
const hero=(room,id)=>room.heroCards?.find(c=>c.id===id&&c.crow&&!c.archived&&!room.expedition?.profiles?.find(p=>p.id===id)?.away&&(!room.dungeon||room.dungeon.party.includes(id)));
export function validTreasureFind(x){return x&&Object.keys(x).every(k=>['id','ru','en','value','exchange','manualRules','variantBase','rounds','magic'].includes(k))&&(x.magic===undefined||x.magic===true)&&uuid(x.id)&&label(x.ru)&&label(x.en)&&(x.value===undefined||int(x.value,0,100000000))&&(x.exchange===undefined||x.exchange===true)&&(x.manualRules===undefined||x.manualRules===true)&&(x.variantBase===undefined||Boolean(crowPT3BaseItemById(x.variantBase)))&&(x.rounds===undefined||int(x.rounds,1,20));}
const validItem=x=>x&&uuid(x.id)&&label(x.ru)&&label(x.en)&&['pending','packed','handled'].includes(x.status)&&(x.recipient===undefined||uuid(x.recipient))&&(x.entryId===undefined||uuid(x.entryId))&&(x.status!=='packed'||x.recipient&&x.entryId)&&['minor','major'].includes(x.table)&&int(x.roll,1,100)&&(x.value===undefined||int(x.value,0,100000000))&&(x.slots===undefined||int(x.slots,1,10))&&(x.stack===undefined||int(x.stack,1,500))&&(x.itemId===undefined||Boolean(crowPT3BaseItemById(x.itemId)))&&(x.variantBase===undefined||Boolean(crowPT3BaseItemById(x.variantBase)))&&(x.ammoRemaining===undefined||int(x.ammoRemaining,1,20))&&(x.rounds===undefined||int(x.rounds,1,20))&&(x.choices===undefined||Array.isArray(x.choices)&&x.choices.length<=100&&x.choices.every(i=>Boolean(crowPT3BaseItemById(i))))&&['adjudicate','enchantment','manualRules','magic'].every(k=>x[k]===undefined||x[k]===true);
export const validTreasureLedger=rows=>Array.isArray(rows)&&JSON.stringify(rows).length<=2_000_000&&rows.length<=1000&&rows.every(r=>uuid(r.id)&&label(r.source)&&['minor','major'].includes(r.kind)&&int(r.modifier,-10,16)&&(r.recipient===undefined||uuid(r.recipient))&&Array.isArray(r.trace)&&r.trace.length<=100&&r.trace.every(x=>typeof x.label==='string'&&/^[123]d(?:6|10|100)(?:[-+]\d+)?$/.test(x.formula)&&Array.isArray(x.faces)&&x.faces.length<=3&&x.faces.every(n=>int(n,1,100)))&&Array.isArray(r.items)&&r.items.length<=100&&r.items.every(validItem)&&new Set(r.items.map(i=>i.id)).size===r.items.length&&(r.exchange===undefined||r.exchange===true)&&(r.dungeonFind===undefined||uuid(r.dungeonFind.dungeonId)&&int(r.dungeonFind.turn,1,Number.MAX_SAFE_INTEGER)&&['first','return','unknown'].includes(r.dungeonFind.greedEligibility)&&typeof r.dungeonFind.pointId==='string'&&r.dungeonFind.pointId.length<512))&&new Set(rows.map(r=>r.id)).size===rows.length&&new Set(rows.map(r=>r.source)).size===rows.length;
const records=room=>room.expedition?.treasures??[];
const update=(room,rows)=>({...room,expedition:{...room.expedition,treasures:rows}});
export const treasureFor=(room,master,controlled=[])=>({treasureResults:records(room).flatMap(r=>{
 const items=r.items.filter(i=>master||i.recipient&&controlled.some(c=>c.id===i.recipient));if(!items.length)return [];
 const {dungeonFind,...visible}=r;const {source}=visible;
 // A mixed-owner split's full d100/secondary trace exposes unrelated
 // outcomes even when item records are redacted. Keep the actual trace
 // only if all its findings belong to this caller; each visible item's
 // table and final roll remain available for its owner.
 const ownTrace=items.length===r.items.length?r.trace:[];
 return [{...(master?visible:{id:r.id,kind:r.kind,modifier:r.modifier,trace:ownTrace,...(source.startsWith('scout:')&&controlled.some(c=>source.endsWith(':'+c.id))&&{source})}),items}];
})});
function pack(room,record,found,recipient){
 const c=hero(room,recipient);if(!c||!found.slots||found.adjudicate||found.choices)return null;
 const id=found.id,base=crowPT3BaseItemById(found.itemId),source=room.inventory??{version:1,entries:[],receipts:[]};
 if(source.entries.some(row=>row.id===id))return null;
 const meta={id,ru:found.ru,en:found.en,...(found.value!==undefined&&{value:found.value}),...(record.exchange&&{exchange:true}),...(found.manualRules&&{manualRules:true}),...(found.variantBase&&{variantBase:found.variantBase}),...(found.rounds&&{rounds:found.rounds}),...(found.magic&&{magic:true})};
 const provenance=record.dungeonFind&&{dungeonFind:record.dungeonFind};
 let result;
 if(base){
  result=applyCrowStock(source,room.heroCards,[],{kind:'inventory-add',requestId:id,holder:recipient,itemId:base.id,name:base.en,quantity:1,revision:room.state.revision},'master',h=>h===recipient,room.state.revision,room.referenceLibrary,room.roster);
  if(!result||result.inventory===source)return null;
  result.inventory={...result.inventory,entries:result.inventory.entries.map(row=>row.id===id?{...row,name:found.en.slice(0,80),treasureFind:meta,...provenance,...(found.ammoRemaining!==undefined&&{gear:{...row.gear,ammoRemaining:found.ammoRemaining}})}:row)};
 }else{
  // Non-base mechanical variations retain exact descriptive identity and slot
  // count. A variant is never silently given the base weapon's weaker recipe.
  const row={id,holder:recipient,name:found.en.slice(0,80),quantity:1,gear:{width:found.slots,stack:1},treasureFind:meta,...provenance};
  const carried=crowCarriedInventory(source,room.roster),stock=carried.entries.filter(r=>r.holder===recipient),place=crowAvailablePlaces(c.crow,stock,row)[0];
  if(!place||c.revision>=Number.MAX_SAFE_INTEGER)return null;
  const next=setCrowPlace(c.crow,id,place);if(!next)return null;
  result={inventory:{...source,entries:[...source.entries,row]},heroCards:room.heroCards.map(h=>h===c?{...h,crow:next,revision:h.revision+1}:h)};
 }
 const next={...room,...result,...(record.dungeonFind&&room.dungeon?.id===record.dungeonFind.dungeonId&&{dungeon:{...room.dungeon,greedLocked:true}})};
 return appendCrowRestEvent(next,{kind:'encounter',visibility:'public',text:{ru:c.name+' · Сокровище: '+found.ru,en:c.name+' · Treasure: '+found.en}});
}
const parseResult=(result,recipient)=>result.items.map(x=>({...x,table:x.table??result.kind,roll:x.roll??1,id:crypto.randomUUID(),status:'pending',...(recipient&&{recipient})}));
export function createCrowTreasure(room,{kind,recipient,source,id=crypto.randomUUID(),modifier=0,exchange=false,random=Math.random}){
 if(!room.expedition||!uuid(id)||!label(source)||recipient&&!hero(room,recipient))return null;
 const prior=records(room),replayed=prior.find(r=>r.source===source||r.id===id);
 if(replayed)return replayed.source===source&&replayed.kind===kind&&replayed.recipient===recipient&&replayed.modifier===modifier&&Boolean(replayed.exchange)===exchange?room:null;
 if(prior.length>=1000)return null;
 const rolled=rollCrowTreasure(kind,random,modifier);if(!rolled)return null;
 const {trace}=rolled,record={id,source,kind,modifier,trace,...(recipient&&{recipient}),...(exchange&&{exchange:true}),...(room.dungeon&&room.dungeonClock&&!exchange&&room.expedition.procedure?.rest?.phase!=='event'&&room.expedition.procedure?.rest?.phase!=='miasma'&&{dungeonFind:{dungeonId:room.dungeon.id,pointId:room.dungeon.pointId,turn:room.dungeonClock.turn,greedEligibility:room.dungeon.greedEligibility??'unknown'}}),items:parseResult(rolled,recipient)};
 let next=appendCrowRestEvent(room,{kind:'roll',visibility:'gm',text:{ru:'Сокровище · '+record.items.map(i=>i.ru).join('; ').slice(0,350),en:'Treasure · '+record.items.map(i=>i.en).join('; ').slice(0,350)},rolls:trace});
 record.items=record.items.map(i=>{if(!recipient)return i;const packed=pack(next,record,i,recipient);if(!packed)return i;next=packed;return {...i,status:'packed',entryId:i.id};});
 const out=[...prior,record];return validTreasureLedger(out)?update(next,out):null;
}
export function settleCrowTreasure(room,{treasureId,findId,recipient,choice,handled,complexity},{random=Math.random}={}){
 const record=records(room).find(r=>r.id===treasureId),found=record?.items.find(i=>i.id===findId);if(!record||!found)return null;
 if(found.status!=='pending')return room;
 if(found.enchantment&&complexity!==undefined){
  const result=resolveTreasureEnchant(found,complexity,random);if(!result)return null;
  const r={...record,trace:[...record.trace,...result.trace],items:record.items.map(i=>i===found?result.item:i)};
  // Preserve incomplete outcomes and real rejected roll faces. A GM can retry
  // the missing rule decision, rather than invent a completion.
  const rows=records(room).map(x=>x===record?r:x);if(!validTreasureLedger(rows))return null;
  const rolled=appendCrowRestEvent(update(room,rows),{kind:'roll',visibility:'gm',text:{ru:'Зачарование · '+result.item.ru,en:'Enchantment · '+result.item.en},rolls:result.trace});
  return result.complete&&recipient?settleCrowTreasure(rolled,{treasureId,findId,recipient}):rolled;
 }
 if(handled===true){if(!found.adjudicate)return null;return update(room,records(room).map(r=>r===record?{...r,items:r.items.map(i=>i===found?{...i,status:'handled'}:i)}:r));}
 let next={...found,...(recipient&&{recipient})};if(found.choices){if(!found.choices.includes(choice))return null;const item=crowPT3BaseItemById(choice);const {choices,adjudicate,...rest}=next;next={...rest,itemId:item.id,slots:item.slots,stack:item.stack,ru:item.ru,en:item.en,value:item.price};}else if(choice!==undefined)return null;
 if(!hero(room,recipient))return null;
 const packed=pack(room,record,next,recipient);if(!packed){const rows=records(room).map(r=>r===record?{...r,items:r.items.map(i=>i===found?next:i)}:r);return validTreasureLedger(rows)?update(room,rows):null;}
 const rows=records(room).map(r=>r===record?{...r,items:r.items.map(i=>i===found?{...next,status:'packed',entryId:next.id}:i)}:r);return validTreasureLedger(rows)?update(packed,rows):null;
}

// Greed Exchange consumes exactly one selected magic item. It is not a
// generic shopping request; the awarded item is permanently marked against
// a second exchange, including through stock transfer or portable save.
export function templeExchangeItems(room,card){
 const stock=crowCarriedInventory(room.inventory,room.roster)?.entries??[];
 return stock.filter(row=>row.holder===card.id&&row.quantity>0&&!row.containedIn&&!row.treasureFind?.exchange).flatMap(row=>{
  const base=crowPT3BaseItemById(row.gear?.itemId),value=row.treasureFind?.value??base?.price;
  if(!row.treasureFind?.magic&&!['magic','wearable','spellbook'].includes(base?.kind)||!int(value,100,100000000))return [];
  return [{id:row.id,ru:row.treasureFind?.ru??base?.ru??row.name,en:row.treasureFind?.en??base?.en??row.name,value}];
 });
}
export function exchangeCrowTreasure(room,a,master,controlled=[],{random=Math.random}={}){
 const visit=activeCrowVillage(room),hero=room.heroCards?.find(c=>c.id===a.id&&c.crow&&!c.archived);
 if(!visit||a.building!=='temple'||a.service!=='exchange'||a.village!==visit.noteId||a.villageVisitBasis!==visit.id||a.routeBasis!==(room.routeInputRevision??0)||!uuid(a.requestId)||!uuid(a.entryId)||!hero||!master&&!controlled.some(c=>c.id===hero.id)||!crowHeroAtInstitution(room,hero,visit)||room.dungeon||a.revision!==room.state.revision)return null;
 const building=visit.site.buildings.find(b=>b.type==='temple'&&b.level===a.level);if(!building)return null;
 const prior=records(room).find(r=>r.id===a.requestId);if(prior)return prior.source==='temple:'+a.entryId+':'+a.requestId&&prior.recipient===hero.id?room:null;
 const row=templeExchangeItems(room,hero).find(i=>i.id===a.entryId);if(!row)return null;
 const spent=applyCrowStock(room.inventory,room.heroCards,[],{kind:'inventory-spend',requestId:a.requestId,revision:room.state.revision,entryId:row.id,quantity:1},'master',h=>h===hero.id,room.state.revision,room.referenceLibrary,room.roster);if(!spent||spent.inventory===room.inventory)return null;
 const prosperity=visit.site.prosperity,level=building.level===5&&prosperity===10?6:building.level;
 const next=createCrowTreasure({...room,...spent},{kind:row.value<=500?'minor':'major',recipient:hero.id,id:a.requestId,source:'temple:'+row.id+':'+a.requestId,modifier:level+prosperity,exchange:true,random});
 return next?{...next,state:nextPlaybackRevision(room.state)}:null;
}
