import assert from 'node:assert/strict';
import {chromium} from '/tmp/hxm070008/node_modules/playwright/index.mjs';
import {chooseVttStart} from '/tmp/hxm0800-controls/test/browser/vtt-start.mjs';
import {createVttLoopbackFixture} from '/tmp/hxm0800-controls/test/browser/vtt-loopback-fixture.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
const port='8244';
const server=spawn('python3',['-m','http.server',port,'--bind','127.0.0.1','--directory','/tmp/pages556'],{stdio:'ignore'});
const fixture=JSON.parse(await readFile('/tmp/hxm0800-controls/test/fixtures/classic-six-regions-seed42.json','utf8'));
fixture.ui.selectedHex={q:0,r:1};
const b=await chromium.launch({executablePath:'/tmp/chromium'});
const out=[];
const marker='polygon.hex[data-hex-key]:not(.candidate)';
const rtc=createVttLoopbackFixture();
try{
 for(const [name,width,height] of [['desktop',1363,936],['phone',390,844]]){
  const fresh=async()=>{const ctx=await b.newContext({viewport:{width,height},hasTouch:name==='phone',acceptDownloads:true});await rtc.attach(ctx);await ctx.route(/mc\.yandex\.ru/,r=>r.abort());const p=await ctx.newPage();p.setDefaultTimeout(11000);return p;};
  const open=async p=>{await p.goto('http://127.0.0.1:'+port+'/?lang=ru');await p.locator('.controls--transfer > button:not([disabled])').first().waitFor();};
  const [gm,guest]=await Promise.all([fresh(),fresh()]);
  await open(gm);
  await gm.locator('input[type=file]').first().setInputFiles({name:'route-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await gm.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  const metrics=()=>gm.evaluate(()=>{
    const map=document.querySelector('.map-viewport');
    const box=map.getBoundingClientRect();
    const hex = document.querySelector('polygon.hex[data-hex-key="0,1"]').getBoundingClientRect();
    return {mapWidth:box.width,mapHeight:box.height,viewportWidth:innerWidth,viewportHeight:innerHeight,hexWidth:hex.width,visibleArea:(box.width*box.height)/(innerWidth*innerHeight)};
  });
  const openMetrics=await metrics();
  await gm.screenshot({path:'/tmp/hx0204/c04-'+name+'-editor.jpg',quality:68,animations:'disabled'});
  await gm.locator('.side-panel-toggle').first().click();
  const closedMetrics=await metrics();
  await gm.screenshot({path:'/tmp/hx0204/c04-'+name+'-collapsed.jpg',quality:68,animations:'disabled'});
  await gm.locator('.side-panel-toggle').first().click();
  await gm.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(gm);
  await gm.locator('[data-vtt-tab="settings"]').click();
  await guest.goto(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
  await guest.locator('#map polygon[data-cell]').first().waitFor();
  const visible=await guest.locator('#map polygon[data-cell]').count();
  const total=await gm.locator(marker).count();
  assert.ok(visible<total);
  await guest.screenshot({path:'/tmp/hx0204/c04-'+name+'-player.jpg',quality:68,animations:'disabled'});
  out.push({name,openMetrics,closedMetrics,unchangedHexWidth:Math.abs(openMetrics.hexWidth-closedMetrics.hexWidth)<0.2,visible,total});
  await Promise.all([gm.context().close(),guest.context().close()]);
 }
 console.log(JSON.stringify(out));await writeFile('/tmp/hx0204/c04-actual.json',JSON.stringify(out,null,2));
}finally{await b.close();server.kill();}
