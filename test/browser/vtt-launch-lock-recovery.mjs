import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const context=await browser.newContext({viewport:{width:390,height:650},hasTouch:true});
await createVttLoopbackFixture().attach(context,{simulateRtc:false});
const p=await context.newPage();p.setDefaultTimeout(18000);
p.on('pageerror',e=>console.log('PAGEERROR',e.message));
p.on('console',m=>{if(m.type()==='error')console.log('CONSOLE',m.text().slice(0,200));});
try{
 const file=regionFixture();file.ui.crowsEnabled=true;
 await p.goto(server.resolvedUrls.local[0]+'?lang=ru');
 await p.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
 await p.locator('input[type=file]').first().setInputFiles({name:'launch.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
 await p.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
 let start=Date.now();await p.locator('[data-vtt-enter-game]').click();
 await p.locator('[data-vtt-map-edit]').waitFor();console.log('fresh actual room opened ms',Date.now()-start);
 await chooseVttStart(p);
 await p.locator('[data-vtt-map-edit]').click();
 await p.locator('[data-vtt-enter-game]').waitFor();
 start=Date.now();await p.locator('[data-vtt-enter-game]').click();await p.locator('[data-vtt-map-edit]').waitFor();console.log('resume actual room opened ms',Date.now()-start);
 await p.locator('[data-vtt-map-edit]').click(); await p.locator('[data-vtt-enter-game]').waitFor();
 const holder=await context.newPage();await holder.goto(server.resolvedUrls.local[0]+'?lang=ru');
 const lock=await p.evaluate(()=>Object.keys(sessionStorage).filter(k=>k.startsWith('hexcrawl-vtt-editor-room:')).map(k=>'hexcrawl-vtt-edit:'+k.slice('hexcrawl-vtt-editor-room:'.length)+':'+sessionStorage.getItem(k))[0]);
 assert.ok(lock);
 await holder.evaluate(lock=>{void navigator.locks.request(lock,()=>new Promise(()=>{}));},lock);
 await holder.waitForFunction(async lock=>(await navigator.locks.query()).held.some(h=>h.name===lock),lock);
 await p.locator('[data-vtt-enter-game]').click();
 await p.getByText('Открываем игру…',{exact:true}).waitFor();
 await p.getByRole('alert').filter({hasText:'Другая вкладка ещё обновляет эту игру'}).waitFor({timeout:14000});
 assert.ok(await p.locator('[data-vtt-enter-game]').isEnabled());
 assert.equal(await p.getByText('Открываем игру…',{exact:true}).isVisible(),false);
 const stillHeld=await holder.evaluate(async lock=>(await navigator.locks.query()).held.some(h=>h.name===lock),lock);
 assert.ok(stillHeld,'timeout never steals the actual lock');
 await holder.close();
 await p.waitForTimeout(1200);
 assert.ok(await p.locator('[data-vtt-enter-game]').isEnabled(),'timed-out request did not open a room after lock release');
 assert.equal(await p.locator('[data-vtt-map-edit]').isVisible(),false);
 assert.ok(await p.evaluate(async lock=>!(await navigator.locks.query()).pending.some(h=>h.name===lock),lock),'no stale request queued');
 await p.locator('[data-vtt-enter-game]').click();
 await p.locator('[data-vtt-map-edit]').waitFor();
 await p.locator('[data-vtt-party="2,0"]').waitFor({state:'attached'});
 const same=await p.evaluate(lock=>Object.keys(sessionStorage).filter(k=>k.startsWith('hexcrawl-vtt-editor-room:')).some(k=>'hexcrawl-vtt-edit:'+k.slice('hexcrawl-vtt-editor-room:'.length)+':'+sessionStorage.getItem(k)===lock),lock);assert.ok(same,'same persisted room identity');
 console.log('bounded lock wait, accurate recoverable message, same room/party after explicit retry');

 // A genuine second master tab is not a global lock. It can reopen the
 // same game or create another game, without altering the first.
 const settingsLink=async page=>{
  await page.locator('[role=tab][data-vtt-tab="settings"]').click();
  return page.getByRole('link',{name:'Ссылка игроков'}).getAttribute('href');
 };
 const original=await settingsLink(p);
 const second=await context.newPage();await second.goto(server.resolvedUrls.local[0]+'?lang=ru');
 await second.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
 await second.locator('[data-vtt-enter-game]').click();
 await second.locator('[data-vtt-party="2,0"]').waitFor({state:'attached'});
 assert.equal(await settingsLink(second),original,'a second tab may open the same room');
 await second.locator('[data-vtt-map-edit]').click();
 const blocker=await context.newPage();await blocker.goto(server.resolvedUrls.local[0]+'?lang=ru');
 await blocker.evaluate(lock=>{void navigator.locks.request(lock,()=>new Promise(()=>{}));},lock);
 await blocker.waitForFunction(async lock=>(await navigator.locks.query()).held.some(h=>h.name===lock),lock);
 await second.getByRole('button',{name:'Новая игра',exact:true}).click();
 await chooseVttStart(second);
 const distinct=await settingsLink(second);
 assert.notEqual(distinct,original,'another room starts even with first room edit lock held');
 assert.equal(await settingsLink(p),original,'existing room stays attached');
 await p.locator('[data-vtt-party="2,0"]').waitFor({state:'attached'});
 await blocker.close();await second.close();
 console.log('same room opens in second master tab; distinct room opens with first room locked, and original invite is unchanged');

 // Reproduce a legacy tab which keeps its version-1 IDB connection open
 // during the binary-asset version-2 upgrade. The app must report that
 // storage is busy instead of waiting indefinitely; retry after release.
 const legacyContext=await browser.newContext({viewport:{width:390,height:650},hasTouch:true});
 await createVttLoopbackFixture().attach(legacyContext,{simulateRtc:false});
 try {
  const legacy=await legacyContext.newPage();
  const url=server.resolvedUrls.local[0];
  await legacy.route(url+'legacy-holder',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Old tab</title>'}));
  await legacy.goto(url+'legacy-holder');
  await legacy.evaluate(()=>new Promise((resolve,reject)=>{
   const open=indexedDB.open('hexcrawl-vtt-rooms',1);
   open.onupgradeneeded=()=>{
    const db=open.result,headers=db.createObjectStore('roomHeaders',{keyPath:'masterKey'});
    headers.createIndex('byPlayerPath','playerPath',{unique:true});
    headers.createIndex('byRetiredKey','retiredPlayerKeys',{multiEntry:true});
    headers.createIndex('byExpiry','activationExpiresAt');db.createObjectStore('roomSnapshots');
   };
   open.onerror=()=>reject(open.error);
   open.onsuccess=()=>{window.legacyDb=open.result;resolve();};
  }));
  const newer=await legacyContext.newPage();newer.setDefaultTimeout(18000);
  await newer.goto(url+'?lang=ru');
  await newer.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
  await newer.locator('input[type=file]').first().setInputFiles({name:'legacy-upgrade.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
  await newer.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
  await newer.locator('[data-vtt-enter-game]').click();
  await newer.getByRole('alert').filter({hasText:'Хранилище игр занято'}).waitFor({timeout:14000});
  assert.ok(await newer.locator('[data-vtt-enter-game]').isEnabled(),'retry enabled without removing map');
  await legacy.close();
  await newer.locator('[data-vtt-enter-game]').click();await chooseVttStart(newer);
  await newer.locator('[data-vtt-party="2,0"]').waitFor({state:'attached'});
  // A normal versionchange closes the active v2 handle. If the abandoned
  // blocked request leaked an extra connection, the next version would hang.
  await newer.evaluate(()=>new Promise((resolve,reject)=>{
    const upgrade=indexedDB.open('hexcrawl-vtt-rooms',3);
    upgrade.onblocked=()=>reject(Error('Late storage connection leaked'));
    upgrade.onerror=()=>reject(upgrade.error);
    upgrade.onsuccess=()=>{upgrade.result.close();resolve();};
  }));
  console.log('legacy version-1 open tab: storage-busy feedback, close and explicit retry opens same authored map; no leaked connection');
 } finally {await legacyContext.close();}

}finally{await browser.close();await new Promise(r=>server.httpServer.close(r))}
