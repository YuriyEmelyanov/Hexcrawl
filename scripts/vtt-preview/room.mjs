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

export function visibleAt(cells, position) {
  return [...cells.values()].filter(cell => {
    const q = cell.q - position.q, r = cell.r - position.r;
    return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= cell.height;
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

export function applyAction(cells, state, action, master) {
  const {kind, direction, revision} = action;
  const {proposedRoute, ...stateWithoutRoute} = state;
  if (kind === 'propose' && isDirection(direction)) {
    return {...stateWithoutRoute, revision: state.revision + 1, proposal: direction};
  }
  if (kind === 'propose-route' && revision === state.revision && isProposedRoute(action.route)) {
    return {...state, revision: state.revision + 1, proposal: action.route[0], proposedRoute: [...action.route]};
  }
  if (!master || !['confirm', 'cancel'].includes(kind) || revision !== state.revision || state.proposal === null) {
    return null;
  }
  if (kind === 'cancel') return {...stateWithoutRoute, revision: state.revision + 1, proposal: null};
  const positions = routePositions(state.position, proposedRoute ?? [state.proposal]);
  if (!positions.every(position => cells.has(key(position)))) return null;
  return {...stateWithoutRoute, position: positions.at(-1), revision: state.revision + 1, proposal: null};
}
