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
  await menu.locator('summary').click();
  const [download]=await Promise.all([page.waitForEvent('download'),menu.getByRole('button',{name:'PNG',exact:true}).click()]);
  const bytes=await readFile(await download.path());
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  const dim=await page.evaluate(async data=>{const blob=await (await fetch('data:image/png;base64,'+data)).blob();const img=await createImageBitmap(blob);return [img.width,img.height]},bytes.toString('base64'));
  assert.ok(dim.every(n=>n>100));
  console.log(JSON.stringify({size:bytes.length,dimensions:dim}));
}finally{await browser.close();await server.close()}
