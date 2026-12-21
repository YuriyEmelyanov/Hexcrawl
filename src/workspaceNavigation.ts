import {VTT_TABS, type VttTab} from './vttTabs.ts';

type Navigation = {tab: VttTab; offsets: Partial<Record<VttTab, number>>; reference?: {table?: string; card?: string}};
const prefix = 'hexcrawl:workspace-navigation:v1:';
const referenceId = (id: unknown): string | undefined =>
  typeof id === 'string' && /^[a-z0-9._:-]{1,160}$/i.test(id) ? id : undefined;
const isTab = (value: unknown): value is VttTab => VTT_TABS.includes(value as VttTab);
const read = (scope: string) => {
  try {
    const raw = JSON.parse(sessionStorage.getItem(prefix + scope) ?? 'null');
    const offsets: Navigation['offsets'] = {};
    for (const tab of VTT_TABS) {
      const offset = raw?.offsets?.[tab];
      if (Number.isFinite(offset) && offset >= 0) offsets[tab] = offset;
    }
    return {tab: isTab(raw?.tab) ? raw.tab : 'hexcrawl', offsets, reference: {table:referenceId(raw?.reference?.table), card:referenceId(raw?.reference?.card)}} as Navigation;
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
    setReference(table?: string, card?: string) {
      state.reference = {table:referenceId(table), card:referenceId(card)};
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
