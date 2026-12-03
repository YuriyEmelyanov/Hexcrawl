import { getCandidateHexes, getHexNeighbors, getSeaHexKeys, hexKey, parseHexKey, type AxialHex } from './regionGrowth.ts';
import { cloneRoads, getHexCornerPoints, prepareGeneratedRegionDocument, type HexTerrainData, type River, type MapSnapshot, type Region } from './regionDocument.ts';

import { cloneGenerationState, type GenerationState } from './worldRandom.ts';
import type { GenerationMode } from './modes/kingdoms.ts';
import type { ToponymRegistry } from './toponyms.ts';

export function createRegionTrialProgress(action: 'add' | 'regenerate' = 'add') {
  return {
    attempt: 0, tractAttempt: 0, stage: 'region', lastRejection: null as string | null,
    fallbackReason: null as string | null, constraintFailure: null as string | null, exhausted: false,
    targetSize: null as number | null, action,
    seaRecoveryAttempt: 0, reclaimedSeaKeys: [] as string[],
    rejectionCounts: {} as Record<string, number>
  };
}

export type RegionTrialProgress = ReturnType<typeof createRegionTrialProgress>;

function* seaRecoveryPlans(
  anchor: AxialHex,
  landHexes: AxialHex[],
  rivers: readonly River[],
  terrainByKey: ReadonlyMap<string, HexTerrainData>
): Generator<string[]> {
  const land = new Set(landHexes.map(hexKey));
  const mouths = new Set(rivers.flatMap(r => r.vertexPath.length ? [r.vertexPath[r.vertexPath.length - 1].key] : []));
  const eligible = new Set([...terrainByKey].filter(([key, terrain]) => {
    if (terrain.terrainOverride !== 'sea' || land.has(key)) return false;
    const { q, r } = parseHexKey(key);
    if (Math.max(Math.abs(q - anchor.q), Math.abs(r - anchor.r), Math.abs(q + r - anchor.q - anchor.r)) > 3) return false;
    return !getHexCornerPoints({ q, r }).some(v => mouths.has(v.key));
  }).map(([key]) => key));
  // Breadth first: fewer removed cells first. A bounded local search, not a
  // claim of a global minimum or a guarantee for arbitrary coastlines.
  const queue: string[][] = [[]];
  const seen = new Set<string>();
  let tried = 0;
  for (let index = 0; index < queue.length && tried < 30; index++) {
    const keys = queue[index];
    if (keys.length) { tried++; yield keys; }
    if (keys.length >= 6) continue;
    const frontier = [anchor, ...keys.map(parseHexKey)];
    for (const hex of frontier) for (const neighbor of getHexNeighbors(hex)) {
      const key = hexKey(neighbor);
      if (!eligible.has(key) || keys.includes(key)) continue;
      const next = [...keys, key].sort();
      const signature = next.join(';');
      if (!seen.has(signature)) { seen.add(signature); queue.push(next); }
    }
  }
}

export type RegionAttemptContext = {
  accepted: MapSnapshot;
  checkpointGeneration: GenerationState;
  allRegionHexes: AxialHex[];
};

type RegionProposalOutcome = { selection: AxialHex } &
  ({ kind: 'region'; builtRegion: Region } | { kind: 'tract'; reason: string });

export type RegionProposal = RegionProposalOutcome & { checkpoint: MapSnapshot; map: MapSnapshot };

type ProposedRegionGeometry = Pick<MapSnapshot,
  'generation' | 'regions' | 'candidateHexes' | 'rivers' | 'roads' | 'hexTerrainByKey' | 'nextRoadId' | 'nextRiverId'>;

export function prepareRegionProposal(
  accepted: MapSnapshot,
  checkpointGeneration: GenerationState,
  geometry: ProposedRegionGeometry,
  outcome: RegionProposalOutcome,
  checkedWaterHexes: Iterable<string>,
  mode: GenerationMode | undefined,
  nextLakeId: number,
  previousToponyms?: ToponymRegistry
): RegionProposal {
  const checkpoint: MapSnapshot = {
    ...accepted,
    poiDiscovery: { ...accepted.poiDiscovery },
    vttPoiSourceIds: { ...accepted.vttPoiSourceIds },
    knave: structuredClone(accepted.knave),
    editorNames: structuredClone(accepted.editorNames),
    tags: structuredClone(accepted.tags),
    gmNotesByHexKey: { ...accepted.gmNotesByHexKey },
    generation: cloneGenerationState(checkpointGeneration),
    roads: cloneRoads(accepted.roads)
  };
  const map = prepareGeneratedRegionDocument({ ...accepted, ...geometry }, checkedWaterHexes, mode, nextLakeId, previousToponyms);
  return { ...outcome, checkpoint, map };
}

type RegionTrialInput<T> = {
  anchor: AxialHex;
  terrain: Map<string, HexTerrainData>;
  candidates: AxialHex[];
  landHexes: AxialHex[];
  rivers: readonly River[];
  recoverSea: boolean;
  action: RegionTrialProgress['action'];
  attempt: (terrain: Map<string, HexTerrainData>, candidates: AxialHex[]) => T | undefined;
  onRecovery: (keys: string[], reason: string) => void;
};

type RegionTrialOutcome<T> =
  | { success: true; proposal: T; fallbackReason: string | null }
  | { success: false; reason: string };

export function runRegionTrials<T>(input: RegionTrialInput<T>, progress: RegionTrialProgress): RegionTrialOutcome<T> {
  Object.assign(progress, createRegionTrialProgress(input.action));
  let proposal = input.attempt(input.terrain, input.candidates);
  if (progress.constraintFailure && input.recoverSea) {
    for (const keys of seaRecoveryPlans(input.anchor, input.landHexes, input.rivers, input.terrain)) {
      input.onRecovery(keys, progress.constraintFailure);
      progress.seaRecoveryAttempt++;
      progress.reclaimedSeaKeys = keys;
      progress.tractAttempt = 0;
      progress.constraintFailure = null;
      progress.exhausted = false;
      const trialTerrain = new Map(input.terrain);
      for (const key of keys) trialTerrain.delete(key);
      const trialCandidates = getCandidateHexes(input.landHexes, getSeaHexKeys(trialTerrain));
      proposal = input.attempt(trialTerrain, trialCandidates);
      if (!progress.constraintFailure) break;
    }
  }
  if (progress.constraintFailure) return { success: false, reason: progress.constraintFailure };
  if (proposal === undefined) throw new Error('Generation finished without preparing a region');
  return { success: true, proposal, fallbackReason: progress.fallbackReason };
}
