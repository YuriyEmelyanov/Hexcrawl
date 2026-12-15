import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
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

try {
  const desktop = {width:980,height:800}, mobile = {width:390,height:844};
  const [master, first, second] = await Promise.all([openPage(desktop),openPage(desktop),openPage(mobile)]);
  for (const page of [master,first,second]) page.setDefaultTimeout(15000);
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

  const ration = 'Походный рацион';
  await tab(master,'characters');
  const heroes = master.locator('[data-vtt-section="heroes"]');
  await heroes.getByRole('button',{name:'Рен',exact:true}).waitFor();
  await heroes.getByRole('button',{name:'Мира',exact:true}).click();
  await addItem(personal(master),ration,1);
  await personal(master).locator('[data-inventory-action=inventory-add]').waitFor({state:'hidden'});
  await amount(personal(master),ration,1);
  await amount(personal(first),ration,1);
  const pin = item(personal(first),ration).getByRole('button',{name:/^(Закрепить на карте|Pin to map):/});
  await pin.click();
  await pin.click();
  const widget = first.locator('.vtt-inventory-pin');
  assert.equal(await widget.count(),1);
  await widget.filter({hasText:'1'}).waitFor();
  assert.equal(await second.locator('.vtt-inventory-pin').count(),0);
  await tab(first,'settings');
  const option = first.getByRole('checkbox',{name:'Мира: Походный рацион'});
  await option.uncheck();
  await widget.waitFor({state:'detached'});
  await option.check();
  await widget.filter({hasText:'1'}).waitFor();
  await tab(first,'hexcrawl');
  await widget.click();
  await first.locator('[data-vtt-tab="characters"][aria-selected="true"]').waitFor();
  await item(personal(first),ration).getByRole('button',{name:/^(Списать|Spend)$/}).click();
  await send(personal(first).locator('[data-inventory-action="inventory-spend"]'));
  await widget.filter({hasText:'0'}).waitFor();
  await first.reload();
  await widget.filter({hasText:'0'}).waitFor();
  await first.setViewportSize(mobile);
  assert.equal(await first.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
  const label = (await first.locator('#hero-player-name').textContent()).replace(/^Вы: /,'');
  const assignments = heroes.locator('details').filter({has:master.locator('summary',{hasText:/^(Назначения игрокам|Player assignments)$/})});
  await assignments.locator('summary').click();
  await assignments.getByRole('combobox').selectOption({label});
  await assignments.getByRole('checkbox',{name:'Мира',exact:true}).uncheck();
  await widget.waitFor({state:'detached'});
  assert.equal(await first.locator('#vtt-panel-settings').getByText(/Мира: Походный рацион/).count(),0);
  const saved = await first.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith('hexcrawl:inventory-pins:v1:')));
  assert.doesNotMatch(JSON.stringify(saved),/Мира|Походный рацион|quantity/);
  console.log('Live inventory pin: one instance, updates 1→0, returns to source, reloads at 0, isolates second guest and clears on revocation.');
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
