import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback = createVttLoopbackFixture();
const origin = server.resolvedUrls.local[0];
const fixture = JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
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
 await guest.goto(english.href)
 for(const [p,query,draft] of [[master,'пещера','вижу вход'],[guest,'cave','near gate']]){
 await tab(p,'chat')
 const input=p.locator('.vtt-chat [name=message]'), search=p.locator('.vtt-chat input[type=search]')
 await input.fill(draft)
 await search.fill(query)
 await p.evaluate(()=>{window.keys=[];document.addEventListener("keydown",e=>window.keys.push([e.key,e.repeat,e.target.tagName]),true)})
 await p.keyboard.down("Enter");await p.keyboard.down("Enter");await p.keyboard.up("Enter");console.log(await p.evaluate(()=>window.keys));assert.equal(await input.inputValue(),draft)
 await tab(p,'characters')
 await tab(p,'chat')
 await input.waitFor()
 console.log(p.viewportSize(),await search.inputValue(),await input.inputValue(),await p.evaluate(()=>document.activeElement.id))
 }
}finally{await browser.close();await server.close()}
