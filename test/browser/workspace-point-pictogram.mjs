import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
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
const smallChromium = Boolean(process.env.POINT_PICTOGRAM_SMALL_CHROMIUM);
if (smallChromium) assert.match(process.env.POINT_PICTOGRAM_MODE ?? '', /^(classic|crows)$/);
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,
  headless:true, args:smallChromium ? ['--single-process','--no-zygote'] : []});
const loopback = createVttLoopbackFixture();
const coordinate = '2,0';
const evidence = process.env.POINT_PICTOGRAM_EVIDENCE;
if (evidence) await mkdir(evidence,{recursive:true});
const screenshot = async (target,mode,context) => {
  if (evidence) await target.screenshot({path:join(evidence,`${mode}-${context}.png`)});
};
const tab = (page, name) => page.locator(`[role=tab][data-vtt-tab="${name}"]`).click();

async function reselect(gm) {
  const toggle = gm.locator('[data-vtt-visibility-select]:enabled');
  await toggle.waitFor();
  if (await toggle.getAttribute('aria-pressed') !== 'true') await toggle.click();
  const circle = gm.locator(`.emoji-layer > [data-engraved-poi="${coordinate}"] circle`);
  await circle.waitFor();
  const bounds = await circle.boundingBox();
  await gm.mouse.click(bounds.x + bounds.width/2,bounds.y + bounds.height/2);
  return gm.locator('[data-vtt-point-fields]');
}

async function assertPair(marker, glyph, expected) {
  await glyph.waitFor();
  await glyph.evaluate(image=>image.decode());
  const asset = await marker.locator('image').getAttribute('href');
  assert.equal(asset, expected);
  assert.equal(await glyph.getAttribute('src'), asset);
  const markerFill = await marker.locator('circle').evaluate(node => getComputedStyle(node).fill);
  assert.equal(await glyph.evaluate(node => getComputedStyle(node).backgroundColor), markerFill);
  assert.equal(await glyph.evaluate(node => getComputedStyle(node).filter), 'none');
}

try {
  for (const [mode, locale, kind] of [['classic','ru','mill'],['crows','en','village']]) {
    if (process.env.POINT_PICTOGRAM_MODE && mode !== process.env.POINT_PICTOGRAM_MODE) continue;
    const gmContext = await browser.newContext({viewport:{width:1363,height:936}});
    const guestContext = await browser.newContext({viewport:{width:390,height:850}, hasTouch:true});
    await Promise.all([loopback.attach(gmContext),loopback.attach(guestContext)]);
    try {
      const gm = await gmContext.newPage();
      const guest = await guestContext.newPage();
      guest.on('pageerror',error=>console.error('Guest page error:', error.stack));
      const fixture = regionFixture();
      fixture.ui.crowsEnabled = mode === 'crows';
      fixture.map.regions[0].pointOfInterestKinds[coordinate] = kind;
      fixture.map.gmNotesByHexKey = {[coordinate]:'Private fixture note'};
      fixture.map.vttPoiSourceIds = {['poi:1:'+coordinate]:'80a10b2c-73bd-48ff-9c6a-7cc75058c2cb'};
      const expected = `/poi/v2/land/${kind}.svg`;
      const url = new URL(server.resolvedUrls.local[0]);
      url.searchParams.set('lang',locale);
      await gm.goto(url.href);
      const files = gm.locator('[role=tab][data-vtt-tab="generation"]');
      const transfer = gm.locator(':is(.startup-load-map,.controls--transfer > button):not([disabled])').first();
      await files.or(transfer).filter({visible:true}).first().waitFor();
      if (await files.isVisible()) await files.click();
      const [chooser] = await Promise.all([gm.waitForEvent('filechooser'), transfer.click()]);
      await chooser.setFiles({name:'point.json',mimeType:'application/json',
        buffer:Buffer.from(JSON.stringify(fixture))});
      await gm.locator(`[data-selected-hex="${coordinate}"]`).waitFor({state:'attached'});
      const editorMarker = gm.locator(`.emoji-layer > [data-engraved-poi="${coordinate}"]`);
      await tab(gm,'hexcrawl');
      await gm.locator('[data-editor-detail=poi]').click();
      await assertPair(editorMarker,gm.locator('.info-block--hex .workspace-point-pictogram').first(),expected);
      await screenshot(gm.locator('.info-block--hex'),mode,'editor');
      await gm.getByRole('button',{name:/^(Гекскроул|Hexcrawl|В игру|Play|Начать игру|Start game|Новая игра|New game)$/}).first().click();
      await chooseVttStart(gm);
      await tab(gm,'world');
      const point = await reselect(gm);
      await assertPair(editorMarker,point.locator('h3 .workspace-point-pictogram'),expected);
      await screenshot(point,mode,'gm');
      await gm.locator('[data-vtt-visibility-hide]').click();
      await point.waitFor({state:'hidden'});
      await tab(gm,'settings');
      const invite = new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
      invite.searchParams.set('lang',locale);
      await guest.goto(invite.href);
      await tab(guest,'world');
      const guestMarker = guest.locator(`[data-poi="${coordinate}"]`);
      const guestGlyph = guest.locator('#point-pictogram');
      assert.equal(await guestMarker.count(),0,'hidden room point has no guest marker');
      assert.equal(await guestGlyph.getAttribute('src'),null);
      await guest.locator('#hero-player-name').filter({hasText:/^(Вы: |You: ).+/}).waitFor({state:'attached'});
      await tab(gm,'world');
      await reselect(gm);
      // Wait until the GM has observed the guest’s asynchronous registration
      // before submitting revision-checked visibility commands.
      await point.locator('[data-vtt-point-audience="description"]:enabled').waitFor();
      await gm.locator('[data-vtt-visibility-show]').click();
      await point.waitFor({state:'hidden'});
      await guestMarker.locator('circle').click();
      await assertPair(guestMarker,guestGlyph,expected);
      await screenshot(guestGlyph.locator('..'),mode,'guest');
      const note = guest.locator('#personal-note');
      const description = guest.locator('#point-description');
      assert.equal(await description.isVisible(),false,'identity does not grant description');
      assert.equal(await guest.locator('.gm-notes,#gm-notes-text').count(),0,'guest has no editor for the master note');
      assert.equal(await guest.getByText('Private fixture note',{exact:true}).count(),0,'master note is not exposed before the explicit description grant');
      await note.fill('My authorized point note');
      await reselect(gm);
      const grantDescription = point.locator('[data-vtt-point-field="description"]');
      await grantDescription.click();
      await point.locator('[data-vtt-point-field="description"][aria-pressed=true]').waitFor();
      await description.filter({hasText:'Private fixture note'}).waitFor();
      await gm.locator('[data-vtt-visibility-hide]').click();
      await point.waitFor({state:'hidden'});
      await editorMarker.and(gm.locator('[data-vtt-object-visibility="hidden"]')).waitFor({state:'attached'});
      await guestMarker.waitFor({state:'detached'});
      await guestGlyph.waitFor({state:'hidden'});
      assert.equal(await guestGlyph.getAttribute('src'),null);
      assert.equal(await guestGlyph.evaluate(node=>node.style.backgroundColor),'');
      await description.waitFor({state:'hidden'});
      assert.equal(await description.textContent(),'','revoked description must be removed, not merely hidden');
      assert.equal(await guest.locator('#point-title').textContent(),locale==='en'?'Personal note':'Личная заметка');
      assert.equal(await note.inputValue(),'My authorized point note','visibility revocation preserves the player’s own note');
      console.log(`${mode}/${locale}: map and three card surfaces matched; explicit grant showed description; accepted hide removed marker, glyph, tint and text but kept the player’s note.`);
    } finally {
      if (!smallChromium) await Promise.all([gmContext.close(),guestContext.close()]);
    }
  }
} finally {
  await browser.close();
  await new Promise(resolve=>server.httpServer.close(resolve));
}
