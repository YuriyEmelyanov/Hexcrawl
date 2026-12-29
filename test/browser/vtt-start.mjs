import {selectSettingsPage} from './settings-tabs.mjs';
const startBlock = page => page.locator('[data-vtt-start]');
const party = page => page.locator('[data-vtt-party]');
const roomMode = page => page.locator('[data-vtt-map-edit]');
const launchError = page => page.locator('.vtt-preview-entry [role="alert"]:visible');
const activeTab = page => page.locator('[role=tab][data-vtt-tab][aria-selected=true]');

export const vttSelectedTab = page => activeTab(page).getAttribute('data-vtt-tab');

// The success announcement remains exposed to assistive technology even
// when intentionally not painted as a second row over the map.
export const vttMapRestored = page => page.locator('.vtt-preview-entry').getByRole('status')
  .filter({hasText:/^(Карта игры восстановлена\.|Game map restored\.)$/});


// Strict reload acceptance: no Play click and no tab change to get back into play.
export async function waitVttResume(page, expectedTab) {
  await roomMode(page).waitFor({state:'attached'});
  await party(page).waitFor({state:'attached'});
  if (expectedTab) await activeTab(page).and(page.locator(`[data-vtt-tab="${expectedTab}"]`)).waitFor({state:'attached'});
}

function startedOrError(page) {
  return startBlock(page).or(launchError(page)).first();
}

export async function chooseVttStart(page) {
  const block = startBlock(page);
  await startedOrError(page).waitFor({state:'attached'});
  if (await launchError(page).count()) throw new Error(await launchError(page).first().innerText());
  const confirm = page.locator('[data-vtt-start-confirm]');
  await confirm.waitFor();
  let key = await page.locator('[data-vtt-start-target]').first().getAttribute('data-vtt-start-target',{timeout:1000}).catch(()=>null);
  if (!key) {
    const target = page.locator('polygon.hex[data-hex-key]:not(.candidate)').first();
    key = await target.getAttribute('data-hex-key');
    await target.click();
  }
  await confirm.click();
  await party(page).and(page.locator(`[data-vtt-party="${key}"]`)).waitFor({state:'attached'});
}

// Travel scenarios declare normal weather as a fixture precondition.
// Real rooms still start with randomized weather. Dedicated weather
// scenarios exercise penalties and weather-driven changes separately.
export async function chooseClearCrowsWeather(page) {
  const widget=page.locator('summary[data-vtt-weather]').first();
  await widget.click();
  await page.locator('[data-vtt-weather-value]').selectOption('clear');
  await page.locator('summary[data-vtt-weather][aria-label=Ясно]').waitFor();
  await widget.click();
}

// Starting a second game deliberately requires Settings, the Games tab
// and its list, and a native confirmation. Do not bypass these in UI tests.
export async function openVttNewGameControl(page) {
  const settings=page.locator('[role=tab][data-vtt-tab=settings]');
  await settings.waitFor();
  if(await settings.getAttribute('aria-selected')!=='true')await settings.click();
  const expand=page.locator('.side-panel-toggle[aria-expanded=false]');
  if(await expand.isVisible())await expand.click();
  await selectSettingsPage(page,'games');
  const management=page.locator('[data-vtt-section=game-management]');
  await management.waitFor();
  const action=management.locator('[data-vtt-new-game]');
  await action.waitFor();
  return action;
}

export async function clickVttNewGame(page,{accept=true}={}) {
  const trigger=await openVttNewGameControl(page);
  let confirmed=false;
  const handle=async dialog=>{if(dialog.type()==='confirm')confirmed=true;await (accept?dialog.accept():dialog.dismiss());};
  page.on('dialog',handle);
  try {await trigger.click();if(!confirmed)throw Error('Missing New game confirmation');}
  finally {page.off('dialog',handle);}
}

export async function clickVttEntry(page, trigger, {expectFailure=false, acknowledgedAlert,newGame=false}={}) {
  const world=page.locator('[data-editor-mode] [data-vtt-tab=hexcrawl]');
  if(!newGame&&await world.count()&&await world.getAttribute('aria-selected')!=='true')await world.click();
  const allErrors = launchError(page);
  if (acknowledgedAlert) await allErrors.filter({hasText:acknowledgedAlert}).first().waitFor();
  // A prior rejected import can leave its notice visible while Play returns
  // to the unchanged live room. Ignore only the test's already verified text.
  const errors = acknowledgedAlert ? allErrors.filter({hasNotText:acknowledgedAlert}) : allErrors;
  const creating=newGame;
  if(newGame)await clickVttNewGame(page);else await trigger.click();
  if (expectFailure) {
    await errors.first().waitFor();
    return;
  }
  const ready = creating ? startBlock(page).or(errors).first() : startBlock(page).or(party(page)).or(errors).first();
  await ready.waitFor({state:'attached'});
  if (await errors.count()) throw new Error(await errors.first().innerText());
  if (await startBlock(page).count()) await chooseVttStart(page);
}
