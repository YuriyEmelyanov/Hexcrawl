export const VTT_TABS = ['hexcrawl', 'chat', 'characters', 'settings'] as const;
export type VttTab = typeof VTT_TABS[number];

export const VTT_TAB_LABELS = {
  ru: {hexcrawl: 'Гекскроул', chat: 'Чат', characters: 'Персонажи', settings: 'Настройки'},
  en: {hexcrawl: 'Hexcrawl', chat: 'Chat', characters: 'Characters', settings: 'Settings'},
};

export function navigateVttTabs(list: HTMLElement, event: Pick<KeyboardEvent, 'key' | 'target' | 'preventDefault'>) {
  const tabs = Array.from(list.querySelectorAll<HTMLButtonElement>('[role=tab]'));
  const index = tabs.findIndex(tab => tab === event.target);
  if (index < 0) return;
  const targets: Record<string, HTMLButtonElement | undefined> = {
    ArrowLeft: tabs[(index - 1 + tabs.length) % tabs.length],
    ArrowRight: tabs[(index + 1) % tabs.length],
    Home: tabs[0],
    End: tabs[tabs.length - 1],
  };
  const target = targets[event.key];
  if (!target) return;
  event.preventDefault();
  target.focus();
  target.click();
}
