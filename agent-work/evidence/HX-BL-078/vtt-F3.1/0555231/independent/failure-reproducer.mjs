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
  assert.equal(after.save.map.editorNames[road],undefined);
  assert.deepEqual(after.detachedRecords.find(r=>r.key===road)?.value,newName);
  const detached = fresh.locator('[data-vtt-detached-records]');
  await detached.locator('summary').click();
  await detached.locator('li').filter({hasText:/Great Road|Большая дорога/}).waitFor();
  await detached.scrollIntoViewIfNeeded();
  await fresh.screenshot({path:join(evidence,'existing-road-name-detached-confirmed.jpg'),quality:88});
  results.push({case:'name-of-existing-road-detached',requestBytes:bytes(applied.request().postDataJSON()),
    firstRevision:backup.revision, liveRevision:nameBefore.snapshot.revision, restoredRevision:after.snapshot.revision,
    roadStillExists:true,nameBefore:newName,nameAfter:null,detached:after.detachedRecords.find(r=>r.key===road),sameLink:
      (await fresh.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'))===link});
  await clean.close();

  for (const hex of ['0,1','-1,1']) {
    const base = structuredClone(fixture);
    base.map.gmNotesByHexKey[hex] = 'GM test record '+randomBytes(880_000).toString('base64');
    assert.ok(base.map.regions.some(r=>r.hexes.some(h=>h.q+','+h.r===hex)));
    const body = {...source,save:{...source.save,map:{...source.save.map,gmNotesByHexKey:base.map.gmNotesByHexKey}}};
    const reply = await context.request.post(origin+'/open',{headers:{origin},data:body});
    const result = await reply.json();
    results.push({case:'same-sized-notes-sites-launch',hex,requestBytes:bytes(body),status:reply.status(),
      ...(result.error&&{error:result.error})});
  }
  await context.close();
  await writeFile(join(evidence,'extra-result.json'),JSON.stringify(results,null,2)+'\n');
  console.log(JSON.stringify(results,null,2));
} finally {
  await browser?.close();
  await new Promise(done=>http.close(done));
  sqlite.close();
  await rm(temp,{recursive:true,force:true});
}
