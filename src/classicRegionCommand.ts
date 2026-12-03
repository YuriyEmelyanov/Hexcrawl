import { createClassicRegionRules } from './classicRegionRules.ts';
import { reconcilePoiMetadata } from './poiDiscovery.ts';
import { createRegionCommand, type RegionConstructionLog } from './regionConstruction.ts';
import type { RegionTrialProgress } from './regionTrials.ts';
import { prepareSeaIdentity } from './seaIdentity.ts';

// Use the same construction transaction in a worker or Node process without
// loading the React editor. Publishing the proposed snapshot is up to the caller.
export function createClassicRegionCommand(
  progress: RegionTrialProgress, log: RegionConstructionLog
) {
  const command = createRegionCommand(createClassicRegionRules(log), progress, log);
  function buildRegion(input: Parameters<typeof command.buildRegion>[0]) {
    const outcome = command.buildRegion(input);
    if (!outcome.success) return outcome;

    const { proposal } = outcome;
    const sea = prepareSeaIdentity(input.accepted, proposal.map.hexTerrainByKey);
    if (sea.unresolved.length) return { success: false as const, reason: 'sea_name_choice' };
    if (sea.removedSeaIds.some(id => proposal.map.editorNames[`sea:${id}`])) {
      return { success: false as const, reason: 'authored_name_loss' };
    }
    return {
      ...outcome,
      proposal: {
        ...proposal,
        map: reconcilePoiMetadata(input.accepted, { ...proposal.map, seas: sea.seas, nextSeaId: sea.nextSeaId })
      }
    };
  }

  return { buildRegion };
}
