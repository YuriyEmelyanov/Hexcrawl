import {VTT_TABS, type VttTab} from './vttTabs.ts';

type ReferenceNavigation = {
  table?: string; card?: string; query?: string; itemQuery?: string; itemOpen?: boolean;
  game?: string; kind?: string; disclosure?: boolean; listTop?: number; reading?: string[];
};
type Navigation = {tab: VttTab; offsets: Partial<Record<VttTab, number>>; reference?: ReferenceNavigation};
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
const isTab = (value: unknown): value is VttTab => VTT_TABS.includes(value as VttTab);
const read = (scope: string) => {
  try {
    const raw = JSON.parse(sessionStorage.getItem(prefix + scope) ?? 'null');
    const offsets: Navigation['offsets'] = {};
    for (const tab of VTT_TABS) {
      const offset = raw?.offsets?.[tab];
      if (Number.isFinite(offset) && offset >= 0) offsets[tab] = offset;
    }
    return {tab: isTab(raw?.tab) ? raw.tab : 'hexcrawl', offsets, reference: raw?.reference ? parseReference(raw.reference) : undefined} as Navigation;
  } catch { return {tab: 'hexcrawl', offsets: {}} as Navigation; }
};

// Only presentation state. Never store authorization, room tokens, or authored content here.
export function workspaceNavigation(scope: string, allowed: readonly VttTab[] = VTT_TABS) {
  const state = read(scope);
  const primary: VttTab = allowed.includes('hexcrawl') ? 'hexcrawl' : allowed[0] ?? 'hexcrawl';
  const fallback = (tab: VttTab) => allowed.includes(tab) ? tab : primary;
  const save = () => {
    try { sessionStorage.setItem(prefix + scope, JSON.stringify(state)); }
    catch { /* Optional local preference. */ }
  };
  return {
    active: () => fallback(state.tab),
    reference: () => state.reference,
    setReference(reference: ReferenceNavigation) {
      state.reference = parseReference(reference);
      save();
    },
    select(tab: VttTab) { state.tab = fallback(tab); save(); return state.tab; },
    offset(tab: VttTab) { return state.offsets[tab] ?? 0; },
    capture(tab: VttTab, top: number) {
      if (!allowed.includes(tab) || !Number.isFinite(top) || top < 0) return;
      state.offsets[tab] = top;
      save();
    },
  };
}

export type WorkspaceNavigation = ReturnType<typeof workspaceNavigation>;
