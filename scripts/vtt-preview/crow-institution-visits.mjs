import {overviewNow,contextualShown} from './connected-overview-room.mjs';
import {CROWS_BUILDINGS,institutionSite} from '../../src/crowsSettlements.ts';
export function publicCrowsInstitutionSite(layer,locator){
 const site=institutionSite(layer,locator);
 if(!site)return undefined;
 return {kind:site.kind,prosperity:site.prosperity,buildings:site.buildings.map(({type,level})=>({type,level,ru:CROWS_BUILDINGS[type].ru,en:CROWS_BUILDINGS[type].en}))};
}
const samePosition=(a,b)=>a&&b&&a.q===b.q&&a.r===b.r;
const locatorOf=point=>point.visibilityKey?.startsWith('poi:')?point.visibilityKey.slice(4,point.visibilityKey.lastIndexOf(':')):undefined;
const noteIdOf=point=>point.noteId??(point.visibilityKey?'legacy:'+point.visibilityKey:undefined);
export function villageVisitChoices(room){
 if(room.state.mapMode!=='crows'||!room.state.position)return [];
 return (room.pois?.get(`${room.state.position.q},${room.state.position.r}`)??[]).flatMap(point=>{
 if(room.visibilityOverrides?.[point.visibilityKey]==='hide'||room.visibilityOverrides?.['hex:'+point.q+','+point.r]==='hide')return [];
 const override=room.visibilityOverrides?.[point.visibilityKey];
 if(override!=='pin'&&!(override==='show'&&contextualShown(room,point.visibilityKey))&&
 !(room.overview?overviewNow(room).pois.some(p=>p.visibilityKey===point.visibilityKey):['passage','landmark'].includes(point.discovery)))return [];
 const locator=locatorOf(point),noteId=noteIdOf(point),site=publicCrowsInstitutionSite(room.authorSave?.map?.crowsSettlements,locator);
 if(!noteId||!site||site.kind!=='village'&&!site.buildings.length)return [];
 return [{noteId,locator,site,point}];
 });
}
export function activeCrowVillage(room){
 const visit=room.villageVisit;
 if(!visit||!(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(visit.id??''))||!samePosition(visit.position,room.state.position))return undefined;
 const choice=villageVisitChoices(room).find(c=>c.noteId===visit.noteId&&c.locator===visit.locator);
 return choice&&{...visit,site:choice.site,point:choice.point};
}
export function reconcileVillageVisit(room){return room.villageVisit&&!activeCrowVillage(room)?{...room,villageVisit:undefined}:room;}

// Selecting the initial position inside a village starts there, not outside
// its gate. Subsequent movement/relocation never calls this initializer.
export function enterStartingCrowVillage(room){
 if(room.state.mapMode!=='crows'||!room.state.position||room.villageVisit||room.dungeon)return room;
 const villages=villageVisitChoices(room).filter(c=>c.site.kind==='village');
 const homes=villages.filter(c=>room.authorSave?.map?.crowsSettlements?.byPoi?.[c.locator]?.home===true);
 const choice=villages.length===1?villages[0]:homes.length===1?homes[0]:undefined;
 if(!choice)return room; // never guess between multiple equally valid villages or disclose hidden POIs.
 return {...room,villageVisit:{id:crypto.randomUUID(),locator:choice.locator,noteId:choice.noteId,position:{...room.state.position}}};
}

// A Crow may trade while in the travelling party OR while staying at its
// own home in the visited village. New heroes intentionally begin at home
// (away:true); do not force a party membership change to access their town.
export function crowHeroAtInstitution(room,hero,visit=activeCrowVillage(room)){
 if(!visit||!hero?.crow||hero.archived)return false;
 if(!room.expedition?.profiles?.find(p=>p.id===hero.id)?.away)return true;
 if(visit.site.kind!=='village')return false;
 const home=room.expedition?.stores?.find(s=>s.home&&s.owner===hero.id);
 if(home?.location&&!samePosition(home.location,visit.position))return false;
 if(hero.crow.villageId)return hero.crow.villageId===visit.noteId;
 // Legacy/home-without-name hero: the home stash is pinned physically on
 // first creation; use it only if this hex has a single visible village.
 return Boolean(home?.location&&samePosition(home.location,visit.position)&&villageVisitChoices(room).filter(c=>c.site.kind==='village').length===1);
}
