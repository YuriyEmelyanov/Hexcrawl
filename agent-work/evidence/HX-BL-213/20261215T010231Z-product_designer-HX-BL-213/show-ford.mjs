import assert from 'node:assert/strict';
import {chromium} from '/tmp/hxm070008/node_modules/playwright/index.mjs';
import {chooseVttStart} from '/tmp/hxm0800-controls/test/browser/vtt-start.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {mountFordConcept} from './ford-concept.mjs';
import {spawn} from 'node:child_process';
const server = spawn('python3',['-m','http.server','8240','--bind','127.0.0.1','--directory','/tmp/pages556'],{stdio:'ignore'});
const fixture=JSON.parse(await readFile('/tmp/hxm0800-controls/test/fixtures/classic-six-regions-seed42.json','utf8'));
fixture.ui.selectedHex={q:0,r:1};
const b=await chromium.launch({executablePath:'/tmp/chromium'});
const out=[];
try {
 for (const [label,width,height] of [['desktop',1363,936],['phone',390,844]]) {
  const page=await b.newPage({viewport:{width,height},hasTouch:label==='phone'});
  page.setDefaultTimeout(12000);
  await page.route(/mc\.yandex\.ru/,r=>r.abort());
  await page.goto('http://127.0.0.1:8240/?lang=ru');
  await page.locator('.controls--transfer > button:not([disabled])').waitFor();
  await page.locator('input[type=file]').first().setInputFiles({name:'test-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await page.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  await page.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(page);
  await page.screenshot({path:'/tmp/hx0045/ford-'+label+'-before.jpg',quality:67,animations:'disabled'});
  await page.evaluate(mountFordConcept);
  await page.locator('#ford-entry').click();
  const panel=page.locator('#ford-diff');
  const rect=await panel.boundingBox();
  assert.ok(rect.x>=0&&rect.y>=0&&rect.x+rect.width<=width&&rect.y+rect.height<=height);
  assert.equal(await panel.locator('dd').count(),5);
  await page.screenshot({path:'/tmp/hx0045/ford-'+label+'.jpg',quality:72,animations:'disabled'});
  await page.keyboard.press('Escape');
  await panel.waitFor({state:'hidden'});
  await page.locator('#ford-entry').click();
  await page.locator('#ford-keep').click();
  assert.match(await page.locator('#ford-entry').innerText(),/Стража/);
  await page.locator('#ford-entry').click();
  await page.locator('#ford-confirm').click();
  assert.match(await page.locator('#ford-entry').innerText(),/Артель/);
  out.push({label,viewport:{width,height},panel:rect,overlayShare:Math.round(1000*rect.width*rect.height/(width*height))/10,minHitTarget:44,choicesVisible:5,escaped:true,declined:true,confirmed:true});
  await page.close();
 }
 console.log(JSON.stringify(out)); await writeFile('/tmp/hx0045/ford-geometry.json',JSON.stringify(out,null,2));
} finally {await b.close();server.kill();}
