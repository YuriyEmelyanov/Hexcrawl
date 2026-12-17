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
await tab(p,'chat')
const field=p.locator('.vtt-chat [name=message]'),dice=p.locator('[data-vtt-dice-toggle]')
const vv=async y=>{await p.evaluate(y=>{const v=visualViewport;for(const [k,val] of Object.entries({offsetTop:y,height:320})){if(y!==null)Object.defineProperty(v,k,{configurable:true,value:val});else delete v[k]}for(const e of ['resize','scroll'])v.dispatchEvent(new Event(e))},y);await p.waitForTimeout(250)}
for(const open of [false,true]){
if(open)await dice.tap()
for(const model of ['a','b','c','d']){
const id=lang+Number(open)+model
const state=async stage=>{const data=await p.evaluate(()=>{const v=visualViewport,b=v.offsetTop+v.height
const box=q=>{const e=document.querySelector(q),r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {r:[r.left,r.top,r.right,r.bottom],hit:e.contains(document.elementFromPoint(x,y)),visible:r.top>=v.offsetTop&&r.bottom<=b&&r.left>=0&&r.right<=v.width,x,y}}
return {size:[innerWidth,innerHeight,v.offsetTop,b,v.scale],field:box('.vtt-chat [name=message]'),send:box('.vtt-chat [data-message] button'),focus:document.activeElement.name,len:document.querySelector('.vtt-chat [name=message]').value.length,dice:document.querySelector('[data-vtt-dice-toggle]').ariaExpanded,max:document.querySelector('.side-panel').scrollHeight-document.querySelector('.side-panel').clientHeight,scroll:document.querySelector('.side-panel').scrollTop,map:document.querySelector('svg[role=img]').getAttribute('viewBox')}})
console.log(JSON.stringify({id,stage,...data}));await p.screenshot({path:'../recheck557/edge-'+id+stage+'.jpg',quality:80,...(data.size[2]?{clip:{x:0,y:data.size[2],width:320,height:320}}:{})});return data}
await state('before')
await field.tap();const value=id+' '+('wasd абвг '.repeat(30))+'end'
await p.keyboard.insertText(value)
if(model==='landscape'){await set(640,320);await state('turned');await set(640,190)}
else if(model!=='layout')await vv(({a:0,b:100,c:310,d:320})[model])
else await set(320,320)
let d=await state('reduced')
assert.equal(await field.inputValue(),value)
if(d.send.visible&&d.send.hit){const start=Date.now();await p.touchscreen.tap(d.send.x,d.send.y)
const msg=master.locator('.vtt-chat li').filter({hasText:id})
await msg.first().waitFor({timeout:3500}).catch(()=>{});const ms=Date.now()-start;await p.waitForTimeout(450);console.log(id,'delivery',await msg.count(),ms,'ms',await field.inputValue()==='')}
if(model!=='layout')await vv(null)
await set(320,640);await state('restored')
if(await field.inputValue())await field.fill('')
}
}
await dice.tap();await p.locator('[role=tab]').first().tap()
console.log(lang,await p.locator('[role=tabpanel]:visible').allTextContents().then(x=>x.join('').slice(0,200)))
await p.screenshot({path:'../recheck557/edge-'+lang+'return.jpg'})
}
}finally{await browser.close();await server.close()}
