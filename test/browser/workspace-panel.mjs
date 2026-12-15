import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';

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
const toggle = page => page.locator('.side-panel-toggle');
const root = page => page.locator('[data-workspace-panel]');
const width = async page => (await page.locator('.side-panel').boundingBox()).width;
const height = async page => (await map(page).boundingBox()).height;

async function verifyCompactEditor(page) {
  const toolbar = page.locator('#side-panel-controls');
  const coast = toolbar.locator('.gen-coast-field select');
  const fields = await toolbar.locator('.gen-params').boundingBox();
  assert.ok((await coast.boundingBox()).width > fields.width - 32,'Coast selector needs a full row');
  const commands = toolbar.locator('.controls--region-management button');
  for (const command of await commands.all()) {
    const fits = await command.evaluate(button => {
      const probe = document.createElement('span');
      probe.textContent = button.textContent.trim();
      probe.style.cssText = 'position:fixed;inline-size:max-content;visibility:hidden';
      button.append(probe);
      const longestWord = Math.max(...probe.textContent.split(/\s+/).map(word => {
        probe.textContent = word;
        return probe.getBoundingClientRect().width;
      }));
      probe.remove();
      const style = getComputedStyle(button);
      return longestWord <= button.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    });
    assert.ok(fits,'Editor command must fit an unbroken word');
  }
  await toolbar.locator('.export-menu summary').click();
  const menu = await toolbar.locator('.export-menu__items').boundingBox();
  const panel = await page.locator('.side-panel').boundingBox();
  assert.ok(menu.x >= panel.x && menu.x + menu.width <= panel.x + panel.width,
    'The open export menu must fit the panel');
  await toolbar.locator('.export-menu summary').click();
  await screenshot(page,'editor-compact-controls');
}

async function verifyChatKeyboard(page, master) {
  const viewport = page.viewportSize();
  await page.setViewportSize({width:844,height:390});
  // The keyboard interaction must start on the confirmed room, not on the
  // placeholder rendered immediately after the guest reloads.
  await page.waitForFunction(() => document.querySelector('#position')?.textContent === '0,1');
  await tab(page,'hexcrawl');
  await clickVttNeighbor(page,2);
  await tab(master,'hexcrawl');
  const confirm = master.locator('[data-vtt-confirm]:enabled');
  await confirm.waitFor();
  await tab(page,'chat');
  const compose = page.locator('.vtt-chat input[name=message]');
  const send = page.locator('.vtt-chat [data-message] button');
  const log = page.locator('.vtt-chat > ol');
  const before = await height(page);
  const position = await page.locator('#position').textContent();
  const scale = await page.locator('#map').evaluate(svg=>svg.getScreenCTM().a);
  const pref = await page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([key]) =>
    key.startsWith('hexcrawl:workspace-panel:v1:'))));
  const audience = page.locator('.vtt-chat [data-message] select');
  await audience.selectOption('self');
  await page.locator('.vtt-chat [data-message]').evaluate(form => {
    for (let i=0;i<30;i++) {
      form.elements.message.value='1d6';
      form.elements.message.dispatchEvent(new Event('input',{bubbles:true}));
      form.requestSubmit();
    }
  });
  assert.ok(await log.locator('li').count() >= 30);
  await log.evaluate(list => {list.scrollTop = 34;});
  await audience.selectOption('public');
  await compose.fill('Проверка 1d6');
  async function checkBounds(top,bottom) {
    const coords = [];
    for (const element of [compose,send]) {
      const box = await element.boundingBox();
      assert.ok(box.y >= top && box.y + box.height <= bottom,'Composer must fit in the visual viewport');
      coords.push([box.y,box.y + box.height]);
    }
    return coords;
  }
  await page.evaluate(() => {
    Object.defineProperty(visualViewport,'height',{configurable:true,value:234});
    Object.defineProperty(visualViewport,'offsetTop',{configurable:true,value:37});
    visualViewport.dispatchEvent(new Event('scroll'));
    visualViewport.dispatchEvent(new Event('resize'));
  });
  assert.equal(await root(page).getAttribute('data-workspace-chat-keyboard'),'');
  assert.ok(await height(page) < before);
  const shifted = await checkBounds(37,271);
  assert.equal(await log.evaluate(list => list.scrollTop),34);
  assert.equal(await compose.inputValue(),'Проверка 1d6');
  await screenshot(page,'guest-chat-visual-offset');
  await page.evaluate(() => {
    Reflect.deleteProperty(visualViewport,'height');
    Reflect.deleteProperty(visualViewport,'offsetTop');
    visualViewport.dispatchEvent(new Event('resize'));
  });
  assert.equal(await root(page).getAttribute('data-workspace-chat-keyboard'),null);
  assert.equal(await height(page),before);
  await page.setViewportSize({width:844,height:234});
  await page.waitForFunction(()=>document.querySelector('[data-workspace-panel]').hasAttribute('data-workspace-chat-keyboard'));
  const layout = await checkBounds(0,234);
  assert.equal(await compose.inputValue(),'Проверка 1d6');
  await send.click();
  await log.getByText('Проверка', {exact:false}).first().waitFor();
  await screenshot(page,'guest-chat-layout-resize');
  await page.setViewportSize({width:844,height:390});
  assert.equal(await root(page).getAttribute('data-workspace-chat-keyboard'),null);
  assert.equal(await height(page),before);
  assert.equal(await page.locator('#position').textContent(),position);
  await page.waitForFunction(expected=>Math.abs(document.querySelector('#map').getScreenCTM().a-expected)<.02,scale);
  assert.equal(await page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([key]) =>
    key.startsWith('hexcrawl:workspace-panel:v1:')))),pref);
  console.log('Keyboard viewport bounds:', JSON.stringify({shifted: {bounds:[37,271],controls:shifted},
    layout:{bounds:[0,234],controls:layout}}));
  await page.setViewportSize(viewport);
  await confirm.click();
  await page.waitForFunction(() => document.querySelector('#position')?.textContent === '0,0');
  await confirm.waitFor({state:'hidden'});
  console.log('Room ready before keyboard exercise; submitted chat and preserved the camera, then confirmed one guest move.');
}

async function assertSelectedInMap(page, coordinate) {
  await page.waitForFunction(key => {
    const viewport = document.querySelector('.map-viewport')?.getBoundingClientRect();
    const selected = document.querySelector(`[data-selected-hex="${key}"]`)?.getBoundingClientRect();
    return viewport && selected && selected.left >= viewport.left && selected.right <= viewport.right
      && selected.top >= viewport.top && selected.bottom <= viewport.bottom;
  },coordinate);
}

async function openPage(viewport, hasTouch = false) {
  const context = await browser.newContext({viewport,hasTouch});
  await loopback.attach(context);
  return context.newPage();
}

async function screenshot(page, name) {
  const dir = process.env.WORKSPACE_PANEL_EVIDENCE;
  if (!dir) return;
  await mkdir(dir,{recursive:true});
  await page.screenshot({path:join(dir,name+'.png')});
}

async function dragPanel(page, side, cancel = false, header = false) {
  const box = await (header ? page.locator('.vtt-panel-header') : toggle(page)).boundingBox();
  const x = box.x + box.width / 2;
  const y = header ? box.y + 4 : box.y + box.height / 2;
  const before = await root(page).getAttribute('data-panel-side');
  const panelWidth = await width(page);
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(page.viewportSize().width * (side === 'right' ? .64 : .36),y,{steps:10});
  assert.equal(await root(page).getAttribute('data-dock-target'),side);
  if (cancel) { await screenshot(page,'drag-preview'); await page.keyboard.press('Escape'); }
  await page.mouse.up();
  assert.equal(await root(page).getAttribute('data-dock-target'),null);
  assert.equal(await root(page).getAttribute('data-panel-side'),cancel ? before : side);
  assert.equal(await toggle(page).getAttribute('aria-expanded'),'true');
  assert.equal(await width(page),panelWidth);
}

async function verifySelectedAtResponsiveSizes(page) {
  const file = process.env.WORKSPACE_PANEL_ACCEPTANCE_MAP;
  const source = file ? JSON.parse(await readFile(file,'utf8')) : structuredClone(fixture);
  const coordinate = file ? '3,-1' : '0,1';
  source.ui.selectedHex = file ? {q:3,r:-1} : {q:0,r:1};
  await page.goto(origin);
  await page.locator('.controls--transfer > button:not([disabled])').waitFor();
  await page.locator('input[type=file]').first().setInputFiles({name:'panel-selection.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(source))});
  await assertSelectedInMap(page,coordinate);
  const selected = await page.locator(`[data-selected-hex="${coordinate}"]`).boundingBox();
  const artwork = map(page).locator('.map-stage > svg').first();
  const initialScale = await artwork.evaluate(svg => svg.style.transform);
  await page.mouse.move(selected.x + selected.width / 2,selected.y + selected.height / 2);
  for (let step=0; step<5; step++) {
    await page.mouse.wheel(0,-120);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  }
  const zoomed = await artwork.evaluate(svg => svg.style.transform);
  assert.notEqual(zoomed,initialScale,'the test uses a zoomed-in map');
  await grip(page).press('End');
  await dragPanel(page,'right');
  await grip(page).press('Home');
  await grip(page).press('End');
  for (const [width,height] of [[1363,936],[1024,768],[390,844],[844,390]]) {
    await page.setViewportSize({width,height});
    await assertSelectedInMap(page,coordinate);
    assert.equal(await artwork.evaluate(svg => svg.style.transform),zoomed);
    await screenshot(page,`selected-right-${width}`);
  }
  await toggle(page).click();
  await toggle(page).click();
  await assertSelectedInMap(page,coordinate);
}

async function verifyDateWithRightPanel(page) {
  const trigger = page.getByRole('button',{name:/^(Дата|Date):/});
  await trigger.click();
  const form = page.locator('.vtt-calendar-editor');
  await form.waitFor();
  const uncovered = await form.evaluate(element => {
    const {left,right} = element.getBoundingClientRect();
    return left >= 0 && right <= innerWidth && [...element.querySelectorAll('input,button')].every(control => {
      const {x,y,width,height} = control.getBoundingClientRect();
      return control.contains(document.elementFromPoint(x + width / 2,y + height / 2));
    });
  });
  assert.ok(uncovered,'all date inputs and buttons are on-screen with the desktop panel on the right');
  const day = form.getByRole('group',{name:/^(День|Day)$/});
  const input = day.locator('input');
  const old = await input.inputValue();
  await day.getByRole('button').last().click();
  assert.notEqual(await input.inputValue(),old);
  await day.getByRole('button').first().click();
  assert.equal(await input.inputValue(),old);
  await screenshot(page,'master-right-date');
  await page.keyboard.press('Escape');
  await form.waitFor({state:'hidden'});
}

async function verifyEffectsResize(page) {
  await page.getByRole('checkbox',{name:/эффекты|effects/i}).check();

  const popover = page.locator('.vtt-effect-popover');
  const handle = popover.locator('.vtt-effect-resize');
  for (const side of ['left','right']) {
    await dragPanel(page,side,false,true);
    await page.locator('.vtt-effect-trigger').click();
    const expandsRight = side === 'right';
    const expandKey = expandsRight ? 'ArrowRight' : 'ArrowLeft';
    const shrinkKey = expandsRight ? 'ArrowLeft' : 'ArrowRight';
    await handle.press('ArrowDown');
    const initial = await popover.boundingBox();
    await handle.press(shrinkKey);
    assert.ok((await popover.boundingBox()).width < initial.width, `Effects shrinks with the panel on the ${side}`);
    await handle.press(expandKey);
    assert.deepEqual(await popover.boundingBox(),initial);
    const gripBox = await handle.boundingBox();
    assert.ok(expandsRight ? gripBox.x > initial.x + initial.width / 2 : gripBox.x < initial.x + initial.width / 2);
    const x = gripBox.x + gripBox.width / 2;
    const y = gripBox.y + gripBox.height / 2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x + (expandsRight ? 70 : -70),y + 40,{steps:5});
    await page.mouse.up();
    const grown = await popover.boundingBox();
    assert.ok(grown.width > initial.width && grown.height > initial.height);
    assert.equal(expandsRight ? grown.x : grown.x + grown.width,expandsRight ? initial.x : initial.x + initial.width);
    for (let step=0; step<40; step++) await handle.press('Shift+' + expandKey);
    const limit = await popover.boundingBox();
    assert.ok(limit.x >= 15 && limit.x + limit.width <= page.viewportSize().width - 15);
    await handle.press('Shift+' + shrinkKey);
    assert.ok((await popover.boundingBox()).width < limit.width);
    await screenshot(page,`master-${side}-effects`);
    await handle.press('Escape');
    await popover.waitFor({state:'hidden'});
  }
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
  const [master, guest, other, editor] = await Promise.all([
    openPage({width:1363,height:936}),openPage({width:390,height:844},true),openPage({width:1100,height:800}),
    openPage({width:1363,height:936},true)
  ]);
  for (const page of [master,guest,other,editor]) page.setDefaultTimeout(15000);
  await verifySelectedAtResponsiveSizes(editor);
  for (const bad of ['{','{"side":"right","collapsed":true,"width":-1}']) {
    await editor.evaluate(value => localStorage.setItem('hexcrawl:workspace-panel:v1:author',value),bad);
    await editor.reload();
    await toggle(editor).waitFor();
    assert.equal(await root(editor).getAttribute('data-panel-side'),'left');
    assert.equal(await toggle(editor).getAttribute('aria-expanded'),'true');
  }
  await editor.context().close();
  await master.goto(origin);
  await master.locator('.controls--transfer > button:not([disabled])').waitFor();
  await master.locator('input[type=file]').first().setInputFiles({name:'workspace-map.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture))});
  await master.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  const editorWidth = await width(master);
  assert.equal(editorWidth,320);
  await verifyCompactEditor(master);
  const editorScale = await map(master).locator('.map-stage > svg').first().evaluate(svg => svg.style.transform);
  await screenshot(master,'drag-start');
  await dragPanel(master,'right',true);
  await dragPanel(master,'right');
  await screenshot(master,'drag-end');
  await dragPanel(master,'left');
  await dragPanel(master,'right');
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
  assert.equal(await master.locator('.workspace-panel-settings').count(),0);
  await grip(master).dblclick();
  assert.equal(await root(master).getAttribute('data-panel-side'),'right');
  assert.ok(Math.abs(await width(master) - editorWidth) < 2);
  await assertSelectedInMap(master,'0,1');
  await screenshot(master,'editor-restored');
  await master.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(master);
  await tab(master,'settings');
  await verifyDateWithRightPanel(master);
  await verifyEffectsResize(master);
  const invite = await master.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
  assert.ok(invite);
  await Promise.all([guest.goto(invite),other.goto(invite)]);
  for (const page of [guest,other]) {
    await tab(page,'characters');
    await page.locator('#hero-player-name').waitFor();
  }
  assert.equal(await root(other).getAttribute('data-panel-side'),'left');
  assert.equal(await root(master).getAttribute('data-panel-side'),'right');
  for (const side of ['right','left']) {
    await dragPanel(other,side);
    const widgets = await other.locator('.vtt-map-widgets').boundingBox();
    const panel = await other.locator('.side-panel').boundingBox();
    assert.ok(side === 'right' ? widgets.x + widgets.width <= panel.x : widgets.x >= panel.x + panel.width,
      'Player widgets must stay on the map with the panel on the ' + side);
    await screenshot(other,'player-panel-' + side);
  }
  await screenshot(master,'master-docked');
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

  await grip(guest).tap();
  await grip(guest).tap();
  await guest.waitForFunction(h => Math.abs(document.querySelector('.map-viewport').getBoundingClientRect().height - h) < 2, before);
  await screenshot(guest,'guest-restored');
  await verifyChatKeyboard(guest,master);
  for (const page of [guest,master,other]) assert.equal(await page.locator('.workspace-panel-settings').count(),0);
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
