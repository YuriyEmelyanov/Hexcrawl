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
const base=!!process.env.VTT_DIST_DIR, tag=base?'base':'new'
for(const p of [guest,other,master])p.setDefaultTimeout(5000)
for(const [p,lang] of [[guest,'en'],[other,'ru']]){
const poi=p.locator('[data-poi="0,1"]')
await poi.waitFor()
const session=await p.context().newCDPSession(p)
const ax=async()=> (await session.send('Accessibility.getFullAXTree')).nodes.filter(n=>!n.ignored&&['image','button','tab'].includes(n.role?.value)).map(n=>[n.role.value,n.name?.value,n.description?.value])
log(tag,lang,await ax())
for(const [width,height] of [[1363,936],[320,640]]){
await p.setViewportSize({width,height})
await poi.press('Enter')
await p.locator('#personal-note').waitFor()
const map=()=>p.locator('svg[role=img]').first().getAttribute('viewBox')
const before=await map()
const chat=p.locator('[data-vtt-tab=chat]'), dice=p.locator('[data-vtt-dice-toggle]')
await chat.press('Enter')
await chat.press('Tab'); log(lang,width,'tab',await focus(p))
await dice.press('Space');await dice.press('Tab');await p.keyboard.press('Tab');await p.keyboard.press('Escape')
log(lang,width,'escape',await focus(p),await dice.getAttribute('aria-expanded'))
await p.keyboard.press('Shift+Tab');log(lang,width,'back',await focus(p))
await p.keyboard.press('ArrowRight');log(lang,width,'next',await focus(p),before,await map())
await p.screenshot({path:'../recheck557/focus-'+lang+width+'.png'})
}}
}finally{await browser.close();await server.close()}
