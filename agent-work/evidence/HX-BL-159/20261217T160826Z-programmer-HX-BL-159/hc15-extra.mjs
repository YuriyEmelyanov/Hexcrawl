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
  const list = page.getByRole('tablist', {name:russian ? 'Панель игры' : 'Game panel'});
  const tabs = list.getByRole('tab');
  const names = russian
    ? ['Гекскроул','Чат','Персонажи','Справочник','Настройки']
    : ['Hexcrawl','Chat','Characters','Reference library','Settings'];
  assert.equal(await tabs.count(),names.length);
  for (const [index,name] of names.entries()) {
    const button = list.getByRole('tab',{name,exact:true});
    assert.equal(await button.getAttribute('title'),name);
    assert.equal(await button.getAttribute('id'),await tabs.nth(index).getAttribute('id'));
    assert.equal(await button.locator('svg').getAttribute('aria-hidden'),'true');
  }
  await list.getByRole('tab',{name:names[0],exact:true}).click();
  for (const [key,index] of [['ArrowLeft',4],['ArrowRight',0],['ArrowRight',1],['End',4],['Home',0]]) {
    await page.keyboard.press(key);
    const selected = list.getByRole('tab',{selected:true});
    const button = list.getByRole('tab',{name:names[index],exact:true});
    assert.equal(await selected.count(),1);
    assert.equal(await selected.getAttribute('id'),await button.getAttribute('id'));
    assert.equal(await button.evaluate(element => element === document.activeElement),true);
    assert.equal(await button.getAttribute('tabindex'),'0');
    assert.equal(await page.getByRole('tabpanel',{name:names[index],exact:true}).count(),1);
  }
  const collapse = page.getByRole('button',{name:russian ? 'Свернуть панель' : 'Collapse panel',exact:true});
  await collapse.press('Space');
  const expand = page.getByRole('button',{name:russian ? 'Развернуть панель' : 'Expand panel',exact:true});
  assert.equal(await expand.getAttribute('aria-expanded'),'false');
  await expand.press('Enter');
  assert.equal(await collapse.getAttribute('aria-expanded'),'true');
  const dice = page.getByRole('button',{name:russian ? 'Кубики' : 'Dice',exact:true});
  const picked = () => page.evaluate(() => document.querySelector('[data-vtt-party]')?.getAttribute('data-vtt-party') ??
    document.querySelector('#position')?.value);
  const coordinate = await picked();
  await list.getByRole('tab',{name:names[1],exact:true}).click();
  await dice.press('Enter');
  assert.equal(await dice.getAttribute('aria-expanded'),'true');
  assert.equal(await list.getByRole('tab',{selected:true}).getAttribute('data-vtt-tab'),'chat');
  const input = page.locator('.vtt-chat [name=message]');
  const previousDraft = await input.inputValue();
  await input.fill('draft');
  await input.press('Escape');
  assert.equal(await input.inputValue(),'draft');
  assert.equal(await dice.getAttribute('aria-expanded'),'true');
  const tray = page.locator('[data-vtt-dice-host] select[name=visibility]');
  await tray.press('Escape');
  assert.equal(await dice.getAttribute('aria-expanded'),'false');
  assert.equal(await dice.evaluate(element => element === document.activeElement),true);
  await dice.press('Space');
  const state = await page.locator('.vtt-panel-header').evaluate(header => {
    const selected = header.querySelector('[aria-selected=true]');
    const dice = header.querySelector('[data-vtt-dice-toggle]');
    const focused = document.activeElement;
    return {selected:getComputedStyle(selected).backgroundColor,tray:getComputedStyle(dice).backgroundColor,
      corner:getComputedStyle(dice,'::after').borderTopWidth,focus:getComputedStyle(focused).outlineStyle};
  });
  assert.notEqual(state.selected,state.tray);
  assert.equal(state.corner,'2px');
  assert.equal(state.focus,'dashed');
  await dice.press('Escape');
  assert.equal(await dice.getAttribute('aria-expanded'),'false');
  await input.fill(previousDraft);
  await list.getByRole('tab',{name:names[1],exact:true}).press('ArrowRight');
  const characters = list.getByRole('tab',{name:names[2],exact:true});
  assert.equal(await characters.getAttribute('aria-selected'),'true');
  assert.equal(await characters.evaluate(element => element === document.activeElement),true);
  assert.equal(await picked(),coordinate);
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
  const masterLanguage = await master.locator('html').getAttribute('lang');

  for(const lang of ['ru','en']){
    if(await master.locator('html').getAttribute('lang')!==lang)await master.locator('.language-toggle').click();
    await tab(master,'chat');
    await master.locator('.vtt-chat [data-message] button:enabled').waitFor();
    await master.locator('[data-vtt-dice-toggle]').click();
for(const [width,height] of [[320,640],[390,844],[480,320],[512,360],[543,320],[544,320],[550,320],[568,320],[599,320],[600,320],[640,320],[780,431],[800,500],[900,480],[901,431],[844,390]]){
      await master.setViewportSize({width,height});
      await master.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      const obs=await master.evaluate(()=>{
       const rect=document.querySelector('.map-viewport').getBoundingClientRect();
       const controls=[...document.querySelectorAll('.vtt-panel-header button, [data-vtt-dice-host] [data-die], .vtt-map-widgets :is(.vtt-weather-widget,.jr-widget,.vtt-effect-trigger,.vtt-calendar-widget)')];
       const misses=controls.filter(el=>{let b=el.getBoundingClientRect();return !el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}).map(el=>el.getAttribute('aria-label'));
       const dice=document.querySelector('[data-vtt-dice-host]');
       const blocked=controls.filter(el=>{let b=el.getBoundingClientRect();return b.top>=0&&b.bottom<=innerHeight&&!el.contains(document.elementFromPoint(b.x+b.width*0.65,b.y+b.height*0.25))}).map(el=>el.getAttribute('aria-label'));return {blocked,map:[rect.width,rect.height],misses,overflow:document.documentElement.scrollWidth-innerWidth,buttons:controls.length,expanded:!dice.hidden};
      });
      console.log(lang,width,height,JSON.stringify(obs));
      if(true) await screenshot(master,'matrix-'+lang+width);
    }
    if (lang==='en') {
      const die=master.locator('[data-vtt-dice-host] [data-die="20"]');
      const b=await die.boundingBox();
      console.log('hit',await die.evaluate(el=>{let b=el.getBoundingClientRect();return document.elementFromPoint(b.x+b.width/2,b.y+b.height/2).closest('button,summary')?.outerHTML.slice(0,160)}));
      await master.mouse.click(b.x+b.width/2,b.y+b.height/2);
      console.log('result',await master.locator('.vtt-dice-tray__actions output').textContent());
      await screenshot(master,'d20-hit');
    }
    await master.locator('[data-vtt-dice-toggle]').press('Escape');
  }
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
