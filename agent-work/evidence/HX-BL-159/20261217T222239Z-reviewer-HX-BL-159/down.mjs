import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from '../hc557-view/test/browser/vtt-loopback-fixture.mjs';
import {chooseVttStart} from '../hc557-view/test/browser/vtt-start.mjs';
import {clickVttNeighbor} from '../hc557-view/test/browser/vtt-movement.mjs';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback = createVttLoopbackFixture();
const origin = server.resolvedUrls.local[0];
const fixture = JSON.parse(await readFile(new URL('../hc557-view/test/fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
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
await guest.goto(english.href); await other.goto(invite)
const log=(...v)=>console.log(JSON.stringify(v)),wait=ms=>guest.waitForTimeout(ms),btn=(p,name)=>p.getByRole('button',{name,exact:true}),focus=p=>p.evaluate(()=>[document.activeElement.tagName,document.activeElement.id,document.activeElement.getAttribute('aria-label')])
const tag=process.env.TAG||'new'
await Promise.all([guest,other].map(async p=>{
const lang=p===guest?'en':'ru',grip=p.getByRole('separator')
await p.locator('[data-poi="0,1"]').waitFor()
await p.setViewportSize({width:320,height:640})
await tab(p,'chat');await wait(450)
const snap=async key=>{
await wait(320)
const panel=await p.locator('.side-panel').boundingBox()
const rect=await grip.boundingBox()
const ax=(await (await p.context().newCDPSession(p)).send('Accessibility.getFullAXTree')).nodes.find(n=>n.role?.value==='separator')
log(tag,lang,key,await grip.getAttribute('aria-valuenow'),panel.height,rect.y+rect.height/2,ax?.value?.value,ax?.properties?.filter(x=>x.name.startsWith('value')).map(x=>[x.name,x.value.value]))
await p.screenshot({path:'../techv3/'+tag+lang+'-'+key+'.png'})
}
if(tag.startsWith('turn')) {await p.setViewportSize({width:844,height:390});await wait(400)}
await snap('init')
await p.locator('[role=tab][aria-selected=true]').focus();await p.keyboard.press('Tab');await p.keyboard.press('Tab');console.log(lang,await p.locator(':focus').ariaSnapshot())
for(const [i,key] of (tag==='turnup'?['ArrowUp','ArrowDown']:['ArrowDown','ArrowUp']).entries()){
await p.keyboard.press(key)
await snap(i+key)
}
}))
}finally{await browser.close();await server.close()}
