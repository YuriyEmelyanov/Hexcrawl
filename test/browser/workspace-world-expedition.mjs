import {openHexcrawlTab} from './hexcrawl-tabs.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart, waitVttResume} from './vtt-start.mjs';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`);
const panel=(page,key)=>page.locator(`#vtt-panel-${key}`);
const select=async(page,key)=>{await tab(page,key).click();await panel(page,key).waitFor();};
const icon=async(page,key)=>{const entry=tab(page,key);return await entry.locator('img').count()?entry.locator('img').getAttribute('src'):entry.locator('path').getAttribute('d');};
const rail=page=>page.locator('.vtt-panel-header button:visible');
async function verifyRail(page,lang){
 assert.deepEqual(await page.locator('[data-vtt-tab]').evaluateAll(tabs=>tabs.map(t=>t.dataset.vttTab)),['world','hexcrawl','battle','chat','characters','reference','settings']);
 assert.equal(await tab(page,'world').getAttribute('title'),lang==='ru'?'Мир':'World');
 assert.equal(await tab(page,'hexcrawl').getAttribute('title'),lang==='ru'?'Гекскроул':'Hexcrawl');
 assert.notEqual(await icon(page,'world'),await icon(page,'hexcrawl'));
 assert.equal(await rail(page).count(),8);
 assert.deepEqual(await rail(page).evaluateAll(els=>els.map(e=>{const b=e.getBoundingClientRect();return b.x>=0&&b.right<=innerWidth+.5&&e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));})),Array(8).fill(true));
}
try{
 for(const mode of ['classic','crows']){
  const loopback=createVttLoopbackFixture();
  const gmContext=await browser.newContext({viewport:{width:1363,height:936}});
  const guestContext=await browser.newContext({viewport:{width:320,height:844},hasTouch:true});
  await Promise.all([gmContext,guestContext].map(c=>loopback.attach(c)));
  const [gm,guest]=await Promise.all([gmContext,guestContext].map(c=>c.newPage()));
  for(const p of [gm,guest])p.setDefaultTimeout(20000);
  try{
   const file=regionFixture();file.ui.crowsEnabled=mode==='crows';
   await gm.goto(new URL('/?lang=ru',server.resolvedUrls.local[0]).href);
   await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
   await gm.locator('input[type=file]').first().setInputFiles({name:'world-expedition.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
   await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
   const editorIcon=await icon(gm,'hexcrawl');
   await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm);
   await verifyRail(gm,'ru');assert.equal(await icon(gm,'world'),editorIcon);
   await gm.evaluate(()=>{window.worldTestMap=document.querySelector('.map-stage>svg');});
   const marker=await gm.locator('[data-vtt-party]').getAttribute('data-vtt-party');
   await select(gm,'world');
   assert.equal(await panel(gm,'world').locator('[data-vtt-map-inspector]').isVisible(),true);
   assert.equal(await panel(gm,'world').locator('[data-vtt-visibility-select]').count(),0);
   assert.ok(await panel(gm,'world').locator('[data-vtt-area-visibility]:visible').count()>0,'World retains direct entity visibility controls');
   assert.equal(await panel(gm,'world').locator('[data-vtt-section=movement]').count(),0);
   await gm.locator('[data-vtt-map-detail=battles]').click();
   await panel(gm,'world').locator('[data-battle-world-index] [data-battle-new-scene]').waitFor();
   await select(gm,'battle');
   await panel(gm,'battle').locator('[data-battle-new-scene]').waitFor();
   await select(gm,'hexcrawl');assert.equal(await panel(gm,'hexcrawl').locator('[data-vtt-section=movement]').isVisible(),true);
   assert.equal(await panel(gm,'hexcrawl').locator('[data-vtt-map-inspector],[data-vtt-visibility-select]').count(),0);
   await openHexcrawlTab(gm,'visibility');assert.equal(await panel(gm,'hexcrawl').locator('[data-vtt-visibility-select]').isVisible(),true);
   assert.equal(await panel(gm,'hexcrawl').locator('[data-vtt-section=movement]').count(),0);await openHexcrawlTab(gm,'movement');
   assert.equal(await gm.locator('[data-vtt-party]').getAttribute('data-vtt-party'),marker);
   assert.equal(await gm.evaluate(()=>window.worldTestMap===document.querySelector('.map-stage>svg')),true);
   await select(gm,'settings');
   const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
   invite.searchParams.set('lang','en');await guest.goto(invite.href);
   await guest.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
   await guest.waitForFunction(pos=>document.querySelector('#position')?.value===pos,marker);
   await verifyRail(guest,'en');
   await select(guest,'hexcrawl');assert.equal(await panel(guest,'hexcrawl').locator('#movement').isVisible(),mode==='classic');
   if(mode==='crows'){
    // Crows uses direct-map movement rather than a redundant Route button.
    await select(gm,'hexcrawl');await clickVttNeighbor(guest,0);await gm.locator('[data-vtt-confirm]').waitFor();
    await gm.getByRole('button',{name:'Отменить ход',exact:true}).click();await gm.locator('[data-vtt-confirm]').waitFor({state:'detached'});
   }
   assert.equal(await panel(guest,'hexcrawl').locator('#point-card,#personal-notes').count(),0);
   await select(guest,'world');assert.equal(await panel(guest,'world').locator('#movement').count(),0);
   assert.equal(await panel(guest,'world').locator('#point-card,#personal-notes').count(),2);
   assert.equal(await guest.locator('[data-vtt-map-inspector],[data-vtt-visibility-select]').count(),0);
   await guest.reload();await tab(guest,'world').and(guest.locator('[aria-selected=true]')).waitFor();
   await guest.waitForFunction(pos=>document.querySelector('#position')?.value===pos,marker);
   await select(gm,'world');await gm.reload();await waitVttResume(gm,'world');
   assert.equal(await gm.locator('[data-vtt-party]').getAttribute('data-vtt-party'),marker);
   await guest.waitForFunction(pos=>document.querySelector('#position')?.value===pos,marker);
   await gm.setViewportSize({width:320,height:844});await verifyRail(gm,'ru');
   const dir=process.env.WORLD_EXPEDITION_EVIDENCE;
   if(dir){await mkdir(dir,{recursive:true});await gm.screenshot({path:join(dir,mode+'-world-mobile.png')});await guest.screenshot({path:join(dir,mode+'-guest-world-mobile.png')});}
   await select(gm,'hexcrawl');await select(guest,'hexcrawl');
   if(dir){await gm.screenshot({path:join(dir,mode+'-hexcrawl-mobile.png')});}
   console.log(mode,'world/expedition partition, distinct icons, 320px hit targets, same map and room across tabs and reload, guest privacy pass');
  }finally{await gmContext.close();await guestContext.close()}
 }
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r))}
