import {openEditorDetail, openEditorTab, uploadEditorMap} from './editor-tabs.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0},
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const fixture = await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url));
const peek = page => page.locator('.map-viewport').boundingBox();
const grip = page => page.getByRole('separator');
const toggle = page => page.locator('.side-panel-toggle');

// Desktop Chromium cannot raise an Android soft keyboard; replace only the
// visualViewport height, leaving its real layout viewport and touch input.
const visualSize = (page, height, scale) => page.evaluate(({height,scale}) => {
  for (const [field,value] of Object.entries({height,scale})) {
    if (value === undefined) delete visualViewport[field];
    else Object.defineProperty(visualViewport,field,{configurable:true,value});
  }
  visualViewport.dispatchEvent(new Event('resize'));
}, {height,scale});
async function fingerDrag(page, touch, delta) {
  const box = await grip(page).boundingBox();
  const finger = {x:Math.round(box.x + box.width / 2),y:Math.round(box.y + box.height / 2)};
  assert.equal(await grip(page).evaluate((target, point) => document.elementFromPoint(point.x,point.y) === target,finger),true,
    'the actual separator takes the hit, not the top toolbar or panel controls');
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[finger]});
  await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...finger,y:finger.y+delta}]});
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
async function mapAt(page, expected) {
  await page.waitForFunction(height => Math.abs(document.querySelector('.map-viewport').getBoundingClientRect().height - height) < 2,expected);
}
const viewports = [[390,844,650],[320,700,420],[844,390,190]];
try {
  const cases = ['world-name','generation'].flatMap(mode => viewports.map(size => [mode,...size]));
  for (const [mode, width, height, visual] of cases) {
    const context = await browser.newContext({viewport:{width:430,height:1260},isMobile:true,hasTouch:true,deviceScaleFactor:2.4});
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(7500);
      const touch = await context.newCDPSession(page);
      await page.goto(server.resolvedUrls.local[0]);
      // Prefer a tall panel through the public keyboard control, as on a tall
      // phone before returning to the editor on a short screen.
      await grip(page).press('End');
      await page.setViewportSize({width,height});
      await uploadEditorMap(page,{name:'map.json',mimeType:'application/json',buffer:fixture});
      const mapTab = mode === 'world-name' ? 'hexcrawl' : 'generation';
      const search = page.locator('.map-names input[type=search]');
      const nameField = page.getByRole('textbox',{name:'World name',exact:true});
      const nameButton = page.getByRole('button',{name:'World name',exact:true});
      const name = async()=>await nameField.isVisible()?nameField.inputValue():nameButton.textContent();
      const focusName=async()=>{if(!await nameField.isVisible())await nameButton.tap();await nameField.focus();};
      if (mode === 'world-name') {
        await openEditorDetail(page,'world');
        await focusName();
        await nameField.fill('a');
        assert.equal(await search.isVisible(),false,'removed search does not occupy panel');
      } else {
        await openEditorTab(page,mapTab);
        assert.equal(await search.isVisible(),false);
      }
      await visualSize(page,visual);
      const boundary = await peek(page);
      assert.ok(boundary.height >= visual * .35 - 1, 'keep part of the map visible above a large saved size');
      if (mode === 'world-name') {
        const field = await nameField.boundingBox();
        assert.ok(field.y + field.height <= visual + 1, 'the world name field stays above the simulated keyboard '+JSON.stringify({field,visual,width,height}));
        assert.ok(await nameField.evaluate(el=>{const r=el.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===el;}),'focused field hit target is not covered');
      } else {
        for (const tab of ['files','settings',mapTab]) {
          await openEditorTab(page,tab);
          await mapAt(page,boundary.height);
          assert.equal(await search.isVisible(),false);
        }
      }
      const delta = visual < 200 ? 20 : 60;
      await fingerDrag(page,touch,delta);
      await mapAt(page,boundary.height+delta);
      await fingerDrag(page,touch,-Math.floor(delta/2));
      await mapAt(page,boundary.height+delta-Math.floor(delta/2));
      const chosen = (await peek(page)).height;
      if (mode === 'world-name') assert.equal(await name(),'a','resizing does not clear world name text');
      await toggle(page).press('Enter');
      await page.locator('.side-panel-toggle[aria-expanded=false]').waitFor();
      await mapAt(page,visual);
      const bar = await toggle(page).boundingBox();
      assert.ok(bar.y >= 0 && bar.y + bar.height <= visual+1,'collapsed toggle stays inside the visible screen');
      await toggle(page).press('Enter');
      await page.locator('.side-panel-toggle[aria-expanded=true]').waitFor();
      await mapAt(page,chosen);
      // A soft keyboard can close without blurring the world name field.
      if (mode === 'world-name') await focusName();
      await visualSize(page,undefined);
      const restored = await peek(page);
      assert.ok(restored.height > chosen,'the editor returns to the full visible viewport');
      if (mode === 'world-name') {
        await nameField.press('Enter');
        assert.equal(await nameButton.textContent(),'a','edited name remains after the keyboard closes');
      } else {
        await visualSize(page,visual,1.4);
        await mapAt(page,restored.height);
        await visualSize(page,undefined);
      }
      await toggle(page).tap();
      await page.locator('.side-panel-toggle[aria-expanded=false]').waitFor();
      await mapAt(page,height);
      await toggle(page).tap();
      await page.locator('.side-panel-toggle[aria-expanded=true]').waitFor();
      await mapAt(page,restored.height);
      await page.reload();
      // Fresh standalone reload has no saved map. Reopen the same fixture
      // before comparing the same World/Generation sizing context.
      await uploadEditorMap(page,{name:'map.json',mimeType:'application/json',buffer:fixture});
      await openEditorTab(page,mapTab);
      await mapAt(page,restored.height);
      assert.equal(await page.evaluate(()=>window.scrollY),0);
      assert.equal(await page.evaluate(()=>document.querySelector('[data-author-workspace]').scrollTop),0);
      await page.setViewportSize({width:height,height:width});
      await page.setViewportSize({width,height});
      await mapAt(page,restored.height);
      console.log(mode,width,height,'visual',visual,'map',boundary.height,'partly hidden',chosen,'reopened/F5',restored.height);
    } finally { await context.close(); }
  }
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
