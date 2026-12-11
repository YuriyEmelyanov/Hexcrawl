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
  if (value?.version !== 1 || !isId(value.campaignId) || !Array.isArray(value.archive)) return null;
  const ids = new Set([value.campaignId]);
  const takeId = id => {
    if (!isId(id) || ids.has(id)) return false;
    ids.add(id);
    return true;
  };
  let order = 0;
  const validExpedition = expedition => {
    if (!expedition || !takeId(expedition.id) || !Array.isArray(expedition.turns) || !expedition.turns.length) return false;
    return expedition.turns.every(turn => turn && takeId(turn.id) && turn.order === ++order &&
      Number.isSafeInteger(turn.revision) && turn.revision > 0 &&
      Array.isArray(turn.steps) && turn.steps.length > 0 &&
      turn.steps.every((step, index) => isStep(step, turn.steps[index - 1])));
  };
  if (!value.archive.every(validExpedition) || (value.active !== null && !validExpedition(value.active))) return null;
  return value;
}
