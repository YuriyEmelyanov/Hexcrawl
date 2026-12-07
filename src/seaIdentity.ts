import {compareWaterHexes, parseWaterHex, waterComponents, waterNeighbors, type WaterTerrain, WaterEditError} from './manualWater.ts';

/** SEA01: each sea owns a connected set, including inside a shared ocean. */
export type SeaRecord = {id:number;hexKeys:string[]};
export type SeaIdentity = {seas:SeaRecord[];nextSeaId:number};
export type SeaChoices = {seaSplitKeep?:Record<string,string>};
export type SeaChoice = {type:'split';key:string;seaId:number;allowed:string[];value:string;required:boolean};
type Names = Record<string,{ru:string;en:string}>;
type SeaMap = {hexTerrainByKey:ReadonlyMap<string,WaterTerrain>;seas?:SeaRecord[];nextSeaId?:number;editorNames?:Names};
const fail=(code:string,...details:string[]):never=>{throw new WaterEditError('sea_'+code,...details);};
const components=(terrain:ReadonlyMap<string,WaterTerrain>)=>waterComponents([...terrain].filter(([,v])=>v.terrainOverride==='sea').map(([k])=>k));

/** Metadata-only legacy migration: never normalize terrain or draw random values. */
export function migrateSeas(terrain:ReadonlyMap<string,WaterTerrain>):SeaIdentity {
  const seas=components(terrain).map((hexKeys,i)=>({id:i+1,hexKeys}));
  return {seas,nextSeaId:seas.length+1};
}

/** Membership is an exact partition of sea terrain. Each named part is connected. */
export function validateSeaIdentity(terrain:ReadonlyMap<string,WaterTerrain>,seas:unknown,nextSeaId:unknown):asserts seas is SeaRecord[] {
  const records=Array.isArray(seas)?seas:fail('registry');
  const ids=new Set<number>(),members=new Set<string>();
  for(const [i,value]of records.entries()){
    if(!value||typeof value!=='object'||Array.isArray(value))fail('record',String(i));
    const {id,hexKeys}=value as SeaRecord;
    if(!Number.isSafeInteger(id)||id<1||ids.has(id))fail('id',String(i));ids.add(id);
    if(!Array.isArray(hexKeys)||!hexKeys.length)fail('members',String(id));
    for(const k of hexKeys){
      if(typeof k!=='string')fail('coordinate',String(id));parseWaterHex(k);
      if(members.has(k)||terrain.get(k)?.terrainOverride!=='sea')fail('member',String(id),k);members.add(k);
    }
    if(waterComponents(hexKeys).length!==1)fail('component',String(id));
  }
  for(const [key,cell] of terrain)if(cell.terrainOverride==='sea'&&!members.has(key))fail('coverage');
  if(!Number.isSafeInteger(nextSeaId)||(nextSeaId as number)<1||[...ids].some(id=>id>=(nextSeaId as number)))fail('counter');
}

/** Only genuinely absent legacy metadata may be migrated, never a broken registry. */
export function withLegacySeas<T extends SeaMap>(map:T):T & SeaIdentity {
  if(map.seas===undefined&&map.nextSeaId===undefined)return {...map,...migrateSeas(map.hexTerrainByKey)};
  validateSeaIdentity(map.hexTerrainByKey,map.seas,map.nextSeaId);
  return map as T & SeaIdentity;
}

function seaOwners(seas: readonly SeaRecord[]) {
  return new Map(seas.flatMap(sea => sea.hexKeys.map(key => [key, sea.id] as const)));
}

function mostSides(sides: ReadonlyMap<number, number>) {
  return [...sides].sort(([idA, sidesA], [idB, sidesB]) => sidesB - sidesA || idA - idB)[0]?.[0];
}

function ownerWithMostSides(keys: Iterable<string>, owners: ReadonlyMap<string, number>) {
  const sides = new Map<number, number>();
  for (const key of keys) for (const neighbor of waterNeighbors(key)) {
    const id = owners.get(neighbor);
    if (id !== undefined) sides.set(id, (sides.get(id) ?? 0) + 1);
  }
  return mostSides(sides);
}

export function coastalSeaSource(owners: ReadonlyMap<string, number>, anchorKey: string) {
  return ownerWithMostSides([anchorKey], owners);
}

/** A coastal turn extends one source through new water, with no reassignment or allocation. */
export function extendCoastalSea(before: SeaMap, terrain: ReadonlyMap<string, WaterTerrain>, sourceId: number): SeaIdentity | null {
  const old = withLegacySeas(before);
  const source = old.seas.find(sea => sea.id === sourceId);
  if (!source) return null;
  const owners = seaOwners(old.seas);
  for (const key of owners.keys()) if (terrain.get(key)?.terrainOverride !== 'sea') return null;
  const newKeys = [...terrain].filter(([key, cell]) => cell.terrainOverride === 'sea' && !owners.has(key))
    .map(([key]) => key);
  const hexKeys = [...source.hexKeys, ...newKeys].sort(compareWaterHexes);
  if (!newKeys.length || waterComponents(hexKeys).length !== 1) return null;
  return {
    seas: old.seas.map(sea => sea.id === sourceId ? {...sea, hexKeys} : sea),
    nextSeaId: old.nextSeaId
  };
}

/** Keep existing sea memberships and assign each connected patch of new
 * water to the lowest ID it touches. */
function seaParts(before: SeaMap & SeaIdentity, terrain: ReadonlyMap<string, WaterTerrain>): string[][] {
  const owners = seaOwners(before.seas);
  const groups = new Map<number, string[]>();
  const fresh = [];
  for (const [key, cell] of terrain) {
    if (cell.terrainOverride !== 'sea') continue;
    const owner = owners.get(key);
    if (owner === undefined) {
      fresh.push(key);
    } else {
      const group = groups.get(owner) ?? [];
      group.push(key);
      groups.set(owner, group);
    }
  }
  const unowned: string[][] = [];
  for (const patch of waterComponents(fresh)) {
    let owner = Infinity;
    for (const key of patch) {
      for (const neighbor of waterNeighbors(key)) {
        const adjacentOwner = owners.get(neighbor);
        if (adjacentOwner !== undefined && terrain.get(neighbor)?.terrainOverride === 'sea') {
          owner = Math.min(owner, adjacentOwner);
        }
      }
    }
    const group = groups.get(owner);
    if (group) group.push(...patch);
    else unowned.push(patch);
  }
  return [...unowned, ...[...groups.values()].flatMap(waterComponents)]
    .sort((a,b) => compareWaterHexes(a[0], b[0]));
}

/** Assign split heirs before allocating new sea IDs in coordinate order. */
export function prepareSeaIdentity(before:SeaMap,terrain:ReadonlyMap<string,WaterTerrain>,answers:SeaChoices={}) {
  const old=withLegacySeas(before),parts=seaParts(old,terrain),partSets=parts.map(c=>new Set(c));
  const named=(id:number)=>!!old.editorNames?.[`sea:${id}`];
  const heirs=new Map<number,string>(),choices:SeaChoice[]=[],unresolved:SeaChoice[]=[];
  for(const sea of [...old.seas].sort((a,b)=>a.id-b.id)){
    const counts=partSets.map(set=>sea.hexKeys.reduce((n,k)=>n+Number(set.has(k)),0));
    const indices=parts.map((_,i)=>i).filter(i=>counts[i]>0);
    if(!indices.length)continue;
    let chosen=indices[0];
    if(indices.length>1){
      chosen=[...indices].sort((a,b)=>counts[b]-counts[a]||compareWaterHexes(parts[a][0],parts[b][0]))[0];
      const key=String(sea.id),explicit=answers.seaSplitKeep?.[key],allowed=indices.map(i=>parts[i][0]);
      if(explicit!==undefined&&!allowed.includes(explicit))fail('split_choice',key);
      const value=explicit??parts[chosen][0];chosen=parts.findIndex(c=>c[0]===value);
      const choice:SeaChoice={type:'split',key,seaId:sea.id,allowed,value,required:named(sea.id)};
      choices.push(choice);if(choice.required&&explicit===undefined)unresolved.push(choice);
    }
    heirs.set(sea.id,parts[chosen][0]);
  }
  let nextSeaId=old.nextSeaId;
  const seas=parts.map(hexKeys=>{
    const key=hexKeys[0],ids=[...heirs].filter(([,k])=>k===key).map(([id])=>id).sort((a,b)=>a-b);
    let id=ids[0];
    if(!ids.length){if(nextSeaId>=Number.MAX_SAFE_INTEGER)fail('overflow');id=nextSeaId++;}
    return {id,hexKeys};
  }).sort((a,b)=>a.id-b.id);
  for(const key of Object.keys(answers.seaSplitKeep??{}))if(!choices.some(c=>c.key===key))fail('split_choice',key);
  const live=new Set(seas.map(s=>s.id)),removedSeaIds=old.seas.filter(s=>!live.has(s.id)).map(s=>s.id).sort((a,b)=>a-b);
  return {seas,nextSeaId,choices,unresolved,removedSeaIds};
}
