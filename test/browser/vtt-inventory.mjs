import {uploadEditorMap} from './editor-tabs.mjs';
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
let commonId;
const supplies = page => page.locator('[data-classic-holder="'+commonId+'"]');
const personal = page => page.locator('[data-classic-holder]').filter({has:page.getByRole('heading',{name:/^(Рюкзак|Backpack)$/})});
const item = (holder, name) => holder.locator('[data-entry]').filter({hasText:name});
const amount = async (holder, name, value) => {
  const tile=item(holder,name);
  if(value===0)return tile.waitFor({state:'hidden'});
  await tile.waitFor();
  if(value>1)await tile.getByText('×'+value,{exact:false}).first().waitFor();
};
const send = form => form.getByRole('button', {name:/^(Сохранить|Save)$/}).click();

async function openPage(viewport) {
  const context = await browser.newContext({viewport, acceptDownloads:true});
  await loopback.attach(context);
  const page=await context.newPage();page.setDefaultTimeout(12_500);return page;
}

async function createHero(guest, name) {
  await tab(guest, 'characters');
  await guest.locator('#hero-player-name').waitFor({state:'attached'});
  await guest.locator('.crow-create-toggle').click();
  await guest.locator('#create-assigned-hero').click();
  await guest.locator('#assigned-hero-name').fill(name);
  await guest.locator('#save-assigned-hero').click();
  await guest.locator('#assigned-heroes').getByRole('button', {name, exact:true}).waitFor();
  await personal(guest).getByRole('heading', {name:/^(Рюкзак|Backpack)$/}).waitFor();
}

async function addItem(holder, name, quantity) {
  await holder.getByRole('button', {name:/^\+ (Предмет|Item)$/}).first().click();
  const panel=holder.page().locator('.classic-slot-picker');
  await panel.getByText(/^(Свой предмет|Custom item)$/).click();
  const form = panel.locator('[data-inventory-action="classic-add-custom"]');
  await form.getByRole('textbox').fill(name);
  await form.getByRole('spinbutton').fill(String(quantity));
  await send(form);
}
async function openItemForm(holder,name,title) {
  const tile=item(holder,name); const id=await tile.getAttribute('data-entry');
  const controls=holder.locator('[data-classic-entry-controls="'+id+'"]');
  if(!await controls.isVisible())await tile.click();
  const menu=controls.locator('details').filter({has:holder.page().locator('summary').filter({hasText:title})});
  await menu.locator('summary').click();
  return menu.locator('form');
}
async function transfer(holder, name, target) {
  const form=await openItemForm(holder,name,/^(Передать|Transfer)$/);
  await form.getByRole('combobox').locator(`option[value="${target}"]`).waitFor({state:'attached'});
  await form.getByRole('combobox').selectOption(target);
  const quantity=form.getByRole('spinbutton');
  if(await quantity.count())await quantity.fill('1');
  await send(form);
}

async function readGameFile(master) {
  await tab(master, 'settings');
  const files = master.locator('[data-vtt-game-files]');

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
  await master.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
  await uploadEditorMap(master, {name:'inventory-map.json', mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture))});
  await master.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  await master.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(master);
  await tab(master, 'settings');
  const invite = await master.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
  assert.ok(invite);
  await Promise.all([first.goto(invite),second.goto(invite)]);
  await createHero(first,'Мира');
  await createHero(second,'Рен');
  const recipient = await personal(second).getAttribute('data-classic-holder');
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
  const linkForm=await openItemForm(personal(master),ration,/^(Связать с карточкой|Link item card)$/);
  await linkForm.getByRole('combobox').selectOption({label:'Рецепт только для мастера'});
  await send(linkForm);
  await item(personal(master), ration).locator('small').getByText('Рецепт только для мастера',{exact:true}).waitFor();
  assert.doesNotMatch(await personal(first).textContent(), /Рецепт только для мастера|Закрытые детали рациона/);

  await transfer(personal(first), ration, recipient);
  await amount(personal(first), ration, 1);
  await amount(personal(second), ration, 1);
  const stashes = page=>page.getByRole('button',{name:/^(Схроны|Stashes)$/}).click();
  const play = page=>page.getByRole('button',{name:/^(Игра|Play)$/}).click();
  await stashes(master);
  assert.equal(await master.locator('[data-classic-holder="shared"]').count(),0);
  await master.getByRole('button',{name:/^\+ (Схрон|Stash)$/}).click();
  await master.getByRole('textbox',{name:/^(Название схрона|Stash name)$/}).fill('Схрон у лагеря');
  await master.getByRole('checkbox',{name:/^(Доступ для всех|Shared access)$/}).check();
  await master.locator('.crow-stash-editor').getByRole('button',{name:/^(Добавить|Add)$/}).click();
  const local=master.locator('[data-classic-holder]').filter({hasText:'Схрон у лагеря'});try{await local.waitFor();}catch(e){console.error('STASH GM',await master.locator('body').innerText());await master.screenshot({path:'/tmp/stash-classic-fail.png'});throw e;}
  commonId=await local.getAttribute('data-classic-holder');assert.ok(commonId&&commonId!=='shared');
  await stashes(second);try{await supplies(second).waitFor();}catch(e){console.error('GM',await master.locator('body').innerText(),'OTHER',await second.locator('body').innerText());throw e;}await play(second);
  await transfer(personal(second), ration, commonId);
  await Promise.all([stashes(first),stashes(second)]);
  await amount(supplies(first), ration, 1);
  await amount(supplies(second), ration, 1);
  const entryId = await item(supplies(second), ration).getAttribute('data-entry');
  // Move the real party to another cell and reload. The same communal stash
  // must be unavailable to both players, but manually editable by the GM.
  const relocate=async key=>{
    await tab(master,'hexcrawl');await master.locator('[data-vtt-relocate]').click();await master.locator('polygon.hex[data-hex-key="'+key+'"]').first().click();
    await master.locator('[data-vtt-relocation-target="'+key+'"]').waitFor({state:'attached'});
    await master.locator('[data-vtt-relocate-confirm]').click();await master.locator('[data-vtt-party="'+key+'"]').waitFor({state:'attached'});
  };
  await relocate('0,0');
  await supplies(first).waitFor({state:'detached'});await supplies(second).waitFor({state:'detached'});
  await tab(master,'characters');await master.locator('[data-vtt-section="heroes"]').getByRole('button',{name:'Мира',exact:true}).click();await stashes(master);
  await supplies(master).waitFor();assert.equal(await supplies(master).getAttribute('data-stash-remote'),'true');
  assert.match(await supplies(master).innerText(),/0, 1 · (Вне гекса отряда|Away from party)/);
  const remoteNote='Предмет добавлен мастером';await addItem(supplies(master),remoteNote,1);await amount(supplies(master),remoteNote,1);
  assert.equal(await item(first.locator('#vtt-panel-characters'),remoteNote).count(),0);
  assert.equal(await item(second.locator('#vtt-panel-characters'),remoteNote).count(),0);
  await Promise.all([first.reload(),second.reload()]);
  for(const [page,name] of [[first,'Мира'],[second,'Рен']]){
    await tab(page,'characters');await page.locator('#assigned-heroes').getByRole('button',{name,exact:true}).click();await stashes(page);assert.equal(await supplies(page).count(),0);
  }
  await relocate('0,1');await amount(supplies(first),ration,1);await amount(supplies(second),ration,1);await amount(supplies(first),remoteNote,1);await amount(supplies(second),remoteNote,1);
  assert.equal(await item(supplies(second),ration).getAttribute('data-entry'),entryId);
  await tab(master,'characters');await master.locator('[data-vtt-section="heroes"]').getByRole('button',{name:'Мира',exact:true}).click();await stashes(master);
  await amount(supplies(master),ration,1);assert.equal(await supplies(master).getAttribute('data-stash-remote'),'false');
  let spendId;
  const dropped = loopback.dropNextResponse(({view, body}) => {
    if (view !== 'heroes' || !body) return false;
    const action = JSON.parse(body);
    if (action.kind !== 'inventory-spend' || action.entryId !== entryId) return false;
    spendId = action.requestId;
    return true;
  });
  const spendForm=await openItemForm(supplies(second),ration,/^(Списать|Spend)$/);
  await send(spendForm);
  await amount(supplies(first), ration, 0);
  assert.equal(dropped.status, 200, 'the master committed the operation before the reply was lost');
  await spendForm.waitFor({state:'hidden',timeout:8500});
  await amount(supplies(second), ration, 0);
  await amount(supplies(master), ration, 0);
  await play(master);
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
  await restored.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
  await uploadEditorMap(restored, {name:'master-game.json', mimeType:'application/json',buffer:game});
  await tab(restored,'characters');
  await restored.locator('[data-vtt-section="heroes"]').getByRole('button',{name:'Мира',exact:true}).click();
  await amount(personal(restored),ration,1);
  await stashes(restored);await amount(supplies(restored),ration,0);await amount(supplies(restored),remoteNote,1);await play(restored);
  await item(personal(restored),ration).locator('small').getByText('Рецепт только для мастера',{exact:true}).waitFor();
  const recovered = JSON.parse(await readGameFile(restored));
  assert.notEqual(recovered.vttMaster.masterKey, previous.vttMaster.masterKey);
  assert.deepEqual(recovered.vttMaster.snapshot.recovery.inventory.entries,
    previous.vttMaster.snapshot.recovery.inventory.entries);
  // The slot picker is not the standalone Compendium: inspecting has no
  // side effect, and adding writes the same canonical ID to exactly one tile.
  await tab(restored,'characters');
  await restored.locator('[data-vtt-section="heroes"]').getByRole('button',{name:'Мира',exact:true}).click();
  const pack=personal(restored);
  await pack.getByRole('button',{name:/^\+ (Предмет|Item)$/}).first().click();
  const picker=restored.locator('.classic-slot-picker');
  await picker.getByRole('searchbox').fill('Heavy Armor');
  await picker.getByRole('button',{name:/^(Тяжёлая броня|Heavy Armor)$/}).click();
  const canonical=picker.locator('[data-compendium-item-id]');
  await canonical.waitFor();
  assert.equal(await canonical.getAttribute('data-compendium-item-id'),'crow-pt3-item-heavy-armor');
  assert.equal(await item(pack,/Тяжёлая броня|Heavy Armor/).count(),0);
  await canonical.getByRole('button',{name:/^(Добавить|Add)$/}).click();
  const armor=item(pack,/Тяжёлая броня|Heavy Armor/);
  await armor.waitFor();
  assert.equal(await armor.count(),1);
  assert.equal(await armor.locator('svg image').getAttribute('href'),'/crows/items/crow-pt3-item-heavy-armor.webp');
  await pack.getByRole('button',{name:/^(Надеть|Wear)$/}).click();
  await pack.getByRole('button',{name:/^(Снять|Take off)$/}).waitFor();
  console.log('Inventory browser flow: master and two players, transfer, shared spend with a lost reply and exactly one receipt, private reference and clean-profile recovery.');
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
