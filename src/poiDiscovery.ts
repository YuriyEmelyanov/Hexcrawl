import type {Discovery} from './knaveClassic.ts';
import type {GenerationMode} from './modes/kingdoms.ts';
import {hasCentralPoi, poiNameLocators} from './manualPois.ts';
import type {MapSnapshot} from './regionDocument.ts';
import {hexKey} from './regionGrowth.ts';

export type DiscoveryMap = Record<string, Discovery>;

// Passage and exploration percentages. The remaining probability is interaction.
const weights: Record<string, readonly [number, number]> = {
  'capital': [100, 0],
  'city': [100, 0],
  'town': [100, 0],
  'village': [100, 0],
  'castle': [100, 0],
  'fort': [100, 0],
  'stronghold': [100, 0],
  'tower': [100, 0],
  'farm': [85, 15],
  'pasture': [90, 10],
  'tavern': [95, 5],
  'mill': [90, 10],
  'monastery': [80, 20],
  'sawmill': [80, 20],
  'brewery': [75, 25],
  'distillery': [65, 35],
  'stone_quarry': [80, 20],
  'quarry': [85, 15],
  'camp': [45, 55],
  'hut': [35, 65],
  'apiary': [30, 70],
  'graveyard': [55, 45],
  'obelisk': [90, 10],
  'statue': [70, 30],
  'structure': [60, 40],
  'natural_place': [45, 55],
  'mine': [0, 80],
  'cave': [0, 65],
  'dungeon': [0, 40],
  'lair': [0, 55],
  'ruins': [50, 40],
  'holy_place': [35, 50],
  'cursed_place': [20, 50],
  'portal': [20, 35],
  'water:whirlpool': [80, 20],
  'water:rocks': [90, 10],
  'water:underwater_cave': [0, 30],
  'water:underwater_ruins': [0, 45],
  'water:lair': [0, 35],
  'water:shipwreck': [40, 45],
  'none': [35, 55],
};

export function discoveryForRoll(kind: string, roll: number): Discovery {
  const [passage, exploration] = weights[kind] ?? weights.none;
  if (roll < passage) return 'passage';
  if (roll < passage + exploration) return 'exploration';
  return 'interaction';
}

export function assignDiscovery(kind: string, seed: number, owner: string): Discovery {
  let hash = seed ^ 2166136261;
  for (const character of owner) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return discoveryForRoll(kind, (hash >>> 0) % 100);
}

export function reconcilePoiMetadata(before: MapSnapshot, after: MapSnapshot, moves: ReadonlyMap<string,string|null> = new Map(), creationMode?: GenerationMode): MapSnapshot {
  const previous = poiNameLocators(before);
  const live = poiNameLocators(after);
  const values: DiscoveryMap = {};
  const sourceIds: Record<string,string> = {};
  const moved = new Map([...moves].map(([from,to]) => [to, from]));
  const placeDescriptions: Record<string, string> = {};
  const regions = new Map(after.regions.map(region => [region.id, region]));
  for (const owner of live) {
    const source = moved.get(owner) ?? owner;
    const existed = previous.has(source);
    const identity = existed ? before.vttPoiSourceIds?.[source] : undefined;
    const id = identity ?? ((!existed && creationMode !== undefined) &&
      typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : undefined);
    if (id) {
      sourceIds[owner] = id;
      const description = after.vttPoiDescriptionsById?.[id] ?? before.vttPoiDescriptionsById?.[id];
      if (description !== undefined) placeDescriptions[id] = description;
      else if (existed && source !== owner) {
        // Legacy descriptions were read from the source hex. Freeze that
        // text for this place, including the absence of a description.
        placeDescriptions[id] = before.gmNotesByHexKey[source.slice(source.lastIndexOf(':') + 1)] ?? '';
      }
    }
    const existing = source === owner ? after.poiDiscovery?.[owner] : before.poiDiscovery?.[source];
    if (existing) values[owner] = existing;
    else if (!previous.has(source)) {
      const [prefix, id, cell] = owner.split(':');
      const region = prefix === 'waterPoi' ? undefined : regions.get(Number(id));
      // Manual edits follow the active profile even inside imported regions.
      // Other transitions may reconcile places from several region profiles.
      if (creationMode === 'mythic') continue;
      if (creationMode === undefined) {
        const origin = prefix === 'waterPoi' ? after.regions.find(r => r.hexes.some(h => hexKey(h) === id)) : region;
        if (origin?.generationMode === 'mythic' || (!origin && after.regions.every(r => r.generationMode === 'mythic'))) continue;
      }
      const kind = prefix === 'waterPoi' ? 'water:' + after.waterPoiByKey.get(id)
        : region && hasCentralPoi(region) && hexKey(region.centerHex) === cell ? region.centralPoiKind
        : region?.pointOfInterestKinds?.[cell];
      values[owner] = assignDiscovery(kind ?? 'none', after.generation.masterSeed, owner);
    }
  }
  const discovery = after.poiDiscovery || Object.keys(values).length ? {poiDiscovery:values} : {};
  const identities = after.vttPoiSourceIds || Object.keys(sourceIds).length ? {vttPoiSourceIds:sourceIds} : {};
  const descriptions = after.vttPoiDescriptionsById || Object.keys(placeDescriptions).length
    ? {vttPoiDescriptionsById:placeDescriptions} : {};
  return {...after, ...discovery, ...identities, ...descriptions};
}
