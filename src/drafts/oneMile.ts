import type {Detail1State} from '../detailModel.ts';

// Only the separate development build can mount the one-mile editor.
declare const __ONE_MILE_DRAFT__: boolean;
export const oneMileEnabled = typeof __ONE_MILE_DRAFT__ !== 'undefined' && __ONE_MILE_DRAFT__;

// Keep the original layer detached. It may no longer fit the edited base map.
export function detachOneMile(save: {
  version:number; map:{physicalGrid?:Detail1State}; ui:{mapScale:number}; oneMileDraft?:Detail1State;
}) {
  const grid=save.map.physicalGrid;
  if(!grid)return;
  if(grid.viewStep===1)save.ui.mapScale/=6;
  save.oneMileDraft=grid;
  delete save.map.physicalGrid;
  save.version=10;
}
