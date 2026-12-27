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
  return {layout:[innerWidth,innerHeight],visual:[v.width,v.height,v.offsetTop],field:point(el),save:point(document.querySelector('#save-assigned-hero')),focus:document.activeElement===el,draft:el.value};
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
  await tab(gm,'characters').click();
  const panel=gm.locator('[data-vtt-section=heroes]');
  await panel.getByRole('button',{name:hero,exact:true}).click();
  const me=panel.locator('.vtt-crow-sheet');
  if(!await me.evaluate(x=>x.open))await me.locator('summary').click();
  const observer=panel.getByLabel(/^(Заметки|Notes)$/,{exact:true});
  for(const kind of ['layout','visual-offset','landscape']){
    await p.setViewportSize({width:320,height:760});await rec(p,note,{reset:true});
    await p.getByRole('button',{name:/^(К карте|Back to map)$/}).tap();
    await tab(p,'hexcrawl').waitFor();
    await map.press('ArrowRight');
    await sleep(220);
    const initial=await map.getAttribute('viewBox');
    const scale=value=>{const [x,y,w,h]=value.trim().split(/\s+/).map(Number);return [x+w/2,y+h/2,w];};
    const same=(a,b)=>a.every((x,i)=>Math.abs(x-b[i])<0.00001);
    const selected=await p.locator('[data-selected-hex]').first().getAttribute('data-selected-hex',{timeout:1000}).catch(()=>null);
    await tab(p,'characters').tap();await show(p);

    await note.tap();await p.keyboard.press('Control+A');
    const draft='Gate receipt '+lang+' '+kind+' '+Array.from({length:8},(_,i)=>'word'+i).join(' ');
    await p.keyboard.type(draft);
    await p.evaluate(()=>{window.__gateCommits=[];document.addEventListener('submit',e=>{if(e.target.id==='assigned-hero-form')window.__gateCommits.push(e.target.id);},{capture:true,once:true});});
    await sleep(180);
    const before=await rec(p,note);out('before',{scenario:kind,lang,...before});
    if(kind==='layout')await p.setViewportSize({width:320,height:486});
    if(kind==='landscape')await p.setViewportSize({width:700,height:350});
    if(kind==='visual-offset')await rec(p,note,{height:486,offsetTop:54});
    await sleep(220);
    const after=await rec(p,note);out('reduced',{scenario:kind,lang,...after});
    check(after.focus&&after.draft===draft,lang+' '+kind+' focus or draft changed');
    check(after.field.inside&&after.field.hit,lang+' '+kind+' field center is inaccessible');
    check(after.save.inside&&after.save.hit,lang+' '+kind+' Save center is inaccessible');
    await p.screenshot({path:'gate-'+lang+'-'+kind+'.png'});
    if(after.save.inside&&after.save.hit){
      await p.touchscreen.tap(after.save.x,after.save.y);
      check(await polling(async()=>await observer.inputValue()===draft,lang+' '+kind+' saved value on master'),lang+' '+kind+' touch save was not observed on master');
      const submissions=await p.evaluate(()=>window.__gateCommits.length);out('submit',{scenario:kind,lang,submissions,observedOnMaster:await observer.inputValue()===draft});
      check(submissions===1,lang+' '+kind+' expected exactly one form submit');
    }else{
      // Continue independent cases, do not mistake locator autoscroll for a gate pass.
      await rec(p,note,{reset:true});await p.setViewportSize({width:320,height:760});
      await p.locator('#save-assigned-hero').tap();
      check(await polling(async()=>await observer.inputValue()===draft,lang+' '+kind+' save retry on master'),lang+' could not save during fallback');
    }
    await rec(p,note,{reset:true});await p.setViewportSize({width:320,height:760});
    assert.equal(await p.locator('#assigned-heroes [aria-pressed=true]').textContent(),hero);
    await p.getByRole('button',{name:/^(К карте|Back to map)$/}).tap();
    const immediate=await map.getAttribute('viewBox');
    await sleep(250);
    const actual=await map.getAttribute('viewBox');
    out('camera',{scenario:kind,lang,initial,immediate,actual,normalizedBefore:scale(initial),normalizedAfter:scale(actual)});
    check(same(scale(actual),scale(initial)),lang+' '+kind+' restored map center/scale differs');
    if(selected!==null){const found=await p.locator('[data-selected-hex]').first().getAttribute('data-selected-hex',{timeout:1000}).catch(()=>null);check(found===selected,lang+' '+kind+' selected map hex differs');}
    await p.reload();await tab(p,'characters').tap();
    await p.locator('#assigned-heroes').getByRole('button',{name:hero,exact:true}).tap();await show(p);
    const persisted=await note.inputValue()===draft;out('reconnect',{scenario:kind,lang,persisted});check(persisted,lang+' '+kind+' note missing after reconnect');
   }
  await gc.close();
 }
 out('result',{failures});assert.deepEqual(failures,[]);
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r));}
