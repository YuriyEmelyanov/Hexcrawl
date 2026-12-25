export async function openEditorTab(page, key) {
  let tab=page.locator(`[role=tab][data-vtt-tab="${key}"]`);
  if(key==='files'&&!await tab.count())tab=page.locator('[role=tab][data-vtt-tab="generation"]');
  if(!await tab.count())return; // Baseline comparison and game-only surfaces.
  if(await tab.getAttribute('aria-selected')!=='true')await tab.click();
  await tab.and(page.locator('[aria-selected=true]')).waitFor({state:'attached'});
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
  const transfer=page.locator(':is(.startup-load-map,.controls--transfer > button):not([disabled])').first();
  // Generation owns transfer actions in the redesign; old comparison builds use Files.
  const generation=page.locator('[role=tab][data-vtt-tab=generation]');
  await files.or(generation).or(transfer).filter({visible:true}).first().waitFor();
  if (await files.isVisible()) await openEditorTab(page,'files');
  else if(await generation.isVisible()) await openEditorTab(page,'generation');
  await transfer.waitFor();
  const [chooser]=await Promise.all([page.waitForEvent('filechooser'), transfer.click()]);
  await chooser.setFiles(file);
  if(await page.locator('[data-author-workspace][aria-busy]').count())await page.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
}

export async function openEditorDetail(page, key) {
  await openEditorTab(page,'hexcrawl');
  const tab=page.locator(`[data-editor-detail="${key}"]`);
  if(await tab.count()&&await tab.getAttribute('aria-selected')!=='true')await tab.click();
}

export async function openEditorSetting(page, selector, action) {
  const prior=await page.locator('[data-vtt-tab][aria-selected=true]').getAttribute('data-vtt-tab');
  const control=page.locator(selector);
  if(!await control.isVisible())await openEditorTab(page,selector.includes('world-seed')?'generation':'settings');
  const result=await action(control);
  if(prior)await openEditorTab(page,prior);
  return result;
}
