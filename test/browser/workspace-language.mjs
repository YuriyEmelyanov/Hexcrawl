import {selectSettingsPage} from './settings-tabs.mjs';
export async function setWorkspaceLanguage(page, language) {
  const prior = await page.locator('html').getAttribute('lang');
  if (prior === language) return;
  const settings = page.locator('[role=tab][data-vtt-tab=settings]');
  if (!await settings.count()) {
    // Older pinned builds are still used by a few visual comparisons.
    const button = page.locator('.language-toggle');
    if (!await button.isVisible()) await page.locator('.header-links-toggle').click();
    await button.click();
    return;
  }
  const active = await page.locator('[data-vtt-tab][aria-selected=true]').getAttribute('data-vtt-tab');
  const collapsed = await page.locator('.side-panel-toggle').getAttribute('aria-expanded') === 'false';
  await settings.click();
  await selectSettingsPage(page,'general');
  const segment = page.locator(`#vtt-panel-settings button[data-workspace-language="${language}"]`);
  if (await segment.count()) await segment.click();
  else await page.locator('#vtt-panel-settings select[aria-label]').first().selectOption(language);
  if (active && active !== 'settings') await page.locator(`[role=tab][data-vtt-tab="${active}"]`).click();
  if (collapsed) await page.locator('.side-panel-toggle').click();
}

export async function toggleWorkspaceLanguage(page) {
  const current = await page.locator('html').getAttribute('lang');
  await setWorkspaceLanguage(page,current === 'en' ? 'ru' : 'en');
}
