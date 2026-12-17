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
  for(const [cardTitle,cardText,sectionTitle,sectionText] of [['Руины','Белый круг на северной стене','Скрытый ход','Плита под кругом'],['Торг','Ряды пустеют','Посредник','Борис, 37 монет']]) {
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

      for (const [width,height] of [[1363,936],[390,844],[320,640]]) {
        await master.setViewportSize({width,height});
        const link=master.locator('[data-vtt-place-open-reference]');
        await link.click();
        await detail.getByRole('heading',{name:cardTitle}).waitFor();
        const measure=async text=>detail.getByText(text,{exact:true}).evaluateAll(nodes=>nodes.some(node=>{const b=node.getBoundingClientRect();return b.width&&b.height&&b.top<innerHeight&&b.bottom>0&&node.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))}));
        const shown=await detail.innerText();
        console.log(JSON.stringify({width,cardTitle,reading:shown.includes(cardText),secret:shown.includes(sectionText),titleOnScreen:await measure(sectionTitle),secretOnScreen:await measure(sectionText),guestLeak:(await guest.locator('body').innerText()).includes(sectionText)}));
        await master.screenshot({path:'../reading-'+width+'-'+(cardTitle==='Торг'?'trade':'ruins')+'.jpg'});
        await tab(master,'hexcrawl');
        if(!await master.locator('[data-vtt-place-open-reference]').isVisible()) await selectPoint(master,'2,0');
      }
    } finally {await Promise.all([masterContext.close(),guestContext.close(),otherContext.close()]);}
  }
} finally {await browser.close(); await server.close();}
