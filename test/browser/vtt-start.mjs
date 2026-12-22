const startBlock = page => page.locator('[data-vtt-start]');
const party = page => page.locator('[data-vtt-party]');
const roomMode = page => page.locator('[data-vtt-map-edit]');
const launchError = page => page.locator('.vtt-preview-entry [role="alert"]:visible');
const activeTab = page => page.locator('[role=tab][data-vtt-tab][aria-selected=true]');

export const vttSelectedTab = page => activeTab(page).getAttribute('data-vtt-tab');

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
  if (!await block.isVisible()) {
    await page.locator('[role=tab][data-vtt-tab=hexcrawl]').click();
  }
  const choose = page.locator('[data-vtt-start-pick]:visible');
  const status = block.getByRole('status').filter({visible:true});
  await status.or(choose).first().waitFor();
  if (await choose.count()) await choose.click();
  await status.waitFor();
  const selection = page.locator('[data-selected-hex]').first();
  const selected = await selection.count() ? await selection.getAttribute('data-selected-hex') : null;
  const targets = page.locator('polygon.hex[data-hex-key]:not(.candidate)');
  const target = selected ? targets.and(page.locator(`[data-hex-key="${selected}"]`)).first() : targets.first();
  const key = await target.getAttribute('data-hex-key');
  await target.click();
  await page.locator('[data-vtt-start-confirm]').click();
  await party(page).and(page.locator(`[data-vtt-party="${key}"]`)).waitFor({state:'attached'});
}

export async function clickVttEntry(page, trigger, {expectFailure=false}={}) {
  const creating = /Новая игра|New game/.test(await trigger.textContent());
  await trigger.click();
  if (expectFailure) {
    await launchError(page).first().waitFor();
    return;
  }
  const ready = creating ? startedOrError(page) : startBlock(page).or(party(page)).or(launchError(page)).first();
  await ready.waitFor({state:'attached'});
  if (await launchError(page).count()) throw new Error(await launchError(page).first().innerText());
  if (await startBlock(page).count()) await chooseVttStart(page);
}
