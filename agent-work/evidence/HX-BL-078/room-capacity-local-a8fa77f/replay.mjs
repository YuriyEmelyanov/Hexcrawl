import assert from 'node:assert/strict';
import {createServer} from 'node:https';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {resolve,extname,sep} from 'node:path';
import {buffer} from 'node:stream/consumers';
import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';

const root=process.cwd();
const {HX_CAPACITY_TLS_KEY, HX_CAPACITY_TLS_CERT, HX_CAPACITY_CHROMIUM} = process.env;
if (!HX_CAPACITY_TLS_KEY || !HX_CAPACITY_TLS_CERT || !HX_CAPACITY_CHROMIUM) {
 throw new Error('Configure HX_CAPACITY_TLS_KEY, HX_CAPACITY_TLS_CERT and HX_CAPACITY_CHROMIUM before running the loopback benchmark.');
}
const assetRoot=resolve('dist/client');
const {chromium}=await import(pathToFileURL(resolve('node_modules/playwright/index.mjs')).href);
const {default:worker}=await import(pathToFileURL(resolve('dist/server/index.js')).href);
const sqlite=new DatabaseSync(':memory:');
for(const sql of ['drizzle/0001_vtt_pilot_rooms.sql','drizzle/0002_vtt_room_launches.sql'])sqlite.exec(await readFile(sql,'utf8'));
let snapshotReads=0;
const DB={prepare(sql){return {bind(...args){
 const s=sqlite.prepare(sql);
 return {first(){if(sql.startsWith('SELECT snapshot FROM vtt_rooms'))snapshotReads++;return s.get(...args)??null;},run:()=>({meta:s.run(...args)})};
}};},batch(q){sqlite.exec('BEGIN');try{const results=q.map(x=>x.run());sqlite.exec('COMMIT');return results;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.json':'application/json'};
const ASSETS={async fetch(input){const {pathname}=new URL(input.url??input);
 const path=resolve(assetRoot,'.'+(pathname==='/'?'/index.html':pathname));
 if(!path.startsWith(assetRoot+sep))return new Response(null,{status:404});
 try{return new Response(await readFile(path),{headers:{'content-type':mime[extname(path)]??'application/octet-stream'}});}catch{return new Response(null,{status:404});}
}};
const measures={};let sample=null;let firstBody;
const server=createServer({key:await readFile(HX_CAPACITY_TLS_KEY),cert:await readFile(HX_CAPACITY_TLS_CERT)},async(req,res)=>{
 try{
  const {url,method,headers}=req;
  const body=['GET','HEAD'].includes(method)?undefined:await buffer(req);
  if(url==='/open'&&method==='POST'&&!firstBody)firstBody=JSON.parse(body);
  const response=await worker.fetch(new Request('https://'+headers.host+url,{method,headers,body}),{ASSETS,DB});
  const data=Buffer.from(await response.arrayBuffer());
  if(url==='/state'&&sample){
   const kind=method==='GET'?(headers.authorization?'master_get':'guest_get'):'command';
   sample.requests[kind]=(sample.requests[kind]??0)+1;
   sample.statuses[response.status]=(sample.statuses[response.status]??0)+1;
   sample.bytes[kind]=(sample.bytes[kind]??0)+data.length;
  }
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(data);
 }catch(e){if(sample)sample.unexpected_errors++;res.writeHead(500).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='https://127.0.0.1:'+server.address().port;
const roomSizes=()=>sqlite.prepare('SELECT length(CAST(snapshot AS BLOB)) AS bytes FROM vtt_rooms').all().map(x=>x.bytes);
const startSample=()=>{const reads=snapshotReads;const started=performance.now();sample={requests:{},statuses:{},bytes:{},unexpected_errors:0};return ()=>{const result={...sample,elapsed_ms:performance.now()-started,indexed_snapshot_reads:snapshotReads-reads};sample=null;return result;};};
const p95=a=>Number(a.slice().sort((x,y)=>x-y)[Math.ceil(a.length*.95)-1].toFixed(2));
const browser=await chromium.launch({executablePath:HX_CAPACITY_CHROMIUM,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
let api;
const clients=[];
const seed=JSON.parse(await readFile(resolve(root,'test/fixtures/classic-six-regions-seed42.json'),'utf8'));
seed.ui.selectedHex={q:0,r:1};
const pos=(p,coord)=>p.waitForFunction(coord=>(document.querySelector('[data-vtt-position]')?.textContent??document.querySelector('#position')?.textContent??document.querySelector('#position')?.value)?.trim()===coord,coord,{timeout:10000,polling:25});
async function session(){
 const contexts=await Promise.all(Array.from({length:3},(_,i)=>browser.newContext({ignoreHTTPSErrors:true,serviceWorkers:'block',viewport:i===0?{width:900,height:650}:{width:420,height:690}})));
 for(const context of contexts) await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 const [master,...guests]=await Promise.all(contexts.map(x=>x.newPage()));
 await master.goto(origin,{waitUntil:'domcontentloaded'});
 await master.locator('.controls--transfer > button:not([disabled])').waitFor();
 await master.locator('input[type=file]').setInputFiles({name:'classic-load.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(seed))});
 await master.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
 await master.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
 const invite=master.locator('.vtt-game-controls__invite');await invite.waitFor();
 const link=await invite.getAttribute('href');
 await Promise.all(guests.map(x=>x.goto(link,{waitUntil:'domcontentloaded'})));
 await Promise.all([master,...guests].map(x=>pos(x,'0,1')));
 assert.equal(new URL(master.url()).pathname,'/');
 return {master,guests,contexts,link,position:'0,1'};
}
async function turn(room){
 const {master,guests,position,link}=room;
 const n=position==='0,1'?2:5;
 const next=position==='0,1'?'0,0':'0,1';
 await guests[0].locator('[data-direction="'+n+'"]').click();
 await master.locator('[data-vtt-proposal="'+n+'"]').waitFor({state:'attached'});
 const started=performance.now();
 await master.locator('[data-vtt-confirm]').click();
 const settled=await Promise.all(guests.map(async p=>{await pos(p,next);assert.equal(p.url(),link);return performance.now()-started;}));
 await pos(master,next);
 room.position=next;
 return Math.max(...settled);
}
async function browserStage(label,rooms){
 const finish=startSample(), times=[];
 for(let i=0;i<6;i++){
  times.push(...await Promise.all(rooms.map(turn)));
  await wait(550);
 }
 const s=finish();
 assert.equal(s.unexpected_errors,0);
 assert.deepEqual(Object.keys(s.statuses),['200']);
 measures[label]={room_count:rooms.length,client_count:rooms.length*3,confirmed_turns:times.length,p95_click_to_both_guests_ms:p95(times),max_ms:Number(Math.max(...times).toFixed(2)),snapshot_sizes_bytes:roomSizes(),...s};
}
function closeRoomContexts(rooms){return Promise.all(rooms.flatMap(x=>x.contexts).map(x=>x.close()));}
async function makeRoom(body){
 const response=await api.post(origin+'/open',{headers:{origin},data:{...body,deferActivation:true}});
 if(!response.ok()) return {status:response.status()};
 const payload=await response.json(),key=payload.masterPath.split('#')[1];
 const auth={authorization:'Bearer '+key};
 const activation=await api.post(origin+'/activate',{headers:{origin,...auth}});assert.equal(activation.status(),204);
 const value=await api.get(origin+'/state',{headers:auth});assert.equal(value.status(),200);
 return {status:response.status(),auth,guest:{'x-preview-room':(await value.json()).playerPath}};
}
async function loadStage(){
 const masterLines=Array.from({length:13500},(_,i)=>({kind:'obstacle',from:[i%800,Math.floor(i/800)],to:[i%800+1,Math.floor(i/800)+1],stroke:'#a95650'}));
 return {...firstBody,masterLines};
}
try{
 const {request}=await import(pathToFileURL(resolve('node_modules/playwright/index.mjs')).href);
 api=await request.newContext({ignoreHTTPSErrors:true,timeout:15000});
 clients.push(await session());
 await browserStage('one_room_browser',clients);
 for(let i=1;i<5;i++)clients.push(await session());
 await browserStage('five_rooms_browser',clients);
 await closeRoomContexts(clients);
 const heavyBody=await loadStage();
 const heavy=[];
 for(let i=0;i<5;i++){
  const r=await makeRoom(heavyBody);assert.equal(r.status,200);heavy.push(r);
 }
 const sizes=roomSizes().slice(-5);assert.ok(sizes.every(x=>x>0.88*1048576&&x<1048576),JSON.stringify(sizes));
 const finish=startSample();let stop=false;
 const followers=heavy.flatMap(room=>[[room.auth,500],[room.guest,200],[room.guest,200]].map(async([headers,period])=>{
  while(!stop){const s=performance.now(); const r=await api.get(origin+'/state',{headers});assert.equal(r.status(),200);await r.dispose();await wait(Math.max(0,period-(performance.now()-s)));}
 }));
 const latency=[];
 try{
  for(let i=0;i<6;i++){
   const expected=i%2===0?{q:0,r:0}:{q:0,r:1};
   await Promise.all(heavy.map(async(room)=>{
    const prop=await api.post(origin+'/state',{headers:{origin,...room.guest},data:{kind:'propose',direction:i%2===0?2:5}});
    assert.equal(prop.status(),200);
    const revision=(await prop.json()).view.revision;
    const t=performance.now();
    const c=await api.post(origin+'/state',{headers:{origin,...room.auth},data:{kind:'confirm',revision}});
    assert.equal(c.status(),200);
    const view=await api.get(origin+'/state',{headers:room.guest});assert.equal(view.status(),200);
    assert.deepEqual((await view.json()).position,expected);
    latency.push(performance.now()-t);
   }));
   await wait(900);
  }
 }finally{stop=true;await Promise.all(followers);}
 const scale=finish();assert.deepEqual(Object.keys(scale.statuses),['200']);assert.equal(scale.unexpected_errors,0);
 measures.five_heavy_rooms_http={room_count:5,client_count:15,confirmed_turns:latency.length,p95_confirm_to_guest_read_ms:p95(latency),snapshot_sizes_bytes:sizes,...scale};
 for(let i=10;i<64;i++){const r=await makeRoom(firstBody);assert.equal(r.status,200);}
 const noRoom=await makeRoom(firstBody);assert.equal(noRoom.status,503);
 const activeAfterFull=await api.get(origin+'/state',{headers:heavy[0].guest});assert.equal(activeAfterFull.status(),200);
 const storage=sqlite.prepare('SELECT count(*) AS rooms,sum(length(CAST(snapshot AS BLOB))) AS snapshot_bytes FROM vtt_rooms').get();
 const pages=sqlite.prepare('PRAGMA page_count').get().page_count, pageBytes=sqlite.prepare('PRAGMA page_size').get().page_size;
 assert.equal(storage.rooms,64);
 const current=await api.get(origin+'/state',{headers:heavy[0].auth});
 const path=(await current.json()).playerPath;
 const close=await api.post(origin+'/state',{headers:{origin,...heavy[0].auth},data:{kind:'close-player-access',expectedPlayerPath:path}});
 assert.equal(close.status(),200);
 const revoked=await api.get(origin+'/state',{headers:heavy[0].guest});assert.equal(revoked.status(),404);
 const afterRevocation=await makeRoom(firstBody);assert.equal(afterRevocation.status,503);
 measures.pilot_storage_boundary={...storage,database_page_bytes:pages*pageBytes,create_at_capacity_status:noRoom.status,existing_guest_read_at_capacity_status:activeAfterFull.status,closed_invitation_read_status:revoked.status,create_after_closing_invitation_status:afterRevocation.status};
 console.log(JSON.stringify(measures,null,2));
}catch(e){console.log(JSON.stringify({completed:measures,error:{type:e.name,summary:String(e.message).split('\n')[0].replace(/https?:\/\/[^\s'"]+/g,'[url]').slice(0,300),where:e.stack?.match(/run\.mjs:\d+:\d+/)?.[0]}},null,2));process.exitCode=1;}
finally{await api?.dispose();await browser.close();await new Promise(r=>server.close(r));sqlite.close();}
