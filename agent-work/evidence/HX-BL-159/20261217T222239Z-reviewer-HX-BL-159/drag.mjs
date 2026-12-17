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
await tab(master,'chat')
for(const g of [guest,other]) {await g.locator('[data-poi="0,1"]').waitFor(); await g.setViewportSize({width:844,height:390}); await tab(g,'chat')}
for(const n of [0,9]){
for(let i=1;i<=n;i++){await master.getByRole('textbox',{name:'Message'}).fill('March '+i);await master.getByRole('button',{name:'Send',exact:true}).click();await other.getByText('March '+i,{exact:false}).first().waitFor()}
for(const g of [guest,other]){
const sep=g.getByRole('separator'),lang=g===guest?'en':'ru',measure=async s=>{await g.waitForTimeout(300);const b=await sep.boundingBox();console.log(lang,n,s,await sep.getAttribute('aria-valuenow'),b.y,await g.getByRole('listitem').count());await g.screenshot({path:'../techv3/drag'+lang+n+s+'.jpg'});return b}
await sep.press('End');let b=await measure('End')
await g.mouse.move(b.x+b.width/2,b.y+b.height/2);await g.mouse.down();await g.mouse.move(b.x+b.width/2,b.y+b.height/2+74,{steps:10});await g.mouse.up();await measure('drag');await sep.press('Home');await measure('Home')
}}
}finally{await browser.close();await server.close()}
