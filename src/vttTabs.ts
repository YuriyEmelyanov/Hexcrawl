export const VTT_TABS = ['world', 'hexcrawl', 'battle', 'chat', 'characters', 'reference', 'settings'] as const;
export type VttTab = typeof VTT_TABS[number];
export const VTT_PLAYER_TABS = VTT_TABS;
export const EDITOR_WORKSPACE_TABS = ['generation', 'hexcrawl', 'settings'] as const;
export type WorkspaceLanguage = 'ru' | 'en';
export const WORKSPACE_LANGUAGES = [['en','English'], ['ru','Русский']] as const;
export const workspaceLanguageLabel = (language: WorkspaceLanguage) => language === 'ru' ? 'Язык интерфейса' : 'Interface language';
export type EditorWorkspaceTab = typeof EDITOR_WORKSPACE_TABS[number];
export const workspaceTabLabel = (tab: VttTab | EditorWorkspaceTab, language: WorkspaceLanguage, editor = false) =>
  tab === 'generation' ? (language === 'ru' ? 'Генерация' : 'Generation') :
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

/** Shared engraved workspace artwork for master and player tabs. */
export function workspaceTabIcon(tab: VttTab | EditorWorkspaceTab, editor = false) {
  const key = editor && tab === 'hexcrawl' ? 'world' : tab;
  const extension = key === 'generation' || key === 'world' || key === 'settings' ? 'webp' : 'svg';
  return '/workspace/' + key + '.' + extension;
}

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
