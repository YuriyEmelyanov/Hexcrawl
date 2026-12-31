// PT3 Character Booklet p.6: one award at return, divided by players.
// This ledger is internal to the GM room, not a second manual journal.
import {activeCrowVillage} from './crow-institution-visits.mjs';
import {crowPT3BaseItemById} from './crow-pt3-base-items.mjs';
import {nextPlaybackRevision} from './room.mjs';
import {appendCrowRestEvent} from './crow-rest-chat.mjs';
import {emptyExpedition} from './expedition.mjs';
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
const homeHex=r=>r.state.position&&(r.pois?.get(`${r.state.position.q},${r.state.position.r}`)??[]).some(p=>homePoint(r,p));
const homeVisit=r=>{const v=activeCrowVillage(r);return v?.site.kind==='village'&&homePoint(r,v.point)?v:undefined;};
const eligibleHero=(r,id)=>party(r).some(c=>c.id===id);
const quantity=(r,id)=>entries(r).filter(x=>x.xpFindId===id).reduce((a,x)=>a+x.quantity,0);
const store=(r,records)=>({...r,expedition:{...(r.expedition??emptyExpedition()),returnXp:{version:1,lots:records}}});
const monsterPart=x=>x.gear?.itemId==='crow-pt3-item-creature-part'||(x.gear?.itemId?.startsWith('crow-pt3-item-creature-part-')&&x.gear.itemId!=='crow-pt3-item-creature-part-animal')||/^(?:corpse:|monster part|creature part|часть чудовища|часть существа|тело )/i.test(x.treasureFind?.en??x.name);
const monetary=x=>int(x.treasureFind?.value)?x.treasureFind.value:int(crowPT3BaseItemById(x.gear?.itemId)?.price)?crowPT3BaseItemById(x.gear?.itemId).price:null;
const valueCents=x=>{const v=monetary(x);if(v===null)return null;const turn=x.dungeonFind?.greedEligibility==='first'?x.dungeonFind.turn:0;return v*(turn>=1&&turn<=3?140-turn*10:100);};
export function validReturnXp(x){return x?.version===1&&Array.isArray(x.lots)&&x.lots.length<=5000&&x.lots.every(l=>uuid(l.id)&&label(l.name)&&(l.nameEn===undefined||label(l.nameEn))&&int(l.quantity,10000)&&l.quantity>0&&int(l.settled??0,l.quantity)&&int(l.spent,l.quantity-(l.settled??0))&&['treasure','dungeon','manual'].includes(l.source)&&(l.unitCents===null||int(l.unitCents,13000000000))&&['awaiting-departure','pending','awarded','excluded'].includes(l.state))&&new Set(x.lots.map(l=>l.id)).size===x.lots.length;}
// All authoritative actions flow through the room reducer. Tag newly recovered
// physical lots once, and retain known consumption even after a row reaches 0.
export function trackReturnXp(before,after,action){
 if(!after||after===before||after.state.mapMode!=='crows'||!after.inventory||!before.state.position||action.kind==='crow-return-xp')return after;
 if(homeHex(before)&&!homeHex(after)&&lots(after).some(l=>l.state==='awaiting-departure'))after=store(after,lots(after).map(l=>l.state==='awaiting-departure'?{...l,state:'pending'}:l));
 if(after.inventory===before.inventory)return after;
 const oldIds=new Set(entries(before).map(r=>r.id));const previouslyPacked=new Set((before.expedition?.treasures??[]).flatMap(r=>r.items.filter(x=>x.status==='packed').map(x=>x.id)));const newlyPacked=new Map((after.expedition?.treasures??[]).flatMap(r=>r.items.filter(x=>x.status==='packed'&&!previouslyPacked.has(x.id)).map(x=>[x.id,r.source])));let records=lots(after),changed=false;const known=new Set(records.map(l=>l.id));
 const map=entries(after).map(row=>{
  if(oldIds.has(row.id)||row.xpFindId||!row.quantity||known.has(row.id)||!eligibleHero(after,row.holder)||monsterPart(row)||row.treasureFind?.exchange)return row;
  const source=row.treasureFind&&newlyPacked.has(row.treasureFind.id)?'treasure':action.kind==='inventory-add'&&row.dungeonFind?'dungeon':action.kind==='inventory-add'?'manual':undefined;
  const atHome=homeHex(before),preplanned=atHome&&source==='treasure'&&newlyPacked.get(row.treasureFind.id)?.startsWith('scout:');
  if(!source||atHome&&!preplanned||records.length>=5000)return row;
  const base=crowPT3BaseItemById(row.gear?.itemId);const name=row.treasureFind?.ru??base?.ru??row.name,nameEn=row.treasureFind?.en??base?.en??row.name;
  if(!label(name))return row;
  records=[...records,{id:row.id,name,...(label(nameEn)&&{nameEn}),quantity:row.quantity,spent:0,source,unitCents:valueCents(row),state:preplanned?'awaiting-departure':'pending'}];known.add(row.id);changed=true;return {...row,xpFindId:row.id};
 });
 if(changed)after={...after,inventory:{...after.inventory,entries:map}};
 // A transfer/split preserves the lot ID and total quantity. Only explicit
 // consumption, sale or mechanically consumed supplies count as expended.
 const consumption=['inventory-spend','crow-institution-sale','crow-activate-item','crow-combat-action','battle-opponent-action'].includes(action.kind)||action.kind==='expedition'&&/rest|camp|craft|repair|consume|provision/.test(action.op??'');
 if(consumption){records=records.map(l=>{if(l.state!=='pending')return l;const diff=Math.max(0,quantity(before,l.id)-quantity(after,l.id));if(!diff)return l;changed=true;return {...l,spent:Math.min(l.quantity-(l.settled??0),l.spent+diff)};});}
 return changed?store(after,records):after;
}
function atHomeRows(r,l,visit){const ids=new Set(party(r).map(c=>c.id));const stashes=new Set((r.expedition?.stores??[]).filter(s=>here(s.location,visit.position)).map(s=>s.id));const hasLocalCargo=x=>!(r.roster?.cargo??[]).some(load=>{if(load.entryId!==x.id)return false;const carrier=load.petId?r.roster?.pets?.find(p=>p.id===load.petId):r.roster?.vehicles?.find(v=>v.id===load.vehicleId);if(!carrier)return true;if(carrier.stashId)return !stashes.has(carrier.stashId);const owner=carrier.heroId??carrier.ownerId;return owner&&!ids.has(owner);});return entries(r).filter(x=>x.xpFindId===l.id&&(ids.has(x.holder)||stashes.has(x.holder))&&hasLocalCargo(x));}
function delivered(r,l,visit){return Math.min(l.quantity-(l.settled??0),l.spent+atHomeRows(r,l,visit).reduce((a,x)=>a+x.quantity,0));}
export function returnXpView(room){const v=homeVisit(room);if(!v||room.dungeon)return undefined;const heroes=party(room),denominator=new Set(heroes.map(c=>players(room)[c.id]??c.id)).size;if(!denominator)return undefined;
 const rows=lots(room).filter(l=>l.state==='pending').map(l=>({...l,delivered:delivered(room,l,v)})).filter(l=>l.delivered>0).map(l=>({id:l.id,name:l.name,nameEn:l.nameEn,quantity:l.delivered,unitCents:l.unitCents,selected:l.unitCents!==null&&l.source!=='manual',source:l.source,consumed:l.spent}));
 if(!rows.length)return undefined;
 return {visitId:v.id,heroes:heroes.map(({id,name})=>({id,name})),playerCount:denominator,rows,defaultTotalCents:rows.reduce((s,l)=>s+(l.selected?l.unitCents*l.quantity:0),0)};
}
export function confirmReturnXp(room,action,master){
 if(!master||action.revision!==room.state.revision||room.expedition?.procedure?.rest&&room.expedition.procedure.rest.phase!=='draft')return null;
 const view=returnXpView(room);if(!view||action.visitId!==view.visitId||!Array.isArray(action.rows)||action.rows.length!==view.rows.length)return null;
 const decisions=new Map();for(const d of action.rows){if(!uuid(d?.id)||typeof d.include!=='boolean'||(d.include&&!int(d.unitCents,13000000000))||decisions.has(d.id))return null;decisions.set(d.id,d);}
 let total=0;for(const row of view.rows){const d=decisions.get(row.id);if(!d)return null;if(d.include){total+=d.unitCents*row.quantity;if(!Number.isSafeInteger(total))return null;}}
 const xp=Math.floor(total/100/view.playerCount);const recipients=new Set(view.heroes.map(h=>h.id));if(!int(xp,Number.MAX_SAFE_INTEGER)||room.heroCards.some(c=>recipients.has(c.id)&&(!int(c.crow.xp??0,Number.MAX_SAFE_INTEGER-xp)||!int(c.revision,Number.MAX_SAFE_INTEGER-1))))return null;
 const visit=homeVisit(room),retired=new Set(lots(room).flatMap(l=>decisions.has(l.id)?atHomeRows(room,l,visit).map(x=>x.id):[]));
 let next=store({...room,inventory:{...room.inventory,entries:entries(room).map(x=>{if(!retired.has(x.id))return x;const {xpFindId,...rest}=x;return rest;})},heroCards:room.heroCards.map(c=>recipients.has(c.id)&&xp?{...c,revision:c.revision+1,crow:{...c.crow,xp:(c.crow.xp??0)+xp}}:c),state:nextPlaybackRevision(room.state)},lots(room).map(l=>{if(!decisions.has(l.id))return l;const settled=(l.settled??0)+view.rows.find(x=>x.id===l.id).quantity;return {...l,settled,spent:0,state:settled>=l.quantity?(decisions.get(l.id).include?'awarded':'excluded'):'pending'};}));
 return xp?appendCrowRestEvent(next,{kind:'encounter',visibility:'public',text:{ru:`Добыча: ${(total/100).toLocaleString('ru-RU')} зм · +${xp} XP каждому`,en:`Recovered loot: ${total/100} gc · +${xp} XP each`}}):next;
}
