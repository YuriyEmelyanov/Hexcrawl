export async function chooseVttStart(page) {
  const choose = page.locator('[data-vtt-start-pick]');
  if (await choose.isVisible()) await choose.click();
  await page.locator('[data-vtt-start] [role=status]').waitFor();
  const selection = page.locator('[data-selected-hex]').first();
  const key = await selection.count() ? await selection.getAttribute('data-selected-hex') : null;
  const targets = page.locator('polygon.hex[data-hex-key]:not(.candidate)');
  const target = key ? targets.and(page.locator(`[data-hex-key="${key}"]`)).first() : targets.first();
  await target.click();
  await page.locator('[data-vtt-start-confirm]').click();
  await page.locator('[data-vtt-party]').waitFor({state:'attached'});
}

export async function clickVttEntry(page, trigger) {
  const creating = /Новая игра|New game/.test(await trigger.textContent());
  const chooser = page.locator('[data-vtt-start]');
  const activeRoom = page.locator('[data-vtt-movement]');
  const error = page.locator('[role="alert"]:visible');
  await trigger.click();
  await (creating ? chooser.or(error) : chooser.or(activeRoom).or(error)).first().waitFor();
  if (await chooser.isVisible() && await chooser.isEnabled()) await chooseVttStart(page);
}
