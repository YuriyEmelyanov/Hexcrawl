export async function openEditorTab(page, key) {
  const tab=page.locator(`[role=tab][data-vtt-tab="${key}"]`);
  if(!await tab.count())return; // Baseline comparison and game-only surfaces.
  if(await tab.getAttribute('aria-selected')!=='true')await tab.click();
}
export async function editorAction(page, action) {
  await openEditorTab(page,'generation');
  return action();
}

export const mapSearch = page => page.locator('.map-names input[type=search]');
export async function openEditorSearch(page) {
  const search=mapSearch(page);
  if(await search.getAttribute('aria-expanded')!=='true')await search.click();
}
export async function closeEditorSearch(page) {
  const search=mapSearch(page);
  if(await search.getAttribute('aria-expanded')==='true')await search.press('Escape');
}
