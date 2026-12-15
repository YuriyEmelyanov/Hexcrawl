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
const placeText = 'Знакомая деревня';
const revisedText = 'У мельницы сохранилось колесо';
const hexText = 'Закрытая заметка целевого гекса';
const cardTitle = 'Закрытая запись справочника';
const cardText = 'Тайник у колодца';
const sectionTitle = 'Тайник за колесом';
const sectionText = 'Ловушка у сундука';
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
    await tab(page,'reference');
    await panels[index].getByText('Перемещение отряда',{exact:true}).click();
    await panels[index].getByText(/Игрок предлагает направление/).waitFor();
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
    const masterContext = await browser.newContext({viewport:{width:980,height:850}});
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
      await other.goto(invite);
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

      await tab(master,'hexcrawl');
      const description = master.locator('[data-vtt-point-field="description"]');
      async function disclose(field) {
        const menu=master.locator('[data-vtt-point-audience="'+field+'"]');
        await menu.click();
        const reader=master.locator('.place-readers').getByRole('checkbox',{name:recipient,exact:true});
        await reader.click();
        // This is a controlled checkbox. The room must acknowledge the change first.
        await master.locator('[data-vtt-point-field="'+field+'"][aria-pressed=true]:enabled').waitFor();
        assert.equal(await reader.isChecked(),true);
        await menu.click();
      }
      await disclose('description');
      await master.locator('[data-vtt-point-field="description"][aria-pressed="true"]').waitFor();
      await tab(guest,'hexcrawl');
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

      assert.equal(JSON.stringify(earlier).includes(sectionText),false)
      for(const client of [guest,other]){
        await tab(client,'reference')
        const view=client.locator('#vtt-panel-reference')
        await view.waitFor()
        for(const secret of [cardText,sectionText,cardTitle])assert.equal((await view.innerText()).includes(secret),false)
        const data=JSON.stringify(await exportGuest(client))
        for(const secret of [cardText,sectionText,cardTitle])assert.equal(data.includes(secret),false)
      }
      await master.locator('[data-vtt-place-open-reference]').click()
      for(const secret of [cardText,sectionText])await card.getByText(secret,{exact:true}).waitFor()
      console.log(JSON.stringify({id:'CROWS-PT3-L1-005',villageDisclosed:true,guestCount:2,cacheHidden:true,trapHidden:true,masterRetainsBoth:true}))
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
