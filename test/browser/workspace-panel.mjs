import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback = createVttLoopbackFixture();
const origin = server.resolvedUrls.local[0];
const fixture = JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
fixture.ui.selectedHex = {q:0,r:1};
const tab = (page, name) => page.locator(`[role=tab][data-vtt-tab="${name}"]`).click();
const grip = page => page.locator('.workspace-panel-grip');
const map = page => page.locator('.map-viewport');
const settings = page => page.locator('.workspace-panel-settings:visible').first();
const toggle = page => page.locator('.side-panel-toggle');
const root = page => page.locator('[data-workspace-panel]');
const width = async page => (await page.locator('.side-panel').boundingBox()).width;
const height = async page => (await map(page).boundingBox()).height;

async function openPage(viewport, hasTouch = false) {
  const context = await browser.newContext({viewport,hasTouch});
  await loopback.attach(context);
  return context.newPage();
}

async function showSettings(page) {
  const panel = settings(page);
  await panel.waitFor();
  if (!await panel.evaluate(element => element.open)) await panel.locator(':scope > summary').click();
  return panel;
}

async function screenshot(page, name) {
  const dir = process.env.WORKSPACE_PANEL_EVIDENCE;
  if (!dir) return;
  await mkdir(dir,{recursive:true});
  await page.screenshot({path:join(dir,name+'.png')});
}

async function verifyNoOverlap(page) {
  return page.evaluate(() => {
    const controls = [...document.querySelectorAll('.workspace-map-overlay :is(.social-link,.language-toggle,.header-links-toggle,.vtt-preview-entry button,.vtt-calendar-widget)')]
      .filter(control => getComputedStyle(control).visibility === 'visible' && control.getClientRects().length);
    for (const [index, control] of controls.entries()) {
      const {x,y,width,height,right,bottom} = control.getBoundingClientRect();
      if (x < 0 || right > innerWidth) return [control.textContent,'overflow'];
      const hit = document.elementFromPoint(x + width / 2,y + height / 2);
      if (!control.contains(hit)) return [control.textContent,'hit',hit?.textContent?.slice(0,40)];
      for (const other of controls.slice(index + 1)) {
        const rect = other.getBoundingClientRect();
        if (x < rect.right && right > rect.left && y < rect.bottom && bottom > rect.top) {
          return [control.textContent,other.textContent,'overlap'];
        }
      }
    }
    return [];
  });
}

try {
  const [master, guest, other] = await Promise.all([
    openPage({width:1363,height:936}),openPage({width:390,height:844},true),openPage({width:1100,height:800})
  ]);
  for (const page of [master,guest,other]) page.setDefaultTimeout(15000);
  await master.goto(origin);
  await master.locator('.controls--transfer > button:not([disabled])').waitFor();
  await master.locator('input[type=file]').first().setInputFiles({name:'workspace-map.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture))});
  await master.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  const editorWidth = await width(master);
  const editorScale = await map(master).locator('.map-stage > svg').first().evaluate(svg => svg.style.transform);
  const controls = await showSettings(master);
  await controls.locator('select').selectOption('right');
  await grip(master).focus();
  await grip(master).press('ArrowRight');
  assert.equal(await root(master).getAttribute('data-panel-side'),'right');
  assert.ok(await width(master) < editorWidth);
  const keyboardWidth = await width(master);
  const handle = await grip(master).boundingBox();
  await master.mouse.move(handle.x + handle.width / 2,handle.y + handle.height / 2);
  await master.mouse.down();
  await master.mouse.move(handle.x + handle.width / 2 + 55,handle.y + handle.height / 2,{steps:4});
  await master.mouse.up();
  assert.ok(await width(master) < keyboardWidth);
  await toggle(master).click();
  assert.equal(await toggle(master).getAttribute('aria-expanded'),'false');
  assert.equal(await grip(master).isVisible(),false);
  assert.equal(await toggle(master).evaluate(element => element === document.activeElement),true);
  await screenshot(master,'editor-collapsed-1363');
  await toggle(master).click();
  assert.equal(await map(master).locator('.map-stage > svg').first().evaluate(svg => svg.style.transform),editorScale);
  await master.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  await screenshot(master,'editor-right-1363');
  const preferredWidth = await width(master);
  await master.reload();
  assert.equal(await root(master).getAttribute('data-panel-side'),'right');
  assert.ok(Math.abs(await width(master) - preferredWidth) < 2);
  await master.locator('.controls--transfer > button:not([disabled])').waitFor();
  await master.locator('input[type=file]').first().setInputFiles({name:'same-workspace-map.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture))});
  await master.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  const renewed = await showSettings(master);
  await renewed.getByRole('button',{name:/^(Сбросить расположение|Reset panel layout)$/}).click();
  assert.equal(await root(master).getAttribute('data-panel-side'),'left');
  assert.ok(Math.abs(await width(master) - editorWidth) < 2);
  await renewed.locator('select').selectOption('right');

  await master.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(master);
  await tab(master,'settings');
  const invite = await master.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
  assert.ok(invite);
  await Promise.all([guest.goto(invite),other.goto(invite)]);
  for (const page of [guest,other]) {
    await tab(page,'characters');
    await page.locator('#hero-player-name').waitFor();
  }
  assert.equal(await root(other).getAttribute('data-panel-side'),'left');
  assert.equal(await root(master).getAttribute('data-panel-side'),'right');
  const before = await height(guest);
  const originalScale = await guest.locator('#map').evaluate(svg => svg.getScreenCTM().a);
  const touch = await guest.context().newCDPSession(guest);
  const box = await grip(guest).boundingBox();
  const finger = {x:Math.round(box.x + box.width / 2),y:Math.round(box.y + box.height / 2)};
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[finger]});
  await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...finger,y:finger.y - 100}]});
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.ok(await height(guest) < before);
  await guest.waitForFunction(scale => Math.abs(document.querySelector('#map').getScreenCTM().a - scale) < .02,originalScale);
  const preferred = await height(guest);
  await guest.setViewportSize({width:844,height:390});
  assert.ok(await height(guest) > 0);
  await guest.setViewportSize({width:390,height:844});
  await guest.waitForFunction(h => Math.abs(document.querySelector('.map-viewport').getBoundingClientRect().height - h) < 2, preferred);
  await screenshot(guest,'guest-resized-390');
  await toggle(guest).click();
  await guest.reload();
  await guest.waitForFunction(() => document.querySelector('.side-panel-toggle')?.getAttribute('aria-expanded') === 'false');
  await toggle(guest).click();
  await guest.waitForFunction(h => Math.abs(document.querySelector('.map-viewport').getBoundingClientRect().height - h) < 2, preferred);
  assert.equal(await toggle(other).getAttribute('aria-expanded'),'true');

  await master.locator('.vtt-map-widgets .vtt-calendar-widget').waitFor();
  for (const lang of ['ru','en']) {
    if (await master.locator('html').getAttribute('lang') !== lang) await master.locator('.language-toggle').click();
    for (const [w,h] of [[320,640],[360,800],[390,844],[412,915],[430,932]]) {
      await master.setViewportSize({width:w,height:h});
      const links = master.locator('.header-links-toggle');
      for (const expanded of ['true','false']) {
        assert.equal(await links.getAttribute('aria-expanded'),expanded);
        assert.deepEqual(await verifyNoOverlap(master),[],`${lang} ${w}×${h} links expanded=${expanded}`);
        await toggle(master).click();
        assert.deepEqual(await verifyNoOverlap(master),[],`${lang} folded ${w}×${h} links expanded=${expanded}`);
        await toggle(master).click();
        await links.click();
      }
    }
  }
  await screenshot(master,'master-controls-430');
  console.log('PANEL AC01–04: editor, master, two guests, independent preferences, zoom and 40 mobile collision checks.');
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
