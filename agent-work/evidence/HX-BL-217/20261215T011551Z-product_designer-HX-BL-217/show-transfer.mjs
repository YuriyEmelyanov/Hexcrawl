import assert from 'node:assert/strict';
import {chromium} from '/tmp/hxm070008/node_modules/playwright/index.mjs';
import {chooseVttStart} from '/tmp/hxm0800-controls/test/browser/vtt-start.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {mountTransferConcept} from './transfer-concept.mjs';
import {spawn} from 'node:child_process';
const server = spawn('python3',['-m','http.server','8240','--bind','127.0.0.1','--directory','/tmp/pages556'],{stdio:'ignore'});
const fixture=JSON.parse(await readFile('/tmp/hxm0800-controls/test/fixtures/classic-six-regions-seed42.json','utf8'));
fixture.ui.selectedHex={q:0,r:1};
const b=await chromium.launch({executablePath:'/tmp/chromium'});
const out=[];
try {
 for (const [label,width,height] of [['desktop',1363,936],['phone',390,844],['narrow',320,740]]) {
  const page=await b.newPage({viewport:{width,height},hasTouch:label==='phone'});
  page.setDefaultTimeout(12000);
  await page.route(/mc\.yandex\.ru/,r=>r.abort());
  await page.goto('http://127.0.0.1:8240/?lang=ru');
  await page.locator('.controls--transfer > button:not([disabled])').waitFor();
  await page.locator('input[type=file]').first().setInputFiles({name:'test-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await page.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  await page.screenshot({path:'/tmp/hx0045/transfer-'+label+'-before.jpg',quality:67,animations:'disabled'});
  await page.evaluate(mountTransferConcept);
  const panel=page.locator('#transfer-panel');
  const box=await panel.boundingBox();
  assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=width&&box.y+box.height<=height);
  assert.equal(await panel.locator('#transfer-confirm').isDisabled(),true);
  assert.ok(await panel.evaluate(n=>n.scrollWidth===n.clientWidth));
  await page.screenshot({path:'/tmp/hx0045/transfer-'+label+'.jpg',quality:68,animations:'disabled'});
  const area=page.locator('#transfer-footprint');
  assert.equal(await area.getAttribute('data-blocked'),'');
  await panel.locator('#transfer-reanchor').click();
  assert.equal(await panel.locator('#transfer-confirm').isEnabled(),true);
  assert.equal(await area.getAttribute('data-blocked'),null);
  await panel.locator('#transfer-abort').click();
  assert.equal(await panel.count(),0);
  assert.equal(await area.count(),0);
  out.push({label,viewport:{width,height},panel:box,overlayShare:Math.round(1000*box.width*box.height/(width*height))/10,blockedAtStart:true,reanchorChangedStatus:true,abortRemovedPreview:true});
  await page.close();
 }
 console.log(JSON.stringify(out)); await writeFile('/tmp/hx0045/transfer-geometry.json',JSON.stringify(out,null,2));
} finally {await b.close();server.kill();}
