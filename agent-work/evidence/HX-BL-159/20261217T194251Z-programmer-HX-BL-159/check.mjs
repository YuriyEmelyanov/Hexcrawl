import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from '../hc557-lang/test/browser/vtt-loopback-fixture.mjs';
import {chooseVttStart} from '../hc557-lang/test/browser/vtt-start.mjs';
import {clickVttNeighbor} from '../hc557-lang/test/browser/vtt-movement.mjs';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback = createVttLoopbackFixture();
const origin = server.resolvedUrls.local[0];
const fixture = JSON.parse(await readFile(new URL('../hc557-lang/test/fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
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
  for (const page of [master,guest,other]) page.setDefaultTimeout(125000);
  await master.goto(origin+"?lang="+process.env.HOST_LANG);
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
await guest.goto(english.href); const russian=new URL(invite);russian.searchParams.set('lang','ru');await other.goto(russian.href)
const log=(...v)=>console.log(JSON.stringify(v)),wait=ms=>guest.waitForTimeout(ms),btn=(p,name)=>p.getByRole('button',{name,exact:true}),focus=p=>p.evaluate(()=>[document.activeElement.tagName,document.activeElement.id,document.activeElement.getAttribute('aria-label')])
const base=!!process.env.VTT_DIST_DIR, tag=base?'base':'new'
for(const p of [guest,other,master])p.setDefaultTimeout(25000)
for(const [p,lang] of [[guest,'en'],[other,'ru']]){
const poi=p.locator('[data-poi="0,1"]')
await poi.waitFor()
const session=await p.context().newCDPSession(p)
const ax=async()=> (await session.send('Accessibility.getFullAXTree')).nodes.filter(n=>!n.ignored&&['image','button','tab'].includes(n.role?.value)).map(n=>[n.role.value,n.name?.value,n.description?.value])
const title=lang==='en'?'Monastery':'Монастырь'
assert.equal(await poi.getAttribute('aria-label'),title)
await tab(p,'chat'); await poi.press('Enter')
await p.locator('#personal-note:focus').waitFor()
assert.equal(await p.locator('#point-title').textContent(), title)
const buttons=(await ax()).filter(([role,name])=>role==='button' && name===title)
assert.equal(buttons.length,1)
await p.screenshot({path:'../langproof/'+process.env.HOST_LANG+'-'+lang+'.jpg',quality:75})
log(process.env.HOST_LANG,lang,title,'button and note verified')

}
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r))}
