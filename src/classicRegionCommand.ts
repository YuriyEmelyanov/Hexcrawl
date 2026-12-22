import { retainGmNotes } from './gmEntityNotes.ts';
import { createClassicRegionRules } from './classicRegionRules.ts';
import { reconcilePoiMetadata } from './poiDiscovery.ts';
import { createRegionCommand, type GenerationOptions, type RegionConstructionLog } from './regionConstruction.ts';
import type { RegionTrialProgress } from './regionTrials.ts';
import { missingNoteHexKeys, type MapSnapshot } from './regionDocument.ts';
import type { AxialHex } from './regionGrowth.ts';
import { prepareSeaIdentity } from './seaIdentity.ts';

type ClassicRegionOptions = Pick<GenerationOptions, 'sizeCategory' | 'targetSize' | 'landType' | 'biomeId' | 'coastalPreference'>;
type ClassicRegionInput = { accepted: MapSnapshot; anchorHex: AxialHex; options?: ClassicRegionOptions };

// Use the same construction transaction in a worker or Node process without
// loading the React editor. Publishing the proposed snapshot is up to the caller.
export function createClassicRegionCommand(
  progress: RegionTrialProgress, log: RegionConstructionLog
) {
  const command = createRegionCommand(createClassicRegionRules(log), progress, log);
  function buildRegion({ accepted, anchorHex, options = {} }: ClassicRegionInput) {
    const { sizeCategory, targetSize, landType, biomeId, coastalPreference } = options;
    // Only ordinary Classic settings cross this boundary, even from JavaScript.
    const outcome = command.buildRegion({
      accepted, anchorHex, options: { sizeCategory, targetSize, landType, biomeId, coastalPreference }
    });
    if (!outcome.success) return outcome;

    const { proposal } = outcome;
    const sea = prepareSeaIdentity(accepted, proposal.map.hexTerrainByKey);
    if (sea.unresolved.length) return { success: false as const, reason: 'sea_name_choice' };
    if (sea.removedSeaIds.some(id => proposal.map.editorNames[`sea:${id}`])) {
      return { success: false as const, reason: 'authored_name_loss' };
    }
    if (missingNoteHexKeys(proposal.map, accepted.gmNotesByHexKey).length) {
      return { success: false as const, reason: 'notes_loss_conflict' };
    }
    const map=retainGmNotes(accepted,reconcilePoiMetadata(accepted,{...proposal.map,seas:sea.seas,nextSeaId:sea.nextSeaId}));
    if(Object.entries(accepted.gmEntityNotes??{}).some(([owner,note])=>note&&!Object.prototype.hasOwnProperty.call(map.gmEntityNotes??{},owner))){
      return {success:false as const,reason:'notes_loss_conflict'};
    }
    return {...outcome,proposal:{...proposal,map}};
  }

  return { buildRegion };
}
