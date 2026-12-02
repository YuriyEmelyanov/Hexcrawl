import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {buffer} from 'node:stream/consumers';
import {mkdtemp, mkdir, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,extname,sep} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {chromium} from 'playwright';

const temp=await mkdtemp(join(tmpdir(),'hx078-packed-room-'));
const filename=join(temp,'rooms.sqlite');
let sql=new DatabaseSync(filename);
let {default:worker}=await import('../../dist/server/index.js');
let failOneWrite=false;
for(const f of ['drizzle/0001_vtt_pilot_rooms.sql','drizzle/0002_vtt_room_launches.sql'])sql.exec(await readFile(f,'utf8'));
const DB={
  prepare(query){return {bind(...args){return {
    first:async()=>sql.prepare(query).get(...args),
    run:async()=>{
      if(failOneWrite&&query.startsWith('UPDATE vtt_rooms SET ')){failOneWrite=false;throw new Error('Simulated DB write failure');}
      return {meta:sql.prepare(query).run(...args)};
    }
  };}};},
  async batch(statements){
    sql.exec('BEGIN');try{const result=[];for(const statement of statements)result.push(await statement.run());sql.exec('COMMIT');return result;}
    catch(error){sql.exec('ROLLBACK');throw error;}
  }
};
const root=resolve('dist/client');
const mime={'.html':'text/html','.page':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
  '.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};
const ASSETS={async fetch(value){
  const path=new URL(value.url??value).pathname;
  const file=resolve(root,'.'+(path==='/'?'/index.html':path));
  if(!file.startsWith(root+sep))return new Response(null,{status:404});
  try{return new Response(await readFile(file),{headers:{'content-type':mime[extname(file)]??'application/octet-stream'}});}
  catch{return new Response(null,{status:404});}
}};
const http=createServer(async(req,res)=>{
  try{
    const body=['GET','HEAD'].includes(req.method)?undefined:await buffer(req);
    const response=await worker.fetch(new Request('http://'+req.headers.host+req.url,{method:req.method,headers:req.headers,body}),{DB,ASSETS});
    res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
  }catch{res.writeHead(500).end();}
});
await new Promise(resolve=>http.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+http.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const upload=(page,data,name)=>page.locator('input[type=file]').setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
const link=page=>page.getByRole('link',{name:/^(Ссылка игроков|Player link)$/});
const entry=page=>page.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/});
const controls=page=>page.locator('.controls--transfer > button:not([disabled])');
const lookup=()=>sql.prepare('SELECT revision,snapshot,player_path FROM vtt_rooms').get();
const read=async headers=>(await fetch(origin+'/state',{headers})).json();

try{
  const profile=await browser.newContext({viewport:{width:1120,height:720},acceptDownloads:true});
  const master=await profile.newPage();
  await master.goto(origin);await controls(master).waitFor();
  const input=JSON.parse(await readFile('test/fixtures/lake-reentry-map.json','utf8'));
  const {q,r}=input.ui.selectedHex=input.map.regions[0].hexes[0];
  await upload(master,input,'classic-416.json');
  await master.locator(`[data-selected-hex="${q},${r}"]`).waitFor({state:'attached'});
  await entry(master).click();
  const original=await link(master).getAttribute('href');
  const guestHeaders={'x-preview-room':new URL(original).pathname};
  const guests=[];
  for(const viewport of [{width:1120,height:720},{width:420,height:700}]){
    const page=await (await browser.newContext({viewport})).newPage();
    await page.goto(original);await page.locator('[data-visibility-mode="current"]').waitFor();guests.push(page);
  }
  await master.getByRole('button',{name:/^(Создание карты|Map tools)$/}).click();
  await master.locator('.export-menu summary').click();
  const [download]=await Promise.all([master.waitForEvent('download'),master.getByRole('button',{name:/^(JSON игры мастера|Master game JSON)$/}).click()]);
  const older=JSON.parse(await buffer(await download.createReadStream()));
  assert.equal(older.vttMaster.snapshot.visibilityMode,'current');
  await entry(master).click();await link(master).waitFor();
  const auth={authorization:'Bearer '+older.vttMaster.masterKey};
  const initial=await read(auth);
  const cells=new Set(initial.cells.map(c=>c.q+','+c.r));
  assert.equal(cells.size,416);
  const directions=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]],route=[],seen=new Set();
  const visit=(q,r)=>{
    seen.add(q+','+r);
    for(const [i,[dq,dr]]of directions.entries()){
      const k=(q+dq)+','+(r+dr);
      if(cells.has(k)&&!seen.has(k)){route.push(i);visit(q+dq,r+dr);route.push((i+3)%6);}
    }
  };
  visit(initial.position.q,initial.position.r);
  const write=(kind,extra={})=>fetch(origin+'/state',{method:'POST',headers:{...auth,'content-type':'application/json'},
    body:JSON.stringify({kind,revision:lookup().revision,...extra})});
  let walked=0;
  for(let index=0;index<route.length;index+=8){
    const proposal=route.slice(index,index+8);
    assert.equal((await write('propose-route',{route:proposal})).status,200);
    assert.equal((await write('confirm')).status,200);walked+=proposal.length;
    if(JSON.parse(lookup().snapshot).mapMemoryGzip)break;
  }
  assert.ok(walked>0&&JSON.parse(lookup().snapshot).mapMemoryGzip);
  assert.equal((await write('set-visibility-mode',{mode:'remembered'})).status,200);
  const expected=await read(guestHeaders);
  assert.ok(expected.revision>older.vttMaster.snapshot.revision&&expected.rememberedKeys.length);
  assert.notDeepEqual(expected.position,older.vttMaster.snapshot.position);
  assert.equal(expected.mapMemoryGzip,undefined);
  const row=lookup();
  failOneWrite=true;
  assert.equal((await write('set-visibility-mode',{mode:'current'})).status,503);
  assert.deepEqual(lookup(),row);
  assert.deepEqual(await read(guestHeaders),expected);

  sql.close();sql=new DatabaseSync(filename);
  ({default:worker}=await import('../../dist/server/index.js?restart'));
  const position=expected.position.q+','+expected.position.r;
  await Promise.all(guests.map(page=>page.reload()));
  for(const page of guests){
    await page.locator('[data-visibility-mode="remembered"]').waitFor();
    assert.equal(page.url(),original);assert.equal(await page.locator('#position').textContent(),position);
  }
  assert.deepEqual(await read(guestHeaders),expected);

  const fresh=await (await browser.newContext({viewport:{width:1120,height:720}})).newPage();
  await fresh.goto(origin);await controls(fresh).waitFor();
  await upload(fresh,older,'old-private-room.json');
  await fresh.locator('[data-vtt-import-notice]').waitFor();
  assert.equal(await link(fresh).getAttribute('href'),original);
  assert.equal(await fresh.locator('[data-vtt-position]').textContent(),position);
  assert.equal(await fresh.locator('[data-vtt-view-mode="remembered"]').getAttribute('aria-pressed'),'true');
  for(const page of guests){
    assert.equal(page.url(),original);
    assert.deepEqual(await page.evaluate(async()=> (await fetch('/state',{headers:{'x-preview-room':location.pathname}})).json()),expected);
  }
  assert.equal(sql.prepare('SELECT count(*) AS count FROM vtt_rooms').get().count,1);
  const evidence='reports/HX-BL-078/packed-room';
  await mkdir(evidence,{recursive:true});
  await fresh.screenshot({path:join(evidence,'restored-master.jpg'),quality:80});
  await guests[1].screenshot({path:join(evidence,'restored-guest.jpg'),quality:78});

  const [reply]=await Promise.all([
    fresh.waitForResponse(response=>new URL(response.url()).pathname==='/state'&&response.request().method()==='POST'),
    fresh.getByRole('button',{name:/^(Обновить ссылку|Renew link)$/}).click()
  ]);
  assert.equal(reply.status(),200);
  await fresh.waitForFunction(href=>[...document.querySelectorAll('.vtt-game-controls a')].some(a=>a.href!==href),original);
  assert.notEqual(await link(fresh).getAttribute('href'),original);
  assert.equal((await read(guestHeaders)).revoked,true);
  for(const page of guests)await page.locator('[data-room-layer]').waitFor({state:'detached'});
  console.log(JSON.stringify({fixture:'lake-reentry-map.json',hexes:cells.size,oldRevision:older.vttMaster.snapshot.revision,
    liveRevision:expected.revision,confirmedTransitions:walked,laterPosition:expected.position,rememberedCells:expected.rememberedKeys.length,
    storageFailureAtomic:true,workerAndDbRestart:true,olderPrivateFileReopened:true,twoGuestLinksPreserved:true,
    exactGuestProjectionsPreserved:true,retiredLinksStillRevoked:true,
    environment:'Built Sites Worker/static assets, SQLite D1 interface with real migrations, Chromium 1120x720 and 420x700'}));
}finally{
  await browser.close();await new Promise(resolve=>http.close(resolve));sql.close();await rm(temp,{recursive:true,force:true});
}
