import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';
const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback=createVttLoopbackFixture();
const contexts=await Promise.all([browser.newContext({viewport:{width:1363,height:936}}),browser.newContext({viewport:{width:1363,height:936}}),browser.newContext({viewport:{width:390,height:844},hasTouch:true})]);
await Promise.all(contexts.map(c=>loopback.attach(c)));
const [gm,guest,other]=await Promise.all(contexts.map(c=>c.newPage()));
for(const page of [gm,guest,other])page.setDefaultTimeout(18000);
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`);
const cave=guest.locator('#map [data-poi] image[href$="/cave.svg"]');
const home=guest.locator('#map [data-poi] image[href$="/village.svg"]');
const pos=()=>guest.locator('#position').evaluate(e=>e.value);
const otherHome=other.locator('#map [data-poi] image[href$="/village.svg"]');
const otherCave=other.locator('#map [data-poi] image[href$="/cave.svg"]');
try{
 const file=regionFixture();file.ui.crowsEnabled=process.argv.includes('--crows')||process.env.CONNECTED_OVERVIEW_CROWS==='1';file.ui.selectedHex={q:0,r:0};
 file.map.regions[0].hexes=[0,1,2,3,4,5].map(q=>({q,r:0}));
 file.map.regions[0].heightLevel=1;file.map.regions[0].biomeId='open_plains';
 file.map.regions[0].pointsOfInterest=[{q:0,r:0},{q:3,r:0}];file.map.regions[0].pointOfInterestKinds={'0,0':'village','3,0':'cave'};
 file.map.regions[1].hexes=[{q:6,r:0}];file.map.regions[1].centerHex={q:6,r:0};file.map.regions[1].anchorHex={q:6,r:0};
 file.map.biomeOverrideByHexKey={};file.map.roads=[];file.map.rivers=[];file.map.poiDiscovery={'poi:1:3,0':'exploration'};
 await gm.goto(new URL('/?lang=ru',server.resolvedUrls.local[0]).href);
 await gm.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
 await gm.locator('input[type=file]').first().setInputFiles({name:'connected-overview.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
 await gm.locator('[data-selected-hex="0,0"]').waitFor({state:'attached'});
 await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm);
 await tab(gm,'settings').click();
 const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
 await Promise.all([guest.goto(invite.href),other.goto(invite.href)]);
 await Promise.all([guest,other].map(page=>page.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'})));
 await Promise.all([home.waitFor(),otherHome.waitFor()]);assert.equal(await cave.count(),0);assert.equal(await otherCave.count(),0);
 await tab(gm,'world').click();
 await gm.locator('[data-vtt-visibility-dock-toggle]').click();
 // The default mode selects the actual icon directly; no object list.
 assert.equal(await gm.locator('[data-vtt-visibility-layer=objects]').getAttribute('aria-pressed'),'true');
 assert.equal(await gm.locator('[data-vtt-visibility-object]').count(),0);
 // A known point remains known if its discovery rule changes, including
 // a pinned point. Only explicit Hide withdraws it from the guests.
 const selectHome=async()=>{
   await gm.waitForFunction(()=>document.querySelector('[data-vtt-selection-count]')?.textContent==='Выбрано: 0');
   const marker=gm.locator('[data-engraved-poi="0,0"]');
   const bounds=await marker.locator('circle').boundingBox();assert.ok(bounds);
   await gm.mouse.click(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
   await gm.locator(`[data-vtt-selected="${await marker.getAttribute('data-vtt-poi-target')}"]`).waitFor({state:'attached'});
 };
 const mode=key=>gm.locator(`[data-vtt-poi-discovery] [data-vtt-discovery-mode="${key}"]`).last();
 await selectHome();
 await mode('interaction').click();
 await mode('interaction').and(gm.locator('[aria-pressed=true]')).waitFor();
 await Promise.all([home.waitFor(),otherHome.waitFor()]);
 await gm.locator('[data-vtt-visibility-pin]').click();
 await selectHome();
 await mode('exploration').click();await mode('exploration').and(gm.locator('[aria-pressed=true]')).waitFor();
 await mode('interaction').click();await mode('interaction').and(gm.locator('[aria-pressed=true]')).waitFor();
 await Promise.all([home.waitFor(),otherHome.waitFor()]);
 await gm.locator('[data-vtt-visibility-hide]').click();
 await Promise.all([home.waitFor({state:'detached'}),otherHome.waitFor({state:'detached'})]);
 await guest.reload();await guest.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
 assert.equal(await home.count(),0);
 await selectHome();await mode('passage').click();await mode('passage').and(gm.locator('[aria-pressed=true]')).waitFor();
 await gm.locator('.vtt-visibility-dock').getByRole('button',{name:'Авто',exact:true}).click();
 await Promise.all([home.waitFor(),otherHome.waitFor()]);
 const marker=gm.locator('[data-engraved-poi="3,0"]');
 const point=marker.locator('circle');
 const pointKey=await marker.getAttribute('data-vtt-poi-target');
 const bounds=await point.boundingBox();assert.ok(bounds);
 await gm.mouse.click(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
 await gm.locator(`[data-vtt-selected="${pointKey}"]`).waitFor({state:'attached'});
 assert.equal(await gm.locator('[data-vtt-selection-count]').innerText(),'Выбрано: 1');
 const discovery=gm.locator('[data-vtt-poi-discovery]').filter({has:gm.locator('[data-vtt-discovery-mode=exploration]')}).last();
 await discovery.locator('[data-vtt-discovery-mode=exploration][aria-pressed=true]').waitFor();
 await discovery.locator('[data-vtt-discovery-mode=interaction]').click();
 await discovery.locator('[data-vtt-discovery-mode=interaction][aria-pressed=true]').waitFor();
 assert.equal(await cave.count(),0);assert.equal(await otherCave.count(),0);
 await discovery.locator('[data-vtt-discovery-mode=exploration]').click();
 await discovery.locator('[data-vtt-discovery-mode=exploration][aria-pressed=true]').waitFor();
 assert.equal(await guest.locator('[data-vtt-poi-discovery]').count(),0);
 await gm.locator('[data-vtt-visibility-show]').click();
 await Promise.all([cave.waitFor(),home.waitFor(),otherCave.waitFor(),otherHome.waitFor()]);
 await gm.locator('[data-vtt-visibility-dock-toggle]').click();
 await tab(gm,'hexcrawl').click();await tab(guest,'hexcrawl').click();
 for(let step=1;step<=3;step++){
  console.log("Propose east",step);
  await clickVttNeighbor(guest,0);
  await guest.locator("[data-proposal]").first().waitFor({state:"attached"});
  if(step===1){
    const cancel=guest.locator('#cancel');
    await cancel.waitFor();
    assert.equal(await other.locator('#cancel').isVisible(),false);
    await cancel.click();
    await guest.locator('[data-proposal]').first().waitFor({state:'detached'});
    await gm.getByRole('button',{name:/Подтвердить ход|Confirm move/}).waitFor({state:'hidden'});
    assert.equal(await pos(),'0,0');
    await clickVttNeighbor(guest,0);
    await guest.locator('[data-proposal]').first().waitFor({state:'attached'});
  }
  await gm.getByRole('button',{name:/Подтвердить ход|Confirm move/}).click();
  await gm.locator(`[data-vtt-party="${step},0"]`).waitFor();
  await guest.locator("[data-proposal]").first().waitFor({state:"detached"});
  await other.locator("[data-proposal]").first().waitFor({state:"detached"});
  if(step<3){await Promise.all([home,cave,otherHome,otherCave].map(p=>p.waitFor({state:'detached'})));assert.equal(await pos(),'0,0');
    if(step===1){
      const actual=await gm.locator('[data-vtt-party]').boundingBox();
      await gm.locator('[data-vtt-visibility-dock-toggle]').click();
      await gm.locator('[data-vtt-player-view]').click();
      await gm.locator('[data-vtt-player-projection="ready"]').waitFor();
      const perceived=await gm.locator('[data-vtt-player-projection] [data-party]').boundingBox();
      assert.ok(actual&&perceived);
      assert.ok(Math.hypot((actual.x+actual.width/2)-(perceived.x+perceived.width/2),(actual.y+actual.height/2)-(perceived.y+perceived.height/2))<4,'master preview anchors the guest-relative fragment at the actual position');
      await gm.locator('[data-vtt-player-view]').click();
      await gm.locator('[data-vtt-visibility-dock-toggle]').click();
    }
  }
  else {await Promise.all([cave,home,otherCave,otherHome].map(p=>p.waitFor()));assert.equal(await pos(),'3,0');}
 }
 await Promise.all([guest.reload(),other.reload()]);await Promise.all([home,cave,otherHome,otherCave].map(p=>p.waitFor()));
 console.log(file.ui.crowsEnabled?'Crows':'Classic','connected overview: manual cave, off-road disappearance, recognition, two guests and reconnect pass');
 await gm.setViewportSize({width:390,height:844});await gm.locator('[data-vtt-visibility-dock-toggle]').click();
 const dock=gm.locator('[data-vtt-visibility-dock]');
 const dockBounds=await dock.boundingBox();assert.ok(dockBounds&&dockBounds.height<90&&dockBounds.width<=390,'compact toolbar stays within phone viewport');
 assert.equal(await dock.locator('select,input[type=checkbox]').count(),0);
 const mobileMarker=gm.locator('[data-engraved-poi="3,0"]');
 const mobileBounds=await mobileMarker.locator('circle').boundingBox();assert.ok(mobileBounds);
 await gm.mouse.click(mobileBounds.x+mobileBounds.width/2,mobileBounds.y+mobileBounds.height/2);
 await gm.locator(`[data-vtt-selected="${pointKey}"]`).waitFor({state:'attached'});
 const selectionBounds=await dock.boundingBox();assert.ok(selectionBounds&&selectionBounds.height<130,'selection actions do not cover the map');
 await gm.screenshot({path:'/tmp/overview-mobile.png'});
 await guest.setViewportSize({width:390,height:844});await guest.screenshot({path:'/tmp/overview-guest.png'});
 }catch(error){
 console.error('GM discovery controls',await gm.locator('[data-vtt-poi-discovery]').evaluateAll(nodes=>nodes.map(node=>({text:node.textContent,buttons:[...node.querySelectorAll('button')].map(b=>({mode:b.dataset.vttDiscoveryMode,pressed:b.getAttribute('aria-pressed'),disabled:b.disabled}))}))).catch(()=>[]));
 console.error('Selection',await gm.locator('[data-vtt-selection-count]').textContent().catch(()=>null));
 await gm.screenshot({path:'/tmp/poi-acceptance-failure.png'}).catch(()=>{});
 throw error;
}finally{await Promise.all(contexts.map(c=>c.close()));await browser.close();await new Promise(r=>server.httpServer.close(r))}
