import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {mkdir} from 'node:fs/promises';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback=createVttLoopbackFixture();
const gmContext=await browser.newContext({viewport:{width:1363,height:936}});
const guestContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
await Promise.all([gmContext,guestContext].map(c=>loopback.attach(c)));
const [gm,guest]=await Promise.all([gmContext,guestContext].map(c=>c.newPage()));
const keys=['world','hexcrawl','battle','chat','characters','reference','settings'];
const list=p=>p.locator('.vtt-tab-bar');
const tab=(p,key)=>list(p).locator('[data-vtt-tab="'+key+'"]');
const screenshot=async(p,name)=>{
 if(!process.env.TAB_SCREENSHOT_DIR)return;
 await mkdir(process.env.TAB_SCREENSHOT_DIR,{recursive:true});
 await p.screenshot({path:process.env.TAB_SCREENSHOT_DIR+'/'+name+'.png'});
};
async function assertIcons(page){
 await page.waitForFunction(()=>[...document.querySelectorAll('.vtt-tab-bar [role=tab]')].every(b=>{
  const i=b.querySelector('img');return i?.complete&&i.naturalWidth===96&&i.naturalHeight===96;
 }));
 const data=await list(page).locator('[role=tab]').evaluateAll(tabs=>tabs.map(b=>{
  const i=b.querySelector('img'),r=i.getBoundingClientRect(),br=b.getBoundingClientRect();
  return {key:b.dataset.vttTab,src:i.getAttribute('src'),alt:i.alt,hidden:i.getAttribute('aria-hidden'),name:b.getAttribute('aria-label'),title:b.title,w:r.width,h:r.height,buttonWidth:br.width,visible:b.contains(document.elementFromPoint(br.x+br.width/2,br.y+br.height/2)),style:getComputedStyle(b).backgroundColor};
 }));
 assert.deepEqual(data.map(x=>x.key),keys);
 for(const d of data){
  assert.equal(d.src,'/workspace/'+d.key+(['world','settings'].includes(d.key)?'.webp':'.svg'));
  assert.equal(d.alt,'');assert.equal(d.hidden,'true');assert.equal(d.name,d.title);assert.ok(d.name);
  assert.ok(d.w>=28&&d.w<=34&&d.w<=d.buttonWidth-1&&d.h>=30&&d.h<=34,JSON.stringify(d));assert.ok(d.visible,JSON.stringify(d));
 }
 return data;
}
try{
 for(const p of [gm,guest])p.setDefaultTimeout(20000);
 await gm.goto(new URL('/?lang=ru',server.resolvedUrls.local[0]).href);
 await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 const editorIcons=await list(gm).locator('img').evaluateAll(images=>images.map(i=>i.getAttribute('src')));
 assert.deepEqual(editorIcons,['/workspace/generation.webp','/workspace/settings.webp']);
 await gm.locator('input[type=file]').first().setInputFiles({name:'world.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(regionFixture()))});
 await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
 await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm);
 await tab(gm,'settings').click();
 const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));invite.searchParams.set('lang','en');
 await guest.goto(invite.href);
 await tab(guest,'world').click();
 await guest.locator('.vtt-tab-bar [data-vtt-tab=world][aria-selected=true]').waitFor();
 for(const [role,p,viewport] of [['gm',gm,{width:1363,height:936}],['guest',guest,{width:390,height:844}],['gm',gm,{width:390,height:844}],['guest',guest,{width:1363,height:936}],['gm',gm,{width:320,height:844}],['guest',guest,{width:320,height:844}]]){
  await p.setViewportSize(viewport);
  for(const key of keys){
   await tab(p,key).click();
   await tab(p,key).and(p.locator('[aria-selected=true]')).waitFor();
   const data=await assertIcons(p);
   assert.notEqual(data.find(d=>d.key===key).style,data.find(d=>d.key!==key).style,'selected background contrasts');
  }
  await tab(p,'battle').click();
  await screenshot(p,role+'-'+viewport.width+'-battle');
  await p.locator('.side-panel-toggle').click();
  assert.equal(await p.locator('.side-panel-toggle').getAttribute('aria-expanded'),'false');
  await assertIcons(p);
  await screenshot(p,role+'-'+viewport.width+'-collapsed');
  await p.locator('.side-panel-toggle').click();
 }
 console.log('OSR tabs: seven loaded images in GM and player rails; 34px artwork (scaled only to stay inside the narrow button), accessible names, seven native selections, contrasting active state and collapse on desktop/mobile.');
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r));}
