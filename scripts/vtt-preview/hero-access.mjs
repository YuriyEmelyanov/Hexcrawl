import {isHeroAccessToken} from '../../src/vttHeroAccess.ts';

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const maxPlayers = 100;
const emptyAccess = {revision:0, players:[], assignments:{}};

function playerName(value) {
  if (typeof value !== 'string') return null;
  const name = value.trim();
  return name && name.length <= 60 ? name : null;
}

export function readStoredHeroAccess(value, cards) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value?.players) || value.players.length > maxPlayers ||
      !value.assignments || typeof value.assignments !== 'object' || Array.isArray(value.assignments)) return null;
  const revision = value.revision === undefined ? 0 : value.revision;
  if (!Number.isSafeInteger(revision) || revision < 0) return null;
  const ids = new Set();
  const digests = new Set();
  const players = [];
  for (const entry of value.players) {
    const name = playerName(entry?.name);
    if (!name || !uuid.test(entry.id) || ids.has(entry.id) ||
        (entry.digest !== null && (!isHeroAccessToken(entry.digest) || digests.has(entry.digest)))) return null;
    ids.add(entry.id);
    if (entry.digest) digests.add(entry.digest);
    players.push({id:entry.id, name, digest:entry.digest});
  }
  const cardIds = new Set(cards.map(card => card.id));
  const entries = Object.entries(value.assignments);
  if (!entries.every(([id, playerId]) => cardIds.has(id) && ids.has(playerId))) return null;
  return {revision, players, assignments:Object.fromEntries(entries)};
}

export function masterHeroAccess(access = emptyAccess) {
  return {
    heroAccessRevision:access.revision,
    heroPlayers:access.players.map(({id, name, digest}) => ({id, name, hasAccess:digest !== null})),
    heroAssignments:access.assignments
  };
}

export async function assignedHeroView(room, token, digestToken) {
  const {players, assignments} = room.heroAccess ?? emptyAccess;
  const digest = players.length && isHeroAccessToken(token) && await digestToken(token);
  const player = digest && players.find(entry => entry.digest === digest);
  return {
    authorized:Boolean(player),
    revision:room.state.revision,
    cards:player ? (room.heroCards ?? []).filter(card => assignments[card.id] === player.id) : []
  };
}

export function changeHeroAccess(access = emptyAccess, cards, action) {
  const {players, assignments} = access;
  const {id} = action;
  if (typeof id !== 'string') return null;
  if (action.kind === 'add-hero-player') {
    const name = playerName(action.name);
    if (!name || !uuid.test(id) || players.length >= maxPlayers || players.some(player => player.id === id)) return null;
    return {...access, players:[...players, {id, name, digest:null}]};
  }
  if (action.kind === 'assign-hero') {
    if (!cards.some(card => card.id === id) ||
        (action.playerId !== null && !players.some(player => player.id === action.playerId))) return null;
    const next = {...assignments};
    if (action.playerId === null) delete next[id];
    else next[id] = action.playerId;
    return {...access, assignments:next};
  }
  if (!players.some(player => player.id === id) ||
      (action.digest !== null && (!isHeroAccessToken(action.digest) ||
        players.some(player => player.id !== id && player.digest === action.digest)))) return null;
  return {...access, players:players.map(player => player.id === id ? {...player, digest:action.digest} : player)};
}
