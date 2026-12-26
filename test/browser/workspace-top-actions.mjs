import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {chooseVttStart, vttMapRestored} from './vtt-start.mjs';
import {uploadEditorMap} from './editor-tabs.mjs';
import {setWorkspaceLanguage} from './workspace-language.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';

const before=process.env.TOP_ACTIONS_BEFORE;
const evidence=process.env.TOP_ACTIONS_EVIDENCE;
const dist=before||process.env.TOP_ACTIONS_DIST;
const server=await preview({...(dist&&{build:{outDir:dist}}),preview:{host:'127.0.0.1',port:0}});
const fixture=await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url));
const desktop=1363;
const cases=[[320,700,'en'],[390,844,'ru'],[844,390,'en'],[desktop,936,'ru']];
const checks=[];
if(evidence)await mkdir(evidence,{recursive:true});

function check(ok,details) {
 if(!before)assert.ok(ok,details);
 else if(!ok)checks.push(details);
}

async function measure(page,stage,editor) {
 const top=editor&&!before&&await page.locator('.side-panel-toggle').getAttribute('aria-expanded')==='true'?page.locator('.side-panel .workspace-panel-commands'):page.locator('.workspace-top-actions');
 if(editor&&!before&&await page.locator('.side-panel-toggle').getAttribute('aria-expanded')==='true'){
   const first=top.locator('button:visible').first();await first.scrollIntoViewIfNeeded();
 }
 const metrics=await top.evaluate(el=>{
  const measure=selector=>[...el.querySelectorAll(selector)].filter(button=>button.getBoundingClientRect().width>0&&button.getBoundingClientRect().height>0).map(button=>{
   const r=button.getBoundingClientRect();
   const center=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
   return {name:button.getAttribute('aria-label')||button.innerText,eye:button.hasAttribute('data-vtt-visibility-dock-toggle'),x:r.x,y:r.y,w:r.width,h:r.height,
    hit:button.contains(center),within:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight};
  });
  const commands=measure('.workspace-map-commands button,button.direct-mode'), modes=measure('.vtt-preview-entry__actions > button');
  const hits=[...commands,...modes];
  const map=document.querySelector('.map-viewport').getBoundingClientRect();
  const status=[...el.querySelectorAll('[role=status]')].find(node=>/^(Карта игры восстановлена\.|Game map restored\.)$/.test(node.textContent));
  const size=status?.getBoundingClientRect();
  return {commands,modes,rows:[...new Set(hits.map(b=>b.y))],map:{left:map.left,right:map.right},
   restored:status?{w:size.width,h:size.height,role:status.getAttribute('role'),hidden:!!status.closest('[aria-hidden=true]')}:null};
 });
 const compact=JSON.stringify(metrics);
 if(evidence)await page.screenshot({path:join(evidence,stage+'.png')});
 console.log(stage, before?compact:`rows ${metrics.rows.join(',')}; ${metrics.commands.length} map buttons; ${metrics.modes.length} mode buttons`);
 if(editor&&!before){
  const collapsed=await page.locator('.side-panel-toggle').getAttribute('aria-expanded')==='false';
  const labels=[...metrics.commands,...metrics.modes];
  assert.equal(labels.length,1,stage+' only the applicable Play action remains in unchanged World');
  assert.ok(labels.every(b=>b.w===47&&b.h===44&&b.hit&&b.within),stage+' identical reachable labelled OSR commands '+compact);
  assert.equal(metrics.modes.filter(b=>b.eye).length,0);
  assert.equal(metrics.modes.filter(b=>!b.eye).length,1);
  assert.match(metrics.modes[0].name,/^(В игру|Play)$/);
  if(collapsed&&page.viewportSize().width>900){
   const side=await page.locator('[data-author-workspace]').getAttribute('data-panel-side');
   assert.ok(labels.every(b=>Math.abs(b.x-labels[0].x)<2));
   assert.ok(Math.min(...labels.map(b=>b.y))<=12);
   assert.ok(side==='left'?Math.min(...labels.map(b=>b.x))>page.viewportSize().width-70:Math.min(...labels.map(b=>b.x))<12);
  }
  if(!collapsed)assert.equal(await page.locator('.workspace-top-actions .workspace-collapsed-controls').count(),0);
  if(stage.includes('refresh'))assert.match(await top.ariaSnapshot(), /Карта игры восстановлена|Game map restored/);
  return;
 }
 if(!before){
  const [primary,secondary]=await top.locator('.vtt-preview-entry__actions > button:not([data-vtt-visibility-dock-toggle])').all();
  const background=button=>button.evaluate(el=>getComputedStyle(el).backgroundColor);
  if(await primary.isEnabled())assert.notEqual(await background(primary),await background(secondary),stage+' distinct primary and secondary controls');
 }
 check(metrics.commands.length===(editor?5:0),stage+' expected map-only commands exactly in the editor');
 check(metrics.commands.every(b=>b.w===44&&b.h===44&&b.y===metrics.commands[0].y),stage+' five equal 44px buttons in one row '+compact);
 const eye=metrics.modes.filter(b=>b.eye);
 const expectedEye=editor||before?0:1;
 check(metrics.modes.filter(b=>!b.eye).length===2,stage+' both mode buttons visible '+compact);
 check(eye.length===expectedEye,stage+' exactly one visibility control in game, none in map editor '+compact);
 check(eye.every(b=>b.w===44&&b.h===44&&/^(Map visibility|Видимость карты)$/.test(b.name)),stage+' visibility control is accessible and touch-sized '+compact);
 check(metrics.modes.every(b=>b.h===44&&b.y===metrics.modes[0].y),stage+' mode buttons aligned and at least touch-sized '+compact);
 check([...metrics.commands,...metrics.modes].every(b=>b.hit&&b.within&&b.x>=metrics.map.left&&b.x+b.w<=metrics.map.right),stage+' controls physically tappable entirely within map '+compact);
 check(metrics.rows.length<=(page.viewportSize().width<=390&&editor?2:1),stage+' compact top toolbar rows '+compact);
 check(Math.min(...metrics.rows)<24&&Math.max(...metrics.rows)<60,stage+' toolbar stays on top rather than over middle of the map');
 if(stage.includes('refresh')){
  check(metrics.restored?.role==='status'&&!metrics.restored.hidden&&metrics.restored.w<=1&&metrics.restored.h<=1,
    stage+' restoration acknowledged accessibly without occupying the map '+compact);
  if(!before)assert.match(await top.ariaSnapshot(), /Карта игры восстановлена|Game map restored/);
 }
}

async function checkAbout(page,use,stage) {
 await use(page.locator('[data-vtt-tab=settings]'));
 const about=page.locator('#vtt-panel-settings .workspace-about');
 await about.waitFor();
 assert.equal(await about.locator('summary').count(),0);
 assert.ok(await about.locator('[class*=label]').count()||await about.getByRole('heading',{name:/О проекте|About the project/}).count());
 assert.equal(await about.getByRole('link').count(),2);
 for(const [name,href] of [[/Telegram/,/^https:\/\/t\.me\/\+/],[/YouTube/,/^https:\/\/www\.youtube\.com\/@Hex_Crawl$/]]){
  const link=about.getByRole('link',{name});
  assert.equal(await link.locator('svg[aria-hidden=true]').count(),1);
  assert.match(await link.getAttribute('title'),name);
  assert.match(await link.getAttribute('href'),href);
  await link.scrollIntoViewIfNeeded();
  await link.evaluate(el=>el.addEventListener('click',e=>{e.preventDefault();el.dataset.aboutClick='true'},{once:true}));
  await use(link);
  assert.equal(await link.getAttribute('data-about-click'),'true',stage+' icon receives physical input');
 }
 assert.equal(await page.locator('.workspace-map-overlay .social-link').count(),0);
 if(evidence)await page.screenshot({path:join(evidence,stage+'.png')});
}

try {
 for(const [width,height,lang] of cases.filter(([w])=>!process.env.TOP_ACTIONS_WIDTH||w===Number(process.env.TOP_ACTIONS_WIDTH))) {
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
  try {
   const context=await browser.newContext({viewport:{width,height},hasTouch:width<desktop,isMobile:width<desktop});
   await createVttLoopbackFixture().attach(context);
   const page=await context.newPage();
   page.setDefaultTimeout(20000);
   if(!before&&width===390)await page.addInitScript(()=>{
    if(!sessionStorage.getItem('test-block-toolbar-restore'))return;
    const open=IDBFactory.prototype.open;
    IDBFactory.prototype.open=function(name,...args){
      if(name==='hexcrawl-vtt')throw new DOMException('Test restore unavailable','SecurityError');
      return open.call(this,name,...args);
    };
   });
   await page.goto(server.resolvedUrls.local[0]);
   await setWorkspaceLanguage(page,lang);
   await uploadEditorMap(page,{name:'toolbar-map.json',mimeType:'application/json',buffer:fixture});
   await page.locator('[data-selected-hex="-1,-5"]').waitFor({state:'attached'});
   const play=page.locator('[data-vtt-enter-game]'),edit=page.locator('[data-vtt-map-edit]'),toggle=page.locator('.side-panel-toggle');
   const use=locator=>width<desktop?locator.tap():locator.click();
   async function panel(expanded){
    if(await toggle.getAttribute('aria-expanded')!==String(expanded))await use(toggle);
    await page.waitForFunction(value=>document.querySelector('.side-panel-toggle').getAttribute('aria-expanded')===value,String(expanded));
   }
   await use(play);
   await chooseVttStart(page);
   await page.locator('[data-vtt-party]').first().waitFor({state:'attached'});
   for(const side of width===desktop?['left','right']:['mobile']) {
    await panel(true);
    if(side==='right'){
     const box=await toggle.boundingBox();
     await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
     await page.mouse.down();await page.mouse.move(width*.65,box.y+box.height/2,{steps:10});await page.mouse.up();
     assert.equal(await page.locator('[data-author-workspace]').getAttribute('data-panel-side'),'right');
    }
    const prefix=width+'-'+side;
    await measure(page,prefix+'-game-open',false);
    if(!before)await checkAbout(page,use,prefix+'-game-about');
    await panel(false);await measure(page,prefix+'-game-collapsed',false);
    await use(edit);await page.locator('[data-vtt-tab=hexcrawl]').click();
    await measure(page,prefix+'-editor-collapsed',true);
    await panel(true);await measure(page,prefix+'-editor-open',true);
    if(!before)await checkAbout(page,use,prefix+'-editor-about');
    await page.locator('[data-vtt-tab=hexcrawl]').click();await panel(false);
    await page.reload();
    await vttMapRestored(page).waitFor({state:'attached'});
    await play.and(page.locator('button:enabled')).waitFor();
    await panel(false);await measure(page,prefix+'-editor-refresh',true);
    await use(play);
    await page.locator('[data-vtt-party]').first().waitFor({state:'attached'});
   }
   if(!before&&width===390){
    await use(edit);
    await page.evaluate(()=>sessionStorage.setItem('test-block-toolbar-restore','1'));
    await page.reload();
    const error=page.locator('.vtt-preview-entry').getByRole('alert').filter({hasText:'Не удалось восстановить карту игры из браузера.'});
    await error.waitFor();
    assert.ok(await error.evaluate(el=>{
     const r=el.getBoundingClientRect();
     return r.width>100&&r.height>20&&r.right<=innerWidth&&r.bottom<=innerHeight&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }),'real restore error remains visible and readable');
    if(evidence)await page.screenshot({path:join(evidence,'390-editor-restore-error.png')});
   }
  } finally {await browser.close();}
 }
} finally {await new Promise(resolve=>server.httpServer.close(resolve));}
if(before)assert.equal(checks.length,0,checks.join('\n'));
