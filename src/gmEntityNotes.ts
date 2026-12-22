import {poiNameLocators} from './manualPois.ts';
import {hexKey} from './regionGrowth.ts';
import type {MapSnapshot} from './regionDocument.ts';

export type GmEntityNoteOwner = 'world' | `realm:${number}` | `region:${number}` | `hex:${number},${number}` | `poi:${string}`;
export type GmEntityNotes = Partial<Record<GmEntityNoteOwner, string>>;
export type GmNoteTarget = Exclude<GmEntityNoteOwner,`poi:${string}`> | {pointLocator:string};
export const gmEntityNoteLimit = 12_000;
const own = (value:object,key:string) => Object.prototype.hasOwnProperty.call(value,key);
export const gmNotePointId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

type NotesMap = Pick<MapSnapshot,'regions'|'kingdoms'|'hexTerrainByKey'|'waterPoiByKey'|'vttPoiSourceIds'|'gmNotesByHexKey'|'gmEntityNotes'|'gmEntityNotePoiIds'>;
const pointIdFor = (map:NotesMap, locator:string) => map.gmEntityNotePoiIds?.[locator] ?? map.vttPoiSourceIds?.[locator];
const pointOwner = (id:string):GmEntityNoteOwner => `poi:${id}`;

export function noteOwnerFor(map: NotesMap, target:GmNoteTarget):GmEntityNoteOwner|undefined {
  if(typeof target==='string')return target;
  const id=pointIdFor(map,target.pointLocator);
  return id ? pointOwner(id) : undefined;
}

export function readGmNote(map:NotesMap,target:GmNoteTarget) {
  const owner=noteOwnerFor(map,target);
  if(owner && map.gmEntityNotes && own(map.gmEntityNotes,owner))return map.gmEntityNotes[owner] ?? '';
  // Only Hex inherits legacy data. In particular writing a private Point note
  // must not replace the independently grantable old description.
  return owner?.startsWith('hex:') ? map.gmNotesByHexKey[owner.slice(4)] ?? '' : '';
}

export function writeGmNote(map:MapSnapshot,target:GmNoteTarget,value:string):MapSnapshot {
  if(value.length>gmEntityNoteLimit || readGmNote(map,target)===value)return map;
  let owner=noteOwnerFor(map,target);
  if(typeof target==='object'){
    if(!poiNameLocators(map).has(target.pointLocator))return map;
    if(!owner){
      const privateId=crypto.randomUUID();
      map={...map,gmEntityNotePoiIds:{...map.gmEntityNotePoiIds,[target.pointLocator]:privateId}};
      owner=pointOwner(privateId);
    }
  }
  if(!owner)return map;
  // A single field edit should not enumerate every POI and hex in a world.
  if(typeof target==='string' && target!=='world') {
    const [kind,identity]=target.split(':');
    if(kind==='realm' && !(map.kingdoms??[]).some(realm=>realm.id===Number(identity)))return map;
    if(kind==='region' && !map.regions.some(region=>region.id===Number(identity)))return map;
    if(kind==='hex' && !map.hexTerrainByKey.has(identity) &&
      !map.regions.some(region=>region.hexes.some(hex=>hexKey(hex)===identity)))return map;
  }
  return {...map,gmEntityNotes:{...map.gmEntityNotes,[owner]:value}};
}

export function liveGmNoteOwners(map:NotesMap):Set<GmEntityNoteOwner> {
  const owners=new Set<GmEntityNoteOwner>(['world']);
  for(const realm of map.kingdoms??[])owners.add(`realm:${realm.id}`);
  for(const region of map.regions){
    owners.add(`region:${region.id}`);
    for(const cell of region.hexes)owners.add(`hex:${hexKey(cell)}` as GmEntityNoteOwner);
  }
  for(const key of map.hexTerrainByKey.keys())owners.add(`hex:${key}` as GmEntityNoteOwner);
  for(const locator of poiNameLocators(map)){
    const id=pointIdFor(map,locator);
    if(id)owners.add(pointOwner(id));
  }
  return owners;
}

export function validGmNoteLayers(map:NotesMap):boolean {
  const aliases=map.gmEntityNotePoiIds;
  const notes=map.gmEntityNotes;
  const record=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
  if(aliases!==undefined){
    if(!record(aliases))return false;
    const locators=poiNameLocators(map),used=new Set(Object.values(map.vttPoiSourceIds??{}));
    for(const [locator,id] of Object.entries(aliases)){
      if(!locators.has(locator)||typeof id!=='string'||!gmNotePointId.test(id)||used.has(id))return false;
      used.add(id);
    }
  }
  if(notes===undefined)return aliases===undefined||Object.keys(aliases).length===0;
  if(!record(notes))return false;
  const owners=liveGmNoteOwners(map);
  return Object.entries(notes).every(([owner,text])=>owners.has(owner as GmEntityNoteOwner)&&typeof text==='string'&&text.length<=gmEntityNoteLimit)
    && Object.values(aliases??{}).every(id=>own(notes,pointOwner(id)));
}

export function retainGmNotes(source:MapSnapshot,destination:MapSnapshot,moves:ReadonlyMap<string,string|null>=new Map(),
  replacedRegions:ReadonlySet<number>=new Set(),replacedRealms:ReadonlySet<number>=new Set()):MapSnapshot {
  if(!source.gmEntityNotes&&!destination.gmEntityNotes&&!source.gmEntityNotePoiIds&&!destination.gmEntityNotePoiIds)return destination;
  const locators=poiNameLocators(destination), aliases:Record<string,string>={};
  const removed=new Set<GmEntityNoteOwner>();
  const regionOf=(locator:string)=>locator.startsWith('poi:')?Number(locator.split(':')[1]):undefined;
  for(const locator of poiNameLocators(source)){
    const sourceRegion=regionOf(locator);
    const target=moves.has(locator)?moves.get(locator):locator;
    const id=pointIdFor(source,locator);
    if(!target||!locators.has(target)||(sourceRegion!==undefined&&replacedRegions.has(sourceRegion))){
      if(id)removed.add(pointOwner(id));
      continue;
    }
    const privateId=source.gmEntityNotePoiIds?.[locator];
    if(privateId)aliases[target]=privateId;
  }
  for(const region of replacedRegions)removed.add(`region:${region}`);
  for(const realm of replacedRealms)removed.add(`realm:${realm}`);
  const result={...destination,gmEntityNotePoiIds:Object.keys(aliases).length?aliases:undefined};
  const owners=liveGmNoteOwners(result);
  const kept=Object.fromEntries(Object.entries(source.gmEntityNotes??{}).filter(([owner])=>
    owners.has(owner as GmEntityNoteOwner)&&!removed.has(owner as GmEntityNoteOwner))) as GmEntityNotes;
  result.gmEntityNotes=Object.keys(kept).length?kept:undefined;
  return result;
}
