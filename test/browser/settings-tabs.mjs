// Select a visible local settings page through the same tab a user clicks.
export async function selectSettingsPage(page,key) {
  const local=page.locator('[data-settings-tab="'+key+'"]');
  if(key==='general'&&!await local.count())return; // one-page editor / guest
  await local.click();
  await local.and(page.locator('[aria-selected=true]')).waitFor();
}
