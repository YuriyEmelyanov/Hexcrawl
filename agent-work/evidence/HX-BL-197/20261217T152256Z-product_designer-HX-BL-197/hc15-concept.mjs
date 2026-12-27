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
  for (const mode of ['classic']) for (const state of ['active']) {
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
      if (state==='empty') {
        fixture.map.regions[0].pointsOfInterest=[];
        delete fixture.map.regions[0].pointOfInterestKinds['2,0'];
        delete fixture.map.vttPoiSourceIds;
      } else fixture.map.vttPoiDescriptionsById={'80a10b2c-73bd-48ff-9c6a-7cc75058c2cb': state==='cold'?'Холодная печь. Тайник_197':'Сопение у печи. Тайник_197'};
      await master.goto(origin);
      await master.locator('.controls--transfer > button:not([disabled])').waitFor();
      await master.locator('input[type=file]').first().setInputFiles({name:'mill.json',mimeType:'application/json',
        buffer:Buffer.from(JSON.stringify(fixture))});
      await master.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
      const entry = master.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/});
      await entry.click();
      await chooseVttStart(master);
      await tab(master,'hexcrawl');

await master.locator('[data-vtt-movement]').waitFor();
if(await master.locator('html').getAttribute('lang')==='en')await master.locator('.language-toggle').click();
for (const width of [1363,390,320]) {
 await master.setViewportSize({width,height:width===1363?936:width===320?640:844});
 const map=master.locator('.map-viewport').first();
 const before=await map.boundingBox();
 await master.evaluate(()=>{
 const card=document.createElement('section');card.id='mock';card.style='margin:6px 0;padding:7px 10px;background:#fff9e9;border-left:3px solid #925735;color:#392a20;font:14px/1.3 Georgia,serif';
 card.innerHTML='<div style="font:600 11px system-ui;color:#785336">СТАРАЯ УГЛЕЖОГНЯ · С ПОДХОДА</div><div style="margin:4px 0">В двадцати шагах слева склад, справа две печи. Между ними тропа уходит в лес. У ближней печи слышно сопение.</div><details><summary style="cursor:pointer;font:600 13px system-ui">Только мастеру · осмотр</summary><p>Склад — сломан засов. Ближняя печь — за золой шатается кирпич.</p></details>';
 document.querySelector('[data-vtt-movement]').parentElement.after(card);
 });
 console.log(width,before,await map.boundingBox(),await master.locator('#mock').boundingBox());
 await master.screenshot({path:'../c197-'+width+'.jpg',quality:88});
 await master.locator('#mock summary').click();await master.locator('#mock').evaluate(el=>el.scrollIntoView({block:'nearest'}));
 await master.screenshot({path:'../c197-'+width+'-detail.jpg',quality:88});
 await master.locator('#mock').evaluate(el=>el.remove());
 await master.locator('[data-vtt-movement]').evaluate(el=>el.closest('.side-panel').scrollTop=0);
}
 } finally {await Promise.all([masterContext.close(),guestContext.close(),otherContext.close()]);}}} finally {await browser.close();await server.close()}
