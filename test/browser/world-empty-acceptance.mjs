import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {readFile} from 'node:fs/promises';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
try{
 for(const lang of ['ru','en']){
 const loop=createVttLoopbackFixture(), context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,acceptDownloads:true});
 await loop.attach(context);const gm=await context.newPage();gm.setDefaultTimeout(15000);
 const fixture=regionFixture();fixture.map.world={name:'',description:''};fixture.map.gmEntityNotes={world:'PRIVATE-WORLD-UNUSED-22F2'};
 await gm.goto(new URL('/?lang='+lang,server.resolvedUrls.local[0]).href);
 await gm.locator('input[type=file]').first().setInputFiles({name:'world-empty.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
 const openWorld=async()=>{await gm.locator('[data-vtt-tab=hexcrawl]').tap();await gm.locator('[data-editor-detail=world]').tap();};
 await openWorld(); const fields=gm.locator('[data-world-info]:visible');
 assert.equal(await fields.locator('button.direct-value').count(),2);
 assert.equal(await fields.locator('span,label').count(),0);
 assert.equal(await gm.locator('.gm-notes:visible').count(),0);
 const names=lang==='ru'?['Название мира','Описание мира']:['World name','World description'];
 const worldName='World '+lang,desc='Long description line. '+lang+'\n'.repeat(1)+'Readable text.\n'.repeat(120);
 async function edit(i,value){
  await fields.getByRole('button',{name:names[i],exact:true}).tap();
  const input=fields.getByRole('textbox',{name:names[i],exact:true});
  await input.waitFor();
  assert.ok(await input.evaluate(el=>document.activeElement===el),'editing receives focus');
  const header=gm.locator('.world-folio .editor-detail-tabs:visible');
  assert.ok(await input.evaluate(el=>{const r=el.getBoundingClientRect(),h=el.closest('.world-folio').querySelector('.editor-detail-tabs').getBoundingClientRect();return r.top>=h.bottom-.5&&r.top<innerHeight;}),'focused input not covered by header');
  await input.fill(value);await input.evaluate(el=>el.blur());
  await input.waitFor({state:'detached'});
 }
 await edit(0,worldName);await edit(1,desc);
 await gm.locator('[data-world-save]:visible').tap();
 await gm.locator('[data-world-save]:visible').waitFor({state:'detached'});
 // Unsaved editor documents are not auto-persisted across F5 (existing behavior); verify local save by explicit export/reimport.
 assert.equal(await fields.getByRole('button',{name:names[0],exact:true}).innerText(),worldName);
 assert.equal(await fields.getByRole('button',{name:names[1],exact:true}).textContent(),desc);
 assert.equal(await gm.locator('body').innerText().then(s=>s.includes('PRIVATE-WORLD-UNUSED-22F2')),false);
 // Scroll long text, then return to editable field through the same sticky local navigation.
 const scroller=gm.locator('#side-panel-info');
 await scroller.evaluate(el=>el.scrollTop=500);
 await gm.waitForFunction(()=>document.querySelector('#side-panel-info').scrollTop>100);
 assert.ok(await gm.locator('.world-folio .editor-detail-tabs:visible').evaluate(el=>{const r=el.getBoundingClientRect(),p=el.closest('#side-panel-info').getBoundingClientRect();return r.top>=p.top-.5&&r.bottom<=p.bottom;}));
 await scroller.evaluate(el=>el.scrollTop=0);
 await gm.locator('[data-vtt-tab=generation]').tap();
 const menu=gm.locator('details.export-menu:visible');await menu.locator('summary').tap();
 const [download]=await Promise.all([gm.waitForEvent('download'),menu.locator('[data-export=map]').tap()]);
 const save=JSON.parse(await readFile(await download.path(),'utf8'));
 assert.equal(save.map.gmEntityNotes.world,'PRIVATE-WORLD-UNUSED-22F2');
 assert.equal(save.map.world.name,worldName);assert.equal(save.map.world.description,desc);
 console.log(lang,'blank fields tapped, long description saved, note retained in export');
 await gm.reload();await gm.locator('input[type=file]').first().setInputFiles({name:'world-reimport.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(save))});
 await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
 await openWorld();assert.equal(await fields.getByRole('button',{name:names[0]}).innerText(),worldName);
 await gm.getByRole('button',{name:lang==='ru'?'В игру':'Play',exact:true}).tap();await chooseVttStart(gm);
 await gm.locator('[data-vtt-tab=settings]').tap();const link=await gm.getByRole('link',{name:lang==='ru'?'Ссылка игроков':'Player link'}).getAttribute('href');
 const other=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});await loop.attach(other);const guest=await other.newPage();await guest.goto(link);await guest.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
 await guest.locator('[data-vtt-tab=world]').tap();await guest.locator('[data-guest-map-detail=world]').tap();
 assert.equal((await guest.locator('body').innerText()).includes('PRIVATE-WORLD-UNUSED-22F2'),false);
 console.log(lang,'guest World view contains no private note');
 await other.close();await context.close();
 }
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r))}
