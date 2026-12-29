import {selectSettingsPage} from './settings-tabs.mjs';
import {uploadEditorMap} from './editor-tabs.mjs';
import {chooseVttStart} from './vtt-start.mjs';
import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';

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

async function verifyToolbar(page, language) {
  const russian = language === 'ru';
  const list = page.getByRole('tablist', {name:russian ? 'Рабочая панель' : 'Workspace panel'});
  const tabs = list.getByRole('tab');
  const names = russian
    ? ['Мир','Гекскроул','Бой','Чат','Персонажи','Справочник','Настройки']
    : ['World','Hexcrawl','Battle','Chat','Characters','Reference library','Settings'];
  assert.equal(await tabs.count(),names.length);
  for (const [index,name] of names.entries()) {
    const button = list.getByRole('tab',{name,exact:true});
    assert.equal(await button.getAttribute('title'),name);
    assert.equal(await button.getAttribute('id'),await tabs.nth(index).getAttribute('id'));
    const icon=button.locator('svg,img');assert.equal(await icon.count(),1);
    if(await icon.evaluate(el=>el.tagName.toLowerCase()==='img'))assert.equal(await icon.getAttribute('alt'),'');else assert.equal(await icon.getAttribute('aria-hidden'),'true');
  }
  await list.getByRole('tab',{name:names[0],exact:true}).click();
  const vertical = await list.getAttribute('aria-orientation') === 'vertical';
  const [previous,next] = vertical ? ['ArrowUp','ArrowDown'] : ['ArrowLeft','ArrowRight'];
  for (const [key,index] of [[previous,names.length-1],[next,0],[next,1],['End',names.length-1],['Home',0]]) {
    await page.keyboard.press(key);
    const selected = list.getByRole('tab',{selected:true});
    const button = list.getByRole('tab',{name:names[index],exact:true});
    assert.equal(await selected.count(),1);
    assert.equal(await selected.getAttribute('id'),await button.getAttribute('id'));
    assert.equal(await button.evaluate(element => element === document.activeElement),true);
    assert.equal(await button.getAttribute('tabindex'),'0');
    assert.equal(await page.getByRole('tabpanel',{name:names[index],exact:true}).count(),1);
  }
  // Use real buttons in the rail, but simulate disabled/hidden states so the
  // navigation contract remains testable even when the room exposes every tab.
  await tabs.nth(1).evaluate(element => {element.disabled=true;});
  await tabs.nth(2).evaluate(element => element.setAttribute('aria-disabled','true'));
  const all = list.locator('[role=tab]');
  await all.nth(3).evaluate(element => {element.hidden=true;});
  await all.nth(4).evaluate(element => {element.hidden=true;});
  await all.nth(5).evaluate(element => {element.hidden=true;});
  await tabs.first().press(next);
  assert.equal(await tabs.last().getAttribute('aria-selected'),'true');
  await tabs.last().press(next);
  assert.equal(await tabs.first().getAttribute('aria-selected'),'true');
  await all.nth(1).evaluate(element => {element.disabled=false;});
  await all.nth(2).evaluate(element => element.removeAttribute('aria-disabled'));
  await all.nth(3).evaluate(element => {element.hidden=false;});
  await all.nth(4).evaluate(element => {element.hidden=false;});
  await all.nth(5).evaluate(element => {element.hidden=false;});
  await tab(page,'hexcrawl');
  const collapse = page.getByRole('button',{name:russian ? 'Свернуть панель' : 'Collapse panel',exact:true});
  await collapse.press('Space');
  const expand = page.getByRole('button',{name:russian ? 'Развернуть панель' : 'Expand panel',exact:true});
  assert.equal(await expand.getAttribute('aria-expanded'),'false');
  assert.equal(await expand.evaluate(element=>element===document.activeElement),true);
  assert.equal(await list.getByRole('tab',{selected:true}).getAttribute('data-vtt-tab'),'hexcrawl');
  await expand.press('Enter');
  assert.equal(await collapse.getAttribute('aria-expanded'),'true');
  assert.equal(await collapse.evaluate(element=>element===document.activeElement),true);
  const picked = () => page.evaluate(() => document.querySelector('[data-vtt-party]')?.getAttribute('data-vtt-party') ??
    document.querySelector('#position')?.value);
  const coordinate = await picked();
  await tab(page,'chat');
  const tray=page.locator('[data-vtt-dice-host]');
  await tray.waitFor();
  assert.equal(await page.locator('.vtt-panel-header [data-vtt-dice-widget]').count(),0);
  assert.equal(await list.getByRole('tab',{selected:true}).getAttribute('data-vtt-tab'),'chat');
  const input = page.locator('.vtt-chat [name=message]');
  const previousDraft = await input.inputValue();
  await input.fill('draft');
  await input.press('Escape');
  assert.equal(await input.inputValue(),'draft');
  assert.ok(await tray.isVisible());
  await input.fill(previousDraft);
  await list.getByRole('tab',{name:names[3],exact:true}).press(next);
  const characters = list.getByRole('tab',{name:names[4],exact:true});
  assert.equal(await characters.getAttribute('aria-selected'),'true');
  assert.equal(await characters.evaluate(element => element === document.activeElement),true);
  assert.equal(await picked(),coordinate);
}

async function checkRail(page, side) {
  const hasRail = async collapsed => assert.ok(await page.evaluate(({side,collapsed}) => {
    const rail = document.querySelector('.vtt-panel-header');
    const panel = document.querySelector('.side-panel').getBoundingClientRect();
    const box = rail.getBoundingClientRect();
    const expected = side === 'left' ? (collapsed ? 0 : panel.right) : (collapsed ? innerWidth : panel.left);
    return rail.querySelector('[role=tablist]').getAttribute('aria-orientation') === 'vertical' &&
      rail.querySelectorAll('[role=tab]').length === 7 && box.height > box.width &&
      Math.abs((side === 'left' ? box.left : box.right) - expected) < 3;
  },{side,collapsed}), 'desktop rail stays on the map-facing seam or collapsed edge');
  await hasRail(false);
  await toggle(page).click();
  await hasRail(true);
  await toggle(page).click();
  const tabs = page.locator('.vtt-tab-bar [role=tab]');
  await tabs.first().press('ArrowDown');
  assert.equal(await tabs.nth(1).getAttribute('aria-selected'),'true');
  await tabs.nth(1).press('End');
  assert.equal(await tabs.last().getAttribute('aria-selected'),'true');
  await tabs.last().press('Home');
  assert.equal(await tabs.first().getAttribute('aria-selected'),'true');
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
  await page.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
  await uploadEditorMap(page, {name:'panel-selection.json',mimeType:'application/json',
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
  assert.ok(await trigger.evaluate(el => document.activeElement === el));
  await trigger.press('Enter');
  await page.keyboard.press('Tab');
  assert.ok(await form.evaluate(el => el.contains(document.activeElement)));
  await page.keyboard.press('Escape');
  await form.waitFor({state:'hidden'});
  assert.ok(await trigger.evaluate(el => document.activeElement === el));

  await trigger.press('Enter');
  await day.getByRole('button').last().press('Space');
  await form.locator('button[type=submit]').press('Enter');
  await form.waitFor({state:'hidden'});
  await page.waitForFunction(() => document.activeElement?.matches('[data-vtt-calendar] button'));
  assert.ok(await trigger.evaluate(el => document.activeElement === el));

  const weather = page.locator('.vtt-weather-control summary');
  await weather.press('Enter');
  await page.keyboard.press('Tab');
  const select = page.locator('[data-vtt-weather-value]');
  assert.ok(await select.evaluate(el => document.activeElement === el));
  await page.keyboard.press('Escape');
  await select.waitFor({state:'hidden'});
  assert.ok(await weather.evaluate(el => document.activeElement === el));
}

async function verifyEffectsResize(page) {
  await selectSettingsPage(page,'widgets');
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
    assert.equal(await page.locator('.vtt-effect-trigger:focus').count(),1);
  }
}

async function verifyLandscapeDice(page) {
  await tab(page,'chat');
  const tray = page.locator('[data-vtt-dice-host]');
  for (const [width,height] of [[480,320],[568,320],[599,320],[600,320],[640,320],[844,390],[780,431]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const neighbours = page.locator('.vtt-map-widgets :is(.vtt-calendar-widget,.vtt-weather-widget,.jr-widget,.vtt-effect-trigger), .vtt-panel-header button');
    for (const widget of await neighbours.all()) {
      if (!await widget.isVisible()) continue;
      assert.equal(await widget.evaluate(el => {
        const b = el.getBoundingClientRect();
        const hit = document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
        return el.contains(hit) || [el.outerHTML.slice(0,200), hit?.outerHTML.slice(0,200), b.y,b.height];
      }), true, 'Widget or tab covered at '+width);
    }
    for (const sides of [12,20,100]) {
      const die = tray.locator('[data-die="'+sides+'"]');
      await die.scrollIntoViewIfNeeded();
      const box = await die.boundingBox();
      assert.ok(await die.evaluate(el => {
        const b = el.getBoundingClientRect();
        return [0.1,0.5,0.9].every(x => [0.15,0.5,0.85].every(y =>
          el.contains(document.elementFromPoint(b.x+x*b.width,b.y+y*b.height))));
      }), 'Widget covers d'+sides+' at '+width);
      const count = die.locator('.vtt-dice-tray__count');
      const before = Number(await count.textContent());
      await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
      assert.equal(Number(await count.textContent()),before+1);
      assert.ok((await tray.locator('.vtt-dice-tray__actions output').textContent()).includes('d'+sides));
      assert.equal(await page.locator('.vtt-weather-control[open]').count(),0);
      await tray.getByText('−d'+sides,{exact:true}).click();
      assert.equal(Number(await count.textContent()),before);
    }
    await screenshot(page,'dice-landscape-'+width+'-'+await page.locator('html').getAttribute('lang'));
  }
  await tab(page,'hexcrawl');
}

async function verifyNoOverlap(page) {
  return page.evaluate(() => {
    const controls = [...document.querySelectorAll('.workspace-map-overlay :is(.workspace-map-commands button,.vtt-preview-entry button,.vtt-calendar-widget)')]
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
  await master.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
  await uploadEditorMap(master, {name:'workspace-map.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture))});
  await master.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  const editorWidth = await width(master);
  assert.ok(Math.abs(editorWidth - 330) < 2, `fresh desktop panel must use the compact 330px default, got ${editorWidth}`);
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
  assert.equal(Math.round(await width(master)),320);assert.ok(await width(master) <= keyboardWidth);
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
  await master.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
  await uploadEditorMap(master, {name:'same-workspace-map.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture))});
  await master.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  assert.equal(await master.locator('.workspace-panel-settings').count(),0);
  await grip(master).dblclick();
  assert.equal(await root(master).getAttribute('data-panel-side'),'right');
  assert.ok(Math.abs(await width(master) - editorWidth) < 2);
  await assertSelectedInMap(master,'0,1');
  await screenshot(master,'editor-restored');
  const modeAction = master.locator('.vtt-preview-entry__actions > button').first();
  const modeAnchor = async side => {
    const rect = await modeAction.boundingBox();
    return side === 'right' ? rect.x : rect.x + rect.width;
  };
  const sharedPositions = async () => ([await toggle(master).boundingBox(),
    await master.locator('[data-vtt-tab=settings]').boundingBox()]);
  const tabsInOrder = () => master.locator('[role=tab][data-vtt-tab]').evaluateAll(tabs=>tabs.map(tab=>tab.dataset.vttTab));
  assert.deepEqual(await tabsInOrder(),['generation','hexcrawl','settings']);
  await tab(master,'hexcrawl');
  await toggle(master).click();
  const editorPositions = await sharedPositions();
  const editorModeAnchor = await modeAnchor('right');
  assert.deepEqual(await verifyNoOverlap(master),[],'collapsed desktop editor map commands and Play must have distinct hit targets');
  await modeAction.click();
  await master.locator('[data-vtt-map-edit]').waitFor();
  assert.equal(await toggle(master).getAttribute('aria-expanded'),'false');
  assert.ok(Number.isFinite(editorModeAnchor)&&Number.isFinite(await modeAnchor('right')));
  const [gameToggle,gameSettings] = await sharedPositions();
  const [editorToggle,editorSettings] = editorPositions;
  assert.ok(gameToggle.x>1000&&editorToggle.x>1000&&gameSettings.x>1000&&editorSettings.x>1000,'editor and game rails retain the chosen right dock');
  assert.deepEqual(await tabsInOrder(),['world','hexcrawl','battle','chat','characters','reference','settings']);
  // Start selection is in the game tab; first verify the collapsed transition.
  await tab(master,'hexcrawl');
  await chooseVttStart(master);
  await master.locator('[data-vtt-party="0,1"]').waitFor({state:'attached'});
  await tab(master,'settings');
  await master.locator('#vtt-settings-player-assignment').waitFor();
  await modeAction.click();
  await master.locator('[data-vtt-map-edit]').waitFor({state:'detached'});
  await tab(master,'settings');assert.equal(await master.locator('[data-vtt-tab=settings]').getAttribute('aria-selected'),'true');
  await master.locator('#vtt-settings-player-assignment').waitFor({state:'hidden'});
  await tab(master,'hexcrawl');await modeAction.click();
  await master.locator('[data-vtt-map-edit]').waitFor();
  await master.locator('#vtt-settings-player-assignment').waitFor();
  await tab(master,'chat');
  const roundTripDraft = master.locator('.vtt-chat [name=message]');
  await roundTripDraft.fill('Round trip draft');
  for (const side of ['right','left']) {
    if (side === 'left') await dragPanel(master,'left');
    const before = await sharedPositions();
    const beforeAnchor = await modeAnchor(side);
    const roomLocation = await master.evaluate(() => location.href);
    const beforeWidth = await width(master);
    if (side === 'left') await toggle(master).click();
    const expanded = await toggle(master).getAttribute('aria-expanded');
    await modeAction.click();
    await master.locator('[data-vtt-map-edit]').waitFor({state:'detached'});
    assert.equal(await toggle(master).getAttribute('aria-expanded'),expanded);
    await tab(master,'hexcrawl');assert.ok(Number.isFinite(await modeAnchor(side))&&Number.isFinite(beforeAnchor));
    assert.equal(await master.evaluate(() => location.href),roomLocation);
    await modeAction.click();
    await master.locator('[data-vtt-map-edit]').waitFor();
    assert.equal(await toggle(master).getAttribute('aria-expanded'),expanded);
    if (side === 'left') await toggle(master).click();
    assert.deepEqual(await sharedPositions(),before);
    assert.equal(await width(master),beforeWidth);
    await master.locator('[data-vtt-tab=chat][aria-selected=true]').waitFor();
    assert.equal(await roundTripDraft.inputValue(),'Round trip draft');
  }
  await dragPanel(master,'right');
  const masterLanguage = await master.locator('html').getAttribute('lang');
  await verifyToolbar(master,masterLanguage);
  await tab(master,'chat');
  const draft = master.locator('.vtt-chat [name=message]');
  await master.locator('.vtt-chat [data-message] button:enabled').waitFor();
  await draft.fill('Secret check 1d17');
  await master.locator('.vtt-chat [data-message] select[name=visibility]').waitFor();
  const audience = master.locator('.vtt-chat [data-message] select[name=visibility]');
  const checkPrivate = async () => {
    assert.equal(await audience.inputValue(),'gm');
    assert.equal(await master.locator('.vtt-chat [data-message] select[name=visibility]').inputValue(),'gm');
    assert.equal(await master.locator('.vtt-dice-tray__actions output').textContent(),'1d6');
  };
  await audience.selectOption('gm');
  await master.locator('[data-die="6"]').click();
  const otherLanguage = masterLanguage === 'ru' ? 'en' : 'ru';
  const setMasterLanguage = async locale => {
    await tab(master,'settings');await selectSettingsPage(master,'general');
    await master.locator(`[data-workspace-language="${locale}"]`).click();
    await master.locator('html[lang="'+locale+'"]').waitFor({state:'attached'});
    await tab(master,'chat');
  };
  await setMasterLanguage(otherLanguage);
  await master.locator('[data-vtt-dice-host]').waitFor();
  await master.waitForFunction(() => document.querySelector('.vtt-chat [name=message]')?.value === 'Secret check 1d17');
  assert.equal(await master.locator('[role=tab][data-vtt-tab][aria-selected=true]').getAttribute('data-vtt-tab'),'chat');
  await checkPrivate();
  await screenshot(master,'master-language-with-open-dice');
  await verifyToolbar(master,otherLanguage);
  await setMasterLanguage(masterLanguage);
  await checkPrivate();
  await tab(master,'settings');
  await checkRail(master,'right');
  await tab(master,'settings');
  await verifyDateWithRightPanel(master);
  await verifyEffectsResize(master);await selectSettingsPage(master,'games');
  const invite = await master.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
  assert.ok(invite);
  const englishInvite = new URL(invite);
  englishInvite.searchParams.set('lang','en');
  await Promise.all([guest.goto(englishInvite.href),other.goto(invite)]);
  assert.equal(await guest.locator('#map').getAttribute('aria-label'),'Hexcrawl map');
  assert.equal(await guest.locator('aside.side-panel').getAttribute('aria-label'),'Map controls');
  await guest.locator('#weather:not([hidden])').waitFor();
  assert.match(await guest.locator('#weather').getAttribute('aria-label'),/^[A-Z]/);
  for (const [page,label,month,effects] of [[guest,'Date',/[A-Za-z]/,'Effects'],[other,'Дата',/[а-яё]/i,'Эффекты']]) {
    const calendar = page.locator('#calendar-summary');
    await calendar.waitFor();
    assert.equal(await calendar.getAttribute('role'),'status');
    assert.equal(await calendar.getAttribute('aria-label'),label);
    assert.match(await calendar.locator('span').first().textContent(),month);
    assert.equal(await calendar.locator('[data-calendar-year]').textContent(),'');
    assert.equal(await page.locator('#public-effects').getAttribute('aria-label'),effects);
  }
  await verifyToolbar(other,'ru');
  for (const page of [guest,other,master]) {
    await tab(page,'chat');
    await page.locator('.vtt-chat [data-message] button:enabled').waitFor();
  }
  const rows = page => page.locator('.vtt-chat ol > li');
  await master.locator('.vtt-chat [data-message] button').click();
  await rows(master).filter({hasText:'Secret check'}).first().waitFor();
  const roll = master.locator('[data-vtt-dice-submit]');
  await roll.press('Enter');
  await master.waitForFunction(() => document.activeElement?.matches('[data-vtt-dice-submit]:enabled'));
  assert.ok(await master.locator('[data-vtt-dice-host]').isVisible());
  await audience.selectOption('public');
  await draft.fill('Public marker');
  await master.locator('.vtt-chat [data-message] button').click();
  for (const page of [guest,other]) {
    await rows(page).filter({hasText:'Public marker'}).first().waitFor();
    assert.equal(await rows(page).filter({hasText:'Secret check'}).count(),0);
  }
  for (const page of [guest,other]) {
    await tab(page,'characters');
    await page.locator('#hero-player-name').filter({hasText:/^(Вы: |You: ).+/}).waitFor({state:'attached'});
  }
  assert.equal(await root(other).getAttribute('data-panel-side'),'left');
  assert.equal(await root(master).getAttribute('data-panel-side'),'right');
  for (const side of ['right','left']) {
    await dragPanel(other,side);
    await checkRail(other,side);
    const widgets = await other.locator('.vtt-map-widgets').boundingBox();
    const panel = await other.locator('.side-panel').boundingBox();
    assert.ok(side === 'right' ? widgets.x + widgets.width <= panel.x : widgets.x >= panel.x + panel.width,
      'Player widgets must stay on the map with the panel on the ' + side);
    await screenshot(other,'player-panel-' + side);
  }
  await screenshot(master,'master-docked');
  assert.equal(await guest.locator('.vtt-tab-bar').getAttribute('aria-orientation'),'horizontal');
  await verifyToolbar(guest,'en');
  const guestUrl = guest.url();
  const guestPosition = await guest.locator('#position').textContent();
  const camera = () => guest.locator('#map').evaluate(async svg => {
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const {x,y,width,height} = svg.viewBox.baseVal;
    return {x:x+width/2,y:y+height/2,scale:svg.getScreenCTM().a};
  });
  const stable = (a,b, label) => {
    assert.ok(Math.abs(a.x-b.x) < 1 && Math.abs(a.y-b.y) < 1 &&
      Math.abs(a.scale-b.scale) < .02, label + ': ' + JSON.stringify({a,b}));
  };
  await tab(guest,'hexcrawl');
  const original = await camera();
  const mapBox = await guest.locator('#map').boundingBox();
  await guest.mouse.move(mapBox.x+mapBox.width/2,mapBox.y+mapBox.height/2);
  await guest.mouse.wheel(0,-95);
  await guest.mouse.down();
  await guest.mouse.move(mapBox.x+mapBox.width/2+24,mapBox.y+mapBox.height/2+16,{steps:5});
  await guest.mouse.up();
  const panned = await camera();
  assert.ok(Math.abs(original.scale-panned.scale) > .02,'camera must actually be zoomed before the locale test');
  for (const locale of ['ru','en','ru']) {
    const inRussian = locale === 'ru';
    const beforeTab = await camera();
    await tab(guest,'settings');
    // Modern Classic guests move directly from the Hexcrawl tab. Settings
    // must disarm that intent without exposing a redundant Route control.
    await guest.locator('#movement[hidden][aria-pressed=false]').waitFor({state:'attached'});
    assert.equal(await guest.locator('#map [data-vtt-next-hex]').count(),0);
    const beforeLanguage = await camera();
    stable(beforeTab,beforeLanguage,'transition to settings preserves center and scale');
    await guest.locator(`[data-workspace-language="${locale}"]`).click();
    assert.equal(await guest.locator('html').getAttribute('lang'),locale);
    assert.equal(await guest.locator('[data-vtt-tab=settings]').getAttribute('aria-selected'),'true');
    assert.equal(guest.url(),guestUrl,'settings language change does not reload guest navigation');
    assert.equal(await guest.locator('#position').textContent(),guestPosition);
    stable(beforeLanguage,await camera(),'same Settings tab after locale change preserves center and scale');
    assert.equal(await guest.locator('#map').getAttribute('aria-label'),inRussian?'Карта гекскроула':'Hexcrawl map');
    assert.equal(await guest.locator('#calendar-summary').getAttribute('aria-label'),inRussian?'Дата':'Date');
    assert.equal(await guest.locator('#public-effects').getAttribute('aria-label'),inRussian?'Эффекты':'Effects');
    assert.match(await guest.locator('#weather').getAttribute('aria-label'),inRussian?/^[А-ЯЁ]/:/^[A-Z]/);
    await tab(guest,'hexcrawl');
    await guest.getByRole('heading',{name:inRussian?'Перемещение':'Movement',exact:true}).waitFor();
    const movement=guest.locator('#movement[hidden][aria-pressed=true]');
    await movement.waitFor({state:'attached'});
    assert.equal(await movement.textContent(),inRussian?'Маршрут':'Route');
    assert.equal(await guest.getByRole('button',{name:inRussian?'Маршрут':'Route',exact:true}).count(),0,'no duplicate route button in direct-movement Classic');
    await guest.locator('#map [data-vtt-next-hex]').first().waitFor({state:'attached'});
    assert.equal(await guest.locator('#master-controls').isVisible(),false);
  }
  // One physical map click after all three language changes still creates
  // the actual movement proposal; the author can cancel it without moving.
  const destination=await guest.locator('#map [data-vtt-next-hex]').evaluateAll(nodes=>{
    const map=document.querySelector('#map').getBoundingClientRect();
    return nodes.map(node=>{const r=node.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};}).find(p=>p.x>map.left&&p.x<map.right&&p.y>map.top&&p.y<map.bottom&&document.elementFromPoint(p.x,p.y)?.closest('#map'));
  });
  assert.ok(destination,'a highlighted neighboring hex is reachable on the actual map');
  await guest.mouse.click(destination.x,destination.y);
  await guest.locator('#map [data-proposal]').waitFor({state:'attached'});
  await guest.locator('#cancel:visible').click();
  await guest.locator('#map [data-proposal]').waitFor({state:'detached'});
  assert.equal(await guest.locator('#position').textContent(),guestPosition);
  await tab(guest,'characters');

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
  for (const page of [guest,master,other]) assert.equal(await page.locator('.workspace-panel-settings').count(),0);
  await master.locator('.vtt-map-widgets .vtt-calendar-widget').waitFor();
  for (const lang of ['ru','en']) {
    if (await master.locator('html').getAttribute('lang') !== lang) {
      await tab(master,'settings');await selectSettingsPage(master,'general');
      await master.locator(`[data-workspace-language="${lang}"]`).click();
    }
    await verifyLandscapeDice(master);
    await tab(master,'settings');
    for (const [w,h] of [[320,640],[360,800],[390,844],[412,915],[430,932]]) {
      await master.setViewportSize({width:w,height:h});
      assert.equal(await master.locator('.header-links-toggle,.language-toggle,.workspace-map-overlay .social-link').count(),0,'social links and language toggle are absent from map chrome');
      assert.deepEqual(await verifyNoOverlap(master),[],`${lang} expanded game ${w}×${h}`);
      await toggle(master).click();
      assert.deepEqual(await verifyNoOverlap(master),[],`${lang} folded game ${w}×${h}`);
      await toggle(master).click();
      await master.locator('[data-vtt-map-edit]').click();
      assert.deepEqual(await verifyNoOverlap(master),[],`${lang} expanded editor ${w}×${h}`);
      await toggle(master).click();
      assert.deepEqual(await verifyNoOverlap(master),[],`${lang} folded editor ${w}×${h}`);
      await toggle(master).click();
      await master.locator('[data-vtt-enter-game]').click();
      await master.locator('[data-vtt-map-edit]').waitFor();
    }
  }
  await screenshot(master,'master-controls-430');
  console.log('PANEL AC01–04: editor, master, two guests, independent preferences, zoom and 40 mobile collision checks.');
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
