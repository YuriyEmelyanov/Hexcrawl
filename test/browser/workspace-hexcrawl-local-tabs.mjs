import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';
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
const local=(page,key)=>page.locator(`[data-hexcrawl-local-tab="${key}"]`);
async function verifyLocal(page,mode,width){
 await page.setViewportSize({width,height:width<500?844:936});
 const buttons=panel(page,'hexcrawl').locator('.hexcrawl-local-tabs > button');
 assert.deepEqual(await buttons.evaluateAll(els=>els.map(e=>e.dataset.hexcrawlLocalTab)),mode==='crows'?['roles','encounters','movement','visibility','camp']:['movement','visibility']);
 const fits=await buttons.evaluateAll(els=>els.map(e=>{const b=e.getBoundingClientRect(),r=e.parentElement.getBoundingClientRect();return b.left>=r.left-.5&&b.right<=r.right+.5&&e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));}));
 assert(fits.every(Boolean),JSON.stringify({mode,width,fits}));
 const dir=process.env.WORLD_EXPEDITION_EVIDENCE??'/tmp/hexcrawl-local-tabs';await mkdir(dir,{recursive:true});await page.screenshot({path:join(dir,mode+'-'+width+'.png')});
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
   await select(gm,'hexcrawl');await local(gm,'movement').waitFor();
   assert.equal(await local(gm,'movement').getAttribute('aria-pressed'),'true');
   for(const width of [320,390,1363])await verifyLocal(gm,mode,width);
   assert.equal(await panel(gm,'hexcrawl').locator('[data-vtt-section=movement] h3').count(),0);
   const marker=await gm.locator('[data-vtt-party]').getAttribute('data-vtt-party');
   await gm.locator('[data-vtt-relocate]').click();await gm.locator('polygon.hex[data-hex-key="1,0"]').first().click();
   await gm.locator('[data-vtt-relocation-target="1,0"]').waitFor({state:'attached'});
   await local(gm,'visibility').click();assert.equal(await gm.locator('[data-vtt-relocate-confirm]').count(),0);
   await local(gm,'movement').click();assert.equal(await gm.locator('[data-vtt-relocate-confirm]').isVisible(),true);
   await gm.locator('[data-vtt-relocate-cancel]').click();assert.equal(await gm.locator('[data-vtt-party]').getAttribute('data-vtt-party'),marker);
   await local(gm,'visibility').click();assert.equal(await gm.locator('[data-vtt-section=visibility] summary').count(),0);
   await gm.locator('[data-vtt-visibility-select]').click();await gm.locator('polygon.hex[data-hex-key="1,0"]').first().click();
   await gm.locator('[data-vtt-selection-count]').filter({hasText:'1'}).waitFor();
   await local(gm,'movement').click();await local(gm,'visibility').click();assert.equal(await gm.locator('[data-vtt-visibility-select]').getAttribute('aria-pressed'),'true');
   await gm.locator('[data-vtt-visibility-dock-toggle]').click();assert.equal(await gm.locator('[data-vtt-player-view]:visible').count(),1);
   await gm.getByRole('button',{name:'Управлять из панели',exact:true}).click();assert.equal(await gm.locator('[data-vtt-player-view]:visible').count(),1);
   await gm.locator('[data-vtt-player-view]').click();assert.equal(await gm.locator('[data-vtt-player-view]').getAttribute('aria-pressed'),'true');
   await gm.locator('[data-vtt-player-view]').click();assert.equal(await gm.locator('[data-vtt-player-view]').getAttribute('aria-pressed'),'false');
   await select(gm,'settings');const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));invite.searchParams.set('lang','en');await guest.goto(invite.href);
   await guest.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
   await select(guest,'hexcrawl');assert.equal(await guest.locator('[data-vtt-visibility-select],[data-vtt-relocate]').count(),0);
   await select(gm,'hexcrawl');await local(gm,'visibility').click();
   await clickVttNeighbor(guest,0);await gm.locator('[data-vtt-confirm]').waitFor();assert.equal(await local(gm,'movement').getAttribute('aria-pressed'),'true');
   await local(gm,'visibility').click();assert.equal(await local(gm,'movement').locator('.hexcrawl-pending-dot').count(),1);
   await local(gm,'movement').click();assert.equal(await gm.locator('[data-vtt-confirm]').isVisible(),true);
   await panel(gm,'hexcrawl').getByRole('button',{name:'Отменить ход',exact:true}).click();await gm.locator('[data-vtt-confirm]').waitFor({state:'detached'});
   console.log(mode,'tabs 320/390/1363, actual relocation & visibility selection retained, dock singleton, preview return, guest proposal brought to movement and cancel.');
  }finally{await gmContext.close();await guestContext.close()}
 }
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r))}
