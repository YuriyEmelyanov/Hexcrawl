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
  const context = await browser.newContext({viewport,hasTouch,isMobile:hasTouch});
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
await guest.goto(english.href);await other.goto(invite);
for(const page of [guest,other,master])await tab(page,'chat');
const field=guest.locator('.vtt-chat [name=message]'),send=guest.locator('.vtt-chat [data-message] button');
await guest.locator('.vtt-chat [data-profile]').waitFor();
for(const [width,height,small] of [[390,844,490],[320,640,334],[844,390,210]]){
await guest.setViewportSize({width,height});await field.tap();
await guest.setViewportSize({width,height:small});await guest.waitForTimeout(350);
const value='test-'+width;await guest.keyboard.type(value);
const rect=async l=>l.evaluate(el=>{const r=el.getBoundingClientRect();return [r.y,r.bottom,el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))]});
console.log({width,small,field:await rect(field),send:await rect(send),value:await field.inputValue()});
await guest.screenshot({path:'../check557-touch/fixed/'+width+'.jpg'});await send.tap({timeout:3000});await other.locator('.vtt-chat li').filter({hasText:value}).waitFor({timeout:3500});console.log('received',value)
}
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r))}
