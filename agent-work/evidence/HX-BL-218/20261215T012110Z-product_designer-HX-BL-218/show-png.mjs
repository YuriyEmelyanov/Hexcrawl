import {mountPngConcept} from './png-concept.mjs';
import assert from 'node:assert/strict';
import {chromium} from '/tmp/hxm070008/node_modules/playwright/index.mjs';
import {chooseVttStart} from '/tmp/hxm0800-controls/test/browser/vtt-start.mjs';
import {createVttLoopbackFixture} from '/tmp/hxm0800-controls/test/browser/vtt-loopback-fixture.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
const server = spawn('python3',['-m','http.server','8240','--bind','127.0.0.1','--directory','/tmp/pages556'],{stdio:'ignore'});
const fixture=JSON.parse(await readFile('/tmp/hxm0800-controls/test/fixtures/classic-six-regions-seed42.json','utf8'));
fixture.ui.selectedHex={q:0,r:1};
const b=await chromium.launch({executablePath:'/tmp/chromium'});
try {
  const rtc=createVttLoopbackFixture();
  const spawnPage=async(width,height)=>{
    const ctx=await b.newContext({viewport:{width,height},acceptDownloads:true});
    await rtc.attach(ctx); await ctx.route(/mc\.yandex\.ru/,r=>r.abort());
    const p=await ctx.newPage();p.setDefaultTimeout(10000);return p;
  };
  const host=await spawnPage(1363,936);
  await host.goto('http://127.0.0.1:8240/?lang=ru');
  await host.locator('.controls--transfer > button:not([disabled])').waitFor();
  await host.locator('input[type=file]').first().setInputFiles({name:'test-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await host.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  await host.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(host);
  await host.locator('[data-vtt-tab="settings"]').click();
  const url=await host.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
  const result=[];
  for(const [label,width,height] of [['desktop',1363,936],['phone',390,844]]){
    const guest=await spawnPage(width,height);
    await guest.goto(url);
    await guest.locator('[data-vtt-tab="settings"]').click();
    const archive=guest.locator('#player-archive-actions');
    await archive.locator('summary').click();
    await guest.locator("#export-player-png:enabled").waitFor();
    assert.equal(await guest.locator('#export-player-png').isEnabled(),true);
    await guest.screenshot({path:'/tmp/hx0045/png-'+label+'-before.jpg',quality:67,animations:'disabled'});
    await guest.evaluate(mountPngConcept);
    await guest.locator('#png-options').click();
    const panel=guest.locator('#png-panel');
    const box=await panel.boundingBox();
    assert.ok(box.y>=0&&box.y+box.height<=height);
    await panel.getByText('Легенда',{exact:true}).click();
    await panel.getByLabel('Места').uncheck();
    const expanded=await panel.boundingBox();
    assert.ok(expanded.y>=0&&expanded.y+expanded.height<=height);
    await guest.screenshot({path:'/tmp/hx0045/png-'+label+'.jpg',quality:67,animations:'disabled'});
    await guest.locator('#png-cancel').click();
    assert.equal(await guest.locator('#png-preview-frame').isVisible(),false);
    assert.equal(await guest.locator('#export-player-png').isEnabled(),true);
    result.push({label,viewport:{width,height},panel:box,expanded,cancel:true,defaultPngPreserved:true,legendCheckbox:true});
  }
  console.log(JSON.stringify(result));
  await writeFile('/tmp/hx0045/png-geometry.json',JSON.stringify(result,null,2));
} finally {await b.close();server.kill();}
