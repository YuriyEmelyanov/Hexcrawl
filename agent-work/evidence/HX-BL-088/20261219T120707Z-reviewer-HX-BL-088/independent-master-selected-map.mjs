import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const origin=server.resolvedUrls.local[0], fixture=regionFixture();
fixture.ui.crowsEnabled=true;
const connect=createVttLoopbackFixture();
const out=(kind,obj)=>console.log(JSON.stringify({kind,...obj}));
const sleep=t=>new Promise(r=>setTimeout(r,t));
const failures=[];
const polling=async (fn,what)=>{for(let i=0;i<60;i++){if(await fn())return true;await sleep(130);}out('timeout',{what});return false;};
const check=(actual,message)=>{if(!actual){failures.push(message);out('failure',{message});}};
const show=async p=>{const edit=p.locator('.vtt-crow-sheet');if(!await edit.evaluate(e=>e.open))await edit.locator('summary').tap();};
const tab=(page,name)=>page.locator('[role=tab][data-vtt-tab="'+name+'"]');
const rec=async (p,note,env)=>note.evaluate((el,e)=>{
  const v=window.visualViewport;
  if(e?.reset){delete v.height;delete v.offsetTop;v.dispatchEvent(new Event('resize'));v.dispatchEvent(new Event('scroll'));}
  if(e?.height){for(const [k,val] of Object.entries(e))Object.defineProperty(v,k,{configurable:true,value:val});v.dispatchEvent(new Event('resize'));v.dispatchEvent(new Event('scroll'));}
  const point=node=>{const r=node.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y);return {x,y,inside:y>=v.offsetTop&&y<=v.offsetTop+v.height&&x>=0&&x<=v.width,hit:node===hit||node.contains(hit)};};
  return {layout:[innerWidth,innerHeight],visual:[v.width,v.height,v.offsetTop],field:point(el),save:point(el.closest('form').querySelector('.controls > button[type=submit]')),focus:document.activeElement===el,draft:el.value};
},env);

try{
 const before=Date.now();
 const mc=await browser.newContext({viewport:{width:1363,height:936}});
 await connect.attach(mc);const gm=await mc.newPage();gm.setDefaultTimeout(20000);
 await gm.goto(origin);await gm.locator('.controls--transfer > button:not([disabled])').waitFor();
 await gm.locator('input[type=file]').first().setInputFiles({name:'review-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
 await gm.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm);
 const launchMs=Date.now()-before;
 await tab(gm,'settings').click();
 const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
 for(const lang of ['ru','en']){
  const gc=await browser.newContext({viewport:{width:320,height:760},hasTouch:true,isMobile:true});
  await connect.attach(gc);const p=await gc.newPage();p.setDefaultTimeout(20000);
  invite.searchParams.set('lang',lang);await p.goto(invite.href);
  await tab(p,'characters').tap();
  const t0=Date.now();await p.getByRole('button',{name:/^(Сгенерировать героя|Generate hero)$/}).tap();
  await p.locator('.crow-position-pack').waitFor();out('generated',{lang,launchMs,scriptHeroMs:Date.now()-t0,positions:await p.locator('.crow-position-pack [data-crow-slot]').count()});
  const hero=await p.locator('#assigned-heroes [aria-pressed=true]').textContent();
  const map=p.locator('#map');
  await show(p);
  const note=p.getByLabel(lang==='ru'?'Заметки':'Notes',{exact:true});
  if((await gm.locator('.language-toggle').textContent()).trim().toLowerCase()!==lang){
    const toggle=gm.locator('.language-toggle');
    if(!await toggle.isVisible())await gm.locator('.header-links-toggle').click();
    await toggle.click();
    await gm.waitForFunction(target=>document.querySelector('.language-toggle').textContent.trim().toLowerCase()===target, lang);
  }
  check((await gm.locator('.language-toggle').textContent()).trim().toLowerCase()===lang,'master browser locale not applied '+lang);
  await tab(gm,'hexcrawl').click();
  const toggle=gm.locator('[data-vtt-visibility-select]');
  if(await toggle.getAttribute('aria-pressed')!=='true')await toggle.click();
  const marker=gm.locator('[data-vtt-selected]').first();
  if(!await marker.count()){
    const hex=gm.locator('polygon.hex[data-hex-key="2,0"]').first();
    const b=await hex.boundingBox();await gm.mouse.click(b.x+b.width/2,b.y+b.height/2);
  }
  await marker.waitFor();
  const selected=await marker.getAttribute('data-vtt-selected');
  await tab(gm,'characters').click();
  const panel=gm.locator('[data-vtt-section=heroes]');
  await panel.getByRole('button',{name:hero,exact:true}).click();
  const me=panel.locator('.vtt-crow-sheet');
  if(!await me.evaluate(x=>x.open))await me.locator('summary').click();
  const observer=panel.getByLabel(lang==='ru'?'Заметки':'Notes',{exact:true});
  const guestNote=p.getByLabel(lang==='ru'?'Заметки':'Notes',{exact:true});
  for(const scenario of ['layout','visual-offset','landscape']){
    await gm.setViewportSize({width:320,height:760});
    await rec(gm,observer,{reset:true});
    await observer.click();
    await gm.keyboard.press('Control+A');
    const draft='Master mobile review '+lang+' '+scenario;
    await gm.keyboard.type(draft);
    if(scenario==='layout') await gm.setViewportSize({width:320,height:486});
    if(scenario==='visual-offset') await rec(gm,observer,{height:486,offsetTop:54});
    if(scenario==='landscape') await gm.setViewportSize({width:700,height:350});
    await sleep(220);
    const after=await rec(gm,observer);out('master-reduced',{scenario,lang,masterLang:(await gm.locator('.language-toggle').textContent()).trim().toLowerCase(),...after});
    check(after.focus&&after.draft===draft,'GM '+lang+' '+scenario+' field lost focus/text');
    check(after.field.inside&&after.field.hit,'GM '+lang+' '+scenario+' field not accessible');
    check(after.save.inside&&after.save.hit,'GM '+lang+' '+scenario+' Save not accessible');
    if(after.save.inside&&after.save.hit){await gm.mouse.click(after.save.x,after.save.y);check(await polling(async()=>await guestNote.inputValue()===draft,'GM save visible on guest'),'GM save not visible on guest');}
    await rec(gm,observer,{reset:true});await gm.setViewportSize({width:1363,height:936});
  }
  await tab(gm,'hexcrawl').click();
  await gm.locator('[data-vtt-selected]').first().waitFor();
  const actual=await gm.locator('[data-vtt-selected]').first().getAttribute('data-vtt-selected');
  out('selected-map-object',{lang,before:selected,after:actual});
  check(selected===actual,'master map selection not preserved across viewport changes '+lang);
  await gc.close();
 }
 out('result',{failures});assert.deepEqual(failures,[]);
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r));}
