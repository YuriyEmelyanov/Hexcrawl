import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';


const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback = createVttLoopbackFixture();
const origin = server.resolvedUrls.local[0];
const fixture = JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
fixture.ui.selectedHex = {q:0,r:1};
const toggle = page => page.locator(".side-panel-toggle");
const root = page => page.locator('[data-workspace-panel]');
async function dragPanel(page, side) {
  const box = await (toggle(page)).boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(page.viewportSize().width * (side === 'right' ? .64 : .36),y,{steps:10});
  assert.equal(await root(page).getAttribute('data-dock-target'),side);
  await page.mouse.up();
  assert.equal(await root(page).getAttribute('data-dock-target'),null);
  assert.equal(await root(page).getAttribute('data-panel-side'),side);
  assert.equal(await toggle(page).getAttribute('aria-expanded'),'true');
}
const tab = (page, name) => page.locator(`[role=tab][data-vtt-tab="${name}"]`).click();
const supplies = page => page.locator('[data-inventory-holder="shared"]');
const personal = page => page.locator('[data-inventory-holder]:not([data-inventory-holder="shared"])');
const item = (holder, name) => holder.locator('[data-inventory-entry]').filter({hasText:name});
const amount = (holder, name, value) => item(holder, name).locator('.vtt-inventory__quantity')
  .getByText(String(value), {exact:true}).waitFor();
const send = form => form.getByRole('button', {name:/^(Сохранить|Save)$/}).click();
async function createHero(guest, name) {
  await tab(guest, 'characters');
  await guest.locator('#hero-player-name').waitFor();
  await guest.locator('#create-assigned-hero').click();
  await guest.locator('#assigned-hero-name').fill(name);
  await guest.locator('#save-assigned-hero').click();
  await guest.locator('#assigned-heroes').getByRole('button', {name, exact:true}).waitFor();
  await personal(guest).getByText(name, {exact:false}).first().waitFor();
}

async function addItem(holder, name, quantity) {
  await holder.getByRole('button', {name:/^(Добавить|Add)$/}).click();
  const form = holder.locator('[data-inventory-action="inventory-add"]');
  await form.getByRole('textbox').fill(name);
  await form.getByRole('spinbutton').fill(String(quantity));
  await send(form);
}
const seen=l=>l.evaluate(e=>{
 const b=e.getBoundingClientRect()
 return e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
})
const results={}
await Promise.all([false,true].map(async mobile=>{for(const ru of [true,false]){
 const key=(mobile?'phone':'pc')+(ru?'-ru':'-en'),r=results[key]={}
 const viewport=mobile?{width:390,height:844}:{width:1363,height:936}
 async function open(){
  const c=await browser.newContext({viewport,hasTouch:mobile})
  await loopback.attach(c,{simulateRtc:true})
  const p=await c.newPage();p.setDefaultTimeout(8500);return p
 }
 const act=l=>mobile?l.tap():l.click()
 const launch=async p=>{
  await p.goto(origin);await p.locator('.controls--transfer > button:not([disabled])').first().waitFor()
  if(ru)await act(p.locator('.language-toggle'))
 }
 const a=await open()
 try{
  await launch(a)
  r.locale=await a.locator('.language-toggle').innerText()
  await act(a.locator('polygon.hex.candidate').first())
  const cells=a.locator('polygon.hex[data-hex-key]:not(.candidate)')
  await cells.first().waitFor({timeout:15000});r.generated=await cells.count()
  const menu=a.locator('details.export-menu')
  await act(menu.locator('summary'))
  const [file]=await Promise.all([a.waitForEvent('download'),act(menu.locator('[data-export="map"]'))])
  const fresh=await open();await launch(fresh);await fresh.locator('input[type=file]').first().setInputFiles(await file.path())
  await fresh.locator('polygon.hex[data-hex-key]:not(.candidate)').first().waitFor()
  r.reopened=await fresh.locator('polygon.hex[data-hex-key]:not(.candidate)').count()
  await fresh.context().close()
 }catch(e){console.error(key,e.message.slice(0,320))}
 await a.context().close()
 const p=await open()
 try{
 await launch(p)
 await p.locator('input[type=file]').first().setInputFiles({name:'map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))})
 const selected=k=>p.locator('[data-selected-hex="'+k+'"]').waitFor({state:'attached'})
 await selected('0,1')
 const hex=k=>p.locator('polygon.hex[data-hex-key="'+k+'"]:not(.candidate)').first()
 const info=p.locator('.info-block--hex').first()
 const old=await info.textContent()
 await act(hex('0,0'));await selected('0,0')
 await p.waitForTimeout(600);r.coords=await info.locator("p").filter({hasText:"0/0"}).first().boundingBox();r.info=[old!==await info.textContent(),await seen(info.locator('p').filter({hasText:'0/0'}).first()),(await info.innerText()).slice(-180)]
 r.surface=await seen(info.locator('.direct-line').filter({hasText:/Поверхность|Surface/}).first());await p.screenshot({path:'/tmp/info-'+key+'.jpg'})
 
 r.map=await p.evaluate(()=>{
 const box=e=>e.getBoundingClientRect(), within=e=>{const b=box(e);return b.left>=0&&b.top>=0&&b.right<=innerWidth&&b.bottom<=innerHeight}
 const list=s=>Array.from(document.querySelectorAll(s)).filter(within)
 const area=box(document.querySelector('.map-viewport'))
 return {riverWidths:[...new Set(list('.river-polyline').map(e=>e.getAttribute('stroke-width')))],roads:list('[data-road-id]').length,poi:[...new Set(list('[data-engraved-poi]').map(e=>e.getAttribute('data-legend-label')))],area:area.width*area.height/innerWidth/innerHeight}
 })
 const line=info.locator('.direct-line').filter({hasText:/Поверхность|Surface/}).first()
 await line.scrollIntoViewIfNeeded();r.detail=[await seen(line),await line.innerText(),await info.innerText()]
 await act(hex('0,1'));await selected('0,1')
 if(!mobile){await dragPanel(p,'right');r.panel=true;await dragPanel(p,'left')}
 const entry=p.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/})
 r.entry=await entry.innerText()
 await act(entry)
 const pick=p.locator('[data-vtt-start-pick]')
 r.pick=await pick.isVisible()
 if(r.pick)await act(pick)
 await p.locator('[data-vtt-start] [role=status]').waitFor()
 await act(hex('0,1'));await act(p.locator('[data-vtt-start-confirm]'))
 const party=k=>p.locator('[data-vtt-party="'+k+'"]').waitFor({state:'attached'})
 await party('0,1');r.start=3+Number(r.pick)
 const move=p.locator('[data-vtt-movement]')
 r.enable=await move.getAttribute('aria-pressed')!=='true'
 if(r.enable)await act(move)
 await act(hex('0,0'));await act(p.locator('[data-vtt-confirm]'))
 await party('0,0');r.move=2+Number(r.enable)
 
 await p.waitForTimeout(700)
 const marker=p.locator('[data-vtt-party]').first()
 const center=async l=>{const b=await l.boundingBox();return [b.x+b.width/2,b.y+b.height/2,b.width]}
 r.marker=[await center(marker),await center(hex('0,0')),await marker.getAttribute('stroke')]
 const state=async()=>[await center(marker),await p.locator('.map-stage > svg').first().evaluate(s=>s.style.transform),await marker.getAttribute('data-vtt-party')]
 r.before=await state()
 r.linkText=await p.locator('[data-vtt-tab="settings"]').getAttribute('aria-label')
 await p.screenshot({path:'/tmp/party-'+key+'.png'})
 await tab(p,'reference'); await act(p.locator('.vtt-reference-library > details > summary').first());await act(p.locator('.vtt-reference-library > details > details > summary').first());r.book=(await p.locator('#vtt-panel-reference').innerText()).slice(0,200)
 await tab(p,'hexcrawl');await p.waitForTimeout(450);r.after=await state()
 r.tabs=await p.locator('[data-vtt-tab]').evaluateAll(ls=>ls.map(e=>[e.dataset.vttTab,e.ariaLabel,e.title,e.innerText,e.querySelector('svg')?.innerHTML]))
 if(mobile){
 r.rotate=[]
 for(const v of [{width:844,height:390},viewport]){
 await p.setViewportSize(v);await p.waitForTimeout(350)
 r.rotate.push([await seen(move),await seen(hex('0,1')),await p.evaluate(()=>document.documentElement.scrollWidth),await p.locator('[data-vtt-party]').first().getAttribute('data-vtt-party')])
 }}

 await tab(p,'settings')
 const invite=await p.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href')
 const g=await open();await g.goto(invite)
 await g.locator('[data-vtt-tab]').first().waitFor()
 await g.locator('#map polygon[data-cell]').first().waitFor()
 await g.screenshot({path:'/tmp/guest-'+key+'.png'})
 r.guest=[await g.locator('[data-party]').count(),await g.locator('#map polygon[data-cell]').count(),await p.locator('polygon.hex[data-hex-key]:not(.candidate)').count()]
 await createHero(g,'Мира');await addItem(personal(g),'Ration',1)
 await amount(personal(g),'Ration',1)
 await tab(p,'hexcrawl')
 try{
 const reach=async sel=>{
   for(let i=0;i<60;i++){
    if(await p.locator(sel+':focus').count())return i
    await p.keyboard.press('Tab')
   }
   throw Error('Tab '+sel)
 }
 const steps=await reach('[data-vtt-tab]')
 await p.keyboard.press('Home');await p.keyboard.press('ArrowRight')
 const input='[data-message] input[name=message]'
 await p.locator(input).waitFor()
 const more=await reach(input)
 await p.keyboard.type('Camp')
 r.input=[await seen(p.locator(input)),await seen(p.locator('[data-message] button'))]
 r.typed=await p.locator(input).inputValue();r.enabled=await p.locator('[data-message] button').isEnabled();await p.keyboard.press('Enter')
 await p.locator('ol > li').filter({hasText:/Camp/i}).first().waitFor()
 r.keyboard=[steps,more,true]
 }catch(e){console.error(key,e.message.slice(0,200))}
 await tab(p,'characters')
 await p.locator('[data-vtt-section="heroes"]').getByRole('button',{name:'Мира',exact:true}).click()
 await amount(personal(p),'Ration',1)
 const src=item(personal(p),'Ration'),dst=supplies(p)
 await p.waitForTimeout(300)
 if(mobile)await dst.evaluate(e=>e.scrollIntoView({block:"center"}))
 await p.waitForTimeout(300)
 r.transfer=[await seen(src),await seen(dst),await src.innerText(),await g.locator('#create-assigned-hero').innerText()]
 if(r.transfer[0]&&r.transfer[1]){
 const center=async l=>{const b=await l.boundingBox();return {x:b.x+b.width/2,y:b.y+b.height/2}}
 const from=await center(src),to=await center(dst)
 if(mobile){
 const c=await p.context().newCDPSession(p)
 for(const [type,touchPoints] of [['touchStart',[from]],['touchMove',[to]],['touchEnd',[]]])
 await c.send('Input.dispatchTouchEvent',{type,touchPoints})
 }else await src.dragTo(dst)
 await p.waitForTimeout(400)
 r.dragged=await item(dst,'Ration').count()>0
 if(!r.dragged){
 await act(src.getByRole('button',{name:/^(Передать|Transfer)$/}))
 const form=personal(p).locator('[data-inventory-action="inventory-transfer"]')
 const select=form.getByRole('combobox')
 r.recipient=await select.inputValue()==='shared'
 if(!r.recipient)await select.selectOption('shared')
 await send(form);await amount(supplies(g),'Ration',1)
 r.sent=true
 try{
 const supply=supplies(p)
 await act(item(supply,'Ration').getByRole('button',{name:/^(Передать|Transfer)$/}))
 const back=supply.locator('[data-inventory-action="inventory-transfer"]')
 const id=await personal(p).getAttribute('data-inventory-holder')
 await back.getByRole('combobox').selectOption(id)
 await send(back);await amount(personal(p),'Ration',1);await amount(supply,'Ration',0);r.received=true
 await act(item(personal(p),'Ration').filter({has:p.locator('.vtt-inventory__quantity').getByText('1',{exact:true})}).getByRole('button',{name:/^(Списать|Spend)$/}))
 await send(personal(p).locator('[data-inventory-action="inventory-spend"]'))
 await amount(personal(g),'Ration',0);r.consumed=true
 await tab(p,'hexcrawl');if(await move.getAttribute('aria-pressed')!=='true')await act(move)
 await act(hex('0,1'));await act(p.locator('[data-vtt-confirm]'));await party('0,1');r.resumed=true
 }catch(e){console.error(key,e.message.slice(0,240))}
 }}
 await g.context().close()
 }catch(e){console.error(key,e.stack.slice(0,550));await p.screenshot({path:'/tmp/'+key+'.jpg'})}
 console.error(key,JSON.stringify({...r,tabs:null,info:r.info?.slice(0,2)}))
 await p.context().close()
}
}))
console.log(JSON.stringify({version:browser.version(),results},null,2))
await browser.close();await server.close()
