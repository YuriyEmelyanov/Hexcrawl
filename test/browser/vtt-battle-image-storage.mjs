import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback=createVttLoopbackFixture(),origin=server.resolvedUrls.local[0];
const contexts=[];
async function page(width=1363) {
 const context=await browser.newContext({viewport:{width,height:936},acceptDownloads:true});
 contexts.push(context);await loopback.attach(context);
 const page=await context.newPage();page.setDefaultTimeout(60000);return page;
}
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`).click();
const battle=p=>p.locator('#vtt-panel-battle .battle-scene-panel');
const field=p=>p.locator('.battle-scene-board .battle-scene-stage');
const raster=p=>field(p).locator('.battle-scene-image');
const share=p=>p.locator('.battle-field-toolbar [data-battle-share]');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
async function snapshot(page){
 return page.evaluate(()=>new Promise((resolve,reject)=>{
  const opening=indexedDB.open('hexcrawl-vtt-rooms',2);
  opening.onerror=()=>reject(opening.error);
  opening.onsuccess=()=>{
   const db=opening.result,tx=db.transaction(['roomHeaders','roomSnapshots','roomBattleAssets']);
   const rooms=tx.objectStore('roomSnapshots').getAll(),headers=tx.objectStore('roomHeaders').getAll(),assets=tx.objectStore('roomBattleAssets').getAll(),keys=tx.objectStore('roomBattleAssets').getAllKeys();
   tx.oncomplete=()=>{db.close();resolve({rooms:rooms.result,headers:headers.result,assets:assets.result.map((a,i)=>({key:keys.result[i],bytes:a.byteLength,binary:a instanceof Uint8Array}))});};
   tx.onabort=()=>reject(tx.error);
  };
 }));
}
async function image(page,w,h){
 return Buffer.from(await page.evaluate(([width,height])=>{
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d'),image=ctx.createImageData(width,height);
  let seed=123456789;
  for(let i=0;i<image.data.length;i+=4){
   seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
   image.data[i]=seed&255;image.data[i+1]=(seed>>>8)&255;image.data[i+2]=(seed>>>16)&255;image.data[i+3]=255;
  }
  ctx.putImageData(image,0,0);return canvas.toDataURL('image/png').split(',')[1];
 },[w,h]),'base64');
}
async function upload(page,name,bytes){
 await battle(page).locator('[data-battle-new-scene]').click();
 await battle(page).getByLabel('Название боя',{exact:true}).fill(name);
 await battle(page).locator('input[type=file]').setInputFiles({name:name+'.png',mimeType:'image/png',buffer:bytes});
 await battle(page).getByLabel('Клеток по горизонтали',{exact:true}).fill('20');
 await battle(page).getByRole('button',{name:'Загрузить карту',exact:true}).click();
 await raster(page).waitFor();
 await page.waitForFunction(()=>document.querySelector('.battle-scene-image')?.naturalWidth>0);
}
async function imageDigest(page){
 return raster(page).evaluate(async img=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await (await fetch(img.src)).arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join(''));
}
try {
 const gm=await page(), guest=await page(390);
 await gm.goto(new URL('/?lang=ru',origin).href);
 const fixture=regionFixture();fixture.ui.crowsEnabled=false;
 await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 await gm.locator('input[type=file]').first().setInputFiles({name:'large-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
 await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm);
 await tab(gm,'settings');
 const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
 await tab(gm,'battle');
 const original=await image(gm,1400,1100);
 assert.ok(original.length>2*1024*1024&&original.length<12*1024*1024);
 await upload(gm,'Оригинал',original);console.log('Original uploaded',original.length);
 assert.equal(await imageDigest(gm),hash(original),'original bytes preserved');
 // Join as an unregistered guest while the original is still private. The
 // real response arrives after hero self-registration changes the personal
 // token; this must not invalidate a room-authorized shared map transfer.
 const registration=loopback.holdNextRequest(fields=>fields.view==='heroes'&&fields.method==='POST'&&JSON.parse(fields.body).kind==='register-hero-player');
 await guest.goto(invite.href);await tab(guest,'battle');await registration.arrived;
 await field(guest).waitFor({state:'hidden'});
 const originalTransfer=loopback.holdNextResponse(fields=>fields.view==='battle-scene-asset');
 await share(gm).click();assert.equal(await originalTransfer.arrived,200);
 registration.release();
 await guest.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
 originalTransfer.release();
 await raster(guest).waitFor();
 assert.equal(await imageDigest(guest),hash(original),'guest received identical map through registration change');
 const url=await raster(guest).getAttribute('src');
 await gm.locator('.battle-field-toolbar').getByRole('button',{name:/Карандаш/}).click();
 const map=field(gm);const bounds=await map.boundingBox();
 await gm.mouse.move(bounds.x+50,bounds.y+50);await gm.mouse.down();await gm.mouse.move(bounds.x+110,bounds.y+110,{steps:5});await gm.mouse.up();
 await guest.locator('.battle-scene-marks path').first().waitFor({state:'attached',timeout:15000});
 assert.equal(await raster(guest).getAttribute('src'),url,'map is not retransferred on field changes');
 await share(gm).click();await field(guest).waitFor({state:'hidden'});
 await battle(gm).getByRole('button',{name:'К списку боёв',exact:true}).click();
 const large=await image(gm,2400,2200);
 assert.ok(large.length>12*1024*1024,'optimization fixture exceeds upload target');
 await upload(gm,'Оптимизация',large);console.log('Large map uploaded',large.length);
 const optimizedHash=await imageDigest(gm);
 // The same change must not let an already-authorized but stale response
 // reopen a battlefield once the master's next update has hidden it.
 const staleTransfer=loopback.holdNextResponse(fields=>fields.view==='battle-scene-asset');
 await share(gm).click();assert.equal(await staleTransfer.arrived,200);
 await guest.locator('.battle-scene-board:not([hidden])').waitFor({state:'attached'});
 await share(gm).click();await guest.locator('.battle-scene-board[hidden]').waitFor({state:'attached'});
 staleTransfer.release();
 await guest.waitForTimeout(1000);
 assert.equal(await raster(guest).getAttribute('src'),null,'unshared in-flight asset never becomes the visible raster');
 assert.equal(await field(guest).isVisible(),false,'stale response cannot reopen hidden battle');
 await battle(gm).getByRole('button',{name:'К списку боёв',exact:true}).click();
 await upload(gm,'Третья карта',original);
 assert.equal(await imageDigest(gm),hash(original));
 const idb=await snapshot(gm),room=idb.rooms.find(r=>r.battleScene?.name==='Третья карта');
 assert.ok(room);
 const all=[room.battleScene,...Object.values(room.battleSceneArchive)];
 assert.equal(all.length,3);
 assert.ok(all.every(s=>s.mapAsset.data===undefined),'state includes references, not raster bytes');
 assert.equal(idb.assets.length,3);
 assert.ok(idb.assets.every(a=>a.binary&&a.bytes>0&&a.bytes<=12*1024*1024));
 assert.ok(idb.assets.reduce((n,a)=>n+a.bytes,0)>6*1024*1024,'multiple images exceed old aggregate limit');
 const optimized=all.find(s=>s.name==='Оптимизация');
 assert.equal(optimized.mapAsset.mime,'image/webp');
 await tab(gm,'settings');const files=gm.locator('[data-vtt-game-files]');

 const [download]=await Promise.all([gm.waitForEvent('download'),files.getByRole('button',{name:/^(JSON игры мастера|Master game JSON)$/}).click()]);
 const exported=await readFile(await download.path()),json=JSON.parse(exported);
 const recovery=json.vttMaster.snapshot.recovery;console.log('Portable backup exported',exported.length);
 assert.ok(exported.length>16*1024*1024,'portable backup exceeds the former document cap');
 assert.equal(hash(Buffer.from(recovery.battleScene.mapAsset.data,'base64')),hash(original));
 assert.equal(hash(Buffer.from(Object.values(recovery.battleSceneArchive).find(s=>s.name==='Оптимизация').mapAsset.data,'base64')),optimizedHash);
 assert.equal(hash(Buffer.from(Object.values(recovery.battleSceneArchive).find(s=>s.name==='Оригинал').mapAsset.data,'base64')),hash(original));
 // Restore on a different profile with no prior files or browser storage.
 const restored=await page();
 await restored.goto(new URL('/?lang=ru',origin).href);
 await restored.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 await restored.locator('input[type=file]').first().setInputFiles({name:'portable.json',mimeType:'application/json',buffer:exported});
 await restored.locator('[data-vtt-tab=battle]').waitFor({state:'attached'});
 await tab(restored,'battle');
 await battle(restored).locator('[data-battle-open-scene]').filter({hasText:'Оптимизация'}).click();
 await raster(restored).waitFor();
 assert.equal(await imageDigest(restored),optimizedHash);
 await battle(restored).getByRole('button',{name:'К списку боёв',exact:true}).click();
 await battle(restored).locator('[data-battle-open-scene]').filter({hasText:'Оригинал'}).click();
 await raster(restored).waitFor();
 assert.equal(await imageDigest(restored),hash(original));
 const restoredDb=await snapshot(restored);
 assert.equal(restoredDb.assets.length,3);
 console.log(JSON.stringify({originalBytes:original.length,largeInputBytes:large.length,optimizedBytes:idb.assets.find(a=>a.key[1]===optimized.mapAsset.id)?.bytes,backupBytes:exported.length,restored:true}));
}finally{await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));}
