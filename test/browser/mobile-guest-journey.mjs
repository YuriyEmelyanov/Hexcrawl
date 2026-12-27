import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {chooseVttStart} from './vtt-start.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const fixture=JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url)));
fixture.ui.selectedHex={q:0,r:1};
const tab=(page,name)=>page.locator(`[role=tab][data-vtt-tab="${name}"]`);
const party=(page,key)=>page.locator(`[data-vtt-party="${key}"]`).or(page.locator("#position").filter({hasText:key}));
const form='.vtt-chat [data-message]';
async function touch(page,loc,stage,{settle=0}={}) {
  await loc.waitFor({state:'attached'});
  const inspect=()=>loc.evaluate(el=>{
    const r=el.getBoundingClientRect(),v=window.visualViewport;
    const x=r.x+r.width/2,y=r.y+r.height/2;
    return {x,y,top:document.elementFromPoint(x,y)?.outerHTML?.slice(0,200),hit:el.contains(document.elementFromPoint(x,y)),
      fully:r.left>=0&&r.right<=innerWidth&&r.top>=(v?.offsetTop||0)&&r.bottom<=(v?.offsetTop||0)+(v?.height||innerHeight)};
  });
  let p=await inspect();
  // Opening Dice can reveal its top in the sidebar's next animation frame.
  // Wait only for a real tap target, without scrolling or forcing the tap.
  const limit=Date.now()+settle;
  const waiting=settle>0&&!(p.hit&&p.fully);
  while(!(p.hit&&p.fully)&&Date.now()<limit){
    await new Promise(resolve=>setTimeout(resolve,16));
    p=await inspect();
  }
  if(waiting&&p.hit&&p.fully) console.log(stage+' became reachable after layout settled');
  assert.ok(p.hit&&p.fully,`${stage}: not reachable without scroll ${JSON.stringify(p)}`);
  await page.touchscreen.tap(p.x,p.y);
}
try {
 for(const [width,height,lang] of [[390,844,'ru'],[844,390,'en']].filter(([w])=>!process.env.HX_MOBILE_WIDTH||w===Number(process.env.HX_MOBILE_WIDTH))){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
  try {
  const loop=createVttLoopbackFixture(), contexts=[];
  async function page(viewport,hasTouch=false){const context=await browser.newContext({viewport,hasTouch});contexts.push(context);await loop.attach(context);return context.newPage();}
  const [master,guest,other]=await Promise.all([page({width:1363,height:936}),page({width,height},true),page({width:1200,height:900})]);
  for(const p of [master,guest,other])p.setDefaultTimeout(20000);
  await master.goto(server.resolvedUrls.local[0]);
  const files=tab(master,'generation');
  const transfer=master.locator(':is(.startup-load-map,.controls--transfer > button):not([disabled])').first();
  await files.or(transfer).filter({visible:true}).first().waitFor();
  if(await files.isVisible())await files.click();
  await transfer.waitFor();
  await master.locator('input[type=file]').first().setInputFiles({name:'mobile-room.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await master.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  await master.getByRole('button',{name:/^(Гекскроул|Hexcrawl|В игру|Play)$/}).click();
  await chooseVttStart(master);
  await party(master,'0,1').waitFor({state:'attached'});
  await tab(master,'settings').click();
  const link=new URL(await master.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
  link.searchParams.set('lang',lang);
  for (const [label,p] of [['desktop guest',other],['mobile guest',guest]]) {
    await p.goto(link.href);
    try {await party(p,'0,1').waitFor({state:'attached'});}
    catch (e) {
      console.error(label, 'guest room entry failed:', (await p.locator('body').ariaSnapshot()).slice(0,2000));
      throw e;
    }
  }
  for(const p of [master,guest,other]){
    if(p===guest)await touch(guest,tab(guest,'chat'),'guest profile');
    else await tab(p,'chat').click();
    await p.locator('.vtt-chat [data-message]').waitFor({state:'attached'});
    if(p!==master)await p.locator('#vtt-panel-settings [data-profile]:not([hidden])').waitFor({state:'attached'});
  }
  for(let i=0;i<14;i++){
    const text='Préparation de voyage / Подготовка к походу '+i;
    await master.locator(`${form} [name=message]`).fill(text);
    await master.locator(`${form} button`).click();
    await guest.locator('.vtt-chat li').filter({hasText:text}).first().waitFor({state:'attached'});
  }
  await touch(guest,tab(guest,'world'),'map before opening place');
  await touch(guest,guest.locator('[data-poi="0,1"][role=button]'),'open place');
  await guest.locator('#point-title').getByText(lang==='ru'?'Монастырь':'Monastery',{exact:true}).or(guest.locator('#point-title').filter({hasText:lang==='ru'?'Монастырь':'Monastery'})).waitFor();
  assert.equal(await guest.locator('[data-vtt-confirm]').count(),0);
  await touch(guest,tab(guest,'hexcrawl'),'travel');
  assert.equal(await guest.locator('#movement').isVisible(),false,'Hexcrawl tab alone enables movement');
  const neighbor=await guest.locator('[data-room-layer]').evaluate(el=>{const p=new DOMPoint(0,0).matrixTransform(el.getScreenCTM());return {x:p.x,y:p.y,hit:!!document.elementFromPoint(p.x,p.y)?.closest('#map')};});
  assert.ok(neighbor.hit, 'adjacent hex must be reachable without scrolling: '+JSON.stringify(neighbor));
  const probe=loop.holdNextResponse(f=>f.body && JSON.parse(f.body).kind==='propose-route');
  await guest.touchscreen.tap(neighbor.x,neighbor.y);
  try {assert.equal(await probe.arrived,200,"one map tap produces an accepted proposal");} finally {probe.release()}
  await tab(master,'hexcrawl').click();
  try {await master.locator('[data-vtt-confirm]:enabled').waitFor();} catch(e) {console.log((await guest.locator('body').ariaSnapshot()).slice(-4000),(await master.locator('body').ariaSnapshot()).slice(0,3500));throw e;}
  await party(master,'0,1').waitFor({state:'attached'});
  console.log(`${width}×${height}: invite → place → direct map proposal; master remains at 0,1`);
  for(const p of [master,other])await tab(p,'chat').click();
  await touch(guest,tab(guest,'chat'),'chat');
  const composer=guest.locator(`${form} [name=message]`);
  await composer.fill('Draft before orientation change');
  await guest.setViewportSize({width:height,height:width});
  assert.equal(await composer.inputValue(),'Draft before orientation change');
  await guest.setViewportSize({width,height});
  assert.equal(await composer.inputValue(),'Draft before orientation change');
  for(const variant of ['layout','visual']){
    const message=`Mobile ${lang} ${variant}`;
    await composer.fill(message);
    const reduced=Math.round(height*.57),offset=Math.round(height*.13);
    if(variant==='layout')await guest.setViewportSize({width,height:reduced});
    else await guest.evaluate(({reduced,offset})=>{
      Object.defineProperties(visualViewport,{height:{configurable:true,value:reduced},offsetTop:{configurable:true,value:offset}});
      visualViewport.dispatchEvent(new Event('resize')); visualViewport.dispatchEvent(new Event('scroll'));
    },{reduced,offset});
    await guest.waitForFunction(form=>{
      const f=document.querySelector(form),v=visualViewport;
      return [...f.querySelectorAll('input,button')].every(el=>{const r=el.getBoundingClientRect();return r.top>=v.offsetTop&&r.bottom<=v.offsetTop+v.height&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));});
    },form);
    if(width>height){
      const overlap=await guest.evaluate(()=>{
        const map=document.querySelector('.map-viewport')?.getBoundingClientRect();
        const widget=document.querySelector('.vtt-map-widgets .jr-widget');
        if(!map||!widget||!widget.getClientRects().length)return false;
        return widget.getBoundingClientRect().bottom>map.bottom+.5;
      });
      assert.equal(overlap,false,'compact landscape chat is not under the party shortcut');
    }
    if(width>height){
      // A focused composer must remain tappable if the scrollable sidebar
      // shifts while the short keyboard viewport is open (e.g. scroll
      // anchoring/reading the preceding message). Do not rescue it by
      // scrolling back just before the touch.
      const changed=await guest.locator('.side-panel').evaluate(el=>{
        // Force one realistic late scroll-anchor restoration, exactly the
        // 19px geometric difference seen in the CI failure. The browser
        // viewport remains reduced and the input retains its focus.
        const initial=el.scrollTop,range=el.scrollHeight-el.clientHeight;
        if(initial<19)el.scrollTop=Math.min(range,19);
        const before=el.scrollTop;el.scrollTop=before-19;
        return {initial,before,after:el.scrollTop,range};
      });
      assert.equal(changed.before-changed.after,19,'sidebar can still scroll in short landscape');
      console.log(variant+' keyboard late scroll-anchor shift',changed);
      const history=await guest.evaluate(()=>{const log=document.querySelector('.vtt-chat > ol'),send=document.querySelector('.vtt-chat [data-message]'),s=send.getBoundingClientRect(),r=log.getBoundingClientRect(),side=document.querySelector('.side-panel').getBoundingClientRect();const before=log.scrollTop;log.scrollTop=Math.max(0,before-40);return {scrollBefore:before,scrollAfter:log.scrollTop,log:r.toJSON(),composer:s.toJSON(),sidebar:side.toJSON(),hit:log.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};});
      console.log('keyboard history',JSON.stringify(history));
      assert.ok(history.scrollAfter<history.scrollBefore&&history.hit,'chat messages remain independently scrollable and reachable');
      assert.ok(history.log.bottom<=history.composer.top+.5,'composer does not cover the chat history');
      await guest.screenshot({path:`/tmp/v35-mobile-chat-${variant}.png`});
    }
    await touch(guest,guest.locator(`${form} button`),variant+' send');
    for(const p of [guest,master,other]){const rows=p.locator('.vtt-chat li').filter({hasText:message});await rows.waitFor({state:"attached"});assert.equal(await rows.count(),1);}
    const keyboardMessage=`Keyboard ${lang} ${variant}`;
    await composer.fill(keyboardMessage);
    assert.equal(await composer.evaluate(el=>document.activeElement===el),true,'keyboard focus remains on the composer');
    await composer.press('Enter');
    for(const p of [guest,master,other]){const rows=p.locator('.vtt-chat li').filter({hasText:keyboardMessage});await rows.waitFor({state:'attached'});assert.equal(await rows.count(),1);}
    if(variant==='layout')await guest.setViewportSize({width,height});
    else await guest.evaluate(()=>{delete visualViewport.height;delete visualViewport.offsetTop;visualViewport.dispatchEvent(new Event('resize'));});
    await guest.waitForFunction(form=>!document.querySelector('[data-chat-compact-map]')&&getComputedStyle(document.querySelector(form)).position!=='sticky',form);
  }
  await guest.locator('[data-vtt-dice-host]').locator('[data-die="20"]').scrollIntoViewIfNeeded();
  await touch(guest,guest.getByRole('button',{name:/^(d20|Добавить d20|Add d20)$/}),'d20',{settle:900});
  await guest.locator('[data-vtt-dice-host]').getByRole('button',{name:/^(Бросить|Roll)$/}).scrollIntoViewIfNeeded();
  await touch(guest,guest.locator('[data-vtt-dice-host]').getByRole('button',{name:/^(Бросить|Roll)$/}),'roll',{settle:900});
  await other.locator('.vtt-chat li').filter({hasText:/d20/}).waitFor();
  await tab(master,'hexcrawl').click();
  await master.locator('[data-vtt-confirm]:enabled').click();
  for(const p of [master,guest,other])await party(p,'0,0').waitFor({state:'attached'});
  assert.equal(await master.locator('[data-vtt-confirm]:enabled').count(),0);
  const move=other.locator('.vtt-chat li').filter({hasText:/\(0, 1\) → \(0, 0\)/});
  await move.waitFor({state:'attached'});
  assert.equal(await move.count(),1,'one movement event reached the independent guest');
  await guest.reload();
  await party(guest,'0,0').waitFor({state:'attached'});
  assert.equal(await guest.locator('html').getAttribute('lang'),lang);
  assert.equal(await guest.locator('[data-vtt-confirm]').count(),0);
  await tab(master,'settings').click();
  assert.equal(new URL(await master.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href')).hash,link.hash);
  console.log(`${width}×${height}: both keyboard variants sent once, public dice, one confirmed move, guest reload same room; loopback`);
  for(const ctx of contexts)await ctx.close();
  }finally{await browser.close();}
 }
}finally{await new Promise(r=>server.httpServer.close(r));}
