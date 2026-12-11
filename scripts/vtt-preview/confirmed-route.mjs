import {directions} from './room.mjs';

const isId = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const isPosition = value => Number.isSafeInteger(value?.q) && Number.isSafeInteger(value?.r);
const samePosition = (a, b) => a.q === b.q && a.r === b.r;

export function appendConfirmedRoute(journal, revision, steps) {
  const current = journal ?? {version:1, campaignId:crypto.randomUUID(), archive:[], active:null};
  const prior = (current.active ?? current.archive.at(-1))?.turns.at(-1);
  const turn = {id:crypto.randomUUID(), order:(prior?.order ?? 0) + 1, revision, steps};
  const active = current.active ?? {id:crypto.randomUUID(), turns:[]};
  return {...current, active:{...active, turns:[...active.turns, turn]}};
}

export function finishRouteExpedition(journal, expeditionId) {
  if (!journal) return null;
  if (journal.archive.some(expedition => expedition.id === expeditionId)) return journal;
  if (!journal.active || journal.active.id !== expeditionId) return null;
  return {...journal, archive:[...journal.archive, journal.active], active:null};
}

export function masterRouteSummary(journal) {
  if (!journal) return {};
  return {
    routeArchiveCount:journal.archive.length,
    ...(journal.active && {
      routeExpeditionId:journal.active.id,
      lastRouteTurn:journal.active.turns.at(-1)
    })
  };
}

export function lastKnownRouteOrder(journal) {
  return (journal?.active ?? journal?.archive.at(-1))?.turns.at(-1)?.order;
}

export function routeArchivePage(journal, expeditionId, offset, limit = 10) {
  const archive = journal?.archive ?? [];
  if (expeditionId !== null) {
    const expedition = archive.find(item => item.id === expeditionId);
    if (!expedition) return null;
    return {turns:expedition.turns.slice(offset, offset + limit),
      nextOffset:offset + limit < expedition.turns.length ? offset + limit : null};
  }
  const end = Math.max(0, archive.length - offset);
  const start = Math.max(0, end - limit);
  const expeditions = archive.slice(start, end).map((expedition, index) => ({
    id:expedition.id, number:start + index + 1,
    from:expedition.turns[0].steps[0].from,
    to:expedition.turns.at(-1).steps.at(-1).to,
    stepCount:expedition.turns.reduce((sum, turn) => sum + turn.steps.length, 0)
  })).reverse();
  return {expeditions, nextOffset:start > 0 ? offset + expeditions.length : null};
}

function isStep(step, preceding) {
  if (!step || !isPosition(step.from) || !isPosition(step.to) ||
      !Number.isInteger(step.direction) || !directions[step.direction] ||
      (preceding && !samePosition(preceding.to, step.from))) return false;
  const [dq, dr] = directions[step.direction];
  return step.from.q + dq === step.to.q && step.from.r + dr === step.to.r &&
    (step.road === undefined || ['road', 'trail'].includes(step.road)) &&
    (step.river === undefined || step.river === true) &&
    (step.crossing === undefined || (step.river && ['bridge', 'ford', 'ferry'].includes(step.crossing)));
}

export function readConfirmedRouteJournal(value) {
  const {journal, complete} = readConfirmedRoutePrefix(value);
  return complete ? journal : null;
}

export function readConfirmedRoutePrefix(value) {
  if (value?.version !== 1 || !isId(value.campaignId) || !Array.isArray(value.archive)) {
    return {journal:null, complete:false};
  }
  const ids = new Set([value.campaignId]);
  const takeId = id => {
    if (!isId(id) || ids.has(id)) return false;
    ids.add(id);
    return true;
  };
  let order = 0;
  const readExpedition = expedition => {
    if (!expedition || !takeId(expedition.id) || !Array.isArray(expedition.turns)) return null;
    const turns = [];
    for (const turn of expedition.turns) {
      if (!turn || !takeId(turn.id) || turn.order !== order + 1 ||
          !Number.isSafeInteger(turn.revision) || turn.revision <= 0 ||
          !Array.isArray(turn.steps) || !turn.steps.length ||
          !turn.steps.every((step, index) => isStep(step, turn.steps[index - 1]))) break;
      order++;
      turns.push(turn);
    }
    return turns.length ? {id:expedition.id, turns} : null;
  };
  const archive = [];
  const prefix = {version:1, campaignId:value.campaignId, archive, active:null};
  for (const expedition of value.archive) {
    const restored = readExpedition(expedition);
    if (restored) archive.push(restored);
    if (!restored || restored.turns.length !== expedition.turns.length) {
      return {journal:archive.length ? prefix : null, complete:false};
    }
  }
  if (value.active === null) return {journal:prefix, complete:true};
  prefix.active = readExpedition(value.active);
  return {journal:archive.length || prefix.active ? prefix : null,
    complete:Boolean(prefix.active && prefix.active.turns.length === value.active.turns.length)};
}
