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
  const context = await browser.newContext({viewport,hasTouch,isMobile:hasTouch});
  await loopback.attach(context);
  return context.newPage();
}
try {
  const [master, guest, other] = await Promise.all([
    openPage({width:1363,height:936}),openPage({width:1366,height:900}),openPage({width:390,height:844},true)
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
await guest.goto(invite);await other.goto(invite);
const g=guest,m=master,r=(a,name)=>a.getByRole('button',{name,exact:true}),t=(a,name)=>a.getByRole('tab',{name,exact:true}),k=key=>g.keyboard.press(key),tag=process.env.TAG,f=async()=>console.log((await g.locator(':focus').count())?await g.locator(':focus').ariaSnapshot():'no focus'),shot=n=>g.screenshot({path:'../techv3/'+tag+n+'.jpg',quality:86});
await g.getByText('Ход не предложен').waitFor();
await t(m,'Characters').click();await m.waitForTimeout(1000);await r(m,'Add hero').click();await m.waitForTimeout(450);await m.getByRole('textbox',{name:'Name'}).fill('Лев');await m.waitForTimeout(450);await r(m,'Save hero').click();await m.waitForTimeout(700);console.log(await m.getByRole('tabpanel').ariaSnapshot());await m.getByText('Player assignments',{exact:true}).click();
await t(g,'Персонажи').click();const user=(await g.getByText(/^Вы:/).innerText()).split(': ')[1];await m.getByRole('combobox').first().selectOption({label:user});await m.getByRole('checkbox',{name:'Лев'}).check();await r(g,'Лев').waitFor();
await t(g,'Гекскроул').click();
for(let dim of [[1363,936],[390,844],[844,390]]){
await g.setViewportSize({width:dim[0],height:dim[1]});await g.waitForTimeout(300);
let start=Date.now();await t(g,'Чат').click();await r(g,'Кубики').click();console.log(dim,Date.now()-start);await k('Escape');await f();if(await g.getByRole('button',{name:'Добавить d4'}).count())await r(g,'Кубики').click();await k('Shift+Tab');await f();await k('ArrowRight');await f();if(!(await r(g,'Лев').count()))await t(g,'Персонажи').click();
for(let i=0;i<3;i++){await k('Tab');await f()}await k('Enter');await g.waitForTimeout(250);await f();await k('Tab');await f();await t(g,'Чат').click();await g.waitForTimeout(300);if(dim[0]===844){await shot('land');console.log(await g.getByRole('separator').ariaSnapshot());await g.getByRole('separator').focus();await k('Home');await g.waitForTimeout(300);await shot('min')}await t(g,'Гекскроул').click()}
}finally{await browser.close();await server.close()}
