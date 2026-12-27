import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server = await preview({preview:{host:'127.0.0.1', port:0}});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
try {
  const open = async (data, locale='ru') => {
    const context = await browser.newContext({locale, viewport:{width:390,height:844}});
    await createVttLoopbackFixture().attach(context, {simulateRtc:true});
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    page.on('pageerror', console.error);
    await page.goto(server.resolvedUrls.local[0]);
    if (locale === 'ru') await page.locator('.language-toggle').click();
    await page.locator('.controls--transfer > button:not([disabled])').waitFor();
    await page.locator('.controls--transfer input[type=file]').setInputFiles({
      name:'map.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(data))
    });
    return page;
  };
  const fixture = JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url)));
  fixture.ui.selectedHex = {q:0,r:1};
  const title = 'Таблица встреч';
  fixture.referenceTables = {schema:'hexcrawl-reference-tables',version:1,cards:[],tables:[{
    id:crypto.randomUUID(),title,method:'uniform',public:false,
    rows:[{id:crypto.randomUUID(),text:'Путник у переправы'}]
  }]};
  const page = await open(fixture);
  await page.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  const menu = page.locator('details.export-menu');
  const game = menu.locator('[data-export="game"]');
  await menu.locator('summary').click();
  assert.equal(await game.textContent(),'Карта + игра (JSON)');
  assert.equal(await menu.locator('[data-export="map"]').textContent(),'Только карта (JSON)');
  const download = async button => {
    const [file] = await Promise.all([page.waitForEvent('download'),button.click()]);
    return JSON.parse(await readFile(await file.path()));
  };
  assert.ok(await game.isDisabled());
  const early=await download(menu.locator('[data-export="map"]'));
  assert.ok(early.map.regions.length && !('vttMaster' in early));
  if(await menu.getAttribute('open')===null)await menu.locator('summary').click();
  await menu.locator('summary').click();
  await page.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(page);
  await clickVttNeighbor(page,2);
  await page.locator('[data-vtt-confirm]').click();
  await page.locator('[data-vtt-end-expedition]').waitFor();
  await page.locator('[data-vtt-tab="settings"]').click();
  const files = page.locator('[data-vtt-section="files"]');
  if (!await files.evaluate(node => node.open)) await files.locator(':scope > summary').click();
  const master = await download(files.getByRole('button',{name:'JSON игры мастера',exact:true}));
  await page.locator('[data-vtt-map-edit]').click();
  await menu.locator('summary').click();
  const plain = await download(menu.locator('[data-export="map"]'));
  const full = await download(game);
  assert.ok(!('vttMaster' in plain) && !('referenceTables' in plain));
  assert.ok(JSON.stringify(full.vttMaster.snapshot).includes(title));
  assert.deepEqual(full.map,plain.map);
  assert.deepEqual(full.vttMaster.snapshot.position,{q:0,r:0});
  assert.ok(full.vttMaster.snapshot.recovery.routeHistory.journal);
  assert.deepEqual({...full,savedAt:master.savedAt},master,'identical master backup except for save time');
  assert.ok(!JSON.stringify(plain).includes(full.vttMaster.masterKey));
  const map = await open(plain,'en');
  await map.locator('[data-selected-hex]').waitFor({state:'attached'});
  assert.equal(await map.locator('[data-export="game"]').textContent(),'Map + game (JSON)');
  assert.ok(await map.locator('[data-export="game"]').isDisabled());
  if(await map.locator('details.export-menu').getAttribute('open')!==null)await map.locator('details.export-menu summary').click();
  await map.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(map);
  await map.locator('[data-vtt-party]').first().waitFor({state:'attached'});
  await map.locator('[data-vtt-tab="settings"]').click();
  const link=map.getByRole('link',{name:/^(Ссылка игроков|Player link)$/});
  await link.waitFor();assert.ok(await link.getAttribute('href'));
  const restored = await open(full);
  await restored.locator('[data-vtt-party="0,0"]').waitFor({state:'attached'});
  console.log('Map and game downloads and isolated imports passed');
} finally {
  await browser.close();
  await server.close();
}
