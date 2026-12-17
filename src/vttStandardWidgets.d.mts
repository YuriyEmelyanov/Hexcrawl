export function mountStandardMapWidgets(host: HTMLElement, map: HTMLElement, language: 'ru' | 'en',
  settings?: HTMLElement | null, defaultHidden?: string[]): {
  useProfile(profile: string | undefined): void;
  dispose(): void;
};
