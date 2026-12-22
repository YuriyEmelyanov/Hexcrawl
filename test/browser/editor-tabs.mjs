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

export async function uploadEditorMap(page, file) {
  const files=page.locator('[role=tab][data-vtt-tab="files"]');
  const transfer=page.locator('.controls--transfer > button:not([disabled])').first();
  // Older comparative builds keep the same transfer control on their only tab.
  await files.or(transfer).filter({visible:true}).first().waitFor();
  if (await files.isVisible()) await openEditorTab(page,'files');
  const [chooser]=await Promise.all([page.waitForEvent('filechooser'), transfer.click()]);
  await chooser.setFiles(file);
}

export async function openEditorDetail(page, key) {
  await openEditorTab(page,'hexcrawl');
  const tab=page.locator(`[data-editor-detail="${key}"]`);
  if(await tab.count()&&await tab.getAttribute('aria-selected')!=='true')await tab.click();
}

export async function openEditorSetting(page, selector, action) {
  const prior=await page.locator('[data-vtt-tab][aria-selected=true]').getAttribute('data-vtt-tab');
  const control=page.locator(selector);
  if(!await control.isVisible())await openEditorTab(page,'settings');
  const result=await action(control);
  if(prior)await openEditorTab(page,prior);
  return result;
}
