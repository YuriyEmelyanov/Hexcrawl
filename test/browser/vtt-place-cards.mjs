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
const hexText = 'Закрытая заметка целевого гекса';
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

try {
  for (const mode of ['classic','crows']) {
    const masterContext = await browser.newContext({viewport:{width:980,height:850}});
    const guestContext = await browser.newContext({viewport:{width:390,height:850}, acceptDownloads:true});
    await Promise.all([loopback.attach(masterContext),loopback.attach(guestContext)]);
    try {
      const master = await masterContext.newPage();
      const guest = await guestContext.newPage();
      master.setDefaultTimeout(12000);
      guest.setDefaultTimeout(12000);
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
      await selectPoint(master,'2,0');
      const description = master.locator('[data-vtt-point-field="description"]');
      await description.click();
      await master.locator('[data-vtt-point-field="description"][aria-pressed="true"]').waitFor();
      await tab(master,'settings');
      const invite = await master.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
      await guest.goto(invite);
      await guest.locator('#export-player-archive').waitFor({state:'attached'});
      const earlier = await exportGuest(guest);
      const point = earlier.map.pois.find(point => point.q === 2 && point.r === 0);
      assert.equal(point?.fields?.description,placeText);
      assert.ok(point.noteId);
      await tab(master,'hexcrawl');
      await master.getByRole('button',{name:/^(Снять выделение|Clear selection)$/}).click();
      await master.locator('[data-vtt-map-edit]').click();
      const edit = master.getByRole('button',{name:/^(Редактировать|Edit)$/});
      if (await edit.isVisible()) await edit.click();
      await master.locator('[data-poi-move]').click();
      await master.getByRole('textbox',{name:/^(Новый гекс q|Target hex q)$/}).fill('3');
      await master.getByRole('textbox',{name:/^(Новый гекс r|Target hex r)$/}).fill('0');
      await master.locator('[data-poi-done]').click();
      await entry.click();
      await tab(master,'hexcrawl');
      await selectPoint(master,'3,0');
      await master.locator('[data-vtt-visibility-show]').click();
      await master.locator('[data-vtt-point-fields]').waitFor({state:'hidden'});
      await selectPoint(master,'3,0');
      await master.locator('[data-vtt-point-fields]').getByText(placeText,{exact:false}).waitFor();
      await guest.reload();
      const after = await exportGuest(guest);
      const moved = after.map.pois.find(point => point.q === 3 && point.r === 0);
      assert.equal(moved?.noteId,point.noteId);
      assert.equal(moved.fields?.description,placeText);
      assert.equal(JSON.stringify(after).includes(hexText),false);
      const dir = process.env.VTT_PLACE_EVIDENCE;
      if (dir) {
        await mkdir(dir,{recursive:true});
        await master.locator('[data-vtt-point-fields]').scrollIntoViewIfNeeded();
        await master.screenshot({path:join(dir,`place-${mode}-master-980.png`)});
      }
      console.log(`PLACE-AC13 ${mode}: master moved point, guest reloaded and exported the same revealed record without the private hex note.`);
    } catch (error) {
      const dir = process.env.VTT_PLACE_EVIDENCE;
      if (dir) {
        await mkdir(dir,{recursive:true});
        await masterContext.pages()[0].screenshot({path:join(dir,`place-${mode}-debug.png`)});
      }
      throw error;
    } finally {
      await Promise.all([masterContext.close(),guestContext.close()]);
    }
  }
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
