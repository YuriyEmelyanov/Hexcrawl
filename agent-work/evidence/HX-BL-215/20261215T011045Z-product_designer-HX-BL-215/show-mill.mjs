import assert from 'node:assert/strict';
import {chromium} from '/tmp/hxm070008/node_modules/playwright/index.mjs';
import {chooseVttStart} from '/tmp/hxm0800-controls/test/browser/vtt-start.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {mountMillConcept} from './mill-concept.mjs';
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
  await page.screenshot({path:'/tmp/hx0045/mill-'+label+'-before.jpg',quality:67,animations:'disabled'});
  await page.evaluate(mountMillConcept);
  await page.locator('#mill-entry').click();
  const panel=page.locator('#mill-state');
  const rect=await panel.boundingBox();
  assert.ok(rect.x>=0&&rect.y>=0&&rect.x+rect.width<=width&&rect.y+rect.height<=height);
  assert.equal(await panel.locator('li').count(),3);
  assert.equal(await panel.locator('details').evaluate(d=>d.open),false);
  await page.screenshot({path:'/tmp/hx0045/mill-'+label+'.jpg',quality:68,animations:'disabled'});
  await panel.locator('summary').click();
  assert.equal(await panel.locator('details').evaluate(d=>d.open),true);
  const full=await panel.boundingBox();
  assert.ok(full.y>=0&&full.y+full.height<=height);
  assert.equal(await panel.getByText('Смотритель узнаёт отряд.').isVisible(),true);
  assert.equal(await panel.getByText('На посту знают, что вход открыт.').isVisible(),true);
  await page.locator('#mill-close').click();
  await panel.waitFor({state:'hidden'});
  await page.locator('#mill-entry').click();
  await page.keyboard.press('Escape');
  await panel.waitFor({state:'hidden'});
  out.push({label,viewport:{width,height},panel:rect,overlayShare:Math.round(1000*rect.width*rect.height/(width*height))/10,expanded:full,threeImmediateFacts:true,twoDetails:true,returnedToMap:true});
  await page.close();
 }
 console.log(JSON.stringify(out)); await writeFile('/tmp/hx0045/mill-geometry.json',JSON.stringify(out,null,2));
} finally {await b.close();server.kill();}
