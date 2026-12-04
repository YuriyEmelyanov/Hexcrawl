// A returning room bypasses the chooser. The editor's highlighted hex still
// needs an explicit map click when creating a new room.
export async function chooseVttStart(page) {
  const selection = page.locator('[data-selected-hex]').first();
  const key = await selection.count() ? await selection.getAttribute('data-selected-hex') : null;
  const targets = page.locator('polygon.hex[data-hex-key]:not(.candidate)');
  const target = key ? targets.and(page.locator(`[data-hex-key="${key}"]`)).first() : targets.first();
  await target.click();
  await page.locator('[data-vtt-start-confirm]').click();
}

export async function clickVttEntry(page, trigger) {
  const chooser = page.locator('[data-vtt-start-confirm]');
  const room = page.locator('[data-vtt-position]');
  const alreadyPlaying = await room.isVisible();
  await trigger.click();
  if (!alreadyPlaying) await chooser.or(room).or(page.locator('[role="alert"]:visible')).first().waitFor();
  if (await chooser.isVisible()) await chooseVttStart(page);
}
