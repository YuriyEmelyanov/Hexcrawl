import assert from 'node:assert/strict';
import {mkdir, readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1', port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH, headless:true});
const loopback = createVttLoopbackFixture();
const origin = server.resolvedUrls.local[0];
const tab = (page, name) => page.locator(`[role=tab][data-vtt-tab="${name}"]`).click();
const supplies = page => page.locator('[data-inventory-holder="shared"]');
const personal = page => page.locator('[data-inventory-holder]:not([data-inventory-holder="shared"])');
const item = (holder, name) => holder.locator('[data-inventory-entry]').filter({hasText:name});
const amount = (holder, name, value) => item(holder, name).locator('.vtt-inventory__quantity')
  .getByText(String(value), {exact:true}).waitFor();
const send = form => form.getByRole('button', {name:/^(Сохранить|Save)$/}).click();

async function openPage(viewport) {
  const context = await browser.newContext({viewport, acceptDownloads:true});
  await loopback.attach(context);
  return context.newPage();
}

async function createHero(guest, name) {
  await tab(guest, 'characters');
  await guest.locator('#hero-player-name').waitFor();
  await guest.locator('.crow-create-toggle').click();
  await guest.locator('#create-assigned-hero').click();
  await guest.locator('#assigned-hero-name').fill(name);
  await guest.locator('#save-assigned-hero').click();
  await guest.locator('#assigned-heroes').getByRole('button', {name, exact:true}).waitFor();
  await personal(guest).getByText(name, {exact:false}).first().waitFor();
}

async function addItem(holder, name, quantity) {
  await holder.getByRole('button', {name:/^(Добавить|Add)$/}).click();
  const form = holder.locator('[data-inventory-action="inventory-add"]');
  await form.getByRole('textbox').fill(name);
  await form.getByRole('spinbutton').fill(String(quantity));
  await send(form);
}

async function transfer(holder, name, target) {
  await item(holder, name).getByRole('button', {name:/^(Передать|Transfer)$/}).click();
  const form = holder.locator('[data-inventory-action="inventory-transfer"]');
  await form.getByRole('combobox').locator(`option[value="${target}"]`).waitFor({state:'attached'});
  await form.getByRole('combobox').selectOption(target);
  await send(form);
}

async function readGameFile(master) {
  await tab(master, 'settings');
  const files = master.locator('[data-vtt-section="files"]');
  if (!await files.evaluate(node => node.open)) await files.locator(':scope > summary').click();
  const [download] = await Promise.all([master.waitForEvent('download'),
    files.getByRole('button',{name:/^(JSON игры мастера|Master game JSON)$/}).click()]);
  return readFile(await download.path());
}

try {
  const desktop = {width:980,height:800}, mobile = {width:390,height:844};
  const [master, first, second] = await Promise.all([openPage(desktop),openPage(desktop),openPage(mobile)]);
  const fixture = JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json', import.meta.url), 'utf8'));
  fixture.ui.selectedHex = {q:0,r:1};
  await master.goto(origin);
  await master.locator('.controls--transfer > button:not([disabled])').waitFor();
  await master.locator('input[type=file]').first().setInputFiles({name:'inventory-map.json', mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture))});
  await master.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  await master.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(master);
  await tab(master, 'settings');
  const invite = await master.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
  assert.ok(invite);
  await Promise.all([first.goto(invite),second.goto(invite)]);
  await createHero(first,'Мира');
  await createHero(second,'Рен');
  const recipient = await personal(second).getAttribute('data-inventory-holder');
  assert.ok(recipient);

  await tab(master,'reference');
  await master.getByText(/^(Карточки|Cards)$/).click();
  await master.locator('[data-vtt-reference-new-card]').click();
  const cardForm = master.locator('[data-vtt-reference-card-form]');
  await cardForm.getByLabel(/^(Название|Title)$/).fill('Рецепт только для мастера');
  await cardForm.getByLabel(/^(Текст|Text)/).fill('Закрытые детали рациона');
  await send(cardForm);
  await master.locator('[data-vtt-reference-card]').getByRole('heading', {name:'Рецепт только для мастера'}).waitFor();

  const ration = 'Походный рацион';
  await tab(master,'characters');
  await master.locator('[data-vtt-section="heroes"]').getByRole('button',{name:'Мира',exact:true}).click();
  await addItem(personal(master), ration, 2);
  await amount(personal(first), ration, 2);
  await item(personal(master), ration).getByRole('button',{name:/^(Связать с карточкой|Link item card)$/}).click();
  const linkForm = personal(master).locator('[data-inventory-action="inventory-link"]');
  await linkForm.getByRole('combobox').selectOption({label:'Рецепт только для мастера'});
  await send(linkForm);
  await item(personal(master), ration).getByText('Рецепт только для мастера',{exact:true}).waitFor();
  assert.doesNotMatch(await personal(first).textContent(), /Рецепт только для мастера|Закрытые детали рациона/);

  await transfer(personal(first), ration, recipient);
  await amount(personal(first), ration, 1);
  await amount(personal(second), ration, 1);
  await transfer(personal(second), ration, 'shared');
  await amount(supplies(first), ration, 1);
  await amount(supplies(second), ration, 1);
  const entryId = await item(supplies(second), ration).getAttribute('data-inventory-entry');
  let spendId;
  const dropped = loopback.dropNextResponse(({view, body}) => {
    if (view !== 'heroes' || !body) return false;
    const action = JSON.parse(body);
    if (action.kind !== 'inventory-spend' || action.entryId !== entryId) return false;
    spendId = action.requestId;
    return true;
  });
  await item(supplies(second), ration).getByRole('button',{name:/^(Списать|Spend)$/}).click();
  const spendForm = supplies(second).locator('[data-inventory-action="inventory-spend"]');
  await send(spendForm);
  await amount(supplies(first), ration, 0);
  assert.equal(dropped.status, 200, 'the master committed the operation before the reply was lost');
  await spendForm.waitFor({state:'hidden',timeout:8500});
  await amount(supplies(second), ration, 0);
  await amount(supplies(master), ration, 0);
  await amount(personal(master), ration, 1);

  for (const page of [master,second]) {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      'inventory controls fit the viewport');
  }
  if (process.env.VTT_INVENTORY_EVIDENCE) {
    const dir = process.env.VTT_INVENTORY_EVIDENCE;
    await mkdir(dir,{recursive:true});
    await master.screenshot({path:join(dir,'inventory-master-980.png')});
    await second.screenshot({path:join(dir,'inventory-player-390.png')});
  }

  const game = await readGameFile(master);
  const previous = JSON.parse(game);
  assert.equal(previous.vttMaster.snapshot.recovery.inventory.entries.length, 3);
  const spendReceipts = previous.vttMaster.snapshot.recovery.inventory.receipts
    .filter(({change}) => JSON.parse(change)[0] === 'inventory-spend');
  assert.deepEqual(spendReceipts.map(({id}) => id), [spendId]);
  const restored = await openPage(desktop);
  await restored.goto(origin);
  await restored.locator('.controls--transfer > button:not([disabled])').waitFor();
  await restored.locator('input[type=file]').first().setInputFiles({name:'master-game.json', mimeType:'application/json',buffer:game});
  await tab(restored,'characters');
  await restored.locator('[data-vtt-section="heroes"]').getByRole('button',{name:'Мира',exact:true}).click();
  await amount(personal(restored),ration,1);
  await amount(supplies(restored),ration,0);
  await item(personal(restored),ration).getByText('Рецепт только для мастера',{exact:true}).waitFor();
  const recovered = JSON.parse(await readGameFile(restored));
  assert.notEqual(recovered.vttMaster.masterKey, previous.vttMaster.masterKey);
  assert.deepEqual(recovered.vttMaster.snapshot.recovery.inventory.entries,
    previous.vttMaster.snapshot.recovery.inventory.entries);
  console.log('Inventory browser flow: master and two players, transfer, shared spend with a lost reply and exactly one receipt, private reference and clean-profile recovery.');
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
