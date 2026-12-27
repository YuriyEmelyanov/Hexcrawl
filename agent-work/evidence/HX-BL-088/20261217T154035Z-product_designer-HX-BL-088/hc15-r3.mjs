import assert from 'node:assert/strict';
import {mkdir, readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback = createVttLoopbackFixture();
const origin = server.resolvedUrls.local[0];
const placeText = 'Сведения об открытой мельнице';
const revisedText = 'У мельницы сохранилось колесо';
const hexText = 'Закрытая заметка целевого гекса';
const cardTitle = 'Закрытая запись справочника';
const cardText = 'Описание только для мастера';
const sectionTitle = 'Тайник за колесом';
const sectionText = 'Содержимое отдельного закрытого раздела';
const tab = (page, name) => page.locator(`[role=tab][data-vtt-tab="${name}"]`).click();

async function prepareCrowHero(master) {
  await tab(master,'characters');
  const masterInput = master.locator('[data-vtt-section="heroes"] form input').first();
  await master.getByRole('button',{name:/^(Сгенерировать героя|Generate hero)$/}).press('Enter');
  await master.getByRole('link',{name:/^Crows PT3/}).waitFor();
  await master.waitForFunction(() => document.activeElement === document.querySelector('[data-vtt-section="heroes"] form input'));
  const name = await masterInput.inputValue();
  assert.ok(name, 'one action generates and opens the GM hero');
  assert.equal(await master.locator('[data-party-widget]').count(),0);
  const expedition = master.getByRole('button',{name:/^(Вылазка · транспорт и питомцы|Expedition · transport and pets)/});
  await expedition.click();
  const dialog = master.getByRole('dialog',{name:/^(Отряд|Party)$/});
  await dialog.getByText(name,{exact:true}).waitFor();
  await dialog.getByRole('heading',{name:/^(Транспорт, питомцы и багаж|Transport, pets and baggage)$/}).waitFor();
  if (process.env.CROWS_HERO_EVIDENCE) {
    await mkdir(process.env.CROWS_HERO_EVIDENCE,{recursive:true});
    await master.screenshot({path:join(process.env.CROWS_HERO_EVIDENCE,'expedition-before-start.jpg'),quality:80});
  }
  await dialog.getByRole('button',{name:/^(Закрыть|Close)$/}).click();
  assert.equal(await master.locator('[data-vtt-party]').count(),0);
  await tab(master,'hexcrawl');
  return name;
}

async function checkCrowHero(master,guest,other,mode,masterName) {
  await tab(master,'characters');
  const generateHero = page => page.getByRole('button',{name:/^(Сгенерировать героя|Generate hero)$/});
  const crowSource = page => page.getByRole('link',{name:/^Crows PT3/});
  if (mode === 'classic') {
    assert.equal(await generateHero(master).isVisible(), false);
    assert.equal(await generateHero(guest).isVisible(), false);
    assert.equal(await guest.locator('#player-heroes summary').count(),1);
    return;
  }
  assert.equal(await guest.locator('#assigned-heroes').getByRole('button',{name:masterName,exact:true}).count(),0);
  const dropped = loopback.dropNextResponse(({view,body}) =>
    view === 'heroes' && Boolean(body) && JSON.parse(body).generateCrow === true);
  await guest.setViewportSize({width:320,height:844});
  await generateHero(guest).press('Enter');
  await crowSource(guest).waitFor();
  await guest.waitForFunction(() => document.activeElement?.id === 'assigned-hero-name');
  if (process.env.CROWS_HERO_EVIDENCE) {
    await mkdir(process.env.CROWS_HERO_EVIDENCE,{recursive:true});
    await guest.screenshot({path:join(process.env.CROWS_HERO_EVIDENCE,'keyboard-create-320.jpg'),quality:80});
  }
  const guestName = await guest.locator('#assigned-hero-name').inputValue();
  assert.ok(guestName && guestName !== masterName);
  assert.equal(dropped.status,200,'the host saved the hero before losing the response');
  assert.equal(await guest.locator('#assigned-heroes button').count(),1,'retry uses the original hero ID');
  assert.equal(await other.locator('#assigned-heroes').getByRole('button',{name:guestName,exact:true}).count(),0);
  const masterHeroPanel = master.locator('[data-vtt-section="heroes"]');
  await masterHeroPanel.getByRole('button',{name:guestName,exact:true}).click();
  await crowSource(master).waitFor();
  const masterSummary = masterHeroPanel.getByText(/^(Лист Crows|Crows sheet)/);
  await masterSummary.click();
  const masterFirstSlot = masterHeroPanel.getByLabel(/^(Вещь в слоте 1|Item in slot 1)$/);
  const masterSecondSlot = masterHeroPanel.getByLabel(/^(Вещь в слоте 2|Item in slot 2)$/);
  const inventory = masterHeroPanel.locator('[data-inventory-holder]:not([data-inventory-holder="shared"])');
  const longName = 'Light armor, preserved in a long weatherproof carrying case';
  await inventory.getByRole('button',{name:/^(Добавить|Add)$/}).click();
  const addLong = inventory.locator('[data-inventory-action="inventory-add"]');
  await addLong.getByRole('textbox').fill(longName);
  await addLong.getByRole('spinbutton').fill('1');
  await addLong.getByRole('button',{name:/^(Сохранить|Save)$/}).click();
  const backupName = 'Герой Crows после броска';
  await guest.getByText(/Выносливость.*Скорость 5/).waitFor();
  if (process.env.CROWS_HERO_EVIDENCE) {
    await guest.setViewportSize({width:390,height:844});
    await guest.screenshot({path:join(process.env.CROWS_HERO_EVIDENCE,'first-hero-mobile.jpg'),quality:68});
    await master.setViewportSize({width:1363,height:936});
    await master.screenshot({path:join(process.env.CROWS_HERO_EVIDENCE,'first-hero-desktop.jpg'),quality:68});
  }
  await guest.setViewportSize({width:320,height:844});
  await guest.getByText(/^Лист Crows/).click();
  const narrowSlot = guest.getByLabel('Вещь в слоте 1',{exact:true});
  await narrowSlot.locator('option').filter({hasText:longName}).waitFor({state:'attached'});
  await narrowSlot.scrollIntoViewIfNeeded();
  const dimensions = await narrowSlot.evaluate(select => ({
    right:select.getBoundingClientRect().right,
    panelRight:select.closest('fieldset').getBoundingClientRect().right,
    width:document.documentElement.clientWidth
  }));
  assert.ok(dimensions.right <= Math.min(dimensions.panelRight,dimensions.width), JSON.stringify(dimensions));
  if (process.env.CROWS_HERO_EVIDENCE) {
    await guest.screenshot({path:join(process.env.CROWS_HERO_EVIDENCE,'long-item-320.jpg'),quality:80});
  }
  await narrowSlot.selectOption({label:'Рацион'});
  await guest.getByLabel('Слот 1',{exact:true}).selectOption({label:'Голод'});
  await guest.getByText(/Скорость 4 \(раны −1\)/).waitFor();
  await guest.getByText(/^Лист Crows/).click();
  await guest.getByRole('button',{name:'Почему снизилась скорость?'}).click();
  assert.equal(await guest.getByLabel('Слот 1',{exact:true}).evaluate(node => document.activeElement === node),true);
  await guest.locator('[data-crow-speed-reason]').getByText(/Раненые слоты с вещами: 1/).waitFor();
  const firstSlot = guest.getByLabel('Вещь в слоте 1',{exact:true});
  const secondSlot = guest.getByLabel('Вещь в слоте 2',{exact:true});
  const entry = await firstSlot.inputValue();
  await guest.getByLabel('Слот 2',{exact:true}).selectOption({label:'Обычная'});
  await secondSlot.selectOption(entry);
  assert.equal(await firstSlot.inputValue(),'');
  await guest.getByText(/Скорость 4 \(раны −1\)/).waitFor();
  async function expectSavedSheet() {
    await guest.locator('#save-assigned-hero:enabled').waitFor();
    assert.equal(await guest.locator('#assigned-heroes [aria-pressed=true]').textContent(),
      await guest.locator('#assigned-hero-name').inputValue());
    assert.equal(await guest.locator('#assigned-hero-form details').first().evaluate(node => node.open),true);
  }
  await masterSecondSlot.focus();
  await guest.getByRole('button',{name:'Сохранить героя',exact:true}).click();
  await expectSavedSheet();
  assert.equal(await firstSlot.inputValue(),'');
  assert.equal(await secondSlot.inputValue(),entry);
  await guest.getByText(/Скорость 4 \(раны −1\)/).waitFor();
  assert.ok(await masterHeroPanel.evaluate(panel => {
    const assignments = [...panel.querySelectorAll('summary')].find(node => /Назначения игрокам|Player assignments/.test(node.textContent));
    const inventory = panel.querySelector('[data-inventory-holder]');
    return assignments && inventory && assignments.compareDocumentPosition(inventory) & Node.DOCUMENT_POSITION_FOLLOWING;
  }));
  await master.waitForFunction(value=>{
    const selects = document.querySelectorAll('[data-vtt-section="heroes"] .vtt-crow-sheet select');
    return [...selects].some(select => select.value === value);
  },entry);
  assert.equal(await masterFirstSlot.inputValue(),'');
  assert.equal(await masterSecondSlot.inputValue(),entry);
  assert.equal(await masterSecondSlot.evaluate(node=>node.closest('details').open),true);
  assert.equal(await masterSecondSlot.evaluate(node=>document.activeElement===node),true);
  if (process.env.CROWS_HERO_EVIDENCE) {
    await master.screenshot({path:join(process.env.CROWS_HERO_EVIDENCE,'gm-sheet-after-remote-save.jpg'),quality:80});
  }
  await guest.getByLabel('Слот 2',{exact:true}).selectOption({label:'Без раны'});
  await guest.getByText(/Скорость 5$/).waitFor();

  await guest.getByLabel('Скорость',{exact:true}).fill('0');
  await guest.getByRole('checkbox',{name:'Ослаблен',exact:true}).check();
  await guest.getByLabel('Слот 1',{exact:true}).selectOption({label:'Голод'});
  await guest.locator('#assigned-hero-name').fill(backupName);
  await guest.locator('#save-assigned-hero').click();
  const savedHeroButton = guest.locator('#assigned-heroes').getByRole('button',{name:backupName,exact:true});
  await savedHeroButton.press('Enter');
  await crowSource(guest).waitFor();
  await guest.waitForFunction(() => document.activeElement?.id === 'assigned-hero-name');
  await savedHeroButton.tap();
  assert.notEqual(await guest.evaluate(() => document.activeElement?.id),'assigned-hero-name');
  await guest.getByText(/^Лист Crows/).click();
  assert.equal(await guest.getByLabel('Скорость',{exact:true}).inputValue(),'0');
  assert.equal(await guest.getByRole('checkbox',{name:'Ослаблен',exact:true}).isChecked(),true);
  assert.equal(await guest.getByLabel('Слот 1',{exact:true}).inputValue(),'2');
  await Promise.all([guest.waitForURL(/\?lang=en/),guest.getByRole('link',{name:'English',exact:true}).click()]);
  await guest.locator('#hero-player-name').filter({hasText:/^You:/}).waitFor({state:'attached'});
  assert.equal(await guest.locator('[data-vtt-tab="characters"]').getAttribute('aria-selected'),'true');
  assert.equal(await guest.locator('#player-heroes > summary').textContent(),'My heroes');
  await generateHero(guest).waitFor();
  await guest.locator('#assigned-heroes').getByRole('button',{name:backupName,exact:true}).click();
  await guest.getByText(/^Crows sheet/).click();
  assert.equal(await guest.getByLabel('Speed',{exact:true}).inputValue(),'0');
  assert.equal(await guest.getByRole('checkbox',{name:'Weakened',exact:true}).isChecked(),true);
  await guest.getByLabel('Notes',{exact:true}).fill('Tested in the English sheet');
  await guest.getByRole('button',{name:'Save hero',exact:true}).click();
  await expectSavedSheet();
  await Promise.all([guest.waitForURL(/\?lang=ru/),guest.getByRole('link',{name:'Русский',exact:true}).click()]);
  await guest.locator('#hero-player-name').filter({hasText:/^Вы:/}).waitFor({state:'attached'});
  await guest.locator('#assigned-heroes').getByRole('button',{name:backupName,exact:true}).click();
  await guest.getByText(/^Лист Crows/).click();
  assert.equal(await guest.getByLabel('Заметки',{exact:true}).inputValue(),'Tested in the English sheet');
  await guest.locator('#create-assigned-hero').click();
  await guest.locator('#assigned-hero-name').fill('Перенесённый герой');
  await guest.getByText(/^Лист Crows/).click();
  await guest.getByLabel('Разум',{exact:true}).fill('1');
  await guest.locator('#save-assigned-hero').click();
  await guest.locator('#assigned-heroes').getByRole('button',{name:'Перенесённый герой',exact:true}).click();
  await guest.getByText(/^Лист Crows/).click();
  assert.equal(await guest.getByLabel('Разум',{exact:true}).inputValue(),'1');
  assert.equal(await guest.getByLabel('Скорость',{exact:true}).inputValue(),'');
  for (const width of [320,390]) {
    await guest.setViewportSize({width,height:844});
    const pace = guest.locator('.jr-reading[data-pace-unknown]').filter({hasText:'Уточнить скорость'});
    await pace.waitFor();
    const widget = guest.getByRole('button',{name:/Уточнить скорость/}).and(guest.locator('[data-party-widget]'));
    assert.equal(await widget.locator('.jr-daily').count(),0);
    const accessibleName = await widget.getAttribute('aria-label');
    assert.match(accessibleName,/Уточнить скорость/);
    assert.doesNotMatch(accessibleName,/0 гексов\/день/);
    assert.equal(await widget.getAttribute('title'),accessibleName);
    assert.ok(await pace.evaluate(status => {
      const bounds = status.closest('[data-party-widget]').getBoundingClientRect();
      const label = [...status.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
      const range = document.createRange();
      range.selectNodeContents(label);
      return [...range.getClientRects()].every(rect => rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1);
    }), 'the full unknown speed label fits the party widget at ' + width + ' px');
    if (process.env.CROWS_HERO_EVIDENCE) {
      await guest.screenshot({path:join(process.env.CROWS_HERO_EVIDENCE,'pace-unknown-'+width+'.jpg'),quality:80});
    }
  }
  await guest.getByLabel('Разум',{exact:true}).fill('2');
  await guest.locator('#assigned-heroes').getByRole('button',{name:backupName,exact:true}).click();
  await guest.getByText(/^Лист Crows/).click();
  assert.equal(await guest.getByLabel('Скорость',{exact:true}).inputValue(),'0');
  await guest.locator('#assigned-heroes').getByRole('button',{name:'Перенесённый герой',exact:true}).click();
  await guest.getByText(/^Лист Crows/).click();
  assert.equal(await guest.getByLabel('Разум',{exact:true}).inputValue(),'2');
  await guest.reload();
  await tab(guest,'characters');
  await guest.locator('#assigned-heroes').getByRole('button',{name:backupName,exact:true}).click();
  await guest.getByText(/^Лист Crows/).click();
  assert.equal(await guest.getByRole('checkbox',{name:'Ослаблен',exact:true}).isChecked(),true);
  assert.equal(await guest.getByLabel('Слот 1',{exact:true}).inputValue(),'2');
  assert.equal(await guest.getByLabel('Вещь в слоте 1',{exact:true}).inputValue(),'');
  assert.equal(await guest.getByLabel('Вещь в слоте 2',{exact:true}).inputValue(),entry);
  const personal = page => page.locator('[data-inventory-holder]:not([data-inventory-holder="shared"])');
  const ration = page => personal(page).locator('[data-inventory-entry]').filter({hasText:/Рацион|Ration/});
  await ration(guest).locator('.vtt-inventory__quantity').getByText('6',{exact:true}).waitFor();
  const memberName = (await guest.locator('#hero-player-name').textContent()).replace(/^Вы: /,'');
  const masterSheet = master.locator('[data-vtt-section="heroes"]');
  await masterSheet.getByRole('button',{name:backupName,exact:true}).click();
  const village = masterSheet.getByLabel(/^(Деревня на карте|Village on the map)$/);
  if (!await village.isVisible()) await masterSheet.getByText(/^(Лист Crows|Crows sheet)/).click();
  const toLink = await village.locator('option').filter({hasText:/ · 2, 0$/}).getAttribute('value');
  assert.ok(toLink,'the imported pre-existing village has a stable map identity');
  const guestVillage = guest.getByLabel('Деревня',{exact:true});
  const guestMind = guest.getByLabel('Разум',{exact:true});
  await guestVillage.fill('Тихий брод');
  await guestMind.fill('1');
  await village.selectOption(toLink);
  await masterSheet.getByRole('button',{name:/^(Сохранить героя|Save hero)$/}).click();
  await guest.waitForFunction(() => [...document.querySelectorAll('#assigned-hero-form input')]
    .some(input => input.readOnly && input.value === 'Тихий брод'));
  await guest.locator('#save-assigned-hero').click();
  await guest.locator('#hero-player-status').filter({hasText:'Деревня теперь связана с картой.'}).waitFor();
  assert.equal(await guestVillage.inputValue(),'Тихий брод');
  const guestHero = guest.locator('#assigned-heroes').getByRole('button',{name:backupName,exact:true});
  await guestHero.click();
  await guestVillage.waitFor({state:'hidden'});
  assert.equal(await guestMind.inputValue(),'1');
  await guest.locator('#save-assigned-hero').click();
  await expectSavedSheet();
  assert.equal(await guestMind.inputValue(),'1');
  assert.equal(await village.isVisible(),true);
  assert.equal(await village.inputValue(),toLink);
  await masterSheet.getByRole('button',{name:/^(Показать на карте|Show on map)$/}).click();
  await master.locator('[data-vtt-tab="hexcrawl"][aria-selected="true"]').waitFor();
  const itemName = 'Рацион из справочника Crows';
  await tab(master,'reference');
  const cardList = master.getByText(/^(Карточки|Cards)$/);
  await cardList.click();
  await master.locator('[data-vtt-reference-new-card]').click();
  const itemForm = master.locator('[data-vtt-reference-card-form]');
  await itemForm.getByLabel(/^(Название|Title)$/).fill(itemName);
  await itemForm.getByLabel(/^(Текст|Text)$/).fill('Закрытый состав рациона');
  await itemForm.getByRole('button',{name:/^(Сохранить|Save)$/}).click();
  const itemDetail = master.locator('[data-vtt-reference-card]');
  await itemDetail.getByRole('heading',{name:itemName}).waitFor();
  await tab(master,'characters');
  await master.locator('[data-vtt-section="heroes"]').getByRole('button',{name:backupName,exact:true}).click();
  await ration(master).getByRole('button',{name:/^(Связать с карточкой|Link item card)$/}).click();
  const linkForm = personal(master).locator('[data-inventory-action="inventory-link"]');
  await linkForm.getByRole('combobox').selectOption({label:itemName});
  await linkForm.getByRole('button',{name:/^(Сохранить|Save)$/}).click();
  await ration(master).getByText(itemName,{exact:true}).waitFor();
  assert.equal(await ration(guest).getByText(itemName,{exact:true}).count(),0);
  await tab(master,'reference');
  const audience = itemDetail.locator('[data-reference-audience^="body"]');
  await audience.click();
  await itemDetail.getByRole('checkbox',{name:memberName,exact:true}).click();
  await ration(guest).getByText(itemName,{exact:true}).waitFor();
  await itemDetail.getByRole('checkbox',{name:memberName,exact:true}).click();
  await ration(guest).getByText(itemName,{exact:true}).waitFor({state:'detached'});
  await audience.click();
  await itemDetail.getByRole('button',{name:/^(Назад|Back)$/}).click();
  const ringName = 'Медное кольцо';
  const itemTitle = 'Кольцо дневного света';
  const newCard = master.locator('[data-vtt-reference-new-card]');
  if (!await newCard.isVisible()) await cardList.click();
  await newCard.click();
  await itemForm.getByLabel(/^(Название|Title)$/).fill(itemTitle);
  await itemForm.getByLabel(/^(Снаряжение Crows|Crows equipment)$/).selectOption('wearable');
  await itemForm.getByRole('button',{name:/^(Сохранить|Save)$/}).click();
  await itemDetail.getByRole('heading',{name:itemTitle}).waitFor();
  await audience.click();
  await itemDetail.getByRole('checkbox',{name:memberName,exact:true}).click();
  await tab(master,'characters');
  await personal(master).getByRole('button',{name:/^(Добавить|Add)$/}).click();
  const add = personal(master).locator('[data-inventory-action="inventory-add"]');
  await add.getByRole('textbox').fill(ringName);
  await add.getByRole('spinbutton').fill('4');
  await add.getByRole('button',{name:/^(Сохранить|Save)$/}).click();
  const ring = personal(master).locator('[data-inventory-entry]').filter({hasText:ringName});
  await ring.getByRole('button',{name:/^(Связать с карточкой|Link item card)$/}).click();
  await linkForm.getByRole('combobox').selectOption({label:itemTitle});
  await linkForm.getByRole('button',{name:/^(Сохранить|Save)$/}).click();
  // Open the saved revision after the master linked the village.
  await guest.locator('#assigned-heroes').getByRole('button',{name:backupName,exact:true}).click();
  const worn = guest.getByRole('spinbutton',{name:'Надето: '+ringName,exact:true});
  if (!await guest.getByLabel('Скорость',{exact:true}).isVisible()) await guest.getByText(/^Лист Crows/).click();
  await guest.getByLabel('Деревня',{exact:true}).waitFor({state:'hidden'});
  await worn.fill('3');
  const rest = guest.locator('[data-crow-rest-status]');
  await rest.getByText('Магические предметы: 3/3',{exact:true}).waitFor();
  await worn.fill('4');
  await rest.getByText('Магические предметы: 4/3 · Отдых недоступен',{exact:true}).waitFor();
  if (process.env.CROWS_HERO_EVIDENCE) {
    await guest.setViewportSize({width:390,height:844});
    await rest.scrollIntoViewIfNeeded();
    await guest.screenshot({path:process.env.CROWS_HERO_EVIDENCE + '/wearables-mobile.jpg',quality:68});
  }
  const masterRest = master.locator('[data-crow-rest-status]');
  await masterRest.waitFor({state:'hidden'});
  await guest.locator('#save-assigned-hero').click();
  await expectSavedSheet();
  assert.equal(await worn.inputValue(),'4');
  await masterRest.getByText(/4\/3/).waitFor();
  if (process.env.CROWS_HERO_EVIDENCE) {
    await master.setViewportSize({width:1363,height:936});
    await masterRest.scrollIntoViewIfNeeded();
    await master.screenshot({path:process.env.CROWS_HERO_EVIDENCE + '/wearables-desktop.jpg',quality:68});
  }
  const masterWorn = masterHeroPanel.getByRole('spinbutton',{name:new RegExp('^(Надето: |Worn: )'+ringName)});
  if (!await masterWorn.isVisible()) await masterHeroPanel.getByText(/^(Лист Crows|Crows sheet)/).click();
  assert.equal(await masterWorn.inputValue(),'4');
  await masterWorn.focus();
  await worn.fill('3');
  await guest.locator('#save-assigned-hero').click();
  await expectSavedSheet();
  await rest.getByText('Магические предметы: 3/3',{exact:true}).waitFor();
  await masterRest.getByText(/3\/3/).waitFor();
  assert.equal(await masterWorn.inputValue(),'3');
  assert.equal(await masterWorn.evaluate(node=>document.activeElement===node),true);
  await masterWorn.press('ArrowDown');
  assert.equal(await masterWorn.inputValue(),'2');
  if (process.env.CROWS_HERO_EVIDENCE) {
    await master.screenshot({path:join(process.env.CROWS_HERO_EVIDENCE,'wearable-focus-after-remote-save.jpg'),quality:80});
  }
  await tab(master,'reference');
  if (await itemDetail.isVisible()) await itemDetail.getByRole('button',{name:/^(Назад|Back)$/}).click();
  if (await newCard.isVisible()) await cardList.click();
  await ration(guest).getByRole('button',{name:/^(Списать|Spend)$/}).click();
  const spending = personal(guest).locator('[data-inventory-action="inventory-spend"]');
  await spending.getByRole('spinbutton').fill('6');
  await spending.getByRole('button',{name:/^(Сохранить|Save)$/}).click();
  await ration(guest).locator('.vtt-inventory__quantity').getByText('0',{exact:true}).waitFor();
  assert.equal(await guest.getByLabel('Вещь в слоте 1',{exact:true}).inputValue(),'');
  await tab(master,'settings');
  const files = master.locator('[data-vtt-section="files"]');
  if (!await files.evaluate(node => node.open)) await files.locator(':scope > summary').click();
  const [download] = await Promise.all([master.waitForEvent('download'),
    files.getByRole('button',{name:/^(JSON игры мастера|Master game JSON)$/}).click()]);
  const game = await readFile(await download.path());
  const backup = JSON.parse(game).vttMaster.snapshot.recovery;
  const savedHero = backup.heroes.cards.find(card => card.name === backupName);
  assert.equal(savedHero.crow.villageId,toLink);
  assert.equal(savedHero.crow.mind,1);
  assert.equal(savedHero.crow.wound1,2);
  assert.deepEqual(Object.values(savedHero.crow.wornItems),[3]);
  assert.equal(savedHero.crow.rolls.length,5);
  assert.equal(backup.inventory.entries.filter(item => item.holder === savedHero.id && item.name === 'Рацион').length,1);
  const restoredContext = await browser.newContext({viewport:{width:980,height:850}});
  try {
    await loopback.attach(restoredContext);
    const restored = await restoredContext.newPage();
    restored.setDefaultTimeout(12000);
    await restored.goto(origin);
    await restored.locator('.controls--transfer > button:not([disabled])').waitFor();
    await restored.locator('input[type=file]').first().setInputFiles({name:'crows-game.json',
      mimeType:'application/json',buffer:game});
    await tab(restored,'characters');
    await restored.locator('[data-vtt-section="heroes"]').getByRole('button',{name:backupName,exact:true}).click();
    await ration(restored).locator('.vtt-inventory__quantity').getByText('0',{exact:true}).waitFor();
    await restored.getByText(/^(Лист Crows|Crows sheet)/).click();
    assert.equal(await restored.getByLabel(/^(Деревня на карте|Village on the map)$/).inputValue(),toLink);
    assert.equal(await restored.getByRole('checkbox',{name:/^(Ослаблен|Weakened)$/}).isChecked(),true);
    assert.equal(await restored.getByLabel(/^(Слот|Slot) 1$/).inputValue(),'2');
    await restored.locator('[data-crow-rest-status]').getByText(/3\/3/).waitFor();
  } finally {
    await restoredContext.close();
  }
  await tab(master,'characters');
  const assignments = master.locator('[data-vtt-section="heroes"] details').filter({hasText:/Назначения игрокам|Player assignments/});
  await assignments.locator(':scope > summary').click();
  await assignments.getByRole('combobox').selectOption({label:memberName});
  await assignments.getByRole('checkbox',{name:backupName,exact:true}).click();
  await guest.locator('#assigned-hero-form').waitFor({state:'hidden'});
  assert.equal(await guest.locator('#assigned-heroes').getByRole('button',{name:backupName,exact:true}).count(),0);
  assert.equal(await guest.locator('#assigned-heroes').getByRole('button',{name:'Перенесённый герой',exact:true}).count(),1);
  console.log('Crows hero: one action, lost reply, player isolation, partial sheet and recovery with a spent ration.');
}

async function selectPoint(master, coordinate) {
  const toggle = master.locator('[data-vtt-visibility-select]');
  await master.locator('[data-vtt-visibility-select]:enabled').waitFor();
  if (await toggle.getAttribute('aria-pressed') !== 'true') await toggle.click();
  const glyph = master.locator(`[data-engraved-poi="${coordinate}"] circle`).first();
  await glyph.waitFor();
  const bounds = await glyph.boundingBox();
  await master.mouse.click(bounds.x + bounds.width/2,bounds.y + bounds.height/2);
  await master.locator('[data-vtt-point-fields]').waitFor();
}

async function exportGuest(guest) {
  await tab(guest,'settings');
  const details = guest.locator('#player-archive-actions');
  if (!await details.evaluate(node => node.open)) await details.locator(':scope > summary').click();
  const [file] = await Promise.all([guest.waitForEvent('download'), guest.locator('#export-player-archive').click()]);
  return JSON.parse(await readFile(await file.path()));
}

async function checkCompendium(master, guest, other, card, linkedId, mode) {
  const panels = [guest,other].map(page => page.locator('#vtt-panel-reference'));
  for (const [index,page] of [guest,other].entries()) {
    const english = mode === 'crows' && index === 0;
    assert.equal(await page.locator('html').getAttribute('lang'), english ? 'en' : 'ru');
    await tab(page,'reference');
    await panels[index].getByText(english ? 'Party movement' : 'Перемещение отряда',{exact:true}).click();
    await panels[index].getByText(english ? /A player proposes a direction/ : /Игрок предлагает направление/).waitFor();
    assert.equal(await panels[index].getByText(cardTitle,{exact:true}).count(),0);
    assert.equal(await panels[index].getByText(sectionTitle,{exact:true}).count(),0);
  }
  await card.locator('[data-vtt-reference-reading]').click();
  for (const panel of panels) {
    await panel.getByText(cardTitle,{exact:true}).click();
    await panel.getByText(cardText,{exact:true}).waitFor();
    assert.equal(await panel.getByText(sectionText,{exact:true}).count(),0);
  }
  await card.locator('[data-vtt-reference-section-reading]').click();
  await Promise.all(panels.map(panel => panel.getByText(sectionText,{exact:true}).waitFor()));
  const dir = process.env.VTT_PLACE_EVIDENCE;
  if (dir) {
    await mkdir(dir,{recursive:true});
    await guest.screenshot({path:join(dir,`compendium-${mode}-guest-390.png`)});
    await master.screenshot({path:join(dir,`compendium-${mode}-master-980.png`)});
  }
  await card.locator('[data-vtt-reference-reading]').click();
  for (const panel of panels) {
    await panel.getByText(cardTitle,{exact:true}).waitFor({state:'detached'});
    await panel.getByText(sectionTitle,{exact:true}).click();
    await panel.getByText(sectionText,{exact:true}).waitFor();
  }
  await card.locator('[data-vtt-reference-section-reading]').click();
  await Promise.all(panels.map(panel => panel.getByText(sectionText,{exact:true}).waitFor({state:'detached'})));
  await other.reload();
  await tab(other,'characters');
  await other.locator('#hero-player-name').waitFor();
  await tab(other,'reference');
  await panels[1].getByText('Перемещение отряда',{exact:true}).waitFor();
  assert.equal(await panels[1].getByText(sectionTitle,{exact:true}).count(),0);
  const payload = JSON.stringify(await exportGuest(other));
  assert.equal(payload.includes(linkedId),false);
  assert.equal(payload.includes(sectionText),false);
}

async function openMapEditor(master) {
  const clear = master.getByRole('button',{name:/^(Снять выделение|Clear selection)$/});
  if (await clear.isVisible()) await clear.click();
  await master.locator('[data-vtt-map-edit]').click();
  const edit = master.getByRole('button',{name:/^(Редактировать|Edit)$/});
  if (await edit.isVisible()) await edit.click();
}

async function renamePlace(master, entry, name) {
  await openMapEditor(master);
  const target = master.locator('[data-name-key="poi:1:2,0"],[data-name-key="settlement:1:2,0"]')
    .filter({has:master.locator('strong')});
  await target.click();
  const input = master.locator('[data-inline-name] input').first();
  await input.fill(name);
  await input.press('Enter');
  await target.getByText(name,{exact:true}).waitFor();
  await master.locator('[data-poi-done]').click();
  await entry.click();
  await tab(master,'hexcrawl');
  await selectPoint(master,'2,0');
}

try {
  for (const mode of ['crows']) {
    const masterContext = await browser.newContext({viewport:{width:980,height:850}, acceptDownloads:true});
    const guestContext = await browser.newContext({viewport:{width:390,height:850}, acceptDownloads:true, hasTouch:true});
    const otherContext = await browser.newContext({viewport:{width:390,height:850}, acceptDownloads:true});
    await Promise.all([loopback.attach(masterContext,{fragmentPackets:mode === 'crows'}),
      loopback.attach(guestContext),loopback.attach(otherContext)]);
    try {
      const master = await masterContext.newPage();
      const guest = await guestContext.newPage();
      const other = await otherContext.newPage();
      master.setDefaultTimeout(12000);
      guest.setDefaultTimeout(12000);
      other.setDefaultTimeout(12000);
      const fixture = regionFixture();
      fixture.ui.crowsEnabled = mode === 'crows';
      fixture.map.regions[0].pointOfInterestKinds['2,0'] = mode === 'classic' ? 'mill' : 'village';
      fixture.map.gmNotesByHexKey = {'2,0':placeText,'3,0':hexText};
      fixture.map.vttPoiSourceIds = {'poi:1:2,0':'80a10b2c-73bd-48ff-9c6a-7cc75058c2cb'};
      await master.goto(origin);
      await master.locator('.controls--transfer > button:not([disabled])').waitFor();
      await master.locator('input[type=file]').first().setInputFiles({name:'mill.json',mimeType:'application/json',
        buffer:Buffer.from(JSON.stringify(fixture))});
      await master.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
      const entry = master.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/});
      await entry.click();
      const heroBeforeStart = mode === 'crows' ? await prepareCrowHero(master) : undefined;
      await chooseVttStart(master);
      await tab(master,'hexcrawl');
      await selectPoint(master,'2,0');
      await master.locator('[data-vtt-visibility-show]').click();
      await master.locator('[data-vtt-point-fields]').waitFor({state:'hidden'});
      await tab(master,'settings');
      const invite = await master.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
      const russianInvite = new URL(invite);
      if (mode === 'crows') assert.equal(russianInvite.searchParams.get('lang'),'en');
      russianInvite.searchParams.delete('lang');
      await guest.goto(russianInvite.href);
      await tab(guest,'characters');
      await guest.locator('#hero-player-name').waitFor();
      const recipient = (await guest.locator('#hero-player-name').textContent()).replace(/^Вы: /,'');
      await other.goto(russianInvite.href);
      await tab(other,'characters');
      await other.locator('#hero-player-name').waitFor();

      const name=guest.locator('#assigned-hero-name'), save=guest.locator('#save-assigned-hero'), list=guest.locator('#assigned-heroes');
      const label=i=>'Ворон Северной Заставы '+String(i).padStart(2,'0');
      await guest.setViewportSize({width:390,height:844});
      await tab(guest,'characters');

      await guest.locator('#create-assigned-hero').click();
      await name.fill('Ива');
      const mind=guest.getByLabel('Разум',{exact:true});
      if(!await mind.isVisible())await guest.getByText(/^Лист Crows/).click();
      await mind.fill('2');
      await save.click();
      await list.locator('button').first().waitFor();
      if(!await mind.isVisible())await guest.getByText(/^Лист Crows/).click();
      const notes=guest.getByLabel('Заметки',{exact:true});
      await notes.fill('Вернуться в таверну');
      await guest.evaluate(()=>{
        const e=document.querySelector('#create-assigned-hero');
        e.previousElementSibling.style.display='none';
        e.style.display='none';
        [...document.querySelectorAll('button')].filter(el=>el.textContent==='Сгенерировать героя').forEach(el=>el.style.display='none');
        const b=document.createElement('button');b.textContent='＋ Герой';b.className='secondary';
        document.querySelector('#assigned-heroes').append(b);
      });
      for(const [width,height] of [[1363,936],[390,844],[320,640]]){
        await guest.setViewportSize({width,height});
        const map=guest.locator('.map-viewport').first();
        const before=await map.boundingBox();
        for(const state of ['compatible','conflict']){
          const field=state==='compatible'?notes:mind;
          await field.evaluate((el,state)=>{
            document.querySelector('#draft-r3')?.remove();
            const div=document.createElement('div');div.id='draft-r3';
            div.style='grid-column:1/-1;font:14px/1.35 system-ui;color:#fae3b2;background:#332f29;padding:7px 9px;border-left:3px solid #d5b87f;margin:5px 0';
            div.innerHTML=state==='compatible'?'Мастер изменил Разум с 2 на 3. Заметка остаётся в черновике.':'Разум изменён одновременно<div style="display:flex;gap:6px;margin-top:5px"><button type="button" class="secondary" style="min-height:40px">Моё · 4</button><button type="button" class="secondary" style="min-height:40px">Мастера · 3</button></div>';
            el.closest('label').after(div);
          },state);
          await mind.evaluate((el,v)=>el.value=v,state==='compatible'?'3':'4');
          await guest.locator('#draft-r3').evaluate(el=>el.scrollIntoView({block:'center'}));
          console.log(width,state,before,await map.boundingBox(),await guest.locator('#draft-r3').boundingBox());
          await guest.screenshot({path:'../r3-'+width+'-'+state+'.jpg',quality:85});
        }
      }
    } finally {await Promise.all([masterContext.close(),guestContext.close(),otherContext.close()]);}
  }
} finally {await browser.close(); await server.close();}
