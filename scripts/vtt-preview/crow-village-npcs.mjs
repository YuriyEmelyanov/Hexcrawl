// Permanent Crows inhabitants. No battle or hero object is a second identity:
// a registry row owns the name, profession, disclosure and NPC profile.
import {publicCrowsInstitutionSite,activeCrowVillage,crowHeroAtInstitution} from './crow-institution-visits.mjs';
import {controlsHero} from './hero-access.mjs';
import {getCrowOpponent} from './crow-opponents-catalog.mjs';
import {getHeroAvatarId,isHeroAvatarId} from './hero-identity.mjs';
import {nextPlaybackRevision} from './room.mjs';
import {crowConditionIds} from './crow-vitals.mjs';
import {villageHireChoices,syncEmployedVillageNpcs} from './crow-village-employment.mjs';
import {changeCrowSheet} from '../../src/vttHeroCards.ts';
import {isCrowsSettlementKind} from '../../src/crowsSettlements.ts';
const types={smithy:['Кузнец','blacksmith'],crypt:['Смотритель склепа','commoner'],shop:['Торговец','commoner'],inn:['Трактирщик','commoner'],temple:['Жрец','priest-power-2'],alchemyLab:['Алхимик','alchemist'],auctionHouse:['Аукционист','commoner'],barracks:['Старшина наёмников','warrior-sword-power-4'],beacon:['Хранитель маяка','torchbearer'],bookshop:['Книготорговец','sage-power-3'],enchanter:['Зачарователь','enchanter'],stable:['Конюх','commoner'],crowsGuild:['Старшина гильдии','guide']};
const english={smithy:'Blacksmith',crypt:'Crypt keeper',shop:'Merchant',inn:'Innkeeper',temple:'Priest',alchemyLab:'Alchemist',auctionHouse:'Auctioneer',barracks:'Mercenary captain',beacon:'Beacon keeper',bookshop:'Bookseller',enchanter:'Enchanter',stable:'Stable keeper',crowsGuild:'Guild steward'};
export const villageNpcTypes=Object.freeze(Object.keys(types));
const uuid=v=>typeof v==='string'&&/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(v);
const pointId=v=>uuid(v)||typeof v==='string'&&/^legacy:poi:[\w.,:-]{1,180}$/.test(v);
const txt=(v,n)=>typeof v==='string'&&v.length<=n;
const human=id=>getCrowOpponent(id)?.category==='human'?getCrowOpponent(id):undefined;
const validPortrait=id=>isHeroAvatarId(id)||!!human(id);
export const villageNpcPortrait=id=>isHeroAvatarId(id)?'/tokens/heroes/'+id+'.webp':human(id)?.token;
const idOf=p=>p.noteId??(p.visibilityKey?'legacy:'+p.visibilityKey:undefined);
const locator=p=>p.visibilityKey?.startsWith('poi:')?p.visibilityKey.slice(4,p.visibilityKey.lastIndexOf(':')):undefined;
const pointsOf=room=>new Map([...room.pois?.values()??[]].flat().filter(p=>pointId(idOf(p))).map(p=>[idOf(p),p]));
const locationOf=(room,p)=>publicCrowsInstitutionSite(room.authorSave?.map?.crowsSettlements,locator(p));
// Unplaced contacts keep their own identity and relationship without inventing
// a location. This reserved non-physical key is never sent as a guest point.
const UNPLACED='legacy:poi:unassigned';
const cleanName=v=>typeof v==='string'?v.trim().toLocaleLowerCase():'';
const villagePoints=(room,points)=>[...points].filter(([,p])=>locationOf(room,p)?.kind==='village'||isCrowsSettlementKind(p.icon?.match(/^\/poi\/v2\/land\/(\w+)\.svg$/)?.[1]));
function contactHome(room,card,points){
 const explicit=card.crow?.villageId;
 // A previously assigned ID, including an old pre-UUID visibility key, wins.
 // Do not guess a new home when that ID no longer identifies a live village.
 const villages=villagePoints(room,points);
 if(explicit){
  const exact=villages.filter(([id,p])=>id===explicit||p.visibilityKey&&'legacy:'+p.visibilityKey===explicit);
  return exact.length===1?exact[0][0]:undefined;
 }
 const map=room.authorSave?.map,legacy=cleanName(card.crow?.village);
 if(legacy){
  const named=villages.filter(([,p])=>{
   const key=locator(p),names=map?.editorNames?.[key]??map?.toponyms?.names?.['settlement:'+key?.slice(4)];
   return [p.authorFields?.name,names?.ru,names?.en].some(name=>cleanName(name)===legacy);
  });
  return named.length===1?named[0][0]:undefined;
 }
 const homes=villages.filter(([,p])=>map?.crowsSettlements?.byPoi?.[locator(p)]?.home===true);
 return homes.length===1?homes[0][0]:undefined;
}
const safeState=(v,depth=0)=>{
 if(depth>4)return false;
 if(typeof v==='number')return Number.isFinite(v)&&Math.abs(v)<=1e7;
 if(typeof v==='string')return v.length<=600;
 if(v===null||typeof v==='boolean')return true;
 if(Array.isArray(v))return v.length<=32&&v.every(x=>safeState(x,depth+1));
 return !!v&&typeof v==='object'&&Object.entries(v).length<=32&&Object.entries(v).every(([k,x])=>/^[a-zA-Z0-9_-]{1,48}$/.test(k)&&!['__proto__','constructor','prototype'].includes(k)&&safeState(x,depth+1));
};
const names=['Рен','Ива','Лис','Мира','Тала','Гарт','Нор','Орин','Кира','Вир','Ада','Род','Лана','Сай','Лея','Бран','Нира','Дара','Кель','Рута','Арен','Веста','Сен','Ирис'];
const namesEn=['Ren','Iva','Lis','Mira','Tala','Gart','Nor','Orin','Kira','Vir','Ada','Rod','Lana','Sai','Lea','Bran','Nira','Dara','Kel','Ruta','Aren','Vesta','Sen','Iris'];
const freshName=(id,rows)=>{
 const first=parseInt(id.slice(0,8),16)%names.length;
 for(let offset=0;offset<names.length;offset++){const i=(first+offset)%names.length;
  if(!rows.some(r=>r.name===names[i]))return {name:names[i],nameEn:namesEn[i]};}
 return {name:names[first]+' · '+id.slice(0,4),nameEn:namesEn[first]+' · '+id.slice(0,4)};
};
const defaults=(point,rows,type,name)=>{
 const id=crypto.randomUUID(),templateId=type?types[type][1]:'commoner';
 const profession=type?types[type][0]:'Житель';
 return {id,pointId:point,...(type&&{institution:type}),...(name?{name}:freshName(id,rows)),
  profession,professionEn:type?english[type]:'Resident',portraitId:type?templateId:getHeroAvatarId({id}),templateId,
  appearance:'',description:'',notes:'',goal:'',open:false,knownBy:[],manual:false};
};
// Validate persisted registry strictly, independently of current map points
// (removed POIs remain detached rather than silently reassigning identities).
export function readVillageNpcs(value){
 if(value===undefined)return undefined;
 if(!value||value.version!==1||!Array.isArray(value.people)||value.people.length>10000||!value.links||typeof value.links!=='object'||Array.isArray(value.links))throw Error('Invalid village NPC registry');
 const seen=new Set(),roles=new Set();
 const people=value.people.map(p=>{
  const role=p?.institution&&p.pointId+'/'+p.institution;
  if(!p||!uuid(p.id)||seen.has(p.id)||!pointId(p.pointId)||!txt(p.name,80)||!p.name.trim()||!human(p.templateId)||!validPortrait(p.portraitId)||
   !txt(p.profession,100)||!txt(p.appearance,4000)||!txt(p.description,4000)||!txt(p.notes,4000)||!txt(p.goal,4000)||
   typeof p.open!=='boolean'||typeof p.manual!=='boolean'||!Array.isArray(p.knownBy)||p.knownBy.length>256||!p.knownBy.every(uuid)||
   (p.locationKnownBy!==undefined&&(!Array.isArray(p.locationKnownBy)||p.locationKnownBy.length>256||!p.locationKnownBy.every(uuid)))||
   (p.institution!==undefined&&(!Object.hasOwn(types,p.institution)||roles.has(role)))||
   (p.formerInstitution!==undefined&&!Object.hasOwn(types,p.formerInstitution))||
   (p.battleState!==undefined&&(!p.battleState||!p.battleState.stats||typeof p.battleState.stats!=='object'||Array.isArray(p.battleState.stats)||!safeState(p.battleState.stats)||JSON.stringify(p.battleState.stats).length>4500||!Array.isArray(p.battleState.conditions)||p.battleState.conditions.length>32||new Set(p.battleState.conditions).size!==p.battleState.conditions.length||!p.battleState.conditions.every(x=>crowConditionIds.includes(x))))||
   (p.hiredOnce!==undefined&&p.hiredOnce!==true)||(p.prepaid!==undefined&&typeof p.prepaid!=='boolean')||(p.employment!==undefined&&(!p.hiredOnce||!p.employment||!uuid(p.employment.playerId)||!uuid(p.employment.payerId)||p.employment.requestId!==undefined&&!uuid(p.employment.requestId)))||
   (p.detached!==undefined&&p.detached!==true)||(p.nameEn!==undefined&&!txt(p.nameEn,80))||(p.professionEn!==undefined&&!txt(p.professionEn,100)))throw Error('Invalid village NPC');
  seen.add(p.id);if(role)roles.add(role);
  const {id,pointId:point,name,nameEn,profession,professionEn,portraitId,templateId,appearance,description,notes,goal,open,manual,knownBy,locationKnownBy,institution,formerInstitution,detached,battleState,hiredOnce,prepaid,employment}=p;
  return {id,pointId:point,name,...(nameEn&&{nameEn}),profession,...(professionEn&&{professionEn}),portraitId,templateId,appearance,description,notes,goal,open,manual,
   knownBy:[...new Set(knownBy)],...(locationKnownBy?.length&&{locationKnownBy:[...new Set(locationKnownBy)]}),...(hiredOnce&&{hiredOnce:true}),...(prepaid!==undefined&&{prepaid}),...(employment&&{employment:{playerId:employment.playerId,payerId:employment.payerId,...(employment.requestId&&{requestId:employment.requestId})}}),...(battleState&&{battleState}),...(institution&&{institution}),...(formerInstitution&&{formerInstitution}),...(detached&&{detached:true})};
 });
 const links=Object.fromEntries(Object.entries(value.links).map(([hero,npc])=>{if(!(uuid(hero)||typeof hero==='string'&&/:\d+$/.test(hero)&&uuid(hero.slice(0,hero.lastIndexOf(':'))))||!seen.has(npc))throw Error('Invalid village NPC link');return [hero,npc];}));
 return {version:1,people,links};
}
// Called on host transitions, including candidate creation, old saves,
// edits, reloads and hero assignment. Add exactly missing institution roles.
export function syncVillageNpcs(room){
 if(room.state?.mapMode!=='crows'||!room.authorSave?.map)return room;
 const registry=room.villageNpcs??{version:1,people:[],links:{}},points=pointsOf(room);
 let people=registry.people.map(row=>{
  const p=points.get(row.pointId),site=p&&locationOf(room,p);
  const {detached:oldDetached,...base}=row;
  const detached=!p;
  const removed=row.institution&&!site?.buildings.some(b=>b.type===row.institution);
  if(!removed&&Boolean(oldDetached)===detached)return row;
  const {institution,...former}=base;
  return removed?{...former,formerInstitution:institution,...(detached&&{detached:true})}:{...base,...(detached&&{detached:true})};
 });
 for(const [id,p] of points){
  const site=locationOf(room,p);
  for(const building of site?.buildings??[]){
   if(!Object.hasOwn(types,building.type)||people.some(r=>r.pointId===id&&r.institution===building.type))continue;
   people.push(defaults(id,people,building.type));
  }
 }
 const links={...registry.links};
 for(const card of room.heroCards??[]){
  const legacy=card.crow?.npc;
  if(links[card.id]||!txt(legacy,500)||!legacy.trim()||card.crow?.hirelingProfile)continue;
  const home=contactHome(room,card,points),row=defaults(home??UNPLACED,people,undefined,legacy.trim().slice(0,80));
  people.push(home?row:{...row,detached:true});links[card.id]=row.id;
 }
 // An unplaced migrated NPC may get a real location later when the original
 // hero's home is assigned, without allocating a new NPC or moving any
 // already-placed person. Shared contacts require unanimous resolved homes.
 people=people.map(row=>{
  if(row.pointId!==UNPLACED)return row;
  const cards=(room.heroCards??[]).filter(card=>!card.crow?.hirelingProfile&&links[card.id]===row.id);
  if(!cards.length)return row;
  const homes=cards.map(card=>contactHome(room,card,points));
  if(!homes[0]||!homes.every(home=>home===homes[0]))return row;
  const {detached:_,...placed}=row;
  return {...placed,pointId:homes[0]};
 });
 // Visit grants knowledge only to owners of heroes actually present; links
 // disclose the person to the hero owner but not to anyone else.
 const visit=room.dungeon?undefined:activeCrowVillage(room);
 people=people.map(row=>{
  const ids=new Set(row.knownBy),locations=new Set(row.locationKnownBy??[]);
  for(const player of room.heroAccess?.players??[]){
   const owned=(room.heroCards??[]).filter(card=>!card.archived&&controlsHero(room.heroAccess,card.id,player.id));
   const atSite=visit?.noteId===row.pointId&&owned.some(card=>crowHeroAtInstitution(room,card,visit));
   if(owned.some(card=>links[card.id]===row.id)||row.institution&&atSite)ids.add(player.id);
   if(atSite&&(ids.has(player.id)||row.open))locations.add(player.id);
  }
  return ids.size===row.knownBy.length&&locations.size===(row.locationKnownBy?.length??0)?row:{...row,knownBy:[...ids],...(locations.size&&{locationKnownBy:[...locations]})};
 });
 const next={version:1,people,links};
 return syncEmployedVillageNpcs(sameRegistry(registry,next)&&room.villageNpcs?room:{...room,villageNpcs:next});
}
const sameRegistry=(a,b)=>a.people.length===b.people.length&&a.people.every((p,i)=>p===b.people[i])&&JSON.stringify(a.links)===JSON.stringify(b.links);
export function projectVillageNpcs(room,master,playerId){
 const registry=room.villageNpcs;if(!registry||room.state.mapMode!=='crows')return [];
 const visit=room.dungeon?undefined:activeCrowVillage(room);
 return registry.people.filter(row=>master||row.open||playerId&&row.knownBy.includes(playerId)).map(row=>{
  const relationCards=(room.heroCards??[]).filter(card=>registry.links[card.id]===row.id&&(master||playerId&&controlsHero(room.heroAccess,card.id,playerId)));
  const relationships=relationCards.map(card=>({heroId:card.id,heroName:card.name,relationship:card.crow?.relationship??'',benefit:card.crow?.benefit??''}));
  if(master)return {...row,hired:!!row.employment,hireChoices:villageHireChoices(room,row),canDismiss:!!row.employment&&!room.dungeon&&visit?.noteId===row.pointId,visitBasis:visit?.id,portrait:villageNpcPortrait(row.portraitId),relationships,
    canInteract:visit?.noteId===row.pointId&&!row.detached};
  const {id,pointId,name,nameEn,profession,professionEn,appearance,description,institution,detached,portraitId}=row;
  return {id,...(pointId!==UNPLACED&&{pointId}),name,...(nameEn&&{nameEn}),profession,...(professionEn&&{professionEn}),appearance,description,
   ...(institution&&{institution}),...(detached&&{detached:true}),portrait:villageNpcPortrait(portraitId),
   relationships,hired:!!row.employment,controlled:!!row.employment&&row.employment.playerId===playerId,canInteract:!row.employment&&!!visit&&visit.noteId===pointId&&!detached&&(room.heroCards??[]).some(card=>playerId&&controlsHero(room.heroAccess,card.id,playerId)&&crowHeroAtInstitution(room,card,visit))};
 });
}
export function villageNpcLocationKnown(room,npcId,playerId){return !!playerId&&!!room.villageNpcs?.people.find(n=>n.id===npcId)?.locationKnownBy?.includes(playerId);}
export function villageNpcContact(room,card){
 const npcId=room.villageNpcs?.links?.[card.id],row=room.villageNpcs?.people.find(p=>p.id===npcId);
 return row?{id:row.id,name:row.name,...(row.pointId!==UNPLACED&&{pointId:row.pointId}),portrait:villageNpcPortrait(row.portraitId)}:undefined;
}
export function changeVillageNpc(room,action,master){
 if(!master||room.state.mapMode!=='crows'||action.revision!==room.state.revision)return null;
 const synced=syncVillageNpcs(room);if(!synced.villageNpcs)return null;
 const {people,links}=synced.villageNpcs,points=pointsOf(synced);
 const commit=(rows,bindings=links,cards=synced.heroCards)=>syncVillageNpcs({...synced,...(cards&&{heroCards:cards}),villageNpcs:{version:1,people:rows,links:bindings},state:nextPlaybackRevision(room.state)});
 if(action.op==='create'){
  if(!points.has(action.pointId)||!txt(action.name,80)||!action.name.trim()||!txt(action.profession,100)||!action.profession.trim()||
   action.templateId!==undefined&&!human(action.templateId)||action.portraitId!==undefined&&!validPortrait(action.portraitId))return null;
  const row={...defaults(action.pointId,people,undefined,action.name.trim()),profession:action.profession.trim(),manual:true,
   ...(action.templateId!==undefined&&{templateId:action.templateId}),...(action.portraitId!==undefined&&{portraitId:action.portraitId})};
  delete row.professionEn;
  return commit([...people,row]);
 }
 const row=people.find(p=>p.id===action.npcId);
 if(!row)return null;
 if(action.op==='edit'){
  const changes=action.changes;if(!changes||typeof changes!=='object'||Array.isArray(changes)||!Object.keys(changes).length||
   Object.keys(changes).some(k=>!['name','profession','appearance','description','notes','goal','portraitId','templateId','open'].includes(k)))return null;
  for(const [k,v] of Object.entries(changes)){
   if(k==='open'?typeof v!=='boolean':k==='portraitId'?!validPortrait(v):k==='templateId'?!human(v):
    !txt(v,k==='name'?80:k==='profession'?100:4000)||(['name','profession'].includes(k)&&!v.trim()))return null;
  }
  if(row.hiredOnce&&changes.templateId!==undefined&&changes.templateId!==row.templateId)return null;
  const edited={...row,...changes};
  if(changes.templateId!==undefined&&changes.templateId!==row.templateId)delete edited.battleState;
  if(Object.hasOwn(changes,'name'))delete edited.nameEn;
  if(Object.hasOwn(changes,'profession'))delete edited.professionEn;
  const renamed=row.employment&&changes.name!==undefined?{...synced,heroCards:synced.heroCards.map(c=>c.id===row.id?{...c,name:changes.name,revision:c.revision+1}:c)}:synced;
  return syncVillageNpcs({...renamed,villageNpcs:{version:1,people:people.map(p=>p===row?edited:p),links},state:nextPlaybackRevision(room.state)});
 }
 if(action.op==='link'||action.op==='relation'){
  const card=(synced.heroCards??[]).find(c=>c.id===action.heroId&&c.crow&&!c.archived&&!c.crow.hirelingProfile);
  if(!card||action.op==='relation'&&links[card.id]!==row.id)return null;
  const fields=['relationship','benefit'].filter(field=>Object.hasOwn(action,field));
  if(action.op==='relation'&&!fields.length||fields.some(field=>!txt(action[field],500)))return null;
  const values=Object.fromEntries(fields.filter(field=>card.crow[field]!==action[field]).map(field=>['crow.'+field,action[field]]));
  const relinking=action.op==='link'&&links[card.id]!==row.id;
  if(relinking&&card.crow.npc!==row.name)values['crow.npc']=row.name;
  if(!relinking&&!Object.keys(values).length)return synced;
  // Reuse the normal Crow card validator and revision/undo ledger. Only
  // explicitly changed relationship fields lose their generation provenance.
  const cards=Object.keys(values).length?changeCrowSheet(synced.heroCards,{id:card.id,cardRevision:card.revision,requestId:crypto.randomUUID(),crowChange:{values,positions:{}}},'master',()=>true):synced.heroCards;
  if(!cards)return null;
  return commit(people,relinking?{...links,[card.id]:row.id}:links,cards);
 }
 return null;
}

export function villageNpcHeroProjection(room,card){const row=room.villageNpcs?.people.find(n=>n.id===card.id&&n.employment);const contact=villageNpcContact(room,card);return {...card,...(contact&&{villageNpcContact:contact}),...(row&&{villageNpcPortrait:villageNpcPortrait(row.portraitId)})};}
