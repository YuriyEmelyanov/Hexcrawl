import type {Detail1State} from '../detailModel.ts';

// Only the separate development build can mount the one-mile editor.
declare const __ONE_MILE_DRAFT__: boolean;
export const oneMileEnabled = typeof __ONE_MILE_DRAFT__ !== 'undefined' && __ONE_MILE_DRAFT__;

export type OneMileArchive = {
  oneMileDraft?: Detail1State;
  oneMileDraftHistory?: Detail1State[];
};

// Keep the original layer detached. It may no longer fit the edited base map.
export function detachOneMile(save: OneMileArchive & {
  version:number; map:{physicalGrid?:Detail1State}; ui:{mapScale:number};
}) {
  const grid=save.map.physicalGrid;
  if(!grid)return;
  if(grid.viewStep===1)save.ui.mapScale/=6;
  if (save.oneMileDraft) {
    // A round trip through the experimental editor can supply both layers.
    save.oneMileDraftHistory = [...(save.oneMileDraftHistory ?? []), grid];
  } else {
    save.oneMileDraft = grid;
  }
  delete save.map.physicalGrid;
  save.version=10;
}
