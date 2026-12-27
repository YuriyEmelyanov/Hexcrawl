import assert from 'node:assert/strict';
import {chromium} from '/tmp/hxm070008/node_modules/playwright/index.mjs';
import {chooseVttStart} from '/tmp/hxm0800-controls/test/browser/vtt-start.mjs';
import {createVttLoopbackFixture} from '/tmp/hxm0800-controls/test/browser/vtt-loopback-fixture.mjs';
import {readFile} from 'node:fs/promises';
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
  const exportMenu=host.locator('details.export-menu');
  await exportMenu.locator('summary').click();
  const menuTexts=await exportMenu.locator('button').allTextContents();
  const [png]=await Promise.all([host.waitForEvent('download'),exportMenu.getByRole('button',{name:'PNG',exact:true}).click()]);
  const bytes=await readFile(await png.path());
  assert.equal(bytes.subarray(1,4).toString(),'PNG');
  await exportMenu.locator('summary').click();
  await host.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(host);
  await host.locator('[data-vtt-tab="settings"]').click();
  const url=await host.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
  const guest=await spawnPage(390,844);
  await guest.addInitScript(() => {
    const original=XMLSerializer.prototype.serializeToString;
    XMLSerializer.prototype.serializeToString=function(node){
      const legend=node.querySelector?.('[data-map-legend]');
      if(legend)window.exactGuestPng={cells:[...node.querySelectorAll('[data-cell]')].map(e=>e.dataset.cell),legend:[...legend.querySelectorAll('[data-legend-entry]')].map(e=>e.dataset.legendEntry),drafts:node.querySelectorAll('[data-proposal]').length,viewBox:node.getAttribute('viewBox')};
      return original.call(this,node);
    };
  });
  await guest.goto(url);
  await guest.locator('[data-vtt-tab="settings"]').click();
  const archive=guest.locator('#player-archive-actions');
  await archive.locator('summary').click();
  const [file]=await Promise.all([guest.waitForEvent('download'),guest.locator('#export-player-archive').click()]);
  const data=JSON.parse(await readFile(await file.path()));
  const [gp]=await Promise.all([guest.waitForEvent('download'),guest.locator('#export-player-png').click()]);
  const gpBytes=await readFile(await gp.path());
  const rendered=await guest.evaluate(()=>window.exactGuestPng);
  const known=await guest.locator('#map [data-cell]').evaluateAll(cells=>cells.map(c=>c.dataset.cell));
  assert.deepEqual(rendered.cells,known);
  assert.equal(rendered.drafts,0);
  assert.equal(gpBytes.subarray(1,4).toString(),'PNG');
  console.log(JSON.stringify({guestPng:{width:gpBytes.readUInt32BE(16),height:gpBytes.readUInt32BE(20),...rendered},editorPng:{width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20),menuTexts},guestFile:{schema:data.schema,controls:await archive.locator('button').allTextContents(),guestPngButtonCount:await guest.getByRole('button',{name:/PNG/}).count()},browser:b.version()}));
} finally {await b.close();server.kill();}
