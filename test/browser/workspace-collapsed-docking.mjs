import {uploadEditorMap} from './editor-tabs.mjs';
import {chooseVttStart} from './vtt-start.mjs';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback=createVttLoopbackFixture(),origin=server.resolvedUrls.local[0];
const fixture=JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
fixture.ui.selectedHex={q:0,r:1};
const root=p=>p.locator('[data-workspace-panel]');
const toggle=p=>p.locator('.side-panel-toggle');
const rail=p=>p.locator('.vtt-panel-header');
const tab=(p,name)=>p.locator(`[role=tab][data-vtt-tab="${name}"]`).click();
const map=p=>p.locator('.map-viewport');
const settle=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const open=async()=>{const context=await browser.newContext({viewport:{width:1363,height:936}});await loopback.attach(context);return context.newPage();};
const check=async(p,side,expanded=false)=>{
 assert.equal(await root(p).getAttribute('data-panel-side'),side);
 assert.equal(await toggle(p).getAttribute('aria-expanded'),String(expanded));
 if(!expanded){
  assert.ok(await root(p).evaluate(el=>el.classList.contains('is-panel-collapsed')));
  const box=await rail(p).boundingBox(),bounds=await root(p).boundingBox();
  assert.ok(Math.abs((side==='left'?box.x-bounds.x:box.x+box.width-bounds.x-bounds.width))<3,'collapsed rail at requested edge');
 }
};
async function drag(p,side,{cancel=false,expanded=false,fromHeader=false}={}){
 const before=await root(p).getAttribute('data-panel-side'),start=await (fromHeader?rail(p):toggle(p)).boundingBox();
 const railBefore=await rail(p).boundingBox(),mapBefore=await map(p).boundingBox();
 const x=start.x+start.width/2,y=fromHeader?start.y+3:start.y+start.height/2;
 await p.mouse.move(x,y);await p.mouse.down();
 await p.mouse.move(p.viewportSize().width*(side==='right'?.72:.28),y,{steps:10});
 assert.equal(await root(p).getAttribute('data-dock-target'),side);
 assert.equal(await root(p).getAttribute('data-panel-side'),before,'side only commits on drop');
 const moved=await rail(p).boundingBox();
 assert.ok(Math.abs(moved.x-railBefore.x)>200,'visible rail follows the pointer');
 assert.deepEqual(await map(p).boundingBox(),mapBefore,'preview does not move the map');
 if(!expanded){
  const preview=await root(p).evaluate(e=>{const style=getComputedStyle(e,'::after');return [parseFloat(style.width),parseFloat(style.height)]});
  assert.ok(Math.abs(preview[0]-railBefore.width)<1&&Math.abs(preview[1]-railBefore.height)<1,'drop highlight matches the collapsed rail, not full panel');
 }
 if(process.env.WORKSPACE_PANEL_EVIDENCE&&!expanded){
  await mkdir(process.env.WORKSPACE_PANEL_EVIDENCE,{recursive:true});
  await p.screenshot({path:join(process.env.WORKSPACE_PANEL_EVIDENCE,'collapsed-drag-preview-'+side+'.png')});
 }
 if(cancel)await p.keyboard.press('Escape');
 await p.mouse.up();await settle(p);
 assert.equal(await root(p).getAttribute('data-dock-target'),null);
 assert.equal(await root(p).evaluate(e=>e.style.getPropertyValue('--panel-dx')),'');
 await check(p,cancel?before:side,expanded);
}
async function collapsedScenario(p,label){
 const start=await root(p).getAttribute('data-panel-side'),opposite=start==='left'?'right':'left';
 if(await toggle(p).getAttribute('aria-expanded')==='true')await toggle(p).click();
 await check(p,start);
 await drag(p,opposite,{cancel:true});
 await drag(p,opposite);
 await drag(p,start,{fromHeader:true});
 await drag(p,opposite);
 await toggle(p).click();await check(p,opposite,true);
 await drag(p,start,{expanded:true});
 await toggle(p).click();await drag(p,opposite);
 console.log(label,'collapsed left/right drag, rail preview, escape, no accidental expansion and ordinary click pass; persisted side',opposite);
 return opposite;
}
try{
 const gm=await open(),guest=await open();
 for(const p of [gm,guest])p.setDefaultTimeout(20000);
 await gm.goto(origin);await gm.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
 await uploadEditorMap(gm,{name:'collapsed-dock.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await gm.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
 const editorSide=await collapsedScenario(gm,'Editor');
 await gm.reload();await toggle(gm).waitFor();await check(gm,editorSide);
 // Ensure the same actual map-to-game action, with the collapsed dock preserved.
 await gm.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
 await uploadEditorMap(gm,{name:'collapsed-dock.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await gm.locator('.vtt-preview-entry__actions > button').first().click();
 await gm.locator('[data-vtt-map-edit]').waitFor();assert.equal(await root(gm).getAttribute('data-panel-side'),editorSide);
 await tab(gm,'hexcrawl');await chooseVttStart(gm);
 await gm.locator('[data-vtt-party="0,1"]').waitFor({state:'attached'});
 await tab(gm,'settings');await gm.locator('#vtt-settings-player-assignment').waitFor();
 const invite=await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
 await guest.goto(invite);await tab(guest,'characters');
 await guest.locator('#hero-player-name').filter({hasText:/^(Вы: |You: ).+/}).waitFor({state:'attached'});
 const gmSide=await collapsedScenario(gm,'GM');
 const guestSide=await collapsedScenario(guest,'Guest');
 await guest.reload();await guest.locator('#hero-player-name').filter({hasText:/^(Вы: |You: ).+/}).waitFor({state:'attached'});await check(guest,guestSide);
 await gm.reload();await toggle(gm).waitFor();await check(gm,gmSide);
 // Small screen has bottom dock only. A horizontal drag cannot change saved side.
 await guest.setViewportSize({width:390,height:844});await settle(guest);
 const before=await root(guest).getAttribute('data-panel-side'),box=await toggle(guest).boundingBox();
 await guest.mouse.move(box.x+box.width/2,box.y+box.height/2);await guest.mouse.down();
 await guest.mouse.move(350,box.y+box.height/2,{steps:6});await guest.mouse.up();
 assert.equal(await root(guest).getAttribute('data-panel-side'),before);
 assert.equal(await root(guest).getAttribute('data-dock-target'),null);
 if(await toggle(guest).getAttribute('aria-expanded')==='false')await toggle(guest).click();
 assert.equal(await toggle(guest).getAttribute('aria-expanded'),'true');
 console.log('Reload editor/GM/guest persisted collapsed state and side; mobile bottom dock still works.');
} finally{await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));}
