// Existing room recovery has no new start dialog.
export async function clickVttEntry(page, trigger) {
  await trigger.click();
  const confirm = page.locator('[data-vtt-start-confirm]');
  if (await confirm.isVisible()) await confirm.click();
}
