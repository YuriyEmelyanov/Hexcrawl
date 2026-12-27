// A hire changes custody of one permanent person; the existing Crows card,
// inventory and wage confirmation are reused. The first paid day is not billed
// again at camp. Explicit receipts remain replay-safe after dismissal.
import {activeCrowVillage,crowHeroAtInstitution} from './crow-institution-visits.mjs';
import {controlsHero,changeHeroAccess} from './hero-access.mjs';
import {hirelingProfile,hirelingWage} from './crow-hirelings.mjs';
import {crowCarriedInventory} from './inventory.mjs';
import {crowEquipment} from './crow-equipment.mjs';
import {crowConditionIds,crowActiveConditions} from './crow-vitals.mjs';
import {changeCrowLifecycle} from './crow-lifecycle.mjs';
const uuid=v=>typeof v==='string'&&/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(v);
const coins=(room,id)=>{const rows=crowCarriedInventory(room.inventory,room.roster)?.entries??[];return rows.filter(r=>r.holder===id&&r.name==='gc'&&r.quantity>0&&r.containedIn&&rows.some(p=>p.id===r.containedIn&&p.holder===id&&p.quantity===1&&p.gear?.coinPurse));};
const daily=npc=>hirelingWage(npc.templateId);
const payment=npc=>npc.prepaid?0:daily(npc);
const atSite=(room,npc)=>!room.dungeon&&!npc.detached&&activeCrowVillage(room)?.noteId===npc.pointId;
const activeRest=room=>room.expedition?.procedure?.rest&&room.expedition.procedure.rest.phase!=='draft';
export const villageNpcHired=(room,id)=>room.villageNpcs?.people.find(n=>n.id===id&&n.hiredOnce);
export function villageHireChoices(room,npc){
 if(npc.employment||!atSite(room,npc)||activeRest(room)||!hirelingProfile(npc.templateId))return [];
 const visit=activeCrowVillage(room),price=payment(npc),wage=daily(npc);
 return (room.heroAccess?.players??[]).flatMap(p=>!(npc.open||npc.knownBy.includes(p.id))?[]:(room.heroCards??[]).filter(c=>c.crow&&!c.crow.hirelingProfile&&!c.archived&&controlsHero(room.heroAccess,c.id,p.id)&&crowHeroAtInstitution(room,c,visit)).map(c=>({id:c.id,name:c.name,playerId:p.id,playerName:p.name,price,wage,power:hirelingProfile(npc.templateId).power,gold:coins(room,c.id).reduce((s,r)=>s+r.quantity,0)})));
}
function receipt(room,a){return room.inventory?.receipts?.find(r=>r.id===a.requestId);}
const signature=a=>JSON.stringify(['village-npc',a.op,a.npcId,a.playerId??null,a.payerId??null,a.price??null,...(a.op==='dismiss'?[a.expectedHire??null,a.visitBasis??null]:[])]);
function record(room,a,source){return {...room,inventory:{version:1,entries:[],receipts:[],...room.inventory,receipts:[...(room.inventory?.receipts??[]),{id:a.requestId,actor:'master',source,change:signature(a)}]}};}
function editNpc(room,npc){return {...room,villageNpcs:{...room.villageNpcs,people:room.villageNpcs.people.map(n=>n.id===npc.id?npc:n)}};}
function protectRows(card,inventory){return (inventory?.entries??[]).filter(r=>r.holder===card.id&&r.quantity>0&&(card.crow.armorEntry===r.id||[card.crow.handEntry1,card.crow.handEntry2].includes(r.id)&&crowEquipment(r.gear)?.kind==='shield')).filter(r=>crowEquipment(r.gear)?.defense!==undefined);}
function actualAD(card,inventory){return protectRows(card,inventory).reduce((s,r)=>s+(r.gear.defenseRemaining??crowEquipment(r.gear).defense),card.crow.ad??0);}
// Keep the opponent's recorded aggregate defense, allocating that total only
// across the armor/guard already present. No gear appears on a repeat hire.
function fromBattle(room,npc,card){
 if(!npc.battleState)return room;
 const {stats,conditions}=npc.battleState,crow={...card.crow};
 if(Number.isInteger(stats.stamina)&&stats.stamina>=0&&stats.stamina<=9999){crow.stamina=stats.stamina;crow.maxStamina=Math.max(crow.maxStamina,stats.stamina);}
 for(const field of ['mind','agility','strength'])if(Number.isInteger(stats[field])&&stats[field]>=-1&&stats[field]<=9999)crow[field]=stats[field];
 for(const c of crowConditionIds)crow[c]=conditions.includes(c)?1:0;
 let inventory=room.inventory;
 if(Number.isInteger(stats.ad)&&stats.ad>=0){let left=stats.ad;
  if(crow.maxAd!==undefined){crow.ad=Math.min(crow.maxAd,left);left-=crow.ad;}
  const values=new Map();for(const row of protectRows(card,inventory)){const value=Math.min(left,crowEquipment(row.gear).defense);left-=value;values.set(row.id,value);}
  if(values.size)inventory={...inventory,entries:inventory.entries.map(r=>values.has(r.id)?{...r,gear:{...r.gear,defenseRemaining:values.get(r.id)}}:r)};
 }
 return {...room,inventory,heroCards:room.heroCards.map(c=>c===card?{...c,crow,revision:c.revision+1}:c)};
}
export function employmentBattleState(room,npc,card){
 const profile=hirelingProfile(npc.templateId);
 return {stats:{...profile.stats,power:profile.power,variantPower:profile.variantPower,stamina:card.crow.stamina,ad:actualAD(card,room.inventory),speed:profile.speed,slots:profile.slots,...Object.fromEntries(['mind','agility','strength'].map(k=>[k,card.crow[k]??profile.stats[k]]))},conditions:crowActiveConditions(card.crow)};
}
// Drop undefined catalogue metadata before storing bounded JSON.
export function syncEmployedVillageNpcs(room){
 const people=room.villageNpcs?.people;if(!people)return room;
 let changed=false;
 const rows=people.map(n=>{if(!n.employment)return n;const c=room.heroCards?.find(c=>c.id===n.id&&!c.archived);if(!c)return n;
  const state=employmentBattleState(room,n,c);state.stats=Object.fromEntries(Object.entries(state.stats).filter(([,v])=>v!==undefined));
  // v1 pre-token snapshots have a durable hire receipt. Recover the exact
  // latest tenure, or use one deterministic legacy token if none survived.
  const requestId=n.employment.requestId??(room.inventory?.receipts??[]).findLast(r=>{try{const d=JSON.parse(r.change);return r.actor==='master'&&d[0]==='village-npc'&&d[1]==='hire'&&d[2]===n.id&&d[3]===n.employment.playerId&&d[4]===n.employment.payerId;}catch{return false;}})?.id??n.id;
  if(n.name===c.name&&n.employment.requestId===requestId&&JSON.stringify(n.battleState)===JSON.stringify(state))return n;
  changed=true;return {...n,employment:{...n.employment,requestId},name:c.name,...(n.name!==c.name&&{nameEn:undefined}),battleState:state};});
 return changed?{...room,villageNpcs:{...room.villageNpcs,people:rows}}:room;
}
export function villagePrepaid(room,id){return !!room.villageNpcs?.people.some(n=>n.id===id&&n.employment&&n.prepaid);}
export function consumeVillagePrepaid(room,ids){const old=room.villageNpcs?.people;if(!old)return room;const people=old.map(n=>n.prepaid?{...n,prepaid:false}:n);return people.some((n,i)=>n!==old[i])?{...room,villageNpcs:{...room.villageNpcs,people}}:room;}
export async function changeVillageEmployment(room,a,master,create,saveAccess,rejected){
 if(!master||room.state.mapMode!=='crows'||!uuid(a.requestId)||!uuid(a.npcId)||!['hire','dismiss'].includes(a.op))return null;
 const oldReceipt=receipt(room,a);if(oldReceipt)return oldReceipt.actor==='master'&&oldReceipt.change===signature(a)?room:null;
 if(a.revision!==room.state.revision){if(Number.isSafeInteger(a.revision)&&a.revision<room.state.revision)rejected?.('room-changed');return null;}
 if(activeRest(room)||room.dungeon)return null;
 const npc=room.villageNpcs?.people.find(n=>n.id===a.npcId);if(!npc)return null;
 if(a.op==='hire'){
  const opt=villageHireChoices(room,npc).find(o=>o.id===a.payerId&&o.playerId===a.playerId&&o.price===a.price);
  if(!opt||opt.gold<opt.price)return null;
  const previous=room.heroCards?.find(c=>c.id===npc.id);
  if(Boolean(previous)!==Boolean(npc.hiredOnce)||previous&&(!previous.archived||previous.crow?.hirelingProfile!==npc.templateId))return null;
  let next=room;
  if(previous){
   next=changeCrowLifecycle(room,{kind:'restore-crow-hero',id:npc.id,revision:room.state.revision}).room;if(!next)return null;
   const cards=next.heroCards.map(c=>c.id===npc.id?{...c,name:npc.name,revision:c.revision+1}:c);
   next=saveAccess(next,changeHeroAccess(next.heroAccess,cards,{kind:'assign-hero',id:npc.id,playerId:a.playerId}),cards);
  }else next=await create({kind:'create-hero',id:npc.id,hirelingProfile:npc.templateId,hirelingName:npc.name,hirelingPlayerId:a.playerId});
  if(!next)return null;
  const card=next.heroCards.find(c=>c.id===npc.id);if(!card||card.archived)return null;
  next=fromBattle(next,npc,card);
  let left=opt.price;const debit=new Map();for(const c of coins(room,opt.id)){const n=Math.min(left,c.quantity);if(n)debit.set(c.id,n);left-=n;if(!left)break;}
  if(left)return null;
  if(debit.size)next={...next,inventory:{...next.inventory,entries:next.inventory.entries.map(r=>debit.has(r.id)?{...r,quantity:r.quantity-debit.get(r.id)}:r)}};
  // In the same party immediately, even after rehire; don't create another kit.
  next={...next,expedition:{...next.expedition,profiles:next.expedition.profiles.map(p=>p.id===npc.id?{...p,away:false}:p)}};
  next=editNpc(next,{...npc,hiredOnce:true,prepaid:true,employment:{playerId:a.playerId,payerId:a.payerId,requestId:a.requestId}});
  return record(syncEmployedVillageNpcs(next),a,opt.id);
 }
 if(!npc.employment||!npc.hiredOnce||!atSite(room,npc)||!uuid(a.expectedHire)||a.expectedHire!==npc.employment.requestId||a.visitBasis!==activeCrowVillage(room)?.id)return null;
 const old=syncEmployedVillageNpcs(room),row=old.villageNpcs.people.find(n=>n.id===npc.id);
 const archived=changeCrowLifecycle(old,{kind:'archive-crow-hero',id:npc.id,revision:old.state.revision}).room;
 if(!archived)return null;
 const next=saveAccess(archived,changeHeroAccess(archived.heroAccess,archived.heroCards,{kind:'assign-hero',id:npc.id,playerId:null}),archived.heroCards);
 if(!next)return null;
 const {employment,...former}=row;
 return record(editNpc(next,former),a,npc.id);
}
