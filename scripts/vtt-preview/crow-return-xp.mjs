import {returnXpFormula} from '../../src/crowsReturnXpFormula.ts';
import {crowRationKind,rationUnits} from './crow-packing.mjs';
import {isLooseCrowGold,looseGoldLots,tagLooseGoldXp,settleLooseGoldXp,projectCrowStock} from './crow-gold-lots.mjs';
// PT3 Character Booklet p.6: one award at return, divided by players.
// This ledger is internal to the GM room, not a second manual journal.
import {activeCrowVillage} from './crow-institution-visits.mjs';
import {crowPT3BaseItemById} from './crow-pt3-base-items.mjs';
import {nextPlaybackRevision} from './room.mjs';
import {appendCrowRestEvent} from './crow-rest-chat.mjs';
import {emptyExpedition} from './expedition.mjs';
import {stashLocation} from './stash-access.mjs';
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s);
const int=(n,max=100000000)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
const label=s=>typeof s==='string'&&s.length>0&&s.length<=150;
const entries=r=>r.inventory?.entries??[];
const lots=r=>r.expedition?.returnXp?.lots??[];
const players=r=>r.heroAccess?.assignments??{};
const party=r=>r.heroCards?.filter(c=>c.crow&&!c.archived&&!c.crow.hirelingProfile&&!r.expedition?.profiles?.find(p=>p.id===c.id)?.away)??[];
const here=(a,b)=>a&&b&&a.q===b.q&&a.r===b.r;
const homePoint=(r,p)=>{const key=p?.visibilityKey,locator=key?.startsWith('poi:')?key.slice(4,key.lastIndexOf(':')):undefined;
 return !!locator&&(r.authorSave?.map?.crowsSettlements?.byPoi?.[locator]?.home===true||(!Object.values(r.authorSave?.map?.crowsSettlements?.byPoi??{}).some(s=>s.home)&&party(r).length>0&&party(r).every(c=>c.crow.villageId===p.noteId)));};
const homeHex=(r,pos=r.state.position)=>pos&&(r.pois?.get(`${pos.q},${pos.r}`)??[]).some(p=>homePoint(r,p));
const homeVisit=r=>{const v=activeCrowVillage(r);return v?.site.kind==='village'&&homePoint(r,v.point)?v:undefined;};
const eligibleHero=(r,id)=>party(r).some(c=>c.id===id);
const holderLabel=(r,id)=>{const hero=r.heroCards?.find(c=>c.id===id);if(label(hero?.name))return {kind:'hero',name:hero.name};const stash=r.expedition?.stores?.find(s=>s.id===id);if(label(stash?.name))return {kind:'stash',name:stash.name};};
const acquireLocation=(r,holder)=>eligibleHero(r,holder)?r.state.position:stashLocation(r,r.expedition?.stores?.find(s=>s.id===holder)??{});
// Ration lots retain integer half-units internally without fractionalizing
// inventory counts or changing the ordinary-item/coin ledger contract.
const scale=l=>l.rationHalf?2:1;
const spentUnits=l=>l.rationHalf?l.spentUnits:l.spent;
const settledUnits=l=>l.rationHalf?l.settledUnits:l.settled??0;
const lotUnits=l=>l.quantity*scale(l);
const asRation=l=>l.rationHalf?l:{...l,rationHalf:true,spentUnits:l.spent*2,settledUnits:(l.settled??0)*2};
const xpQuantity=(x,l)=>isLooseCrowGold(x)?looseGoldLots(x).filter(v=>v.xpFindId===l.id).reduce((a,v)=>a+v.quantity,0):x.xpFindId===l.id?(l.rationHalf?rationUnits(x):x.quantity):0;
const quantity=(r,l)=>entries(r).reduce((a,x)=>a+xpQuantity(x,l),0);
const store=(r,records)=>({...r,expedition:{...(r.expedition??emptyExpedition()),returnXp:{version:1,lots:records}}});
const monsterPart=x=>x.gear?.itemId==='crow-pt3-item-creature-part'||(x.gear?.itemId?.startsWith('crow-pt3-item-creature-part-')&&x.gear.itemId!=='crow-pt3-item-creature-part-animal')||/^(?:corpse:|monster part|creature part|часть чудовища|часть существа|тело )/i.test(x.treasureFind?.en??x.name);
const monetary=x=>isLooseCrowGold(x)||x.containedIn&&x.name==='gc'?1:int(x.treasureFind?.value)?x.treasureFind.value:int(crowPT3BaseItemById(x.gear?.itemId)?.price)?crowPT3BaseItemById(x.gear?.itemId).price:null;
const valueCents=x=>{const v=monetary(x);if(v===null)return null;const turn=x.dungeonFind?.greedEligibility==='first'?x.dungeonFind.turn:0;return v*(turn>=1&&turn<=3?140-turn*10:100);};
export function validReturnXp(x){return x?.version===1&&Array.isArray(x.lots)&&x.lots.length<=5000&&x.lots.every(l=>uuid(l.id)&&label(l.name)&&(l.nameEn===undefined||label(l.nameEn))&&int(l.quantity,10000)&&l.quantity>0&&int(l.settled??0,l.quantity)&&int(l.spent,l.quantity-(l.settled??0))&&(l.rationHalf===undefined?l.spentUnits===undefined&&l.settledUnits===undefined:l.rationHalf===true&&int(l.settledUnits,l.quantity*2)&&int(l.spentUnits,l.quantity*2-l.settledUnits)&&l.spent===Math.floor(l.spentUnits/2)&&(l.settled??0)===Math.floor(l.settledUnits/2))&&(l.recordedHolder===undefined||(['hero','stash'].includes(l.recordedHolder?.kind)&&label(l.recordedHolder?.name)))&&['treasure','dungeon','manual'].includes(l.source)&&(l.unitCents===null||int(l.unitCents,13000000000))&&['awaiting-departure','pending','awarded','excluded'].includes(l.state))&&new Set(x.lots.map(l=>l.id)).size===x.lots.length;}
// All authoritative actions flow through the room reducer. Tag newly recovered
// physical lots once, and retain known consumption even after a row reaches 0.
export function trackReturnXp(before,after,action){
 if(!after||after===before||after.state.mapMode!=='crows'||!before.state.position||action.kind==='crow-return-xp')return after;
 let records=lots(after),changed=false,tagged=false;
 // Existing saves can have whole-only ration lots; upgrade on first real
 // stock observation. No guessed source or value is introduced.
 const rationIds=new Set([...entries(before),...entries(after)].filter(x=>x.xpFindId&&crowRationKind(x)).map(x=>x.xpFindId));
 records=records.map(l=>{if(l.rationHalf||!['pending','awaiting-departure'].includes(l.state)||!rationIds.has(l.id))return l;changed=true;return asRation(l);});
 if(homeHex(before)&&!homeHex(after)&&records.some(l=>l.state==='awaiting-departure')){
  records=records.map(l=>l.state==='awaiting-departure'?{...l,state:'pending'}:l);changed=true;
 }
 const originalFinds=new Map((before.expedition?.treasures??[]).flatMap(r=>r.items.map(x=>[x.id,x.status])));
 const newPacked=new Map();const known=new Set(records.map(l=>l.id));
 // The roll, not packing, establishes discovery provenance. A find awaiting
 // a free slot or recipient can be packed even at home without losing it.
 for(const record of after.expedition?.treasures??[])for(const find of record.items){
  if(find.status==='packed'&&originalFinds.get(find.id)!=='packed')newPacked.set(find.id,record);
  if(originalFinds.has(find.id)||known.has(find.id)||record.exchange||records.length>=5000)continue;
  const preplanned=homeHex(before)&&record.source.startsWith('scout:');
  if(homeHex(before)&&!preplanned)continue;
  const pseudo={name:find.en,treasureFind:find,gear:{itemId:find.itemId},dungeonFind:record.dungeonFind};
  if(monsterPart(pseudo)||!label(find.ru)||!label(find.en))continue;
  const lot={id:find.id,name:find.ru,nameEn:find.en,quantity:1,spent:0,source:'treasure',unitCents:valueCents(pseudo),state:preplanned?'awaiting-departure':'pending'};records=[...records,crowRationKind(pseudo)?asRation(lot):lot];known.add(find.id);changed=true;
 }
 if(after.inventory!==before.inventory){
  const oldIds=new Set(entries(before).map(r=>r.id));
  const map=entries(after).map(row=>{
   if(oldIds.has(row.id)||row.xpFindId||!row.quantity||monsterPart(row)||row.treasureFind?.exchange)return row;
   const findId=row.treasureFind?.id;
   if(findId&&newPacked.has(findId)&&known.has(findId)){
    const lot=records.find(l=>l.id===findId);if(!lot||!['pending','awaiting-departure'].includes(lot.state))return row;
    records=records.map(l=>l===lot?{...(crowRationKind(row)?asRation(l):l),name:row.treasureFind.ru,nameEn:row.treasureFind.en,quantity:row.quantity,unitCents:valueCents(row)}:l);
    changed=tagged=true;return isLooseCrowGold(row)?tagLooseGoldXp(row,findId):{...row,xpFindId:findId};
   }
   if(action.kind!=='inventory-add'||known.has(row.id)||row.treasureFind||records.length>=5000)return row;
   const pos=acquireLocation(after,row.holder);if(!pos||homeHex(after,pos))return row;
   const source=row.dungeonFind?'dungeon':'manual',base=crowPT3BaseItemById(row.gear?.itemId),name=base?.ru??row.name,nameEn=base?.en??row.name;
   if(!label(name))return row;
   const recordedHolder=holderLabel(after,row.holder);const lot={id:row.id,name,...(label(nameEn)&&{nameEn}),...(recordedHolder&&{recordedHolder}),quantity:row.quantity,spent:0,source,unitCents:valueCents(row),state:'pending'};records=[...records,crowRationKind(row)?asRation(lot):lot];known.add(row.id);changed=tagged=true;return isLooseCrowGold(row)?tagLooseGoldXp(row,row.id):{...row,xpFindId:row.id};
  });
  if(tagged)after={...after,inventory:{...after.inventory,entries:map}};
  // Transfer/split preserves the lot ID and total quantity. Only explicit
  // consumption, sale and mechanically expended supplies count as used.
  const restContinuation=before.expedition?.procedure?.rest&&['crow-check-done','crow-check-suggest','crow-resist-ack'].includes(action.op);
  const templeExchange=action.kind==='crow-village-service-request'&&action.building==='temple'&&action.service==='exchange';
  const consumption=templeExchange||action.kind==='village-npc'&&action.op==='hire'||['inventory-spend','crow-institution-sale','crow-institution-purchase','crow-activate-item','crow-combat-action','battle-opponent-action'].includes(action.kind)||action.kind==='expedition'&&(/rest|camp|craft|repair|consume|provision|wages/.test(action.op??'')||restContinuation)||action.kind==='dungeon'&&['douse','refuel','next'].includes(action.op);
  if(consumption){records=records.map(l=>{if(l.state!=='pending')return l;const diff=Math.max(0,quantity(before,l)-quantity(after,l));if(!diff)return l;changed=true;const spent=Math.min(lotUnits(l)-settledUnits(l),spentUnits(l)+diff);return l.rationHalf?{...l,spentUnits:spent,spent:Math.floor(spent/2)}:{...l,spent};});}
 }
 return changed?store(after,records):after;
}
function atHomeRows(r,l,visit){
 const ids=new Set(party(r).map(c=>c.id)),stashes=new Set((r.expedition?.stores??[]).filter(s=>here(s.location,visit.position)).map(s=>s.id));
 return entries(r).flatMap(x=>{
  if(!(ids.has(x.holder)||stashes.has(x.holder))||!xpQuantity(x,l))return [];
  const remote=(r.roster?.cargo??[]).filter(load=>{
   if(load.entryId!==x.id)return false;
   const carrier=load.petId?r.roster?.pets?.find(p=>p.id===load.petId):r.roster?.vehicles?.find(v=>v.id===load.vehicleId);
   if(!carrier)return true;
   if(carrier.stashId)return !stashes.has(carrier.stashId);
   const owner=carrier.heroId??carrier.ownerId;return owner&&!ids.has(owner);
  }).reduce((n,load)=>n+load.quantity,0);
  if(remote&&!isLooseCrowGold(x))return [];
  const carried=x.quantity-remote;
  if(carried<=0)return [];
  const projected=projectCrowStock(x,carried);
  return xpQuantity(projected,l)?[{id:x.id,holder:x.holder,carried,amount:xpQuantity(projected,l)}]:[];
 });
}
function reviewHolders(r,l,visit){
 const holders=new Map();for(const x of atHomeRows(r,l,visit)){const info=holderLabel(r,x.holder);if(!info)continue;const prior=holders.get(x.holder);holders.set(x.holder,{...info,quantity:(prior?.quantity??0)+x.amount/scale(l)});}
 return [...holders.values()];
}
function delivered(r,l,visit){return Math.min(lotUnits(l)-settledUnits(l),spentUnits(l)+atHomeRows(r,l,visit).reduce((a,x)=>a+x.amount,0));}
export function returnXpView(room){const v=homeVisit(room);if(!v||room.dungeon)return undefined;const heroes=party(room).filter(c=>c.crow.miasmaPermanent!==1),denominator=new Set(heroes.map(c=>players(room)[c.id]??c.id)).size;if(!denominator)return undefined;
 const rows=lots(room).filter(l=>l.state==='pending').map(l=>({...l,delivered:delivered(room,l,v)})).filter(l=>l.delivered>0).map(l=>({id:l.id,name:l.name,nameEn:l.nameEn,quantity:l.delivered/scale(l),unitCents:l.unitCents,selected:l.unitCents!==null&&l.source!=='manual',source:l.source,consumed:spentUnits(l)/scale(l),...((l.unitCents===null||l.source==='manual')&&{holders:reviewHolders(room,l,v),recordedHolder:l.recordedHolder})}));
 if(!rows.length)return undefined;
 return {visitId:v.id,heroes:heroes.map(({id,name})=>({id,name})),playerCount:denominator,rows,defaultTotalCents:rows.reduce((s,l)=>s+(l.selected?l.unitCents*l.quantity:0),0)};
}
export function confirmReturnXp(room,action,master){
 if(!master||action.revision!==room.state.revision||room.expedition?.procedure?.rest&&room.expedition.procedure.rest.phase!=='draft')return null;
 const view=returnXpView(room);if(!view||action.visitId!==view.visitId||!Array.isArray(action.rows)||action.rows.length!==view.rows.length)return null;
 const decisions=new Map();for(const d of action.rows){if(!uuid(d?.id)||typeof d.include!=='boolean'||(d.reviewed!==undefined&&d.reviewed!==true)||(d.include&&!int(d.unitCents,13000000000))||decisions.has(d.id))return null;decisions.set(d.id,d);}
 let total=0;for(const row of view.rows){const d=decisions.get(row.id);if(!d||!row.selected&&d.reviewed!==true)return null;if(d.include){total+=d.unitCents*row.quantity;if(!Number.isSafeInteger(total)&&!Number.isSafeInteger(total*2))return null;}}
 const xp=Math.floor(total/100/view.playerCount);const recipients=new Set(view.heroes.map(h=>h.id));if(!int(xp,Number.MAX_SAFE_INTEGER)||room.heroCards.some(c=>recipients.has(c.id)&&(!int(c.crow.xp??0,Number.MAX_SAFE_INTEGER-xp)||!int(c.revision,Number.MAX_SAFE_INTEGER-1))))return null;
 const visit=homeVisit(room),retired=new Map();for(const l of lots(room))if(decisions.has(l.id))for(const x of atHomeRows(room,l,visit))retired.set(x.id,x.carried);
 let next=store({...room,inventory:{...room.inventory,entries:entries(room).map(x=>{if(!retired.has(x.id))return x;if(isLooseCrowGold(x))return settleLooseGoldXp(x,new Set(decisions.keys()),retired.get(x.id));const {xpFindId,...rest}=x;return rest;})},heroCards:room.heroCards.map(c=>recipients.has(c.id)&&xp?{...c,revision:c.revision+1,crow:{...c.crow,xp:(c.crow.xp??0)+xp}}:c),state:nextPlaybackRevision(room.state)},lots(room).map(l=>{if(!decisions.has(l.id))return l;const settled=settledUnits(l)+view.rows.find(x=>x.id===l.id).quantity*scale(l);return {...l,...(l.rationHalf?{settledUnits:settled,spentUnits:0,settled:Math.floor(settled/2)}:{settled}),spent:0,state:settled>=lotUnits(l)?(decisions.get(l.id).include?'awarded':'excluded'):'pending'};}));
 return xp?appendCrowRestEvent(next,{kind:'encounter',visibility:'public',text:{ru:'Добыча: '+returnXpFormula(total,view.playerCount,xp,'ru').text,en:'Recovered loot: '+returnXpFormula(total,view.playerCount,xp,'en').text}}):next;
}
