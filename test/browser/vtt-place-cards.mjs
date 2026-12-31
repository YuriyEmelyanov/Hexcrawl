import {joinPartyHero,leavePartyHero,activePartyHero} from './party-membership.mjs';
import {selectSettingsPage} from './settings-tabs.mjs';
import {openVisibilityDock} from './hexcrawl-tabs.mjs';
import {uploadEditorMap} from './editor-tabs.mjs';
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
const folio = (page,section='sheet') => page.locator(`form.vtt-hero-card [data-section="${section}"]`).click();
const field = (page,path) => page.locator(`[data-crow-field="${path}"]`);
const chooseCreate = async (page,button) => {
  const menu=page.locator('.crow-create-menu');
  await menu.locator('.crow-create-toggle').click();
  return menu.getByRole('button',{name:button,exact:true});
};
const enter = async (control,value) => {
  if(!await control.isVisible()){
    const key=(await control.getAttribute('data-crow-field')).slice(5);
    await control.page().locator('[data-crow-edit-field="'+key+'"]:visible').click();
  }
  await control.fill(value);await control.press('Enter');
};
const identity = page => page.locator('#hero-player-name').filter({hasText:/^(Вы: |You: ).+/});
async function setLocale(page,locale) {
  const before=page.url();
  await tab(page,'settings');await selectSettingsPage(page,'general');
  await page.locator(`[data-workspace-language="${locale}"]`).click();
  assert.equal(page.url(),before);
  assert.equal(await page.locator('[data-vtt-tab=settings]').getAttribute('aria-selected'),'true');
  await tab(page,'characters');
}


async function prepareCrowHero(master) {
  await tab(master,'characters');
  const masterInput = field(master,'name');
  await (await chooseCreate(master,/^(Сгенерировать|Generate)$/)).press('Enter');
  await master.locator('[data-section=sheet]').waitFor();
  await master.waitForFunction(() => document.activeElement ===
    document.querySelector('[data-vtt-section="heroes"] form.vtt-hero-card [data-crow-field="name"]'));
  const name = await masterInput.inputValue();
  assert.ok(name, 'one action generates and opens the GM hero');
  assert.equal(await master.locator('[data-party-widget]').count(),0);
  await tab(master,'hexcrawl');
  const expedition = master.locator('[data-party-open]');
  await expedition.click();
  const dialog = master.getByRole('dialog',{name:/^(Отряд|Party)$/});
  await dialog.getByRole('button',{name:/^(Добавить героя|Add hero)$/}).click();
  await dialog.getByRole('button',{name,exact:true}).waitFor();
  assert.equal(await dialog.locator('[data-members]').count(),0);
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
  const generateHero = page => page.getByRole('button',{name:/^(Сгенерировать|Generate)$/});
  const crowSource = page => page.locator('form.vtt-hero-card [data-section=sheet]');
  if (mode === 'classic') {
    assert.equal(await generateHero(master).isVisible(), false);
    assert.equal(await generateHero(guest).isVisible(), false);
    assert.equal(await guest.locator('#player-heroes > summary').count(),1);
    return;
  }
  assert.equal(await guest.locator('#assigned-heroes').getByRole('button',{name:masterName,exact:true}).count(),0);
  const dropped = loopback.dropNextResponse(({view,body}) =>
    view === 'heroes' && Boolean(body) && JSON.parse(body).generateCrow === true);
  await guest.setViewportSize({width:320,height:844});
  await (await chooseCreate(guest,/^(Сгенерировать|Generate)$/)).press('Enter');
  await crowSource(guest).waitFor();
  await guest.waitForFunction(() => document.activeElement?.id === 'assigned-hero-name');
  if (process.env.CROWS_HERO_EVIDENCE) {
    await mkdir(process.env.CROWS_HERO_EVIDENCE,{recursive:true});
    await guest.screenshot({path:join(process.env.CROWS_HERO_EVIDENCE,'keyboard-create-320.jpg'),quality:80});
  }
  const guestName = await guest.locator('#assigned-hero-name').inputValue();
  assert.ok(guestName && guestName !== masterName);
  assert.equal(dropped.status,200,'the host saved the hero before losing the response');
  assert.equal(await guest.locator('#assigned-heroes [data-crow-hero-tab]').count(),1,'retry uses the original hero ID');
  assert.equal(await other.locator('#assigned-heroes').getByRole('button',{name:guestName,exact:true}).count(),0);
  const masterHeroPanel = master.locator('[data-vtt-section="heroes"]');
  await masterHeroPanel.getByRole('button',{name:guestName,exact:true}).click();
  await crowSource(master).waitFor();
  await folio(master);
  const masterSecondWound=field(master,'crow.wound2');
  const inventory = masterHeroPanel.locator('.crow-position-pack');
  const longName = 'Light armor, preserved in a long weatherproof carrying case';
  const emptyPack = inventory.locator('[data-crow-slot][data-crow-empty=true]').first();
  // Generated backgrounds may fill all ten slots. Preserve both the ration and
  // slot 01 (used by the wound check); free a real slot through the Home transfer.
  if (!await emptyPack.count()) {
    const surplus=inventory.locator('button[data-crow-slot][data-crow-anchor=true][data-inventory-entry]:not([data-crow-slot="1"])').filter({hasNotText:/Рацион|Rations/i}).last();
    const id=await surplus.getAttribute('data-inventory-entry');
    assert.ok(id,'generated full pack has a movable non-ration item');
    await surplus.click();
    await inventory.getByRole('button',{name:/^(Переложить|Move item)$/}).click();
    await inventory.locator('.crow-position-destination').filter({hasText:/^(Дом |Home )/}).first().click();
    await emptyPack.waitFor();
    assert.equal(await inventory.locator(`[data-crow-slot][data-inventory-entry="${id}"]`).count(),0);
  }
  const issue=async (label,quantity)=>{
    await inventory.locator('[data-crow-slot][data-crow-empty=true]').first().click();
    const add=inventory.locator('[data-inventory-action="inventory-add"]');
    await add.getByRole('textbox').fill(label);
    await add.getByRole('spinbutton').fill(String(quantity));
    await add.getByRole('button',{name:/^(Добавить вещь|Add item)$/}).click();
    await inventory.locator('button[data-inventory-entry][data-crow-anchor=true]').filter({hasText:label}).waitFor();
  };
  await issue(longName,1);
  await folio(guest);
  const backupName = 'Герой Crows после броска';
  await guest.locator('[data-crow-edit-field=stamina]').waitFor();
  await guest.locator('.crow-speed-line .crow-game-number').getByText('5',{exact:true}).waitFor();
  if (process.env.CROWS_HERO_EVIDENCE) {
    await guest.setViewportSize({width:390,height:844});
    await guest.screenshot({path:join(process.env.CROWS_HERO_EVIDENCE,'first-hero-mobile.jpg'),quality:68});
    await master.setViewportSize({width:1363,height:936});
    await master.screenshot({path:join(process.env.CROWS_HERO_EVIDENCE,'first-hero-desktop.jpg'),quality:68});
  }
  await guest.setViewportSize({width:320,height:844});
  const playerPack=guest.locator('.crow-position-pack');
  await folio(guest);
  const narrowSlot=playerPack.locator('button[data-crow-place]').filter({hasText:longName});
  await narrowSlot.scrollIntoViewIfNeeded();
  const dimensions = await narrowSlot.evaluate(card => ({
    right:card.getBoundingClientRect().right,
    panelRight:card.closest('.crow-position-pack').getBoundingClientRect().right,
    width:document.documentElement.clientWidth
  }));
  assert.ok(dimensions.right <= Math.min(dimensions.panelRight,dimensions.width), JSON.stringify(dimensions));
  if (process.env.CROWS_HERO_EVIDENCE) {
    await guest.screenshot({path:join(process.env.CROWS_HERO_EVIDENCE,'long-item-320.jpg'),quality:80});
  }
  const starterRation=playerPack.locator('button[data-inventory-entry][data-crow-anchor=true]').filter({hasText:/Рацион ×6/});
  const entry=await starterRation.getAttribute('data-inventory-entry');
  assert.ok(entry,'starter ration is physically placed');
  const slot1=field(guest,'crow.wound1');
  await folio(guest);
  await masterSecondWound.focus();
  await slot1.selectOption('2');
  await guest.locator('.crow-speed-line .crow-game-number').getByText('4',{exact:true}).waitFor();
  const woundShortcut=guest.getByRole('button',{name:'Перейти к ране в слоте 01',exact:true});
  await woundShortcut.getByText('· рана: 01',{exact:true}).waitFor();
  await woundShortcut.click();
  assert.ok(await playerPack.locator('button[data-crow-slot="1"]').evaluate(node=>document.activeElement===node));
  await master.waitForFunction(()=>document.querySelector('[data-vtt-section=heroes] [data-crow-field="crow.wound1"]')?.value==='2');
  assert.equal(await masterSecondWound.evaluate(node=>document.activeElement===node),true);
  assert.equal(await masterHeroPanel.locator('[data-inventory-holder]').count(),0);
  if (process.env.CROWS_HERO_EVIDENCE) {
    await master.screenshot({path:join(process.env.CROWS_HERO_EVIDENCE,'gm-sheet-after-remote-save.jpg'),quality:80});
  }
  await slot1.selectOption('0');
  await guest.locator('.crow-speed-line .crow-game-number').getByText('5',{exact:true}).waitFor();

  await folio(guest,'about');
  await enter(field(guest,'crow.speed'),'0');
  await folio(guest);
  await guest.getByRole('checkbox',{name:'Ослаблен',exact:true}).check();
  await slot1.selectOption('2');
  await folio(guest,'about');
  await guest.getByRole('button',{name:'Переименовать',exact:true}).click();
  await enter(field(guest,'name'),backupName);
  const savedHeroButton = guest.locator('#assigned-heroes').getByRole('button',{name:backupName,exact:true});
  await savedHeroButton.press('Enter');
  assert.notEqual(await guest.evaluate(() => document.activeElement?.id),'assigned-hero-name','choosing a hero does not edit the name');
  await guest.getByRole('button',{name:'Переименовать',exact:true}).press('Enter');
  await guest.waitForFunction(() => document.activeElement?.id === 'assigned-hero-name');
  await guest.getByRole('textbox',{name:'Изменить имя',exact:true}).press('Escape');
  await savedHeroButton.tap();
  assert.notEqual(await guest.evaluate(() => document.activeElement?.id),'assigned-hero-name');
  await folio(guest);
  assert.equal(await guest.locator('form [data-section=sheet]').getAttribute('aria-pressed'),'true');
  assert.equal(await field(guest,'crow.speed').inputValue(),'0');
  assert.equal(await slot1.inputValue(),'2');
  assert.equal(await guest.getByRole('checkbox',{name:'Ослаблен',exact:true}).isChecked(),true);
  await setLocale(guest,'en');
  assert.equal(await guest.locator('#hero-player-name').isVisible(),false);
  await guest.getByRole('heading',{name:'Characters',exact:true}).waitFor();
  assert.equal(await field(guest,'crow.speed').inputValue(),'0');
  assert.equal(await guest.getByRole('checkbox',{name:'Weakened',exact:true}).isChecked(),true);
  await folio(guest,'about');
  const notes=field(guest,'crow.notes');
  await guest.locator('[data-crow-edit-field=notes]').click();
  await notes.fill('Tested in the English sheet');
  await notes.press('Tab');
  await setLocale(guest,'ru');
  assert.equal(await guest.locator('form [data-section=about]').getAttribute('aria-pressed'),'true');
  assert.equal(await notes.inputValue(),'Tested in the English sheet');
  await (await chooseCreate(guest,'Добавить вручную')).click();
  await guest.locator('#assigned-hero-name').fill('Перенесённый герой');
  const paper=guest.locator('.vtt-crow-sheet');
  if(!await paper.evaluate(el=>el.open))await paper.locator(':scope > summary').click();
  await field(guest,'crow.mind').fill('1');
  assert.equal(await paper.getByText(/Раны по слотам/).count(),0);
  assert.equal(await guest.locator('.crow-slot-wound select').count(),10);
  await folio(guest);
  await guest.getByRole('combobox',{name:'Рана, слот 08',exact:true}).selectOption('2');
  await guest.locator('#save-assigned-hero').click();
  await guest.locator('#assigned-heroes').getByRole('button',{name:'Перенесённый герой',exact:true}).click();
  await folio(guest);
  assert.equal(await field(guest,'crow.mind').inputValue(),'1');
  assert.equal(await field(guest,'crow.speed').inputValue(),'');
  assert.equal(await field(guest,'crow.wound8').inputValue(),'2');
  await tab(guest,'hexcrawl');
  await guest.locator('[data-party-widget]').click();
  const party=guest.getByRole('dialog',{name:'Отряд'});
  const delayed=loopback.holdNextResponse(({view,body})=>{
    if(view!=='heroes'||!body)return false;
    const action=JSON.parse(body);
    return action.kind==='expedition'&&action.op==='hero'&&action.fields?.away===false;
  });
  await joinPartyHero(party,'Перенесённый герой',true,{wait:false});
  await party.getByRole('button',{name:'Закрыть',exact:true}).click();
  await party.waitFor({state:'hidden'});
  await tab(guest,'characters');
  assert.equal(await delayed.arrived,200,'the host accepts the membership change before the guest receives it');
  await guest.evaluate(()=>{
    window.partyReopened=false;
    const dialog=document.querySelector('dialog.jr-dialog');
    new MutationObserver(()=>{if(dialog.open)window.partyReopened=true;}).observe(dialog,{attributeFilter:['open']});
  });
  delayed.release();
  await guest.locator('.jr-reading[data-pace-unknown]').filter({hasText:'Уточнить скорость'}).waitFor();
  assert.equal(await party.isVisible(),false,'a late accepted response must not reopen Party after Close');
  assert.equal(await guest.evaluate(()=>window.partyReopened),false,'Party did not flash open after dismissal');
  assert.equal(await guest.locator('[data-vtt-tab="characters"]').getAttribute('aria-selected'),'true');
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
  await folio(guest,'about');
  await enter(field(guest,'crow.mind'),'2');
  await guest.locator('#assigned-heroes').getByRole('button',{name:backupName,exact:true}).click();
  await folio(guest);
  assert.equal(await field(guest,'crow.speed').inputValue(),'0');
  await guest.locator('#assigned-heroes').getByRole('button',{name:'Перенесённый герой',exact:true}).click();
  await folio(guest);
  assert.equal(await field(guest,'crow.mind').inputValue(),'2');
  await guest.reload();
  await tab(guest,'characters');
  await guest.locator('#assigned-heroes').getByRole('button',{name:backupName,exact:true}).click();
  assert.equal(await guest.getByRole('checkbox',{name:'Ослаблен',exact:true}).isChecked(),true);
  await folio(guest);
  assert.equal(await field(guest,'crow.wound1').inputValue(),'2');
  await playerPack.locator(`[data-inventory-entry='${entry}']`).first().waitFor();
  const personal = page => page.locator('.crow-position-pack');
  const ration = page => personal(page).locator(`button[data-crow-anchor=true][data-inventory-entry='${entry}']`);
  assert.match(await ration(guest).textContent(),/×6/);
  const memberName = (await guest.locator('#hero-player-name').textContent()).replace(/^Вы: /,'');
  const masterSheet = master.locator('[data-vtt-section="heroes"]');
  await masterSheet.getByRole('button',{name:backupName,exact:true}).click();
  const village = masterSheet.getByLabel(/^(Деревня на карте|Village on the map)$/);
  await folio(master,'about');
  const toLink = await village.locator('option').filter({hasText:/ · 2, 0$/}).getAttribute('value');
  assert.ok(toLink,'the imported pre-existing village has a stable map identity');
  await folio(guest,'about');
  const guestVillage = guest.getByLabel('Деревня',{exact:true});
  const guestMind = field(guest,'crow.mind');
  await guestVillage.waitFor({state:'hidden'});
  await village.selectOption(toLink);
  // A GM may link a village the guest cannot read. The guest must not see
  // its stable ID or its private name, and a later unrelated edit must retain it.
  await guestVillage.waitFor({state:'hidden'});
  assert.equal(await guest.getByLabel('Деревня на карте',{exact:true}).isVisible(),false);
  assert.notEqual(await guestVillage.inputValue(),'Тихий брод');
  await guest.reload();
  await tab(guest,'characters');
  const guestHero = guest.locator('#assigned-heroes').getByRole('button',{name:backupName,exact:true});
  await guestHero.click();
  await folio(guest,'about');
  await guestVillage.waitFor({state:'hidden'});
  await enter(guestMind,'1');
  await folio(guest);
  await master.waitForFunction(()=>document.querySelector('[data-vtt-section=heroes] [data-crow-field="crow.mind"]')?.value==='1');
  assert.equal(await guestMind.inputValue(),'1');
  assert.equal(await village.isVisible(),true);
  assert.equal(await village.inputValue(),toLink);
  await masterSheet.getByRole('button',{name:/^(Показать на карте|Show on map)$/}).click();
  await master.locator('[data-vtt-tab="world"][aria-selected="true"]').waitFor();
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
  await folio(master);
  await ration(master).click();
  await personal(master).getByRole('button',{name:/^(Связать с карточкой|Link item card)$/}).click();
  const linkForm = personal(master).locator('[data-inventory-action="inventory-link"]');
  await linkForm.getByRole('combobox').selectOption({label:itemName});
  await linkForm.getByRole('button',{name:/^(Сохранить|Save)$/}).click();
  await linkForm.waitFor({state:'detached'});
  await ration(master).and(personal(master).locator('[aria-pressed=false]')).waitFor();
  const itemDescription=page=>personal(page).getByText(/^(Описание вещи|Item description)$/);
  const itemBody=page=>personal(page).getByText('Закрытый состав рациона',{exact:true});
  const openRation=async page=>{
    if(await ration(page).getAttribute('aria-pressed')!=='true')await ration(page).click();
  };
  await openRation(master);
  await itemDescription(master).click();
  await itemBody(master).waitFor();
  await openRation(guest);
  assert.equal(await itemBody(guest).count(),0);
  await tab(master,'reference');
  const audience = itemDetail.locator('[data-reference-audience^="body"]');
  await audience.click();
  await itemDetail.getByRole('checkbox',{name:memberName,exact:true}).click();
  await itemDescription(guest).click();
  await itemBody(guest).waitFor();
  await itemDetail.getByRole('checkbox',{name:memberName,exact:true}).click();
  await itemBody(guest).waitFor({state:'detached'});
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
  const longCard=personal(master).locator('button[data-crow-anchor=true][data-inventory-entry]').filter({hasText:longName});
  await longCard.click();
  await personal(master).getByRole('button',{name:/^(Переложить|Move item)$/}).click();
  await personal(master).locator('.crow-position-destination').filter({hasText:/^(Дом |Home )/}).first().click();
  await longCard.waitFor({state:'detached'});
  await issue(ringName,4);
  const ring = personal(master).locator('button[data-crow-anchor=true][data-inventory-entry]').filter({hasText:ringName});
  await ring.click();
  await personal(master).getByRole('button',{name:/^(Связать с карточкой|Link item card)$/}).click();
  await linkForm.getByRole('combobox').selectOption({label:itemTitle});
  await linkForm.getByRole('button',{name:/^(Сохранить|Save)$/}).click();
  // Open the saved revision after the master linked the village.
  await guest.locator('#assigned-heroes').getByRole('button',{name:backupName,exact:true}).click();
  const worn = guest.getByRole('spinbutton',{name:'Надето: '+ringName,exact:true});
  await folio(guest,'about');
  await guest.getByLabel('Деревня',{exact:true}).waitFor({state:'hidden'});
  await folio(guest);
  await folio(master);
  const masterRest = master.locator('[data-crow-rest-status]');
  const guestRing=personal(guest).locator('button[data-crow-anchor=true][data-inventory-entry]').filter({hasText:ringName});
  const wearablePath='crow.wornItems.'+await ring.getAttribute('data-inventory-entry');
  const setWorn=async amount=>{
    // The guest can see the stock tile before the master's linked reference
    // arrives. Once wearable, the editor lives in the item's disclosure, not
    // behind the character sheet's data-crow-edit-field button.
    await field(guest,wearablePath).waitFor({state:'attached'});
    if(await guestRing.getAttribute('aria-pressed')!=='true')await guestRing.click();
    await worn.waitFor();
    await worn.fill(amount);
    await worn.press('Enter');
  };
  await setWorn('3');
  const rest = guest.locator('[data-crow-rest-status]');
  await rest.getByText('Магические предметы: 3/3',{exact:true}).waitFor();
  await masterRest.getByText(/3\/3/).waitFor();
  await worn.fill('4');
  await rest.getByText('Магические предметы: 4/3 · Отдых недоступен',{exact:true}).waitFor();
  await masterRest.getByText(/3\/3/).waitFor();
  if (process.env.CROWS_HERO_EVIDENCE) {
    await guest.setViewportSize({width:390,height:844});
    await rest.scrollIntoViewIfNeeded();
    await guest.screenshot({path:process.env.CROWS_HERO_EVIDENCE + '/wearables-mobile.jpg',quality:68});
  }
  await worn.press('Enter');
  assert.equal(await worn.inputValue(),'4');
  await masterRest.getByText(/4\/3/).waitFor();
  if (process.env.CROWS_HERO_EVIDENCE) {
    await master.setViewportSize({width:1363,height:936});
    await masterRest.scrollIntoViewIfNeeded();
    await master.screenshot({path:process.env.CROWS_HERO_EVIDENCE + '/wearables-desktop.jpg',quality:68});
  }
  const masterWorn = masterHeroPanel.getByRole('spinbutton',{name:new RegExp('^(Надето: |Worn: )'+ringName)});
  if (!await masterWorn.isVisible()) await personal(master).locator('[data-crow-magic-worn]').filter({hasText:ringName}).click();
  assert.equal(await masterWorn.inputValue(),'4');
  await masterWorn.focus();
  await setWorn('3');
  await rest.getByText('Магические предметы: 3/3',{exact:true}).waitFor();
  await masterRest.getByText(/3\/3/).waitFor();
  assert.equal(await masterWorn.inputValue(),'3');
  assert.equal(await masterWorn.evaluate(node=>document.activeElement===node),true);
  await masterWorn.press('ArrowDown');
  assert.equal(await masterWorn.inputValue(),'2');
  if (process.env.CROWS_HERO_EVIDENCE) {
    await master.screenshot({path:join(process.env.CROWS_HERO_EVIDENCE,'wearable-focus-after-remote-save.jpg'),quality:80});
  }
  await masterWorn.press('Escape');
  assert.equal(await masterWorn.inputValue(),'3','Escape discards the unsent keyboard adjustment');
  await tab(master,'reference');
  if (await itemDetail.isVisible()) await itemDetail.getByRole('button',{name:/^(Назад|Back)$/}).click();
  if (await newCard.isVisible()) await cardList.click();
  await folio(guest);
  await ration(guest).click();
  await personal(guest).getByRole('button',{name:/^(Списать|Spend)$/}).click();
  const spending = personal(guest).locator('[data-inventory-action="inventory-spend"]');
  await spending.getByRole('spinbutton').fill('6');
  await spending.getByRole('button',{name:/^(Подтвердить расход|Confirm spend)$/}).click();
  await ration(guest).waitFor({state:'detached'});
  await tab(master,'settings');
  const files = master.locator('[data-vtt-game-files]');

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
    await restored.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
    await uploadEditorMap(restored, {name:'crows-game.json',
      mimeType:'application/json',buffer:game});
    await tab(restored,'characters');
    await restored.locator('[data-vtt-section="heroes"]').getByRole('button',{name:backupName,exact:true}).click();
    assert.equal(await ration(restored).count(),0);
    await folio(restored,'about');
    assert.equal(await restored.getByLabel(/^(Деревня на карте|Village on the map)$/).inputValue(),toLink);
    await folio(restored);
    await restored.locator('[data-crow-rest-status]').getByText(/3\/3/).waitFor();
    assert.equal(await restored.getByRole('checkbox',{name:/^(Ослаблен|Weakened)$/}).isChecked(),true);
    assert.equal(await field(restored,'crow.wound1').inputValue(),'2');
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
  await tab(master,'world');
  await openVisibilityDock(master);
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
  await identity(other).waitFor({state:'attached'});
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
  await tab(master,'hexcrawl');
  const poiDetail=master.locator('[role=tab][data-editor-detail=poi]');
  if (await poiDetail.count()) await poiDetail.click();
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
  await tab(master,'world');
  await selectPoint(master,'2,0');
}

try {
  for (const mode of ['classic','crows']) {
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
      await master.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
      await uploadEditorMap(master, {name:'mill.json',mimeType:'application/json',
        buffer:Buffer.from(JSON.stringify(fixture))});
      await master.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
      const entry = master.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/});
      await entry.click();
      const heroBeforeStart = mode === 'crows' ? await prepareCrowHero(master) : undefined;
      await chooseVttStart(master);
      await tab(master,'world');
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
      await identity(guest).waitFor({state:'attached'});
      const recipient = (await guest.locator('#hero-player-name').textContent()).replace(/^Вы: /,'');
      await other.goto(russianInvite.href);
      await tab(other,'characters');
      await identity(other).waitFor({state:'attached'});
      await checkCrowHero(master,guest,other,mode,heroBeforeStart);
      if (mode === 'crows') {
        await setLocale(guest,'en');
        await identity(guest).waitFor({state:'attached'});
      }
      await tab(master,'reference');
      await master.getByText(/^(Карточки|Cards)$/).click();
      await master.locator('[data-vtt-reference-new-card]').click();
      const cardForm = master.locator('[data-vtt-reference-card-form]');
      await cardForm.getByLabel(/^(Название|Title)$/).fill(cardTitle);
      await cardForm.getByLabel(/^(Текст|Text)$/).fill(cardText);
      await cardForm.getByRole('checkbox',{name:/имя карточки в чате|card name in chat/i}).check();
      await cardForm.getByRole('button',{name:/^(Добавить раздел|Add section)$/}).click();
      const section = cardForm.getByRole('group',{name:/^(Раздел|Section) 1$/});
      await section.getByLabel(/^(Название|Title)$/).fill(sectionTitle);
      await section.getByLabel(/^(Текст|Text)$/).fill(sectionText);
      await cardForm.getByRole('button',{name:/^(Сохранить|Save)$/}).click();
      await master.locator('[data-vtt-reference-card]').getByRole('heading',{name:cardTitle}).waitFor();
      // Start in the GM library before any association with a map marker.
      const detail = master.locator('[data-vtt-reference-card]');
      const second = (await other.locator('#hero-player-name').textContent()).replace(/^(?:Вы|You): /,'');
      assert.notEqual(recipient,second);
      for (const page of [guest,other]) await tab(page,'reference');
      const body = detail.locator('[data-vtt-reference-reading]');
      const part = detail.locator('[data-vtt-reference-section-reading]');
      async function grant(field,name,eye) {
        const menu = detail.locator('[data-reference-audience^="'+field+'"]');
        await menu.click();
        await detail.getByRole('checkbox',{name,exact:true}).click();
        await eye.and(detail.locator('[aria-pressed=true]:enabled')).waitFor();
        await menu.click();
      }
      await grant('body',recipient,body);
      const firstPanel = guest.locator('#vtt-panel-reference');
      const secondPanel = other.locator('#vtt-panel-reference');
      await firstPanel.getByText(cardTitle,{exact:true}).click();
      await firstPanel.getByText(cardText,{exact:true}).waitFor();
      await grant('section-',second,part);
      await secondPanel.getByText(sectionTitle,{exact:true}).click();
      await secondPanel.getByText(sectionText,{exact:true}).waitFor();
      assert.equal(await firstPanel.getByText(sectionText,{exact:true}).count(),0);
      assert.equal(await secondPanel.getByText(cardTitle,{exact:true}).count(),0);
      assert.equal(await secondPanel.getByText(cardText,{exact:true}).count(),0);
      if (process.env.VTT_PLACE_EVIDENCE) {
        await mkdir(process.env.VTT_PLACE_EVIDENCE,{recursive:true});
        await detail.scrollIntoViewIfNeeded();
        for (const [label,page] of Object.entries({master,guest,other}))
          await page.screenshot({path:join(process.env.VTT_PLACE_EVIDENCE,mode+'-'+label+'.png')});
      }
      await body.click();
      await firstPanel.getByText(cardTitle,{exact:true}).waitFor({state:'detached'});
      await part.click();
      await secondPanel.getByText(sectionText,{exact:true}).waitFor({state:'detached'});
      const source = master.locator('[data-vtt-reference-card] h3');
      await source.scrollIntoViewIfNeeded();
      const bounds = await master.locator('[data-engraved-poi="2,0"] circle').first().boundingBox();
      const titleBox = await source.boundingBox();
      await master.mouse.move(titleBox.x+10,titleBox.y+10);
      await master.mouse.down();
      await master.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2,{steps:14});
      await master.mouse.move(bounds.x+bounds.width/2+1,bounds.y+bounds.height/2);
      await master.mouse.up();
      await master.locator('[data-vtt-place-open-reference]').filter({hasText:cardTitle}).waitFor();
      await master.locator('[data-place-unlink]').click();
      await master.locator('[data-place-unlink]').waitFor({state:'detached'});
      const lookup = master.locator('[data-vtt-place-reference]');
      await lookup.locator('summary').click();
      await lookup.getByRole('searchbox').fill('нет совпадения');
      assert.equal(await lookup.locator('[data-card-result]').count(),0);
      await lookup.getByRole('searchbox').fill('ЗАПИСЬ');
      const match = lookup.locator('[data-card-result]').filter({hasText:cardTitle});
      const linkedId = await match.getAttribute('data-card-result');
      await match.click();
      assert.ok(linkedId);
      await master.locator('[data-vtt-place-open-reference]').click();
      const card = master.locator('[data-vtt-reference-card]');
      await card.getByRole('heading',{name:cardTitle}).waitFor();
      await card.getByRole('button',{name:/^(Назад|Back)$/}).click();
      const originalLink = master.locator('[data-vtt-place-open-reference]');
      await originalLink.filter({hasText:cardTitle}).waitFor();
      assert.equal(await master.locator('[data-vtt-tab="world"]').getAttribute('aria-selected'),'true');
      await master.waitForFunction(()=>document.activeElement?.hasAttribute('data-vtt-place-open-reference'));
      await originalLink.click();
      await card.getByRole('heading',{name:cardTitle}).waitFor();
      await checkCompendium(master,guest,other,card,linkedId,mode);
      await tab(master,'world');
      const description = master.locator('[data-vtt-point-field="description"]');
      async function disclose(field) {
        const menu=master.locator('[data-vtt-point-audience="'+field+'"]');
        await menu.click();
        const reader=master.locator('.place-readers').getByRole('checkbox',{name:recipient,exact:true});
        await reader.press('Escape');
        assert.equal(await menu.getAttribute('aria-expanded'),'false');
        assert.ok(await menu.evaluate(b=>b===document.activeElement),'Escape returns focus to audience');
        await menu.press('Enter');
        await reader.click();
        // This is a controlled checkbox. The room must acknowledge the change first.
        await master.locator('[data-vtt-point-field="'+field+'"][aria-pressed=true]:enabled').waitFor();
        assert.equal(await reader.isChecked(),true);
        await menu.click();
      }
      await disclose('description');
      await master.locator('[data-vtt-point-field="description"][aria-pressed="true"]').waitFor();
      await tab(guest,'world');
      await guest.locator('[data-poi="2,0"] circle').click();
      await guest.locator('#point-description').waitFor();
      assert.equal(await guest.locator('#point-description').textContent(),placeText);
      await guest.locator('#personal-note').fill('Личное наблюдение о мельнице');
      const earlier = await exportGuest(guest);
      const point = earlier.map.pois.find(point => point.q === 2 && point.r === 0);
      assert.equal(point?.fields?.description,placeText);
      assert.ok(point.noteId);
      assert.equal(JSON.stringify(earlier).includes(cardTitle),false);
      assert.equal(JSON.stringify(earlier).includes(cardText),false);
      const otherBefore = await exportGuest(other);
      for (const data of [earlier,otherBefore]) {
        const payload = JSON.stringify(data);
        assert.equal(payload.includes(linkedId),false);
        assert.doesNotMatch(payload,/"(?:referenceCard|placeReferences)":/);
      }
      assert.equal(otherBefore.map.pois.find(entry => entry.noteId === point.noteId)?.fields?.description,undefined);
      await tab(master,'world');
      await master.locator('[data-vtt-place-description-edit]').click();
      const editor = master.locator('[data-vtt-place-description-form]');
      await editor.getByRole('textbox').fill(revisedText);
      await editor.getByRole('button',{name:/^(Сохранить|Save)$/}).click();
      await editor.waitFor({state:'hidden'});
      const revised = await exportGuest(guest);
      assert.equal(revised.map.pois.find(entry => entry.noteId === point.noteId)?.fields?.description,revisedText);
      assert.equal((await exportGuest(other)).map.pois.find(entry => entry.noteId === point.noteId)?.fields?.description,undefined);
      const disclosedName = 'Wheelhouse';
      const revisedName = 'Wheelhouse at the Ford';
      await renamePlace(master,entry,disclosedName);
      await master.locator('[data-vtt-point-fields]').getByText(disclosedName,{exact:false}).waitFor();
      assert.equal((await exportGuest(guest)).map.pois.find(entry => entry.noteId === point.noteId)?.fields?.name,undefined);
      await disclose('name');
      await master.locator('[data-vtt-point-field="name"][aria-pressed="true"]').waitFor();
      await tab(guest,'world');
      await guest.locator('[data-poi="2,0"] circle').click();
      await guest.getByText(disclosedName,{exact:true}).and(guest.locator('#point-title')).waitFor();
      await renamePlace(master,entry,revisedName);
      await guest.getByText(revisedName,{exact:true}).and(guest.locator('#point-title')).waitFor();
      const renamed = (await exportGuest(guest)).map.pois.find(entry => entry.noteId === point.noteId);
      assert.equal(renamed?.fields?.name,revisedName);
      assert.equal(renamed?.fields?.description,revisedText);
      assert.equal((await exportGuest(other)).map.pois.find(entry => entry.noteId === point.noteId)?.fields?.name,undefined);

      await openMapEditor(master);
      await master.locator('[data-poi-move]').click();
      await master.getByRole('textbox',{name:/^(Новый гекс q|Target hex q)$/}).fill('3');
      await master.getByRole('textbox',{name:/^(Новый гекс r|Target hex r)$/}).fill('0');
      await master.locator('[data-poi-done]').click();
      await entry.click();
      await tab(master,'world');
      await selectPoint(master,'3,0');
      await master.locator('[data-vtt-visibility-show]').click();
      await master.locator('[data-vtt-point-fields]').waitFor({state:'hidden'});
      await selectPoint(master,'3,0');
      await master.locator('[data-vtt-point-fields]').getByText(revisedText,{exact:false}).waitFor();
      await guest.reload();
      await tab(guest,'world');
      await guest.locator('[data-poi="3,0"] circle').click();
      await guest.getByText(revisedName,{exact:true}).and(guest.locator('#point-title')).waitFor();
      const after = await exportGuest(guest);
      const moved = after.map.pois.find(point => point.q === 3 && point.r === 0);
      assert.equal(moved?.noteId,point.noteId);
      assert.equal(moved.fields?.name,revisedName);
      assert.equal(moved.fields?.description,revisedText);
      assert.equal(JSON.stringify(after).includes(hexText),false);
      assert.ok(after.notes.some(note => note.point === point.noteId && note.text === 'Личное наблюдение о мельнице'));
      const dir = process.env.VTT_PLACE_EVIDENCE;
      if (dir) {
        await mkdir(dir,{recursive:true});
        await master.locator('[data-vtt-point-fields]').scrollIntoViewIfNeeded();
        await master.screenshot({path:join(dir,`place-${mode}-master-980.png`)});
        await tab(guest,'world');
        await guest.locator('[data-poi="3,0"] circle').click();
        await guest.locator('#point-description').waitFor();
        await guest.locator('#point-card').scrollIntoViewIfNeeded();
        await guest.screenshot({path:join(dir,`place-${mode}-guest-390.png`)});
      }
      await master.locator('[data-vtt-point-audience="description"]').click();
      await master.locator('.place-readers button').click();
      await master.locator('[data-vtt-point-audience="description"]').waitFor({state:'detached'});
      assert.equal((await exportGuest(other)).map.pois.find(p=>p.noteId===point.noteId).fields.description,revisedText);
      await description.click();
      await master.locator('[data-vtt-point-field="description"][aria-pressed="false"]').waitFor();
      await master.locator('[data-vtt-place-description-edit]').click();
      await editor.getByRole('textbox').fill('Secret after revocation');
      await editor.getByRole('button',{name:/^(Сохранить|Save)$/}).click();
      await editor.waitFor({state:'hidden'});
      await guest.reload();
      const revoked = await exportGuest(guest);
      assert.equal(revoked.map.pois.find(p=>p.noteId===point.noteId).fields.name,revisedName);
      assert.equal(JSON.stringify(await exportGuest(other)).includes('Secret after revocation'),false);
      assert.equal(revoked.map.pois.find(entry => entry.noteId === point.noteId)?.fields?.description,undefined);
      assert.ok(revoked.notes.some(note => note.point === point.noteId && note.text === 'Личное наблюдение о мельнице'));
      assert.equal(earlier.map.pois.find(entry => entry.noteId === point.noteId).fields.description,placeText);
      await master.locator('[data-vtt-place-open-reference]').click();
      await card.getByRole('button',{name:/^(Удалить карточку|Delete card)$/}).click();
      await card.waitFor({state:'hidden'});
      await tab(master,'world');
      assert.equal(await master.locator('[data-vtt-place-open-reference]').count(),0);
      console.log(`PLACE-AC13/17 ${mode}: separate compendium access, revoke and reload, place movement and private guest export.`);
    } catch (error) {
      const dir = process.env.VTT_PLACE_EVIDENCE;
      if (dir) {
        await mkdir(dir,{recursive:true});
        await masterContext.pages()[0].screenshot({path:join(dir,`place-${mode}-debug.png`)});
      }
      throw error;
    } finally {
      await Promise.all([masterContext.close(),guestContext.close(),otherContext.close()]);
    }
  }
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
