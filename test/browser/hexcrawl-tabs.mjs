// Navigate through the same tabs a master uses. World point cards remain in
// World, with the single floating visibility dock supplying map actions.
export async function openHexcrawlTab(page,key) {
  const top=page.locator('[role=tab][data-vtt-tab=hexcrawl]');
  if(await top.getAttribute('aria-selected')!=='true')await top.click();
  const local=page.locator(`[data-hexcrawl-local-tab="${key}"]`);
  await local.waitFor();
  if(await local.getAttribute('aria-pressed')!=='true')await local.click();
}
export async function openVisibilityDock(page) {
  const toggle=page.locator('[data-vtt-visibility-dock-toggle]');
  await toggle.waitFor();
  if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
  await page.locator('[data-vtt-visibility-dock]').waitFor();
}
