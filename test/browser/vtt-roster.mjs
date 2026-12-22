import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback=createVttLoopbackFixture();
const origin=server.resolvedUrls.local[0];
const desktop={width:1363,height:936};
const mobile={width:390,height:844};
const pages=[];
const tab=(page,key)=>page.locator('[role=tab][data-vtt-tab="'+key+'"]').click();
const panel=page=>page.locator('[data-vtt-roster]');
const toggle=page=>page.locator('[data-vtt-roster-toggle]');
const heroes=page=>page.locator('#assigned-heroes');
const actual=page=>page.locator('[data-vtt-section=movement]');

async function newPage(viewport) {
  const context=await browser.newContext({viewport,acceptDownloads:true});
  await loopback.attach(context);
  const page=await context.newPage();
  pages.push(page);
  page.setDefaultTimeout(12000);
  page.setDefaultNavigationTimeout(30000);
  return page;
}

async function startMaster(master,crows) {
  await master.addInitScript(()=>localStorage.setItem('hexcrawl-ui-language','ru'));
  await master.goto(origin);
  const fixture=JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url)));
  fixture.ui.selectedHex={q:0,r:1};
  fixture.ui.crowsEnabled=crows;
  await master.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
  await master.locator('input[type=file]').first().setInputFiles({name:'roster-map.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture))});
  await master.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  await master.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(master);
}

async function createHero(page,name) {
  await page.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
  await page.locator('.crow-create-menu .crow-create-toggle').click();
  await page.locator('#create-assigned-hero').click();
  await page.locator('#assigned-hero-name').fill(name);
  await page.locator('#save-assigned-hero').click();
  await heroes(page).getByRole('button',{name,exact:true}).waitFor();
}

function selectMove(page,hero,move) {
  return panel(page).getByRole('combobox',{name:hero,exact:true}).selectOption({label:move});
}

async function exportGame(page) {
  await tab(page,'settings');
  const files=page.locator('[data-vtt-section="files"]');
  if (!await files.evaluate(node=>node.open)) await files.locator(':scope > summary').click();
  const [download]=await Promise.all([page.waitForEvent('download'),
    files.getByRole('button',{name:/^(JSON игры мастера|Master game JSON)$/}).click()]);
  return readFile(await download.path());
}

try {
  const [master,first,second,restored,classic]=await Promise.all(
    [desktop,desktop,mobile,desktop,desktop].map(newPage));
  await startMaster(classic,false);
  assert.equal(await toggle(classic).isVisible(),false);
  await classic.context().close();

  await startMaster(master,true);
  await tab(master,'settings');
  const invite=await master.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
  assert.ok(invite);
  await Promise.all([first.goto(invite),second.goto(invite)]);
  await Promise.all([tab(first,'characters'),tab(second,'characters')]);
  await createHero(first,'Мира');
  await createHero(first,'Ива');
  await createHero(second,'Рен');
  await Promise.all([tab(master,'hexcrawl'),tab(first,'hexcrawl'),tab(second,'hexcrawl')]);
  await toggle(master).click();
  await panel(master).getByRole('combobox',{name:'Рен',exact:true}).waitFor();
  await panel(master).getByText('Транспорт',{exact:true}).click();
  await panel(master).getByRole('combobox',{name:'Транспорт',exact:true}).selectOption({label:'Каноэ'});
  await panel(master).getByRole('button',{name:'Добавить транспорт',exact:true}).click();
  await panel(master).getByText(/Каноэ · Свободных мест 2/).waitFor();
  await Promise.all([toggle(first).click(),toggle(second).click()]);
  await selectMove(first,'Мира','Каноэ · Пассажир');
  await panel(first).getByText(/Каноэ · Свободных мест 1/).waitFor();
  await panel(second).getByText(/Каноэ · Свободных мест 1/).waitFor();
  assert.equal(await panel(second).getByRole('combobox',{name:'Мира',exact:true}).count(),0);
  await Promise.all([selectMove(first,'Ива','Каноэ · Пассажир'),selectMove(second,'Рен','Каноэ · Пассажир')]);
  await panel(master).getByText(/Каноэ · Свободных мест 0/).waitFor();
  const iva=panel(master).getByRole('combobox',{name:'Ива',exact:true});
  const ren=panel(master).getByRole('combobox',{name:'Рен',exact:true});
  assert.equal([await iva.inputValue(),await ren.inputValue()].filter(move=>move.startsWith('passenger:')).length,1);
  await panel(master).getByRole('spinbutton',{name:'Слотов на пассажира'}).fill('11');
  await panel(master).getByRole('button',{name:'Сохранить',exact:true}).click();
  await panel(master).getByRole('alert').filter({hasText:/Для нового числа слотов не хватает места.*Каноэ/}).waitFor();
  await panel(master).getByText(/Каноэ · Свободных мест 0/).waitFor();
  assert.ok(await second.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  const moved = (await iva.inputValue()).startsWith('passenger:') ? 'Ива' : 'Рен';
  await selectMove(master,moved,'Пешком');
  await panel(master).getByText(/Каноэ · Свободных мест 1/).waitFor();
  await tab(first,'characters');
  await heroes(first).getByRole('button',{name:'Мира',exact:true}).click();
  const personal = first.locator('.crow-position-pack');
  await first.getByRole('button',{name:'Схроны',exact:true}).click();
  await first.locator('.crow-stash-card [data-crow-home]').filter({hasText:/^Дом Мира · 0$/}).waitFor().catch(async error=>{
    console.error('Crows Home readback:',await first.locator('#assigned-hero-form [data-section],.crow-stash-card [data-crow-collapse-id]').allTextContents());
    throw error;
  });
  await first.locator('[data-section=sheet]').click();
  await personal.locator('[data-crow-slot][data-crow-empty=true]').first().click();
  const add=personal.locator('[data-inventory-action="inventory-add"]');
  await add.getByRole('textbox').fill('Грузовой паёк');
  await add.getByRole('spinbutton').fill('6');
  await add.getByRole('button',{name:'Добавить вещь',exact:true}).click();
  const ration=personal.locator('button[data-crow-anchor=true][data-inventory-entry]').filter({hasText:'Грузовой паёк ×6'});
  await ration.waitFor().catch(async error=>{
    console.error('Crows cargo issuance:',await personal.innerText(),await first.locator('#hero-player-status').innerText());
    throw error;
  });
  const rationId=await ration.getAttribute('data-inventory-entry');
  assert.ok(rationId);
  const rationAnchor=page=>page.locator('button[data-crow-anchor="true"][data-inventory-entry="'+rationId+'"]');
  await tab(first,'hexcrawl');
  await panel(first).getByText('Груз',{exact:true}).click();
  const cargo=panel(first).locator('[data-vtt-roster-cargo]');
  await cargo.getByRole('combobox',{name:'Запас',exact:true}).selectOption(rationId);
  await cargo.getByRole('combobox',{name:'Транспорт для груза'}).selectOption({label:'Каноэ'});
  await cargo.getByRole('spinbutton',{name:'Количество',exact:true}).fill('6');
  await cargo.getByRole('spinbutton',{name:'В стопке'}).fill('2');
  await cargo.getByRole('spinbutton',{name:'Слотов на стопку'}).fill('3');
  await cargo.getByRole('button',{name:'Сохранить',exact:true}).click();
  await panel(master).getByText(/Каноэ · Свободных мест 0 · Груз 9/).waitFor();
  assert.equal(await panel(second).getByText(/Грузовой паёк/).count(),0);

  const petDetails=page=>panel(page).locator('details').filter({has:page.getByText('Питомцы',{exact:true})});
  const addPet=async(page,hero,type,name) => {
    const pets=petDetails(page);
    if (!await pets.evaluate(node=>node.open)) await pets.locator('summary').click();
    await pets.getByRole('combobox',{name:'Герой',exact:true}).selectOption({label:hero});
    await pets.getByRole('combobox',{name:'Вид питомца',exact:true}).selectOption({label:type});
    await pets.getByRole('textbox',{name:'Имя питомца',exact:true}).fill(name);
    await pets.getByRole('button',{name:'Добавить питомца',exact:true}).click();
    await pets.getByText(new RegExp(name+' · Свободных слотов')).waitFor();
  };
  await addPet(first,'Мира','Тягловая лошадь','Ветер');
  await selectMove(first,'Мира','Верхом · Ветер');
  await petDetails(first).getByText('Ветер · Свободных слотов 9',{exact:true}).waitFor();
  await panel(second).getByText(/Каноэ · Свободных мест 1/).waitFor();
  assert.equal(await petDetails(second).getByText(/Ветер/).count(),0);
  await selectMove(first,'Мира','Каноэ · Пассажир');
  await petDetails(first).getByText('Ветер · Свободных слотов 15',{exact:true}).waitFor();
  await panel(second).getByText(/Каноэ · Свободных мест 0/).waitFor();
  await addPet(second,'Рен','Вол','Уголёк');
  await petDetails(master).getByText(/Уголёк · Свободных слотов/).waitFor({state:'attached'});
  await panel(master).getByRole('combobox',{name:'Транспорт',exact:true}).selectOption({label:'Фургон'});
  await panel(master).getByRole('button',{name:'Добавить транспорт',exact:true}).click();
  await panel(master).getByText(/Фургон.*Нужна упряжь/).waitFor();
  if (!await petDetails(master).evaluate(node=>node.open)) await petDetails(master).locator('summary').click();
  for (const [name,slots] of [['Ветер',5],['Уголёк',10]]) {
    await petDetails(master).getByRole('combobox',{name:'Упряжь · '+name,exact:true}).selectOption({label:'Фургон'});
    await petDetails(master).getByText(name+' · Свободных слотов '+slots,{exact:true}).waitFor();
  }
  await panel(master).getByText(/^Фургон · Свободных мест .* · Скорость 5$/).waitFor();
  await panel(second).getByText(/^Фургон · Свободных мест .* · Скорость 5$/).waitFor();

  const dir=process.env.VTT_ROSTER_EVIDENCE;
  if (dir) {
    await mkdir(dir,{recursive:true});
    await master.screenshot({path:join(dir,'roster-master.png')});
    await second.screenshot({path:join(dir,'roster-player.png')});
  }
  const position=await master.locator('[data-vtt-party]').first().getAttribute('data-vtt-party');
  await toggle(master).click();
  assert.equal(await master.locator('[data-vtt-party]').first().getAttribute('data-vtt-party'),position);
  await actual(master).locator('[data-vtt-movement]').waitFor();

  const game=await exportGame(master);
  const backup=JSON.parse(game).vttMaster.snapshot.recovery.roster;
  assert.equal(backup.passengerSlots,10);
  assert.equal(backup.members.filter(member=>member.mode==='passenger').length,1);
  const backedCargo=backup.cargo.find(load=>load.entryId===rationId);
  assert.equal(backedCargo.quantity,6);
  assert.ok(backedCargo.vehicleId);
  assert.equal(backup.pets.length,2);
  assert.equal(new Set(backup.pets.map(pet=>pet.vehicleId)).size,1);
  await restored.addInitScript(()=>localStorage.setItem('hexcrawl-ui-language','ru'));
  await restored.goto(origin);
  await restored.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
  await restored.locator('input[type=file]').first().setInputFiles({name:'roster-game.json',mimeType:'application/json',buffer:game});
  await tab(restored,'hexcrawl');
  await toggle(restored).click();
  await panel(restored).getByText(/(Каноэ · Свободных мест|Canoe · Seats available) 0/).waitFor();
  await panel(restored).getByText(/^(Фургон · Свободных мест .* · Скорость|Wagon · Seats available .* · Speed) 5$/).waitFor();
  const openCargo=async page=>{
    await tab(page,'hexcrawl');
    if(await panel(page).isHidden()) await toggle(page).click();
    const details=panel(page).locator('details').filter({has:page.getByText('Груз',{exact:true})});
    if(!await details.evaluate(node=>node.open)) await details.locator('summary').click();
    const form=details.locator('[data-vtt-roster-cargo]');
    await form.getByRole('combobox',{name:'Запас',exact:true}).selectOption(rationId);
    assert.equal(await form.getByRole('combobox',{name:'Транспорт для груза'}).inputValue(),backedCargo.vehicleId);
    assert.equal(await form.getByRole('spinbutton',{name:'Количество',exact:true}).inputValue(),'6');
    return form;
  };
  const openMira=async (page,section)=>{
    await tab(page,'characters');
    await section.getByRole('button',{name:'Мира',exact:true}).click();
    await page.locator('[data-section=sheet]').click();
  };
  const unload=async (page,section,master=false)=>{
    await openMira(page,section);
    await rationAnchor(page).waitFor({state:'detached'});
    const form=await openCargo(page);
    await form.getByRole('combobox',{name:'Транспорт для груза'}).selectOption({label:'Вне транспорта'});
    await form.getByRole('button',{name:'Сохранить',exact:true}).click();
    if(master) await panel(page).getByText(/Каноэ · Свободных мест [01] · Груз 0/).waitFor();
    await openMira(page,section);
    await rationAnchor(page).filter({hasText:'Грузовой паёк ×6'}).waitFor();
    assert.equal(await rationAnchor(page).count(),1);
  };
  // Exercise restored authority and the original assigned guest independently.
  await unload(restored,restored.locator('[data-vtt-section=heroes]'),true);
  await unload(first,heroes(first));
  await rationAnchor(first).click();
  await personal.getByRole('button',{name:'Списать',exact:true}).click();
  const spending=personal.locator('[data-inventory-action="inventory-spend"]');
  await spending.getByRole('spinbutton').fill('6');
  await spending.getByRole('button',{name:'Подтвердить расход',exact:true}).click();
  await rationAnchor(first).waitFor({state:'detached'});
  await tab(master,'hexcrawl');
  if (await panel(master).isHidden()) await toggle(master).click();
  await panel(master).getByText(/Каноэ · Свободных мест 1 · Груз 0/).waitFor();

  // An existing hero can be delegated and taken back without changing its
  // last accepted movement or sharing the original player's other hero.
  const secondName=(await second.locator('#hero-player-name').textContent()).replace(/^(?:Вы|You): /,'');
  await tab(first,'characters');
  await heroes(first).getByRole('button',{name:'Мира',exact:true}).click();
  await first.locator('#assigned-hero-share-player').selectOption({label:secondName});
  await first.locator('#share-assigned-hero').click();
  const delegated=panel(second).getByRole('combobox',{name:'Мира',exact:true});
  await delegated.waitFor();
  assert.equal(await panel(second).getByRole('combobox',{name:'Ива',exact:true}).count(),0);
  await selectMove(second,'Мира','Пешком');
  await panel(master).getByText(/Каноэ · Свободных мест 2 · Груз 0/).waitFor();
  await selectMove(second,'Мира','Каноэ · Пассажир');
  await panel(master).getByText(/Каноэ · Свободных мест 1 · Груз 0/).waitFor();
  await tab(master,'characters');
  const assignments=master.locator('[data-vtt-section="heroes"] details').filter({hasText:'Назначения игрокам'});
  if (!await assignments.evaluate(node=>node.open)) await assignments.locator(':scope > summary').click();
  await assignments.getByRole('combobox').selectOption({label:secondName});
  await assignments.getByRole('checkbox',{name:/^Мира/}).uncheck();
  await delegated.waitFor({state:'detached'});
  assert.equal(await panel(second).getByRole('combobox',{name:'Рен',exact:true}).count(),1);
  await tab(master,'hexcrawl');
  await panel(master).getByText(/Каноэ · Свободных мест 1 · Груз 0/).waitFor();
  await selectMove(master,'Ива','Каноэ · Пассажир');
  await panel(master).getByText(/Каноэ · Свободных мест 0 · Груз 0/).waitFor();

  // Settings already provide the invitation. In EN it opens an EN guest
  // panel without replacing the room identity or the guest's cached access.
  await tab(master,'settings');
  await master.getByRole('combobox',{name:'Язык интерфейса'}).selectOption('en');
  await master.waitForFunction(()=>document.documentElement.lang==='en');
  await tab(master,'settings');
  const englishLink=await master.getByRole('link',{name:'Player link',exact:true}).getAttribute('href');
  assert.equal(new URL(englishLink).searchParams.get('lang'),'en');
  assert.equal(new URL(englishLink).hash,new URL(invite).hash);
  await second.goto(englishLink);
  await second.getByRole('tab',{name:'Hexcrawl',exact:true}).click();
  const party=toggle(second);
  await party.getByText(/^Party/).waitFor();
  await party.press('Enter');
  await panel(second).getByText(/^Canoe · Seats available 0/).waitFor();
  assert.equal(await panel(second).getByRole('combobox',{name:'Мира',exact:true}).count(),0);
  assert.equal(await panel(second).getByRole('spinbutton',{name:'Slots per passenger'}).count(),0);
  await selectMove(second,'Рен','Canoe · Passenger');
  const rejected=panel(second).locator('.vtt-roster-member').filter({has:second.getByRole('combobox',{name:'Рен',exact:true})});
  await rejected.getByRole('alert').getByText('No seats available.',{exact:true}).waitFor();
  assert.equal(await second.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
  if (dir) await second.screenshot({path:join(dir,'roster-player-en.png')});
  await panel(second).getByRole('combobox',{name:'Рен',exact:true}).press('Escape');
  assert.equal(await party.getAttribute('aria-expanded'),'false');
  assert.equal(await party.evaluate(element=>element===document.activeElement),true);
  await tab(master,'hexcrawl');
  await toggle(master).press('Enter');
  await panel(master).getByText(/^Canoe · Seats available 0/).waitFor();
  await panel(master).getByRole('combobox',{name:'Мира',exact:true}).press('Escape');
  assert.equal(await toggle(master).evaluate(element=>element===document.activeElement),true);
  assert.equal(await master.locator('[data-vtt-party]').first().getAttribute('data-vtt-party'),position);
  // The existing save is a local fixture for a campaign that predates its slot cost.
  const legacyGame=JSON.parse(game);
  const {masterKey,snapshot}=legacyGame.vttMaster;
  const legacyRoster=snapshot.recovery.roster;
  delete legacyRoster.passengerSlots;
  legacyRoster.cargo[0].slotsPerStack=4;
  const {backupSeal,...confirmed}=snapshot;
  legacyGame.vttMaster.snapshot.backupSeal=createHash('sha256')
    .update(JSON.stringify(['vtt-master-backup-v1',masterKey,confirmed])).digest('hex');
  await Promise.all([master.context().close(),restored.context().close()]);
  const legacy=await newPage(desktop);
  await legacy.addInitScript(()=>localStorage.setItem('hexcrawl-ui-language','ru'));
  await legacy.goto(origin);
  await legacy.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
  await legacy.locator('input[type=file]').first().setInputFiles({name:'roster-legacy.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(legacyGame))});
  await tab(legacy,'hexcrawl');
  await toggle(legacy).click();
  const legacyPanel=panel(legacy);
  await legacyPanel.getByText(/^Каноэ · Свободных мест 0 · Груз 12 сл\. · Перегруз 2 сл\./).waitFor();
  if (dir) await legacy.screenshot({path:join(dir,'roster-restored-overload.png')});

  await legacyPanel.getByText('Транспорт',{exact:true}).click();
  const costInput=legacyPanel.getByRole('spinbutton',{name:'Слотов на пассажира'});
  const slotsForm=legacyPanel.locator('form').filter({has:legacy.getByRole('spinbutton',{name:'Слотов на пассажира'})});
  assert.equal(await costInput.inputValue(),'10');
  await costInput.fill('11');
  await slotsForm.getByRole('button',{name:'Сохранить',exact:true}).click();
  await legacyPanel.getByRole('alert').filter({hasText:/Для нового числа слотов не хватает места.*Каноэ/}).waitFor();
  assert.equal(await costInput.inputValue(),'10');

  const driver=legacyPanel.getByRole('combobox',{name:'Рен',exact:true});
  const driverBefore=await driver.inputValue();
  await selectMove(legacy,'Рен','Каноэ · Управлять');
  await legacyPanel.getByRole('alert').filter({hasText:'Сначала устраните перегруз.'}).waitFor();
  assert.equal(await driver.inputValue(),driverBefore);
  assert.equal(await legacy.getByText('Не удалось подтвердить изменение в комнате.',{exact:false}).count(),0);
  if (dir) await legacy.screenshot({path:join(dir,'roster-restored-overload-rejected.png')});

  await costInput.fill('9');
  await slotsForm.getByRole('button',{name:'Сохранить',exact:true}).click();
  await legacyPanel.getByText(/^Каноэ · Свободных мест 0 · Груз 12 сл\. · Перегруз 1 сл\./).waitFor();
  await legacyPanel.getByText('Груз',{exact:true}).click();
  const legacyCargo=legacyPanel.locator('[data-vtt-roster-cargo]');
  await legacyCargo.getByRole('spinbutton',{name:'Количество'}).fill('4');
  await legacyCargo.getByRole('button',{name:'Сохранить',exact:true}).click();
  await legacyPanel.getByText(/^Каноэ · Свободных мест 0 · Груз 8 сл\. · Скорость 5$/).waitFor();
  await selectMove(legacy,'Рен','Каноэ · Управлять');
  await legacy.waitForFunction(()=>document.querySelector('[data-roster-hero][aria-label="Рен"]')?.value.startsWith('driver:'));
  const recovered=JSON.parse(await exportGame(legacy)).vttMaster.snapshot.recovery.roster;
  assert.equal(recovered.passengerSlots,9);
  assert.equal(recovered.cargo[0].quantity,4);
  assert.equal(recovered.members.filter(member=>member.mode==='passenger').length,1);
  assert.equal(recovered.members.filter(member=>member.mode==='driver').length,1);
  console.log('Restored Crows overload: new load rejected, unloading kept the existing passenger and allowed the driver.');

  console.log('Crows roster: last seat, separate cargo and teams, recovery, delegation and revocation, EN invitation and keyboard focus.');
} catch (error) {
  for (const page of pages.filter(page=>!page.isClosed())) {
    console.error(await panel(page).allTextContents());
  }
  throw error;
} finally {
  await browser.close();
  await new Promise(resolve=>server.httpServer.close(resolve));
}
