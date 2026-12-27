import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from '../hc557-live/test/browser/vtt-loopback-fixture.mjs';
import {chooseVttStart} from '../hc557-live/test/browser/vtt-start.mjs';
import {clickVttNeighbor} from '../hc557-live/test/browser/vtt-movement.mjs';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback = createVttLoopbackFixture();
const origin = server.resolvedUrls.local[0];
const fixture = JSON.parse(await readFile(new URL('../hc557-live/test/fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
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
for(const [lang,p] of [['en',guest],['ru',other]]) {
 const poi=p.locator('[data-poi="0,1"][role=button]')
 await poi.waitFor()
 await p.waitForTimeout(1400)
 await p.waitForTimeout(300)
 await poi.focus()
 const c=await p.context().newCDPSession(p)
 const {nodes}=await c.send('Accessibility.getFullAXTree')
 const name=await poi.getAttribute('aria-label')
 const pair=nodes.filter(n=>n.name?.value===name&&!n.ignored)
 console.log(JSON.stringify({lang,version:browser.version(),dom:await poi.evaluate(e=>e.outerHTML),pair,duplicate:pair.some(n=>n.role.value==='image'&&pair.some(b=>b.nodeId===n.parentId&&b.role.value==='button'))}))
 await p.screenshot({path:'../check557-touch/fixed/'+lang+'-focus.jpg'})
 await poi.press('Enter')
 await p.waitForTimeout(300)
 await p.screenshot({path:'../check557-touch/fixed/'+lang+'-note.jpg'})
}
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r))}
