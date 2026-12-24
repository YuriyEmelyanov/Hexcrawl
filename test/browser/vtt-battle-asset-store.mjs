import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'vite';
const server=await createServer({configFile:false,server:{host:'127.0.0.1',port:0}});
let browser;
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
 const page=await browser.newPage(),origin='http://127.0.0.1:'+server.httpServer.address().port;
 await page.route(origin+'/asset-store-test',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Asset store test</title>'}));
 await page.goto(origin+'/asset-store-test');
 const result=await page.evaluate(async()=>{
  const {createLocalVttRoomStore}=await import('/scripts/vtt-static/room-store.mjs');
  const {encodeBattleImage}=await import('/scripts/vtt-preview/battle-image.mjs');
  const masterKey='a'.repeat(32), id=crypto.randomUUID(),newId=crypto.randomUUID(), sceneId=crypto.randomUUID();
  const data=encodeBattleImage(Uint8Array.from({length:3*1024*1024},(_,i)=>i%251));
  const mapAsset={id,mime:'image/png',width:100,height:100,data};
  const scene={id:sceneId,mapAsset,revision:0,participants:[]};
  const original={masterKey,playerPath:'/play/'+'b'.repeat(22),retiredPlayerKeys:[],battleScene:scene};
  // Seed the actual version-1 schema. Migration must not delete existing data.
  await new Promise((resolve,reject)=>{
   const open=indexedDB.open('hexcrawl-vtt-rooms',1);
   open.onupgradeneeded=()=>{
    const db=open.result,headers=db.createObjectStore('roomHeaders',{keyPath:'masterKey'});
    headers.createIndex('byPlayerPath','playerPath',{unique:true});
    headers.createIndex('byRetiredKey','retiredPlayerKeys',{multiEntry:true});
    headers.createIndex('byExpiry','activationExpiresAt');db.createObjectStore('roomSnapshots');
   };
   open.onerror=()=>reject(open.error);
   open.onsuccess=()=>{
    const db=open.result,tx=db.transaction(['roomHeaders','roomSnapshots'],'readwrite');
    tx.objectStore('roomHeaders').add({masterKey,playerPath:original.playerPath,retiredPlayerKeys:[],writeId:'legacy'});
    tx.objectStore('roomSnapshots').add(original,masterKey);
    tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>reject(tx.error);
   };
  });
  const store=createLocalVttRoomStore(),previous=await store.master(masterKey);
  const legacy=previous.snapshot.battleScene.mapAsset.data===data;
  const updated={...previous.snapshot,battleScene:{...scene,revision:1}};
  const migrated=await store.update(previous,updated);
  const readRaw=()=>new Promise((resolve,reject)=>{
   const open=indexedDB.open('hexcrawl-vtt-rooms',2);
   open.onerror=()=>reject(open.error);
   open.onsuccess=()=>{
    const db=open.result,tx=db.transaction(['roomSnapshots','roomBattleAssets']);
    const state=tx.objectStore('roomSnapshots').get(masterKey),assets=tx.objectStore('roomBattleAssets').getAll();
    tx.oncomplete=()=>{db.close();resolve({snapshot:state.result,assets:assets.result.map(value=>({bytes:value.byteLength,binary:value instanceof Uint8Array}))});};
    tx.onabort=()=>reject(tx.error);
   };
  });
  const raw=await readRaw();
  const second=createLocalVttRoomStore(),room=await second.master(masterKey);
  const recovered=room.snapshot.battleScene.mapAsset.data===data;
  const put=IDBObjectStore.prototype.put;let assetWrites=0;
  IDBObjectStore.prototype.put=function(...args){if(this.name==='roomBattleAssets')assetWrites++;return put.apply(this,args);};
  try{
   if(!await second.update(room,{...room.snapshot,battleScene:{...room.snapshot.battleScene,revision:2}}))throw Error('Update failed');
  }finally{IDBObjectStore.prototype.put=put;}
  const staleRejected=!await store.update(previous,original);
  const next=await second.master(masterKey);
  const replaced=await second.update(next,{...next.snapshot,battleScene:{...scene,mapAsset:{...mapAsset,id:newId}}});
  const afterReplace=await readRaw();
  const latest=await second.master(masterKey);
  const removed=await second.update(latest,{...latest.snapshot,battleScene:undefined});
  const afterRemoval=await readRaw();
  return {legacy,migrated,recovered,staleRejected,assetWrites,rawReference:raw.snapshot.battleScene.mapAsset.data===undefined,initialAssets:raw.assets,
   replaced,afterReplace:afterReplace.assets,removed,afterRemoval:afterRemoval.assets};
 });
 assert.deepEqual(result,{legacy:true,migrated:true,recovered:true,staleRejected:true,assetWrites:0,rawReference:true,initialAssets:[{bytes:3*1024*1024,binary:true}],
  replaced:true,afterReplace:[{bytes:3*1024*1024,binary:true}],removed:true,afterRemoval:[]});
 console.log('Binary battle assets: v1 migration, exact bytes on cold reopen, no write on token-only state, stale write rejected, replacement and deletion cleanup.');
}finally{await browser?.close();await server.close();}
