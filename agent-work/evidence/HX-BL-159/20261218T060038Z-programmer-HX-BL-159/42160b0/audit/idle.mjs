import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from '../app/test/browser/vtt-loopback-fixture.mjs';
import {chooseVttStart} from '../app/test/browser/vtt-start.mjs';
import {clickVttNeighbor} from '../app/test/browser/vtt-movement.mjs';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback = createVttLoopbackFixture();
const origin = server.resolvedUrls.local[0];
const fixture = JSON.parse(await readFile(new URL('../app/test/fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
fixture.ui.selectedHex = {q:0,r:1};
const tab = (page, name) => page.locator(`[role=tab][data-vtt-tab="${name}"]`).click();
async function openPage(viewport, hasTouch = false) {
  const context = await browser.newContext({viewport,hasTouch,isMobile:hasTouch});
  await loopback.attach(context);
  return context.newPage();
}
try {
  const [master, guest, other] = await Promise.all([
    openPage({width:1363,height:936}),openPage({width:390,height:844},true),openPage({width:320,height:640},true)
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
await guest.goto(english.href);await other.goto(invite);await tab(master,'chat')
console.log(browser.version())
for(const [p,lang] of [[guest,'en'],[other,'ru']]){
const set=async(width,height)=>{await p.setViewportSize({width,height});await p.waitForTimeout(250)}
await set(320,640)
await p.locator('[data-poi="0,1"]').press('Enter')
await p.locator('#personal-note').waitFor()
for(let i=0;i<5;i++){
 await tab(p,'hexcrawl');await tab(p,'chat');
 for(let delay of [0,100,400,500]){
 await p.waitForTimeout(delay);
 const data=await p.evaluate(()=>{const send=document.querySelector('.vtt-chat [data-message] button'),r=send.getBoundingClientRect();return [r.bottom,r.bottom<=innerHeight,send.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),document.querySelector('.side-panel').scrollTop]})
 console.log(lang,i,delay,...data);
 if(delay===500)await p.screenshot({path:'../qa/final/idle-'+lang+'.jpg'});
 }
}
}
}finally{await browser.close();await server.close()}
