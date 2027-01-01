import {classicHolders, classicInventoryProjection} from './classic-inventory.mjs';
import {lastCrowItemActivations} from './roll-history.mjs';
import {expeditionView} from './expedition.mjs';
import {manualHeroUndoRevision} from '../../src/vttHeroCards.ts';
import {isHeroAccessToken} from '../../src/vttHeroAccess.ts';
import {inventoryRows,projectCrowCarriedInventory} from './inventory.mjs';
import {rosterView} from './roster.mjs';

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const maxPlayers = 100;
const emptyAccess = {revision:0, players:[], assignments:{}};

function playerName(value) {
  if (typeof value !== 'string') return null;
  const name = value.trim();
  return name && name.length <= 60 ? name : null;
}

export const heroControllers = value => Array.isArray(value) ? value : value === undefined ? [] : [value];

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
  const cardIds = new Set(cards.filter(card=>card.crow?.miasmaPermanent!==1).map(card => card.id));
  const entries = Object.entries(value.assignments);
  if (!entries.every(([id, assigned]) => {
    const controllers = heroControllers(assigned);
    return cardIds.has(id) && controllers.length > 0 && controllers.length <= ids.size &&
      new Set(controllers).size === controllers.length && controllers.every(playerId => ids.has(playerId));
  })) return null;
  return {revision, players, assignments:Object.fromEntries(entries)};
}

export function masterHeroAccess(access = emptyAccess) {
  return {
    heroAccessRevision:access.revision,
    heroPlayers:access.players.map(({id, name, digest}) => ({id, name, hasAccess:digest !== null})),
    heroAssignments:access.assignments
  };
}

export async function findHeroPlayer(access = emptyAccess, token, digestToken) {
  if (!access.players.length || !isHeroAccessToken(token)) return;
  const digest = await digestToken(token);
  return access.players.find(player => player.digest === digest);
}

export async function assignedHeroView(room, token, digestToken, sharedControl = false, villagesForPlayer, canSeeStashLocation, publicEdges) {
  const access = room.heroAccess ?? emptyAccess;
  const player = await findHeroPlayer(access, token, digestToken);
  const assigned = player ? (room.heroCards ?? []).filter(card => !card.archived && card.crow?.miasmaPermanent!==1 && controlsHero(access, card.id, player.id)) : [];
  const villages = player ? villagesForPlayer?.(player.id) : undefined;
  const cards = assigned.map(({crowEdit: _operationReceipt, manualUndo, ...fields}) => {
    const undoRevision=sharedControl?manualHeroUndoRevision({...fields,manualUndo},player.id):undefined;
    const card={...fields,...(undoRevision!==undefined&&{manualUndoRevision:undoRevision})};
    if (!card.crow?.villageId) return card;
    const {villageId, village, ...crow} = card.crow;
    const visible = villages?.get(villageId);
    return {...card,crow,readOnlyFields:['village'],...(visible&&{villageName:visible.name,...(sharedControl&&{villageChoiceId:villageId}),
      ...(visible.names&&{villageNames:visible.names})})};
  });
  const view = {authorized:Boolean(player), revision:room.state.revision, cards};
  if (!player || !sharedControl) return view;
  const crows = room.state.mapMode === 'crows';
  const expedition=expeditionView(room,cards,canSeeStashLocation,publicEdges);
  const classic=room.state.mapMode==='classic';
  const slots=classic?classicInventoryProjection(room,cards,
    inventoryRows(room.inventory,classicHolders(cards,room.expedition,()=>true,expedition.stores),room.referenceLibrary,player.id),expedition.stores):undefined;
  return {...view, ...(classic&&{classicHeroShell:true,classicInventory:slots}),
    ...((crows||room.state.mapMode==='classic')&&{archivedHeroCards:(room.heroCards??[])
      .filter(card=>card.archived&&controlsHero(access,card.id,player.id)).map(({id,name})=>({id,name}))}),
    ...(crows && {crows:true,crowItemActivations:lastCrowItemActivations(room.rollHistory,cards,false,room.expedition?.procedure?.last?.serial??0),heroVillages:[...(villages?.values()??[])],inventoryTradeRecipients:crowTradeRecipients(room,player.id,new Map(expedition.heroes.map(({id,name})=>[id,name]))),roster:rosterView(room.roster, cards, false, room.inventory, expedition.stores,expedition.heroes.filter(h=>!h.away).map(h=>h.id))}),
    expedition, player:{id:player.id, name:player.name},
    players:access.players.filter(entry => entry.digest !== null).map(({id, name}) => ({id, name})),
    inventory:inventoryRows(crows ? projectCrowCarriedInventory(room.inventory,room.roster) : room.inventory, crows ? [...cards,...expedition.stores] : classic ? classicHolders(cards,room.expedition,()=>true,expedition.stores) : cards, room.referenceLibrary, crows ? player.id : undefined),
    inventoryRecipients:inventoryRecipients(room, player.id),
    assignments:Object.fromEntries(cards.map(({id}) => [id, heroControllers(access.assignments[id])]))};
}

// Only registered players and active Crows assignments. Reuse names already
// disclosed by Party, or the inventory directory's privacy-safe player alias.
export function crowTradeRecipients(room, senderId, visibleNames) {
  const access=room.heroAccess??emptyAccess;
  const cards=(room.heroCards??[]).filter(card=>!card.archived&&card.crow?.edition==='PT3');
  if(senderId&&!cards.some(card=>controlsHero(access,card.id,senderId)))return [];
  const counts=new Map();
  const players=new Map(access.players.filter(player=>player.digest!==null).map(player=>[player.id,player.name]));
  return cards.flatMap(card=>{
    return heroControllers(access.assignments[card.id]).filter(id=>players.has(id)).flatMap(playerId=>{
      const slot=(counts.get(playerId)??0)+1;
      counts.set(playerId,slot);
      if(playerId===senderId)return [];
      const playerName=players.get(playerId);
      const heroName=!senderId||controlsHero(access,card.id,senderId)
        ?card.name:visibleNames?.get(card.id)??playerName+' · '+slot;
      return [{id:card.id,playerId,playerName,heroName}];
    });
  });
}

export function inventoryRecipients(room, playerId) {
  const {heroAccess} = room;
  const players = new Map((heroAccess?.players ?? []).filter(player => player.digest !== null)
    .map(player => [player.id, player.name]));
  const counts = new Map();
  return (room.heroCards ?? []).filter(card=>!card.archived).flatMap(({id, name}) => {
    const controllers = heroControllers(heroAccess?.assignments[id]).filter(key => players.has(key));
    const controller = controllers[0];
    if (!controller) return [];
    const slot = (counts.get(controller) ?? 0) + 1;
    counts.set(controller, slot);
    const alias = players.get(controller) + ' · ' + slot;
    return controllers.includes(playerId) ? [{id,name,alias}] : [{id,name:alias}];
  });
}

export function controlsHero(access = emptyAccess, cardId, playerId) {
  return typeof cardId === 'string' && Object.hasOwn(access.assignments, cardId) &&
    heroControllers(access.assignments[cardId]).includes(playerId);
}

export async function registerHeroPlayer(access = emptyAccess, token, digestToken) {
  if (!isHeroAccessToken(token)) return null;
  const digest = await digestToken(token);
  if (access.players.some(player => player.digest === digest)) return access;
  if (access.players.length >= maxPlayers) return null;
  const names = new Set(access.players.map(player => player.name));
  let number = access.players.length + 1;
  while (names.has(`Игрок ${number}`)) number++;
  return {...access, players:[...access.players, {id:crypto.randomUUID(), name:`Игрок ${number}`, digest}]};
}

function assignControllers(access, id, playerIds) {
  const assignments = {...access.assignments};
  if (playerIds.length === 0) delete assignments[id];
  else assignments[id] = playerIds.length === 1 ? playerIds[0] : playerIds;
  return {...access, assignments};
}

export function grantHeroControl(access = emptyAccess, cardId, playerId) {
  if (!access.players.some(player => player.id === playerId && player.digest !== null)) return null;
  if (controlsHero(access, cardId, playerId)) return access;
  const controllers = Object.hasOwn(access.assignments, cardId) ? heroControllers(access.assignments[cardId]) : [];
  return assignControllers(access, cardId, [...controllers, playerId]);
}

export function changeHeroAccess(access = emptyAccess, cards, action) {
  const {players} = access;
  const {id} = action;
  if (typeof id !== 'string') return null;
  if (action.kind === 'add-hero-player') {
    const name = playerName(action.name);
    if (!name || !uuid.test(id) || players.length >= maxPlayers || players.some(player => player.id === id)) return null;
    return {...access, players:[...players, {id, name, digest:null}]};
  }
  if (action.kind === 'assign-hero') {
    const next = action.playerIds === undefined ? action.playerId === null ? [] : [action.playerId] : action.playerIds;
    if (!cards.some(card => card.id === id && (card.crow?.miasmaPermanent!==1 || next?.length===0)) || !Array.isArray(next) || next.length > players.length ||
        new Set(next).size !== next.length || !next.every(playerId => players.some(player => player.id === playerId))) return null;
    return assignControllers(access, id, next);
  }
  if (!players.some(player => player.id === id) ||
      (action.digest !== null && (!isHeroAccessToken(action.digest) ||
        players.some(player => player.id !== id && player.digest === action.digest)))) return null;
  return {...access, players:players.map(player => player.id === id ? {...player, digest:action.digest} : player)};
}
