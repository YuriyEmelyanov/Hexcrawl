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
 for(const lang of ['ru','en']){
  const width=390,height=844;
  const fresh=async()=>{const ctx=await b.newContext({viewport:{width,height},hasTouch:true,isMobile:true,acceptDownloads:true});await rtc.attach(ctx);await ctx.route(/mc\.yandex\.ru/,r=>r.abort());const p=await ctx.newPage();p.setDefaultTimeout(11000);return p;};
  const [gm,guest]=await Promise.all([fresh(),fresh()]);
  await gm.goto('http://127.0.0.1:'+port+'/?lang='+lang);
  await gm.locator('.controls--transfer > button:not([disabled])').first().waitFor();
  await gm.locator('input[type=file]').first().setInputFiles({name:'route-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await gm.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  await gm.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(gm);
  await gm.locator('[data-vtt-tab="settings"]').click();
  await guest.goto(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
  await guest.locator('#map polygon[data-cell]').first().waitFor();
  for(const p of [gm,guest])await p.locator('[data-vtt-tab="chat"]').tap();
  const chat=gm.locator('[data-message]');
  const input=chat.locator('input[name=message]');
  const send=chat.locator('button').first();
  const check=()=>gm.evaluate(()=>{
    const input=document.querySelector('[data-message] input[name=message]');
    const button=document.querySelector('[data-message] button');
    const vp=visualViewport;
    const hit=node=>{
      const r=node.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;
      return node.contains(document.elementFromPoint(x,y))&&y>=vp.offsetTop&&y<vp.offsetTop+vp.height;
    };
    return {vpHeight:vp.height,width:vp.width,field:hit(input),send:hit(button),focused:document.activeElement===input};
  });
  const ready=await check();
  await input.tap();
  await input.fill('C052 '+lang);
  const focused=await check();
  assert.equal(ready.vpHeight,focused.vpHeight,'this environment has no native keyboard');
  await gm.setViewportSize({width,height:544});
  const short=await check();
  await gm.screenshot({path:'/tmp/hx0204/c052-'+lang+'.jpg',quality:68,animations:'disabled'});
  if(!short.send)await send.scrollIntoViewIfNeeded();
  await send.tap();
  await guest.locator('ol > li').filter({hasText:'C052 '+lang}).waitFor();
  out.push({lang,ready,focused,short,delivered:true,nativeKeyboard:false});
  await Promise.all([gm.context().close(),guest.context().close()]);
 }
 console.log(JSON.stringify(out));await writeFile('/tmp/hx0204/c052-actual.json',JSON.stringify(out,null,2));
}finally{await b.close();server.kill();}
