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
await Promise.all([guest,other].map(p=>p.locator('[data-poi="0,1"]').waitFor()));guest.setDefaultTimeout(4500);other.setDefaultTimeout(4500)
await tab(guest,'characters');await tab(other,'characters')
for(let i=0;i<12;i++){const name="Hero #"+i+"Я".repeat(34);await btn(guest,"Create hero").click();await guest.getByRole("textbox",{name:"Name",exact:true}).fill(name);await btn(guest,"Create hero").click();await btn(guest,name).waitFor();log("created",i)}
const name='Miro'+'А'.repeat(39)
await btn(guest,'Create hero').click();await guest.getByRole('textbox',{name:'Name',exact:true}).fill(name);await btn(guest,'Create hero').click();await btn(guest,name).waitFor()
const id=(await other.getByRole('tabpanel').innerText()).match(/Игрок \d+/)[0]
await tab(master,'characters');await master.getByText('Player assignments',{exact:true}).click()
await master.getByRole('combobox',{name:'Player',exact:true}).selectOption({label:id})
const check=master.getByRole('checkbox',{name:/Miro/})
log('before',await btn(other,name).count());await check.check();await btn(other,name).click()
const save=btn(other,'Сохранить героя')
log('assigned',await save.isEnabled())
await other.getByRole('textbox',{name:'Описание'}).fill('test-access');await save.click();await wait(1000)
await check.uncheck();await wait(1300)
await guest.screenshot({path:"../tech/long.jpg"});await other.screenshot({path:"../tech/revoked.jpg"});assert.equal(await btn(other,name).count(),0);assert.equal(await save.count(),0);assert.equal(await btn(guest,name).count(),1)
log('revoked',await btn(other,name).count(),await save.count(),await btn(guest,name).count(),await other.evaluate(()=>[...document.querySelectorAll('[title],[aria-label]')].filter(e=>/test-access/.test(e.title+e.getAttribute('aria-label'))).length))
}finally{await browser.close();await server.close()}
