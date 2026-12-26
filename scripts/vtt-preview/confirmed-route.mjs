import {directions} from './room.mjs';
import {historyEntryForBackup, readHistoryContext} from './game-history.mjs';

const isId = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
export const isRouteLineage = value => isId(value) || typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const isPosition = value => Number.isSafeInteger(value?.q) && Number.isSafeInteger(value?.r);
const samePosition = (a, b) => a.q === b.q && a.r === b.r;

export function appendConfirmedRoute(journal, lineageId, revision, steps, guestSteps, context) {
  const current = journal ?? {version:1, campaignId:crypto.randomUUID(), archive:[], active:null, revisionLimits:{}};
  const prior = (current.active ?? current.archive.at(-1))?.turns.at(-1);
  const turn = {id:crypto.randomUUID(), order:(prior?.order ?? 0) + 1, lineageId, revision, steps,
    at:Date.now(), ...(context && {context}), visibleSteps:steps.flatMap((step,index) =>
      guestSteps?.some(visible => samePosition(step.from,visible.from) && samePosition(step.to,visible.to)) ? [index] : [])};
  const active = current.active ?? {id:crypto.randomUUID(), turns:[]};
  return {...current, revisionLimits:{...current.revisionLimits, [lineageId]:revision},
    active:{...active, turns:[...active.turns, turn]}};
}

export function routeHistoryForBackup(journal) {
  if (!journal) return null;
  const stripProfiles = expedition => ({...expedition, turns:expedition.turns.map(historyEntryForBackup)});
  return {...journal, archive:journal.archive.map(stripProfiles),
    active:journal.active ? stripProfiles(journal.active) : null};
}

export function finishRouteExpedition(journal, expeditionId) {
  if (!journal) return null;
  if (journal.archive.some(expedition => expedition.id === expeditionId)) return journal;
  if (!journal.active || journal.active.id !== expeditionId) return null;
  return {...journal, archive:[...journal.archive, journal.active], active:null};
}

// Called only after an authoritative confirmed movement was appended. The
// last step, not an intermediate crossing or a relocation, must reach home.
export function finishRouteOnHomeArrival(journal,home,steps) {
  const last=steps?.at(-1);
  if(!journal?.active||!home||!last||samePosition(last.from,home)||!samePosition(last.to,home))return journal;
  return finishRouteExpedition(journal,journal.active.id);
}

export function masterRouteSummary(journal) {
  if (!journal) return {};
  const latest=(journal.active??journal.archive.at(-1))?.turns.at(-1);
  return {
    routeArchiveCount:journal.archive.length,
    ...(journal.active && {routeExpeditionId:journal.active.id}),
    ...(latest&&{lastRouteTurn:latest})
  };
}

export function lastKnownRouteOrder(journal) {
  return (journal?.active ?? journal?.archive.at(-1))?.turns.at(-1)?.order;
}

export function routeArchivePage(journal, expeditionId, offset, limit = 10, includeActive = false) {
  // Existing callers continue to see finished expeditions only. The new
  // journal UI explicitly requests the ongoing route so Classic never loses it.
  const active=includeActive?journal?.active:undefined;
  const archive = [...(journal?.archive ?? []),...(active?[active]:[])];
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
    ...(active?.id===expedition.id&&{active:true}),
    from:expedition.turns[0].steps[0].from,
    to:expedition.turns.at(-1).steps.at(-1).to,
    stepCount:expedition.turns.reduce((sum, turn) => sum + turn.steps.length, 0)
  })).reverse();
  return {expeditions, nextOffset:start > 0 ? offset + expeditions.length : null};
}

// Use the last returned event as the cursor. Skipped guest-only positions
// must not affect a public count or appear as gaps in an exposed sequence.
export function movementHistoryPage(journal, before, canSee, limit = 30, withContext = false) {
  const rows = [];
  let pastCursor = before === null;
  const groups = journal?.archive ?? [];
  for (let group = groups.length; group >= 0; group--) {
    const turns = (group === groups.length ? journal?.active : groups[group])?.turns ?? [];
    for (let i = turns.length - 1; i >= 0; i--) {
      const {id,at,steps,visibleSteps,context} = turns[i];
      if (!pastCursor) {
        pastCursor = id === before;
        continue;
      }
      const projected = canSee ? (visibleSteps ?? []).flatMap(index => {
        const {from,to,direction} = steps[index];
        return canSee(from) && canSee(to) ?
          [{from:{q:from.q,r:from.r},to:{q:to.q,r:to.r},direction}] : [];
      }) : steps;
      if (!projected.length) continue;
      if (rows.length === limit) return {rows, before:rows.at(-1).id};
      rows.push({id,at:at ?? null,steps:projected,...(withContext && context && {context})});
    }
  }
  return {rows,before:null};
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

export function readConfirmedRouteJournal(value, boundary) {
  const {journal, complete} = readConfirmedRoutePrefix(value, boundary);
  return complete ? journal : null;
}

export function readConfirmedRoutePrefix(value, boundary) {
  if (value?.version !== 1 || !isId(value.campaignId) || !Array.isArray(value.archive) ||
      !value.revisionLimits || typeof value.revisionLimits !== 'object' ||
      !isRouteLineage(boundary?.lineageId) || !Number.isSafeInteger(boundary.revision)) {
    return {journal:null, complete:false};
  }
  const ids = new Set([value.campaignId]);
  const takeId = id => {
    if (!isId(id) || ids.has(id)) return false;
    ids.add(id);
    return true;
  };
  let order = 0;
  const revisionLimits = {};
  const readExpedition = expedition => {
    if (!expedition || !takeId(expedition.id) || !Array.isArray(expedition.turns)) return null;
    const turns = [];
    for (const turn of expedition.turns) {
      if (!turn || !takeId(turn.id) || turn.order !== order + 1 ||
          !isRouteLineage(turn.lineageId) || !Number.isSafeInteger(turn.revision) ||
          turn.revision <= (revisionLimits[turn.lineageId] ?? 0) ||
          !Number.isSafeInteger(value.revisionLimits[turn.lineageId]) ||
          turn.revision > value.revisionLimits[turn.lineageId] ||
          (turn.lineageId === boundary.lineageId && turn.revision > boundary.revision) ||
          !Array.isArray(turn.steps) || !turn.steps.length ||
          (turn.at !== undefined && (!Number.isSafeInteger(turn.at) || turn.at < 0)) ||
          (turn.visibleSteps !== undefined && (!Array.isArray(turn.visibleSteps) ||
            !turn.visibleSteps.every((index, i) => Number.isSafeInteger(index) && index >= 0 &&
              index < turn.steps.length && (!i || index > turn.visibleSteps[i-1])))) ||
          !turn.steps.every((step, index) => isStep(step, turn.steps[index - 1]))) break;
      order++;
      revisionLimits[turn.lineageId] = turn.revision;
      turns.push({...turn,...(turn.context !== undefined && {context:readHistoryContext(turn.context)})});
    }
    return turns.length ? {id:expedition.id, turns} : null;
  };
  const archive = [];
  const prefix = {version:1, campaignId:value.campaignId, archive, active:null, revisionLimits};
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
