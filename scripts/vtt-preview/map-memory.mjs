import {directions} from './room.mjs';
import {artworkAtCells, artworkOutside, resizedRiverCovers, routeCovers} from './routes.mjs';

// Store only what the player projection disclosed, by observation area.
// An editor change outside the observed area never updates that area's copy.
const key = ({q, r}) => `${q},${r}`;
const groups = ['pois', 'marks', 'routes'];
const emptyArea = () => ({pois: [], marks: [], routes: []});

const samePoi = (a, b) => a.q === b.q && a.r === b.r && a.icon === b.icon && a.fill === b.fill;
const sameMark = (a, b) => a.kind === b.kind && a.x === b.x && a.y === b.y;

export function bindLegacyMemory(snapshot, {cells, pois, marks, routes}, {remapRoutes = false, bindUnkeyed = true} = {}) {
  if (!snapshot) return snapshot;
  const observed = new Map(Object.keys(snapshot.areas).filter(coord => cells.has(coord))
    .map(coord => [coord, cells.get(coord)]));
  const indexed = new Map(artworkAtCells(observed, {
    pois: [...observed.keys()].flatMap(coord => (pois.get(coord) ?? []).filter(point => point.visibilityKey)),
    marks: marks.filter(mark => mark.visibilityKey),
    routes: routes.filter(route => route.visibilityKey)
  }));

  // Keep the historical artwork itself. The exact-map import provides only
  // identities for matches, never fresh labels or previously unseen geometry.
  const bind = (items, candidates, match, matchResized, splitLegacyKeys = false) => items.flatMap(item => {
    const key = item.visibilityKey;
    // A previous route key denotes a whole road or river. Migrate only artwork
    // proven to belong to one of its current sections, while keeping the observed geometry.
    const eligible = key
      ? splitLegacyKeys && /^(?:road|river):/.test(key)
        ? candidates.filter(candidate => candidate.visibilityKey.startsWith(key + ':'))
        : []
      : bindUnkeyed ? candidates : [];
    let keys = new Set(eligible.filter(candidate => match(candidate, item)).map(candidate => candidate.visibilityKey));
    if (!keys.size && matchResized) {
      const resized = new Set(eligible.filter(candidate => matchResized(candidate, item))
        .map(candidate => candidate.visibilityKey));
      // Do not guess which river owns an old unkeyed observation on ambiguous geometry.
      if (resized.size === 1) keys = resized;
    }
    return keys.size ? Array.from(keys, visibilityKey => ({...item, visibilityKey})) : [item];
  });
  const areas = {...snapshot.areas};
  for (const [coord, art] of indexed) {
    const previous = areas[coord];
    areas[coord] = {
      pois: bind(previous.pois, art.pois, samePoi),
      marks: bind(previous.marks, art.marks, sameMark, undefined, remapRoutes),
      routes: bind(previous.routes, art.routes, routeCovers, resizedRiverCovers, remapRoutes)
    };
  }
  return {...snapshot, areas};
}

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

export function updateMemory(snapshot, observedCells, missingCells, position, artwork, overrides, refresh, pieces, retain, wholeWaterEdges=false) {
  const cells = {...snapshot?.cells};
  const areas = {...snapshot?.areas};
  for (const coord of missingCells) delete cells[coord];
  for (const cell of observedCells) cells[key(cell)] = cell;
  if (position) {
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
      if (areas[neighbor]) {
        if(!wholeWaterEdges) areas[neighbor] = artworkOutside(areas[neighbor], position, keep);
        else {
          // A curved water edge is one geographical observation, not a series
          // of polygon-clipped strokes. Replace it whole when seen again.
          const water=item=>['river','shore','river-arrow','rapid'].includes(item.kind);
          const fresh=new Set(artwork.routes.filter(water).map(item=>item.visibilityKey));
          const old=areas[neighbor];
          const preserved=old.routes.filter(item=>water(item)&&(!fresh.has(item.visibilityKey)||keep(item)));
          const clipped=artworkOutside({...old,routes:old.routes.filter(item=>!water(item))},position,keep);
          areas[neighbor]={...clipped,routes:[...clipped.routes,...preserved]};
        }
      }
    }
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
