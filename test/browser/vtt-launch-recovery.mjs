import assert from 'node:assert/strict';
import {chromium,devices} from 'playwright';
import {preview} from 'vite';
import {chooseVttStart} from './vtt-start.mjs';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const origin=server.resolvedUrls.local[0];
const launch=page=>page.locator('.vtt-preview-entry').getByRole('button',{name:'Гекскроул',exact:true});
const status=page=>page.locator('[data-vtt-opening]');
const timeout=page=>page.locator('[data-vtt-opening-timeout]');
const coordinate=page=>page.locator('[data-vtt-party]').first().getAttribute('data-vtt-party');
const visible=page=>page.locator('polygon.hex:not(.candidate)').count();

async function freshMobile() {
  const page=await browser.newPage({...devices['Pixel 7'],viewport:{width:393,height:652}});
  page.setDefaultTimeout(12500);
  await page.addInitScript(()=>localStorage.setItem('hexcrawl-ui-language','ru'));
  return page;
}

async function generateMap(page) {
  await page.goto(origin);
  await page.locator('.controls--transfer > button:not([disabled])').first().waitFor();
  const candidate=page.locator('polygon.hex.candidate[data-hex-key="0,0"]');
  await candidate.dispatchEvent('click');
  await page.locator('polygon.hex[data-hex-key="0,0"]:not(.candidate)').waitFor();
  assert.ok(await visible(page)>0);
  await page.waitForFunction(()=>document.querySelector('.vtt-preview-entry__actions button')?.disabled===false);
}

const headers=page=>page.evaluate(()=>new Promise((resolve,reject)=>{
  const open=indexedDB.open('hexcrawl-vtt-rooms',1);
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{
    const db=open.result, query=db.transaction('roomHeaders').objectStore('roomHeaders').getAll();
    query.onsuccess=()=>{db.close();resolve(query.result);};
    query.onerror=()=>{db.close();reject(query.error);};
  };
}));

try {
  const artwork=await freshMobile();
  let requests=0;
  // A never-settling request at this URL used to stall /open with its entry
  // disabled and no progress or retry. The static room no longer requests it.
  await artwork.route('**/poi/v2/manifest.json',()=>{requests++;});
  await generateMap(artwork);
  await launch(artwork).tap();
  await artwork.locator('[data-vtt-start]').waitFor();
  await chooseVttStart(artwork);
  assert.ok(await coordinate(artwork));
  assert.equal(requests,0,'opening a room never fetches the optional artwork resource');
  await artwork.close();

  const delayed=await freshMobile();
  // Delay only the response to the first activation. The actual transaction
  // completes and its header becomes active; the reservation must be reused.
  await delayed.addInitScript(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(value,...keys){
      const tx=this.transaction;
      if(this.name==='roomHeaders'&&value.masterKey&&value.activationExpiresAt===undefined&&!window.__heldActivation){
        const original=tx.oncomplete;
        tx.oncomplete=event=>{
          window.__heldActivation=true;
          window.__releaseActivation=()=>original.call(tx,event);
        };
      }
      return put.call(this,value,...keys);
    };
  });
  await generateMap(delayed);
  const mapSize=await visible(delayed);
  await delayed.clock.install();
  await launch(delayed).tap();
  await delayed.waitForFunction(()=>window.__heldActivation);
  await status(delayed).waitFor();
  assert.ok(await launch(delayed).isDisabled());
  const before=await headers(delayed);
  assert.equal(before.length,1);
  assert.equal(before[0].activationExpiresAt,undefined,'the reservation became a live room');
  await delayed.clock.fastForward(15100);
  await timeout(delayed).waitFor();
  assert.equal(await visible(delayed),mapSize,'the editor map survives the timeout');
  assert.ok(await launch(delayed).isEnabled());

  await launch(delayed).tap();
  await delayed.locator('[data-vtt-start]').waitFor();
  await delayed.evaluate(()=>window.__releaseActivation?.());
  await chooseVttStart(delayed);
  assert.ok(await coordinate(delayed));
  const resumed=await headers(delayed);
  assert.equal(resumed.length,1,'waiting or retrying never creates a second room');
  assert.equal(resumed[0].masterKey,before[0].masterKey);
  assert.equal(resumed[0].playerPath,before[0].playerPath);

  // A held edit lock is another legitimate wait. Keep the existing room link.
  await delayed.evaluate(key=>new Promise(resolve=>{
    void navigator.locks.request('hexcrawl-vtt-edit:'+location.origin+':'+key,
      ()=>new Promise(release=>{window.__releaseEditLock=release;resolve();}));
  }),resumed[0].masterKey);
  await delayed.locator('[data-vtt-map-edit]').tap();
  await launch(delayed).tap();
  await status(delayed).waitFor();
  await delayed.clock.fastForward(15100);
  await timeout(delayed).waitFor();
  await delayed.evaluate(()=>window.__releaseEditLock());
  await launch(delayed).tap();
  await delayed.locator('[data-vtt-map-edit]').waitFor();
  assert.equal((await headers(delayed))[0].playerPath,before[0].playerPath);
  await delayed.close();
  console.log('VTT mobile launch: independent of network artwork; timeout and retry preserve editor, room identity, invite and edit lock recovery.');
}finally{
  await browser.close();
  await new Promise(resolve=>server.httpServer.close(resolve));
}
