import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from '../hc17-review-focus/test/browser/vtt-loopback-fixture.mjs';
import {chooseVttStart} from '../hc17-review-focus/test/browser/vtt-start.mjs';
import {clickVttNeighbor} from '../hc17-review-focus/test/browser/vtt-movement.mjs';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback = createVttLoopbackFixture();
const origin = server.resolvedUrls.local[0];
const fixture = JSON.parse(await readFile(new URL('../hc17-review-focus/test/fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
fixture.ui.selectedHex = {q:0,r:1};
const tab = (page, name) => page.locator(`[role=tab][data-vtt-tab="${name}"]`).click();
async function openPage(viewport, hasTouch = false) {
  const context = await browser.newContext({viewport,hasTouch});
  await loopback.attach(context);
  return context.newPage();
}
try {
  const [master, guest, other] = await Promise.all([
    openPage({width:1363,height:936}),openPage({width:390,height:844},true),openPage({width:1100,height:800})
  ]);
  for (const page of [master,guest,other]) page.setDefaultTimeout(15000);
  master.on('pageerror',err=>console.log(err.message));master.on('requestfailed',r=>console.log(r.url().split('/').pop()?.slice(0,40),r.failure()))
  await master.goto(origin);
  await master.locator('.controls--transfer > button:not([disabled])').waitFor();
  await master.locator('input[type=file]').first().setInputFiles({name:'workspace-map.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture))});
  await master.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(master);
  await tab(master,'settings');
  const invite = await master.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
  assert.ok(invite);
  const english = new URL(invite);
  english.searchParams.set('lang','en');
await guest.goto(english.href);await other.goto(invite)
const g=guest,r=other,m=master, buttons=p=>p.locator('button:visible').evaluateAll(bs=>bs.map(b=>b.innerText||b.title||b.ariaLabel)), body=p=>p.locator('body').innerText(), shot=(p,n)=>p.screenshot({path:'../hc17-save/'+n+'.jpg'}), wait=ms=>g.waitForTimeout(ms)
for(const p of [g,r,m])p.setDefaultTimeout(2000)
await g.locator('#calendar-summary').waitFor()
await r.locator('#calendar-summary').waitFor()
for(const n of ['Year','Time'])await m.getByRole('checkbox',{name:n,exact:true}).click()
await tab(m,'hexcrawl')
const date=m.locator('.vtt-calendar-widget button').first()
const log=async()=>console.log(await m.evaluate(()=>[document.activeElement.tagName,document.activeElement.ariaLabel,document.activeElement.innerText.slice(0,40)]))
await date.press('Enter')
for(let i=0;i<12;i++){
 await m.keyboard.press('Tab')
 await log()
 const label=await m.evaluate(()=>document.activeElement.ariaLabel)
 if(label==='Day +')await m.keyboard.press('Space')
 if(label==='Save')break
}
await shot(m,'save1')
await m.keyboard.press('Enter')
await wait(850)
await log()
await shot(m,'save2')
for(const p of [m,g,r])console.log(await p.locator('.vtt-calendar-widget').innerText())
await m.keyboard.press('Tab')
await log()
await shot(m,'save3')
assert.match(await m.evaluate(()=>document.activeElement.ariaLabel),/^Year:/)
for (const part of ['Year','Time']){
 const t=m.getByRole('button',{name:new RegExp('^'+part+':')})
 await t.press('Enter')
 const form=m.locator('.vtt-calendar-editor')
 await form.locator('.vtt-calendar-wheel button').nth(1).press('Space')
 await form.locator('button[type=submit]').press('Enter')
 await form.waitFor({state:'hidden'})
 await wait(180)
 await log()
 assert.ok(await t.evaluate(x=>x===document.activeElement))
}
await date.press('Enter')
await m.locator('.vtt-calendar-editor').evaluate(el=>{
 el.requestSubmit()
 document.querySelector('[data-vtt-tab="chat"]').focus()
})
await wait(850)
await log()
assert.equal(await m.evaluate(()=>document.activeElement.dataset.vttTab),'chat')
console.log('PASS Date → Year → Time and outside focus')
}finally{await browser.close();await server.close()}
