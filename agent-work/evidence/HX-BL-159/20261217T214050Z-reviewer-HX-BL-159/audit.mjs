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
await poi.press('Enter');await wait(250);log('Enter/map',lang,await focus(p),await p.locator('#personal-note').isVisible())
await p.locator('[role=tab][aria-selected=true]').press('ArrowRight')
await wait(120)
log('ArrowRight',await focus(p))
await poi.press('Enter');await wait(200);log('Enter/chat',lang,await focus(p),await p.locator('#personal-note').isVisible())
await tab(p,'chat')
const dice=p.locator('[data-vtt-dice-toggle]')
await dice.press('Space')
const region=p.locator('[data-vtt-dice-tray], [role=region]').first()
log('Space',await dice.getAttribute('aria-expanded'),await p.locator('[role=tab][aria-selected=true]').allTextContents())
await dice.press('Tab');await p.keyboard.press('Tab'); log('Tab',await focus(p)); await p.keyboard.press('Escape');log('Escape',await focus(p),await dice.getAttribute('aria-expanded'))
if(await dice.getAttribute('aria-expanded')==='true')await dice.click()
const msg=p.getByRole('textbox',{name:lang==='en'?'Message':'Сообщение',exact:true})
await p.setViewportSize({width:320,height:640})
await msg.fill('wasd '+lang)
await p.setViewportSize({width:320,height:320});await wait(300)
const bounds=()=>msg.evaluate(e=>{const r=e.getBoundingClientRect(),s=e.closest('.side-panel').getBoundingClientRect();return [r.y,r.bottom,s.y,s.bottom,document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===e,document.activeElement===e]})
log(lang,'short',await bounds());await p.screenshot({path:'../recheck557/'+tag+lang+'short.png'})
await msg.press('Enter');await wait(250)
await p.setViewportSize({width:320,height:640}); await dice.click();await msg.fill('test2');await p.setViewportSize({width:320,height:320});await wait(300)
log(lang,'short dice',await bounds());await p.screenshot({path:'../recheck557/'+tag+lang+'shortdice.png'})
await dice.click();await msg.fill('')
for(const [width,height] of [[1363,936],[936,1363],[768,1024],[1024,768],[390,844],[844,390],[320,640]]){
await p.setViewportSize({width,height});await wait(140)
log(lang,width,await p.evaluate(()=>[...document.querySelectorAll('[role=tab],[data-vtt-dice-toggle],.side-panel,svg[role=img]')].map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})))
await p.screenshot({path:'../recheck557/'+tag+lang+width+'.jpg',quality:65})
}
if(!base){
const grip=p.getByRole('separator'),toggle=p.locator('.side-panel-toggle')
for(const key of ['Home','End','ArrowDown','ArrowDown','ArrowDown','ArrowDown','ArrowDown','ArrowDown','ArrowDown','ArrowDown','Home']){
await grip.press(key);await wait(70); log(lang,'resize',key,await grip.getAttribute('aria-valuenow'),await p.locator('.side-panel').evaluate(e=>e.clientHeight))
}
await p.setViewportSize({width:1363,height:936});await wait(200)
const r=await toggle.boundingBox()
await p.mouse.move(r.x+15,r.y+15);await p.mouse.down();await p.mouse.move(1250,r.y+15,{steps:10});await p.mouse.up()
await wait(220);log('dock',lang,await p.locator('.side-panel').boundingBox(),await toggle.getAttribute('aria-label'))
for(let i=0;i<2;i++){if(p===guest)await toggle.tap();else await toggle.click();await wait(180);log('toggle',lang,await toggle.getAttribute('aria-expanded'),await toggle.getAttribute('aria-label'))}
}
await p.setViewportSize({width:1100,height:800})
}
await master.getByRole('button',{name:/^Date:/}).click();await btn(master,'Day +').click();await btn(master,'Save').press('Enter');await wait(700);log('Save',await focus(master))
if(base)process.exitCode=0
else{
await tab(guest,'characters');await tab(other,'characters')
const name='Miro'+'А'.repeat(39)
await btn(guest,'Создать героя').click();await guest.getByRole('textbox',{name:'Имя',exact:true}).fill(name);await btn(guest,'Создать героя').click();await btn(guest,name).waitFor()
const id=(await other.getByRole('tabpanel').innerText()).match(/Игрок \d+/)[0]
await tab(master,'characters');await master.getByText('Player assignments',{exact:true}).click()
await master.getByRole('combobox',{name:'Player',exact:true}).selectOption({label:id})
const check=master.getByRole('checkbox',{name:/Miro/})
log('before',await btn(other,name).count());await check.check();await btn(other,name).click()
const save=btn(other,'Сохранить героя')
log('assigned',await save.isEnabled())
await other.getByRole('textbox',{name:'Описание'}).fill('test-access');await save.click();await wait(1000)
await check.uncheck();await wait(1300)
log('revoked',await btn(other,name).count(),await save.count(),await btn(guest,name).count(),await other.evaluate(()=>[...document.querySelectorAll('[title],[aria-label]')].filter(e=>/test-access/.test(e.title+e.getAttribute('aria-label'))).length))
}
}finally{await browser.close();await server.close()}
