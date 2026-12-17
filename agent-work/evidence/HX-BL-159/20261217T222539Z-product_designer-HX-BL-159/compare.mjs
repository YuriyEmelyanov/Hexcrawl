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
const tag=process.env.TAG;
const m=master
await m.getByRole("tab",{name:"Characters"}).click()
await m.getByText("Add hero",{exact:true}).click()
await m.getByRole("textbox",{name:"Name",exact:true}).fill("Иван")
await m.getByText("Save hero").click()
await m.getByText("Player assignments").first().click()
for(const label of ["Игрок 1","Игрок 2"]){
await m.getByRole("combobox").selectOption({label});await m.getByRole("checkbox").check()}
await m.getByRole("tab",{name:"Chat"}).click()
await m.getByRole("textbox",{name:"Message"}).fill("Передвижение — идём к мосту?")
await m.getByRole("button",{name:"Send"}).click()
for(const p of [guest,other]){
const touch=p===other;const key=async k=>p.keyboard.press(k)
const hit=async l=>touch?l.tap():l.click()
const shot=async n=>p.screenshot({path:'../viewcrit/'+tag+(touch?'M':'D')+n+'.jpg',quality:85})
const focus=async()=>p.evaluate(()=>[document.activeElement.getAttribute('aria-label'),document.activeElement.textContent.slice(0,12)])
const roll=p.getByRole('button',{name:'Кубики',exact:true})
await shot('start')
const t=Date.now()
await hit(p.getByRole('tab',{name:'Чат'}))
await p.getByText(/идём к мосту/).first().waitFor()
await hit(roll)
console.log(tag,touch,'chat+dice',Date.now()-t)
await shot('dice')
await key('Escape')
console.log('Esc',await focus(),await roll.getAttribute('aria-expanded'))
if(await roll.getAttribute('aria-expanded')==='true')await hit(roll)
await key('Shift+Tab')
await key('ArrowRight')
console.log('right',await focus())
await shot('return')
for(let i=0;i<3;i++){await key('Tab');console.log(i,await focus())}
if((await focus()).includes("Иван")){await key('Enter');console.log('hero',await focus())}
}
}finally{await browser.close();await server.close()}
