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
  for(const [cardTitle,cardText,sectionTitle,sectionText] of [["Вольный торг · торги","Марта тянет канат от пристани к реке.","Мотив","Нужна лодка, не хватает рук. За помощь свяжет с лодочником."],["Между торгами","Сторож запирает ворота.","Порядок","Марта отсутствует. Откроет по знаку лодочника."],["У печи","Медведица встаёт между печью и тропой.","Условие","Перекрыли путь детёнышам — теснит отряд, отступили — уводит их."]]) {
    const mode='classic'; const masterContext = await browser.newContext({viewport:{width:980,height:850}});
    const guestContext = await browser.newContext({viewport:{width:390,height:850}, acceptDownloads:true});
    const otherContext = await browser.newContext({viewport:{width:390,height:850}, acceptDownloads:true});
    await Promise.all([loopback.attach(masterContext),loopback.attach(guestContext),loopback.attach(otherContext)]);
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
      await chooseVttStart(master);
      await tab(master,'hexcrawl');
      await selectPoint(master,'2,0');
      await master.locator('[data-vtt-visibility-show]').click();
      await master.locator('[data-vtt-point-fields]').waitFor({state:'hidden'});
      await tab(master,'settings');
      const invite = await master.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
      await guest.goto(invite);
      await tab(guest,'characters');
      await guest.locator('#hero-player-name').waitFor();
      const recipient = (await guest.locator('#hero-player-name').textContent()).replace(/^Вы: /,'');
      const russianInvite = new URL(invite);
      if (mode === 'crows') assert.equal(russianInvite.searchParams.get('lang'),'en');
      russianInvite.searchParams.delete('lang');
      await other.goto(russianInvite.href);
      await tab(other,'characters');
      await other.locator('#hero-player-name').waitFor();
      await tab(master,'reference');
      await master.getByText(/^(Карточки|Cards)$/).click();
      await master.locator('[data-vtt-reference-new-card]').click();
      const cardForm = master.locator('[data-vtt-reference-card-form]');
      await cardForm.locator('select').first().selectOption('creature');
      await cardForm.getByLabel(/^(Название|Title)$/).fill(cardTitle);
      await cardForm.getByLabel(/^(Текст|Text)$/).fill(cardText);

      await cardForm.getByRole('button',{name:/^(Добавить раздел|Add section)$/}).click();
      const section = cardForm.getByRole('group',{name:/^(Раздел|Section) 1$/});
      await section.getByLabel(/^(Название|Title)$/).fill(sectionTitle);
      await section.getByLabel(/^(Текст|Text)$/).fill(sectionText);
      await cardForm.getByRole('button',{name:/^(Сохранить|Save)$/}).click();
      await master.locator('[data-vtt-reference-card]').getByRole('heading',{name:cardTitle}).waitFor();
      // Start in the GM library before any association with a map marker.
      const detail = master.locator('[data-vtt-reference-card]');
      const second = (await other.locator('#hero-player-name').textContent()).replace(/^Вы: /,'');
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

console.log(JSON.stringify({cardTitle,cardText,sectionTitle,firstSawOnlyBody:true,secondSawOnlySection:true}));

 } finally {await Promise.all([masterContext.close(),guestContext.close(),otherContext.close()]);}}} finally {await browser.close();await server.close()}

