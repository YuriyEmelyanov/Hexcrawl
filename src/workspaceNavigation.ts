import {VTT_TABS, type VttTab, type EditorWorkspaceTab} from './vttTabs.ts';

type ReferenceNavigation = {
  table?: string; card?: string; query?: string; itemQuery?: string; itemOpen?: boolean;
  game?: string; kind?: string; disclosure?: boolean; listTop?: number; reading?: string[];
};
type WorkspaceTab = VttTab | EditorWorkspaceTab;
type Navigation<T extends WorkspaceTab> = {tab: T; offsets: Partial<Record<T, number>>; battleView?:boolean; reference?: ReferenceNavigation};
const prefix = 'hexcrawl:workspace-navigation:v1:';
const referenceId = (id: unknown): string | undefined =>
  typeof id === 'string' && /^[a-z0-9._:-]{1,160}$/i.test(id) ? id : undefined;
const textFilter = (value: unknown) =>
  typeof value === 'string' && value.length <= 120 && !/[\u0000-\u001f\u007f]/.test(value) ? value : undefined;
const parseReference = (value: unknown): ReferenceNavigation => {
  const raw = value as ReferenceNavigation | undefined;
  return {table:referenceId(raw?.table), card:referenceId(raw?.card),
    query:textFilter(raw?.query), itemQuery:textFilter(raw?.itemQuery),
    itemOpen:typeof raw?.itemOpen === 'boolean' ? raw.itemOpen : undefined,
    game:raw?.game === '' ? '' : referenceId(raw?.game), kind:referenceId(raw?.kind),
    disclosure:typeof raw?.disclosure === 'boolean' ? raw.disclosure : undefined,
    listTop:Number.isFinite(raw?.listTop) && raw!.listTop! >= 0 ? raw!.listTop : undefined,
    reading:Array.isArray(raw?.reading) ? raw.reading.slice(0,30).map(referenceId).filter((value): value is string => !!value) : undefined};
};
const read = <T extends WorkspaceTab>(scope: string, allowed: readonly T[], primary: T): Navigation<T> => {
  try {
    const raw = JSON.parse(sessionStorage.getItem(prefix + scope) ?? 'null');
    const offsets: Navigation<T>['offsets'] = {};
    for (const tab of allowed) {
      const offset = raw?.offsets?.[tab];
      if (Number.isFinite(offset) && offset >= 0) offsets[tab] = offset;
    }
    return {tab: allowed.includes(raw?.tab) ? raw.tab : primary, offsets, battleView:typeof raw?.battleView==='boolean'?raw.battleView:raw?.tab==='battle', reference: raw?.reference ? parseReference(raw.reference) : undefined};
  } catch { return {tab: primary, offsets: {}}; }
};

// Only presentation state. Never store authorization, room tokens, or authored content here.
export function workspaceNavigation<T extends WorkspaceTab = VttTab>(scope: string, allowed: readonly T[] = VTT_TABS as unknown as readonly T[]) {
  const common = 'hexcrawl' as T;
  const primary = allowed.includes(common) ? common : allowed[0] ?? common;
  const state = read(scope, allowed, primary);
  const fallback = (tab: T) => allowed.includes(tab) ? tab : primary;
  const save = () => {
    try { sessionStorage.setItem(prefix + scope, JSON.stringify(state)); }
    catch { /* Optional local preference. */ }
  };
  return {
    active: () => fallback(state.tab),
    battleView:()=>allowed.includes('battle' as T)&&state.battleView===true,
    reference: () => state.reference,
    setReference(reference: ReferenceNavigation) {
      state.reference = parseReference(reference);
      save();
    },
    select(tab: T) { state.tab = fallback(tab); if(['battle','world','hexcrawl'].includes(state.tab))state.battleView=state.tab==='battle'; save(); return state.tab; },
    offset(tab: T) { return state.offsets[tab] ?? 0; },
    capture(tab: T, top: number) {
      if (!allowed.includes(tab) || !Number.isFinite(top) || top < 0) return;
      state.offsets[tab] = top;
      save();
    },
  };
}

export type WorkspaceNavigation<T extends WorkspaceTab = VttTab> = ReturnType<typeof workspaceNavigation<T>>;
