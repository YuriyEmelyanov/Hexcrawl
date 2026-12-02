import {directions} from './room.mjs';
import {artworkOutside} from './routes.mjs';

// Store only what the player projection disclosed, by observation area.
// An editor change outside the observed area never updates that area's copy.
const key = ({q, r}) => `${q},${r}`;
const groups = ['pois', 'marks', 'routes'];
const emptyArea = () => ({pois: [], marks: [], routes: []});

export function forgetHiddenTargets(snapshot, targets) {
  if (!snapshot || !targets.size) return snapshot;
  const cells = {...snapshot.cells};
  const areas = {...snapshot.areas};
  for (const target of targets) {
    if (target.startsWith('hex:')) delete cells[target.slice(4)];
  }
  for (const [coord, area] of Object.entries(areas)) {
    const next = Object.fromEntries(groups.map(group => [group,
      area[group].filter(item => !targets.has(item.visibilityKey))]));
    if (groups.some(group => next[group].length !== area[group].length)) areas[coord] = next;
  }
  return {cells, areas};
}

export function updateMemory(snapshot, observedCells, missingCells, position, artwork, overrides, refresh, pieces, retain) {
  const cells = {...snapshot?.cells};
  const areas = {...snapshot?.areas};
  for (const coord of missingCells) delete cells[coord];
  for (const cell of observedCells) cells[key(cell)] = cell;
  const coord = key(position);
  const keep = item => overrides[item.visibilityKey] || retain.has(item.visibilityKey);
  const previousArea = areas[coord] ?? emptyArea();
  areas[coord] = Object.fromEntries(groups.map(group => [group, [
    ...previousArea[group].filter(keep),
    ...artwork[group]
  ]]));

  // Neighboring observations can contain the same shared edge or vertex.
  // Keep only their geometry outside the area that was just observed.
  for (const [dq, dr] of directions) {
    const neighbor = key({q: position.q + dq, r: position.r + dr});
    if (areas[neighbor]) areas[neighbor] = artworkOutside(areas[neighbor], position, keep);
  }

  if (refresh.size) {
    for (const [coord, area] of Object.entries(areas)) {
      const next = Object.fromEntries(groups.map(group => [group, area[group].filter(item => !refresh.has(item.visibilityKey))]));
      if (groups.some(group => next[group].length !== area[group].length)) areas[coord] = next;
    }
    for (const [coord, piece] of pieces) {
      const area = areas[coord] ?? emptyArea();
      areas[coord] = Object.fromEntries(groups.map(group => [group, [...area[group], ...piece[group]]]));
    }
  }
  return {cells, areas};
}

export function mergeMemory(view, snapshot, overrides) {
  const current = new Set(view.cells.map(key));
  const earlier = Object.entries(snapshot?.cells ?? {}).filter(([coord]) => !current.has(coord) && overrides['hex:' + coord] !== 'hide');
  const areas = Object.values(snapshot?.areas ?? {});
  for (const group of groups) {
    const remembered = areas.flatMap(area => area[group])
      .filter(({visibilityKey}) => !overrides[visibilityKey]);
    view[group] = [...remembered, ...view[group]];
  }
  view.cells = [...earlier.map(([, cell]) => cell), ...view.cells];
  return earlier.map(([coord]) => coord);
}
