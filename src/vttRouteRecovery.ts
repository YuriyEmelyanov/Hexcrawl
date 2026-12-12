type RecoveryBoundary = {revision:number; recovery?:Record<string, unknown>};
type SavedTurn = {id:string; order:number; steps:unknown[]};
type RouteRecovery = {boundary?:{lineageId?:unknown}; journal?:{
  campaignId?:unknown; archive?:unknown; active?:unknown;
} | null};

const routeHistory = (source:RecoveryBoundary) => source.recovery?.routeHistory as RouteRecovery | undefined;

function routeJournal(source:RecoveryBoundary):{campaignId:string; closedIds:string[]; turns:SavedTurn[]} | undefined {
  const journal = routeHistory(source)?.journal;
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
export function preferCachedRouteRecovery(
  file:RecoveryBoundary, cached:RecoveryBoundary, verifiedLegacyLineage?:string
):boolean {
  if (cached.revision <= file.revision) return false;
  const cachedLineage = routeHistory(cached)?.boundary?.lineageId;
  if (file.recovery && file.recovery.routeHistory === undefined && verifiedLegacyLineage) {
    return cachedLineage === verifiedLegacyLineage &&
      file.recovery.mapDigest === cached.recovery?.mapDigest;
  }
  const lineage = routeHistory(file)?.boundary?.lineageId;
  if (typeof lineage !== 'string' || lineage !== cachedLineage) return false;
  const old = routeJournal(file);
  const next = routeJournal(cached);
  if (!old) return routeHistory(file)?.journal === null && (Boolean(next) || routeHistory(cached)?.journal === null);
  if (!next) return false;
  return old.campaignId === next.campaignId && old.turns.length <= next.turns.length &&
    old.closedIds.every((id, index) => id === next.closedIds[index]) &&
    old.turns.every((turn, index) => {
      const current = next.turns[index];
      return current.id === turn.id && current.order === turn.order &&
        JSON.stringify(current.steps) === JSON.stringify(turn.steps);
    });
}
