type RecoveryBoundary = {revision:number; recovery?:Record<string, unknown>};
type SavedTurn = {id:string; order:number; steps:unknown[]};

function routeJournal(source:RecoveryBoundary):{campaignId:string; closedIds:string[]; turns:SavedTurn[]} | undefined {
  const history = source.recovery?.routeHistory as {journal?:{
    campaignId?:unknown; archive?:unknown; active?:unknown;
  }} | undefined;
  const journal = history?.journal;
  if (!journal || typeof journal.campaignId !== 'string' || !Array.isArray(journal.archive)) return;
  const expeditions = journal.active ? [...journal.archive, journal.active] : journal.archive;
  const turns:SavedTurn[] = [];
  for (const expedition of expeditions) {
    if (typeof expedition?.id !== 'string' || !Array.isArray(expedition.turns)) return;
    for (const turn of expedition.turns) {
      if (typeof turn?.id !== 'string' || !Number.isSafeInteger(turn.order) || !Array.isArray(turn.steps)) return;
      turns.push(turn);
    }
  }
  return {campaignId:journal.campaignId, closedIds:journal.archive.map(expedition => expedition.id), turns};
}

// The caller reads the cache by the same master key as the selected file. A
// higher revision alone cannot replace a different branch of the route.
export function preferCachedRouteRecovery(file:RecoveryBoundary, cached:RecoveryBoundary):boolean {
  if (cached.revision <= file.revision) return false;
  const old = routeJournal(file);
  const next = routeJournal(cached);
  if (!next) return false;
  if (!old) return true;
  return old.campaignId === next.campaignId && old.turns.length <= next.turns.length &&
    old.closedIds.every((id, index) => id === next.closedIds[index]) &&
    old.turns.every((turn, index) => {
      const current = next.turns[index];
      return current.id === turn.id && current.order === turn.order &&
        JSON.stringify(current.steps) === JSON.stringify(turn.steps);
    });
}
