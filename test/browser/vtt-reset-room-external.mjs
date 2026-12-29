import {selectSettingsPage} from './settings-tabs.mjs';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {startEditorPreview} from '../../scripts/vtt-preview/editor.mjs';
import {uploadEditorMap} from './editor-tabs.mjs';
import {clickVttEntry, waitVttResume} from './vtt-start.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';

const temporary=await mkdtemp(join(tmpdir(),'hexcrawl-reset-room-'));
const app=await startEditorPreview({storagePath:join(temporary,'rooms.json'),playerPort:0});
let browser;
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`);
const play=page=>page.locator('[data-vtt-enter-game]');
const mapEditor=page=>page.locator('[data-vtt-map-edit]');
const invite=page=>page.getByRole('link',{name:/^(Ссылка игроков|Player link)$/});
const newGame=page=>page.getByRole('button',{name:/^(Новая игра|New game)$/});
const reset=page=>page.getByRole('button',{name:/^(Сбросить карту|Reset map)$/});
const undo=page=>page.getByRole('button',{name:/^(Отменить|Undo)$/});
const redo=page=>page.getByRole('button',{name:/^(Повторить|Redo)$/});
const cells=page=>page.locator('polygon.hex[data-hex-key]:not(.candidate)');
const selected=(page,key)=>page.locator(`[data-selected-hex="${key}"]`);
const party=(page,key)=>page.locator(`[data-vtt-party="${key}"]`);
const contextOptions={viewport:{width:1363,height:936},hasTouch:true};
const map=JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
map.ui.selectedHex={q:3,r:-1};

async function tap(page,button) {
  await button.click({trial:true});
  const bounds=await button.boundingBox();
  assert.ok(bounds);
  const x=bounds.x+bounds.width/2,y=bounds.y+bounds.height/2;
  assert.equal(await button.evaluate((el,{x,y})=>el.contains(document.elementFromPoint(x,y)),{x,y}),true,'actual touchscreen hit target');
  await page.touchscreen.tap(x,y);
}

async function assertMapCount(page,count) {
  await page.waitForFunction(count=>document.querySelectorAll('polygon.hex[data-hex-key]:not(.candidate)').length===count,count);
}
const guestAt=(page,key)=>page.waitForFunction(key=>document.querySelector('#position')?.value===key,key);

try {
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,headless:true,
    args:['--no-sandbox','--disable-dev-shm-usage']});
  const [gm,guestContext,freshGuestContext,standalone]=await Promise.all([
    browser.newContext(contextOptions),
    browser.newContext({viewport:{width:390,height:844},hasTouch:true}),
    browser.newContext({viewport:{width:844,height:390},hasTouch:true}),
    browser.newContext(contextOptions)
  ]);
  const [master,guest,freshGuest,editor]=await Promise.all([gm.newPage(),guestContext.newPage(),freshGuestContext.newPage(),standalone.newPage()]);
  const load=async page=>{
    await page.goto(app.editorUrl);
    await uploadEditorMap(page,{name:'reset-campaign-fixture.json',
      mimeType:'application/json',buffer:Buffer.from(JSON.stringify(map))});
    await selected(page,'3,-1').waitFor({state:'attached'});
  };
  await load(editor);
  const originalCount=await cells(editor).count();
  await reset(editor).click();
  await assertMapCount(editor,0);
  assert.equal(await editor.getByRole('alertdialog').count(),0);
  assert.equal(await newGame(editor).count(),0);
  await undo(editor).click();
  await assertMapCount(editor,originalCount);
  await standalone.close();

  await load(master);
  await clickVttEntry(master,play(master));
  await party(master,'3,-1').waitFor({state:'attached'});
  await tab(master,'settings').click();
  const originalLink=await invite(master).getAttribute('href');
  await guest.goto(originalLink);
  await guestAt(guest,'3,-1');
  await tab(master,'hexcrawl').click();
  await clickVttNeighbor(master,3);
  await master.locator('[data-vtt-confirm]:enabled').click();
  await party(master,'2,-1').waitFor({state:'attached'});
  await guestAt(guest,'2,-1');

  await tab(master,'hexcrawl').click();
  const heroes=master.locator('[data-vtt-section=heroes]');
  const summary=heroes.locator(':scope > summary');
  if(await summary.isVisible()&&!await heroes.evaluate(node=>node.open))await summary.click();
  const hero=heroes.getByRole('button',{name:'Reset test hero',exact:true});
  await heroes.getByRole('button',{name:/^(Добавить героя|Add hero)$/}).click();
  await heroes.getByRole('textbox',{name:/^(Имя|Name)$/}).fill('Reset test hero');
  await heroes.getByRole('button',{name:/^(Сохранить героя|Save hero)$/}).click();
  await hero.waitFor();

  const hour=master.locator('.vtt-calendar-hour');
  if(!await hour.count()) {
    await tab(master,'settings').click();await selectSettingsPage(master,'widgets');
    await master.locator('.vtt-calendar-settings').getByRole('checkbox',{name:/^(Время|Time)$/}).check();
  }
  await hour.click();
  const time=master.locator('.vtt-calendar-editor');
  await time.getByRole('textbox',{name:/^(Часы|Hours)$/}).fill('23');
  await time.getByRole('textbox',{name:/^(Минуты|Minutes)$/}).fill('30');
  await time.getByRole('button',{name:/^(Сохранить|Save)$/}).click();
  await master.getByRole('button',{name:/^(Время|Time): 23:30$/}).waitFor();

  const assertCampaign=async()=>{
    await party(master,'2,-1').waitFor({state:'attached'});
    assert.equal(await master.locator('[data-vtt-start]').count(),0);
    await master.getByRole('button',{name:/^(Время|Time): 23:30$/}).waitFor();
    await tab(master,'hexcrawl').click();
    if(await summary.isVisible()&&!await heroes.evaluate(node=>node.open))await summary.click();
    await hero.waitFor();
    await tab(master,'settings').click();
    assert.equal(await invite(master).getAttribute('href'),originalLink);
  };
  await master.setViewportSize({width:390,height:844});
  await tap(master,mapEditor(master));
  await tap(master,reset(master));
  await assertMapCount(master,0);
  assert.ok(await play(master).isDisabled(),'cannot publish a cleared map to the attached room');
  assert.equal(await master.getByRole('alertdialog').count(),0);
  await guestAt(guest,'2,-1');
  await freshGuest.goto(originalLink);
  await guestAt(freshGuest,'2,-1');

  await tap(master,undo(master));
  await assertMapCount(master,originalCount);
  await tap(master,redo(master));
  await assertMapCount(master,0);
  assert.ok(await play(master).isDisabled(),'redo reinstates protection');
  await tap(master,undo(master));
  await assertMapCount(master,originalCount);
  await tap(master,play(master));
  await assertCampaign();

  await master.reload();
  await waitVttResume(master,'settings');
  await assertCampaign();
  await guest.reload();
  await guestAt(guest,'2,-1');

  // The GM connection can be offline while both independent guests remain live.
  await tab(master,'hexcrawl').click();
  await gm.setOffline(true);
  const offline=master.getByText(/^(Комната недоступна\. Показано последнее сохранённое положение\.|Room unavailable\. Showing the last saved position\.)$/);
  await offline.waitFor();
  await tap(master,mapEditor(master));
  await tap(master,reset(master));
  await assertMapCount(master,0);
  assert.ok(await play(master).isDisabled());
  await guestAt(guest,'2,-1');
  await tap(master,undo(master));
  await assertMapCount(master,originalCount);
  await tap(master,play(master));
  await offline.waitFor();
  await party(master,'2,-1').waitFor({state:'attached'});
  await gm.setOffline(false);
  await offline.waitFor({state:'hidden'});
  await assertCampaign();

  // Refresh while the unapplied editor reset is still on-screen: keep the
  // last confirmed map and room rather than auto-creating or blanking a room.
  await tap(master,mapEditor(master));
  await tap(master,reset(master));
  await assertMapCount(master,0);
  await master.reload();
  await assertMapCount(master,originalCount);
  assert.equal(await mapEditor(master).count(),0);
  await tap(master,play(master));
  await assertCampaign();

  // Ordinary extension still edits the same room, rather than being blocked.
  await master.setViewportSize({width:1363,height:936});
  await mapEditor(master).click();
  await selected(master,'3,-1').waitFor({state:'attached'});
  const extension=master.locator('polygon.hex.candidate[data-hex-key="-2,1"]');
  await extension.click();
  await master.waitForFunction(count=>document.querySelectorAll('polygon.hex[data-hex-key]:not(.candidate)').length>count,originalCount);
  await play(master).click();
  await assertCampaign();
  await guestAt(guest,'2,-1');

  await mapEditor(master).click();
  await reset(master).click();
  await assertMapCount(master,0);
  await master.locator('polygon.hex.candidate').first().click();
  await master.waitForFunction(()=>document.querySelector('polygon.hex[data-hex-key]:not(.candidate)'));
  assert.ok(await play(master).isDisabled(),'an unrelated rebuilt map cannot overwrite the old room even when playable');
  await clickVttEntry(master,null,{newGame:true});
  await tab(master,'settings').click();
  assert.notEqual(await invite(master).getAttribute('href'),originalLink,'explicit new game is separate');
  await tab(master,'hexcrawl').click();
  assert.equal(await hero.count(),0,'old hero does not leak to new game');
  await guestAt(guest,'2,-1');
  await freshGuest.reload();
  await guestAt(freshGuest,'2,-1');

  console.log('VTT Reset protection PASS: standalone reset/undo; 390px touchscreen reset/redo/undo; old links remain live with two independent guests; party, hero, time, F5, offline recovery and extension preserved; only explicit New Game creates a different room.');
} finally {
  await browser?.close();
  await app.close();
  await rm(temporary,{recursive:true,force:true});
}
