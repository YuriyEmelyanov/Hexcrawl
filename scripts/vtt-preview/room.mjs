// Isolated first vertical slice. The editor save stays on the server.
export const directions = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const isDirection = direction => Number.isInteger(direction) && direction >= 0 && direction < directions.length;
export const isProposedRoute = route => Array.isArray(route) && route.length > 0 && route.every(isDirection);

export function routePositions(position, route) {
  return route.map(direction => {
    const [dq, dr] = directions[direction];
    position = {q: position.q + dq, r: position.r + dr};
    return position;
  });
}

const key = ({q, r}) => `${q},${r}`;

export function mapCells(save) {
  const cells = new Map();
  for (const region of save.map.regions) {
    for (const {q, r} of region.hexes) {
      const hex = {q, r};
      const terrain = save.map.terrainByHexKey[key(hex)]?.terrainOverride;
      const cell = {q, r, biome: save.map.biomeOverrideByHexKey[key(hex)] ?? region.biomeId,
        height: region.heightLevel, water: terrain === 'lake' || terrain === 'sea' ? terrain : null};
      cells.set(key(cell), cell);
    }
  }
  for (const [coord, {terrainOverride}] of Object.entries(save.map.terrainByHexKey)) {
    if (!cells.has(coord) && (terrainOverride === 'sea' || terrainOverride === 'lake')) {
      const [q, r] = coord.split(',').map(Number);
      cells.set(coord, {q, r, biome: null, height: 1, water: terrainOverride});
    }
  }
  return cells;
}

function roundedOffset(q, r) {
  const s = -q - r;
  const roundedQ = Math.round(q);
  const roundedR = Math.round(r);
  const roundedS = Math.round(s);
  const errorQ = Math.abs(roundedQ - q);
  const errorR = Math.abs(roundedR - r);
  const errorS = Math.abs(roundedS - s);
  if (errorQ > errorR && errorQ > errorS) return [-roundedR - roundedS, roundedR];
  if (errorR > errorS) return [roundedQ, -roundedQ - roundedS];
  return [roundedQ, roundedR];
}

function lineIsClear(cells, position, q, r, distance, height, side) {
  for (let step = 1; step < distance; step++) {
    const fraction = step / distance;
    // A small opposite offset on each pass resolves an edge in both directions.
    // Interpolating relative coordinates keeps the offset even far from the origin.
    const [dq, dr] = roundedOffset(q * fraction + side * 0.0001, r * fraction + side * 0.0002);
    const intervening = cells.get(key({q: position.q + dq, r: position.r + dr}));
    if (intervening?.height >= height) return false;
  }
  return true;
}

export function visibleAt(cells, position, targets = cells.values()) {
  if (!position) return [];
  return [...targets].filter(cell => {
    const q = cell.q - position.q, r = cell.r - position.r;
    const distance = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
    if (distance > cell.height) return false;
    return distance <= 1 || lineIsClear(cells, position, q, r, distance, cell.height, 1) ||
      lineIsClear(cells, position, q, r, distance, cell.height, -1);
  });
}

export function viewOf(cells, state, master) {
  const visible = visibleAt(cells, state.position);
  return {
    position: state.position,
    mapMode: state.mapMode,
    rotated: state.rotated,
    proposal: state.proposal,
    ...(state.proposedRoute && {proposedRoute: state.proposedRoute}),
    revision: state.revision,
    cells: master ? [...cells.values()] : visible.map(cell => {
      if (!cell.water) return cell;
      const {q, r, height, water} = cell;
      return {q, r, height, water};
    }),
    ...(master ? {currentKeys: visible.map(key)} : {})
  };
}

export function confirmedTravelFor(state) {
  const travel = state.confirmedTravel;
  return travel && (travel.throughRevision ?? travel.revision) === state.revision ? travel : undefined;
}

export function nextPlaybackRevision(state, change) {
  const {confirmedTravel: _previousTravel, ...settled} = state;
  const travel = confirmedTravelFor(state);
  const revision = state.revision + 1;
  return {...settled, ...change, revision,
    ...(travel && {confirmedTravel:{...travel, throughRevision:revision}})};
}

export function applyAction(cells, state, action, master) {
  const {kind, direction, revision} = action;
  const {proposedRoute, confirmedTravel: _previousTravel, ...stateWithoutRoute} = state;
  if (kind === 'place-party' || kind === 'relocate-party') {
    if ((kind === 'place-party') !== (state.position === null)) return null;
    const {q, r} = action.position ?? {};
    if (!master || revision !== state.revision ||
        !Number.isSafeInteger(q) || !Number.isSafeInteger(r) || !cells.has(key({q, r}))) return null;
    return {...stateWithoutRoute, position: {q, r}, revision: state.revision + 1, proposal: null};
  }
  if (state.position === null) return null;
  if (kind === 'propose' && isDirection(direction)) {
    return nextPlaybackRevision(state, {proposal:direction, proposedRoute:undefined});
  }
  if (kind === 'propose-route' && revision === state.revision && isProposedRoute(action.route)) {
    return nextPlaybackRevision(state, {proposal:action.route[0], proposedRoute:[...action.route]});
  }
  if (!master || !['confirm', 'cancel'].includes(kind) || revision !== state.revision || state.proposal === null) {
    return null;
  }
  if (kind === 'cancel') return nextPlaybackRevision(state, {proposal:null, proposedRoute:undefined});
  const steps = proposedRoute ?? [state.proposal];
  const positions = routePositions(state.position, steps);
  if (!positions.every(position => cells.has(key(position)))) return null;
  const revisionAfter = state.revision + 1;
  const confirmedTravel = steps.length > 1 ? {from:state.position, steps, revision:revisionAfter, throughRevision:revisionAfter} : undefined;
  return {...stateWithoutRoute, position: positions.at(-1), revision: revisionAfter, proposal: null,
    ...(confirmedTravel && {confirmedTravel})};
}
