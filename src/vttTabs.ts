export const VTT_TABS = ['world', 'hexcrawl', 'battle', 'chat', 'characters', 'reference', 'settings'] as const;
export type VttTab = typeof VTT_TABS[number];
export const VTT_PLAYER_TABS = VTT_TABS;
export const EDITOR_WORKSPACE_TABS = ['generation', 'hexcrawl', 'files', 'settings'] as const;
export type WorkspaceLanguage = 'ru' | 'en';
export const WORKSPACE_LANGUAGES = [['ru','Русский'], ['en','English']] as const;
export const workspaceLanguageLabel = (language: WorkspaceLanguage) => language === 'ru' ? 'Язык интерфейса' : 'Interface language';
export type EditorWorkspaceTab = typeof EDITOR_WORKSPACE_TABS[number];
export const workspaceTabLabel = (tab: VttTab | EditorWorkspaceTab, language: WorkspaceLanguage, editor = false) =>
  tab === 'generation' ? (language === 'ru' ? 'Генерация' : 'Generation') :
  tab === 'files' ? (language === 'ru' ? 'Файлы' : 'Files') :
  editor && tab === 'hexcrawl' ? (language === 'ru' ? 'Карта' : 'Map') : VTT_TAB_LABELS[language][tab];
export function readWorkspaceLanguage(fallback: WorkspaceLanguage): WorkspaceLanguage {
  try {
    const saved = localStorage.getItem('hexcrawl-ui-language');
    if (saved === 'en' || saved === 'ru') return saved;
  } catch { /* Optional local preferences. */ }
  return fallback;
}
export function saveWorkspaceLanguage(language: WorkspaceLanguage) {
  try { localStorage.setItem('hexcrawl-ui-language', language); }
  catch { /* The preference still applies in this page. */ }
}

export const VTT_TAB_LABELS = {
  ru: {world: 'Мир', hexcrawl: 'Гекскроул', battle: 'Бой', chat: 'Чат', characters: 'Персонажи', reference: 'Справочник', settings: 'Настройки'},
  en: {world: 'World', hexcrawl: 'Hexcrawl', battle: 'Battle', chat: 'Chat', characters: 'Characters', reference: 'Reference library', settings: 'Settings'},
};

export const VTT_TOOLBAR_LABELS = {
  ru: {panel: 'Рабочая панель', dice: 'Кубики'},
  en: {panel: 'Workspace panel', dice: 'Dice'},
};

export const VTT_TAB_ICON_PATHS: Record<VttTab | EditorWorkspaceTab, string> = {
  generation: 'M12 3 21 8v8l-9 5-9-5V8l9-5ZM12 8v8m-4-4h8',
  files: 'M3 19V6h7l2 3h9v10H3Z',
  world: 'M12 2.5 20.25 7.25v9.5L12 21.5l-8.25-4.75v-9.5L12 2.5ZM8.5 10 12 8l3.5 2v4L12 16l-3.5-2Z',
  hexcrawl: 'M5.2 4.1C3.9 5.2 3.8 7.3 4.2 9l1.3 3.2 4.8-1.6-.4-3.4C9.7 5.3 8.5 3.5 6.8 3.5ZM6.1 14.3l4.7-1.6.9 2.8-4.7 1.6ZM14 8.3c-1.1 1-1.2 3-.8 4.5l1.4 3.1 4.8-1.6-.4-3.1c-.2-2-1.5-3.7-3.2-3.7ZM15.2 18l4.7-1.6.9 2.9-4.7 1.6Z',
  battle: 'M3.5 3.5 8 4.5l12 12-3.5 3.5-12-12-1-4.5ZM20.5 3.5 16 4.5l-5.5 5.5M9 15l-5 5m13-5 4 4M3 16l5 5M16 21l5-5',
  chat: 'M20.5 11.5a7.5 7.5 0 0 1-7.5 7.5H10l-5 2 1.25-4.25A7.47 7.47 0 0 1 4 11.5 7.5 7.5 0 0 1 11.5 4H13a7.5 7.5 0 0 1 7.5 7.5ZM8.5 10h7m-7 3.5h5',
  characters: 'M16 21v-2a3.5 3.5 0 0 0-3.5-3.5h-6A3.5 3.5 0 0 0 3 19v2m18 0v-2a3.5 3.5 0 0 0-2.5-3.35M9.5 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm7.25-6.75a3.5 3.5 0 0 1 0 6.5',
  reference: 'M12 5.5C9.5 3.8 6.2 3.4 3.5 4.5v13c2.7-1.1 6-.7 8.5 1 2.5-1.7 5.8-2.1 8.5-1v-13c-2.7-1.1-6-.7-8.5 1Zm0 0v13',
  settings: 'M3.5 6h3m5 0h9m-17 6h9m5 0h3m-17 6h3m5 0h9m-9-12a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0Zm6 6a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0Zm-6 6a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0Z',
};

export const VTT_DICE_ICON_PATH = 'M12 2.5 20.5 7.5v9L12 21.5l-8.5-5v-9L12 2.5Zm0 0-4.5 14h9L12 2.5Zm-8.5 5 4 9 4.5 5 4.5-5 4-9';

export function navigateVttTabs(list: HTMLElement, event: Pick<KeyboardEvent, 'key' | 'target' | 'preventDefault'>) {
  const tabs = Array.from(list.querySelectorAll<HTMLButtonElement>('[role=tab]:not([disabled],[aria-disabled=true],[hidden])'));
  const index = tabs.findIndex(tab => tab === event.target);
  if (index < 0) return;
  const vertical = list.getAttribute('aria-orientation') === 'vertical';
  const targets: Record<string, HTMLButtonElement | undefined> = {
    [vertical ? 'ArrowUp' : 'ArrowLeft']: tabs[(index - 1 + tabs.length) % tabs.length],
    [vertical ? 'ArrowDown' : 'ArrowRight']: tabs[(index + 1) % tabs.length],
    Home: tabs[0],
    End: tabs[tabs.length - 1],
  };
  const target = targets[event.key];
  if (!target) return;
  event.preventDefault();
  target.focus();
  target.click();
}
