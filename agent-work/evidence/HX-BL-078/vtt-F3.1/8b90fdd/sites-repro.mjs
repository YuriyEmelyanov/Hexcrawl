import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {readFile, readdir, mkdtemp, mkdir, rm, writeFile} from 'node:fs/promises';
import {createServer} from 'node:https';
import {tmpdir} from 'node:os';
import {resolve, join, extname} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {buffer} from 'node:stream/consumers';
import {pathToFileURL} from 'node:url';

const {chromium} = await import(pathToFileURL(resolve('node_modules/playwright/index.mjs')));
const buildPath=resolve(process.env.VTT_SITES_BUILD ?? 'dist');
const {default:worker} = await import(pathToFileURL(resolve(buildPath,'server/index.js')));
const root = resolve(buildPath,'client');
const sqlite = new DatabaseSync(':memory:');
const evidence = resolve(process.env.VTT_EVIDENCE_DIR ?? 'reports/HX-BL-078/sites-overflow');
const temp = await mkdtemp(join(tmpdir(),'vtt-sites-overflow-'));
const types={'.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};
for (const name of (await readdir(resolve('drizzle'))).filter(x=>x.endsWith('.sql')).sort()) {
  sqlite.exec(await readFile(resolve('drizzle',name),'utf8'));
}
let masterPartReads = 0;
const DB = {
  prepare(sql) {
    const stmt = sqlite.prepare(sql);
    return {bind(...args) { return {
      first: () => stmt.get(...args),
      all: () => {
        if (sql.includes('FROM vtt_master_document_parts')) masterPartReads++;
        return {results:stmt.all(...args)};
      },
      run: () => ({meta:{changes:stmt.run(...args).changes}})
    };}};
  },
  batch(statements) {
    sqlite.exec('BEGIN');
    try {
      const results=statements.map(s=>s.run());
      sqlite.exec('COMMIT');
      return results;
    } catch(error) { sqlite.exec('ROLLBACK'); throw error; }
  }
};
const ASSETS = {async fetch(request) {
  const url = new URL(request.url ?? request);
  const path=resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
  if (!path.startsWith(root+'/')) return new Response('Unavailable',{status:404});
  try {
    return new Response(await readFile(path),{headers:{'content-type':types[extname(path)]??'application/octet-stream'}});
  } catch {
    return new Response('Unavailable',{status:404});
  }
}};
const keyPath=join(temp,'key.pem');
const certPath=join(temp,'cert.pem');
execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-keyout',keyPath,'-out',certPath,
  '-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1'],{stdio:'ignore'});
let origin;
const http = createServer({key:await readFile(keyPath),cert:await readFile(certPath)},async(req,res)=>{
  try {
    const body=['GET','HEAD'].includes(req.method)?undefined:await buffer(req);
    const response=await worker.fetch(new Request(new URL(req.url,origin),{method:req.method,headers:req.headers,body}),{DB,ASSETS});
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch(error) {
    console.error(error);
    res.writeHead(500).end();
  }
});
let browser;
const results = [];
try {
  await new Promise((done, fail) => http.once('error', fail).listen(0, '127.0.0.1', done));
  origin = 'https://127.0.0.1:' + http.address().port;
  await mkdir(evidence, {recursive:true});
  browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
    args:['--no-sandbox','--disable-dev-shm-usage']});
  const fixture = JSON.parse(await readFile(resolve('test/fixtures/classic-six-regions-seed42.json'), 'utf8'));
  fixture.ui.selectedHex = {q:0,r:1};
  const waitPosition=(page,position)=>page.waitForFunction(pos=>
    (document.querySelector('[data-vtt-position]')?.textContent??document.querySelector('#position')?.value)===pos,position);
  const ready = page => page.locator('.controls--transfer > button:not([disabled])').waitFor();
  const bytes = value => Buffer.byteLength(JSON.stringify(value));
  const upload = (page,name,save) => page.locator('input[type=file]').setInputFiles({
    name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(save))
  });
  const launch = async base => {
    const context = await browser.newContext({ignoreHTTPSErrors:true});
    const page = await context.newPage();
    await page.goto(origin);
    await ready(page);
    await upload(page,'classic-seed42.json',base);
    await page.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
    const opened = page.waitForResponse(r=>new URL(r.url()).pathname==='/open'&&r.request().method()==='POST');
    await page.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
    const response = await opened;
    return {page,context,response};
  };
  const {page,context,response} = await launch(fixture);
  assert.equal(response.status(),200);
  const source = response.request().postDataJSON();
  const masterKey = (await response.json()).masterPath.slice('/master#'.length);
  const auth = {origin,authorization:'Bearer '+masterKey};
  const invite = page.getByRole('link',{name:/^(Ссылка игроков|Player link)$/});
  const link = await invite.getAttribute('href');
  const get = async path => (await context.request.get(origin+path,{headers:auth})).json();
  const backup = await get('/open?backup=1');
  const first = await get('/state');
  const road = 'road:1';
  const newName = {ru:'Большая дорога',en:'Great Road'};
  assert.ok(source.save.map.roads.some(r=>r.id===1&&r.segments.length));
  assert.equal(source.save.map.editorNames[road],undefined);
  const liveSave = structuredClone(source.save);
  liveSave.map.editorNames[road] = newName;
  const edit = await context.request.post(origin+'/open',{headers:auth,data:{...source,save:liveSave,resume:true,
    editRevision:first.revision,editBase:first.mapVersion,editId:'a'.repeat(36)}});
  assert.equal(edit.status(),200);
  const nameBefore = await get('/open?document=1');
  assert.deepEqual(nameBefore.save.map.editorNames[road],newName);
  const clean = await browser.newContext({ignoreHTTPSErrors:true});
  const fresh = await clean.newPage();
  await fresh.goto(origin);
  await ready(fresh);
  await upload(fresh,'S0.json',{...source.save,vttMaster:{version:1,masterKey,snapshot:backup}});
  const choice = fresh.locator('[data-vtt-backup-choice]');
  await choice.waitFor();
  await choice.getByRole('radio',{name:/Сохранить более новые записи|Keep newer notes/}).check();
  const restoredResponse = fresh.waitForResponse(r=>new URL(r.url()).pathname==='/open'&&r.request().method()==='POST'&&
    !!r.request().postDataJSON()?.restoreBackup);
  await fresh.locator('[data-vtt-restore-confirm]').click();
  const applied = await restoredResponse;
  assert.equal(applied.status(),200);
  await choice.waitFor({state:'detached'});
  const after = await get('/open?document=1');
  assert.ok(after.save.map.roads.some(r=>r.id===1&&r.segments.length));
  assert.deepEqual(after.save.map.editorNames[road],newName);
  assert.equal(after.detachedRecords.find(r=>r.key===road),undefined);
  await fresh.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).waitFor();
  await fresh.screenshot({path:join(evidence,'master-restored.jpg'),quality:80});
  results.push({case:'name-of-existing-road-preserved',requestBytes:bytes(applied.request().postDataJSON()),
    firstRevision:backup.revision, liveRevision:nameBefore.snapshot.revision, restoredRevision:after.snapshot.revision,
    roadStillExists:true,nameBefore:newName,nameAfter:after.save.map.editorNames[road],detached:after.detachedRecords.find(r=>r.key===road),sameLink:
      (await fresh.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'))===link});
  await clean.close();


  for (const policy of ['replace-all','keep-newer']) {
    const base = structuredClone(fixture);
    const hex = '0,1';
    const long = 'Запись мастера '+randomBytes(880_000).toString('base64');
    base.map.gmNotesByHexKey[hex] = long;
    const run = await launch(base);
    try {
      assert.equal(run.response.status(),200);
      const body=run.response.request().postDataJSON();
      const {masterPath}=await run.response.json();
      const masterKey=masterPath.slice('/master#'.length);
      const headers={origin,authorization:'Bearer '+masterKey};
      const session=run.context.request;
      const invite=run.page.getByRole('link',{name:/^(Ссылка игроков|Player link)$/});
      await invite.waitFor();
      const path=new URL(await invite.getAttribute('href')).pathname;
      const guestHeaders={'x-preview-room':path};
      const requestState=async (action, credentials=headers)=>{
        const r=await session.post(origin+'/state',{headers:credentials,data:action});
        assert.equal(r.status(),200);
        return (await r.json()).view;
      };
      const getJson=async (url,credentials=headers)=>{
        const r=await session.get(origin+url,{headers:credentials});
        assert.equal(r.status(),200);
        return r.json();
      };
      let master=await getJson('/state');
      const point=master.pois.find(p=>p.q===0&&p.r===1);
      assert.equal(point.fields.description,long);
      master=await requestState({kind:'set-object-visibility',revision:master.revision,targets:[point.visibilityKey],visibility:'show'});
      const getGuest=()=>getJson('/state',guestHeaders);
      const guestPoint=view=>view.pois.find(p=>p.noteId===point.noteId);
      const startReads=masterPartReads;
      assert.equal(guestPoint(await getGuest()).fields?.description,undefined);
      assert.equal(masterPartReads,startReads);
      master=await requestState({kind:'set-poi-fields',revision:master.revision,noteId:point.noteId,fields:['description'],open:true});
      assert.equal(guestPoint(await getGuest()).fields.description,long);
      assert.equal(guestPoint(await getJson('/state?view=player')).fields.description,long);
      master=await requestState({kind:'set-poi-fields',revision:master.revision,noteId:point.noteId,fields:['description'],open:false});
      assert.equal(guestPoint(await getGuest()).fields?.description,undefined);
      const snapshot=await getJson('/open?backup=1');
      assert.ok(Buffer.byteLength(JSON.stringify(snapshot)) < Buffer.byteLength(long));
      const oldSave=body.save;
      const live=structuredClone(oldSave);
      const latest='Новая запись мастера '+randomBytes(880_000).toString('base64');
      live.map.gmNotesByHexKey[hex]=latest;
      assert.equal((await session.post(origin+'/open',{headers,data:{...body,save:live,resume:true,editRevision:master.revision,
        editBase:master.mapVersion,editId:'b'.repeat(36)}})).status(),200);
      master=await getJson('/state');
      assert.equal(master.pois.find(p=>p.noteId===point.noteId).fields.description, latest);
      master=await requestState({kind:'propose-route',revision:master.revision,route:[2]});
      master=await requestState({kind:'confirm',revision:master.revision});
      assert.deepEqual(master.position,{q:0,r:0});
      const guestCtx=await browser.newContext({ignoreHTTPSErrors:true});
      const peerCtx=await browser.newContext({ignoreHTTPSErrors:true});
      const freshCtx=await browser.newContext({ignoreHTTPSErrors:true,...(policy==='keep-newer'&&{viewport:{width:400,height:850},isMobile:true,hasTouch:true})});
      try {
        const guests=await Promise.all([guestCtx.newPage(),peerCtx.newPage()]);
        const notes=['Личная запись первого игрока','Независимая запись второго игрока'];
        for (const [i,guest] of guests.entries()) {
          await guest.goto(origin+path);
          await waitPosition(guest,'0,0');
          await guest.locator('[data-vtt-note-id="'+point.noteId+'"]').click();
          await guest.locator('#personal-note').fill(notes[i]);
        }
        const fresh=await freshCtx.newPage();
        await fresh.goto(origin);
        await ready(fresh);
        await upload(fresh,'backup-long-point.json',{...oldSave,vttMaster:{version:1,masterKey,snapshot}});
        const choice=fresh.locator('[data-vtt-backup-choice]');
        await choice.waitFor();
        await choice.getByRole('radio',{name:policy==='keep-newer'?/Сохранить более новые записи|Keep newer notes/:/Восстановить всё из JSON|Restore everything from JSON/}).check();
        await choice.scrollIntoViewIfNeeded();
        await fresh.screenshot({path:join(evidence,policy+'.jpg'),quality:82});
        const post=fresh.waitForResponse(r=>new URL(r.url()).pathname==='/open'&&r.request().postDataJSON()?.restoreBackup);
        await fresh.locator('[data-vtt-restore-confirm]').click();
        const restore=await post;
        assert.equal(restore.status(),200);
        await choice.waitFor({state:'detached'});
        await Promise.all(guests.map(guest=>waitPosition(guest,'0,1')));
        const after=await getJson('/state');
        const expected=policy==='keep-newer'?latest:long;
        assert.deepEqual(after.position,{q:0,r:1});
        assert.equal(after.pois.find(p=>p.noteId===point.noteId).fields.description,expected);
        assert.equal((await getJson('/open?document=1')).save.map.gmNotesByHexKey[hex],expected);
        assert.equal(new URL(await fresh.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href')).pathname,path);
        assert.equal(guestPoint(await getGuest()).fields?.description,undefined);
        for (const [i,guest] of guests.entries()) {
          await guest.reload();
          await guest.locator('[data-vtt-note-id="'+point.noteId+'"]').click();
          assert.equal(await guest.locator('#personal-note').inputValue(),notes[i]);
        }
        results.push({case:'long-poi-description',policy,launchBytes:bytes(body),snapshotBytes:bytes(snapshot),
          restoreBytes:bytes(restore.request().postDataJSON()),descriptionLength:expected.length,launchHttp:200,restoreHttp:200,
          privateByDefault:true,disclosedExactDescription:true,sameInvitation:true,personalNotesPreserved:2});
      } finally {
        await Promise.all([guestCtx.close(),peerCtx.close(),freshCtx.close()]);
      }
    } finally {
      await run.context.close();
    }
  }
  const plain = structuredClone(source);
  plain.save.map.gmNotesByHexKey['-1,1'] = 'Запись мастера '+randomBytes(880_000).toString('base64');
  const reply = await context.request.post(origin+'/open',{headers:{origin},data:plain});
  assert.equal(reply.status(),200);
  results.push({case:'ordinary-hex-control',hex:'-1,1',launchBytes:bytes(plain),launchHttp:reply.status()});
  await context.close();
  await writeFile(join(evidence,'extra-result.json'),JSON.stringify(results,null,2)+'\n');
  console.log(JSON.stringify(results,null,2));
} finally {
  await browser?.close();
  await new Promise(done=>http.close(done));
  sqlite.close();
  await rm(temp,{recursive:true,force:true});
}
