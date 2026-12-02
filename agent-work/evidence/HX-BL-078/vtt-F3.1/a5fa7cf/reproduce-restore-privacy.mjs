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

  const hex='0,1';
  const oldDescription='Описание старого монастыря для игроков';
  const privateReplacement='Закрытое описание новой точки. Код 90385.';
  fixture.map.gmNotesByHexKey[hex]=oldDescription;
  const {page,context,response}=await launch(fixture);
  assert.equal(response.status(),200);
  const {masterPath}=await response.json();
  const masterKey=masterPath.slice('/master#'.length);
  const auth={origin,authorization:'Bearer '+masterKey};
  const playerURL=await page.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
  const invitePath=new URL(playerURL).pathname;
  const guestCtx=await browser.newContext({ignoreHTTPSErrors:true});
  const guest=await guestCtx.newPage();
  await guest.goto(origin+invitePath);
  const guestState=async()=>{
    const r=await guestCtx.request.get(origin+'/state',{headers:{'x-preview-room':invitePath}});
    assert.equal(r.status(),200);
    return r.json();
  };
  const masterState=async()=>{
    const r=await context.request.get(origin+'/state',{headers:auth});
    assert.equal(r.status(),200);
    return r.json();
  };
  const act=async data=>{
    const r=await context.request.post(origin+'/state',{headers:auth,data});
    assert.equal(r.status(),200);
    return (await r.json()).view;
  };
  const atMonastery=room=>room.pois.find(p=>p.q===0&&p.r===1&&p.icon.endsWith('/monastery.svg'));
  let state=await masterState();
  const original=atMonastery(state);
  assert.equal(original.fields.description,oldDescription);
  state=await act({kind:'set-object-visibility',revision:state.revision,targets:[original.visibilityKey],visibility:'show'});
  state=await act({kind:'set-poi-fields',revision:state.revision,noteId:original.noteId,fields:['description'],open:true});
  assert.equal(atMonastery(await guestState()).fields.description,oldDescription);
  const backupResponse=await context.request.get(origin+'/open?backup=1',{headers:auth});
  assert.equal(backupResponse.status(),200);
  const backup=await backupResponse.json();
  const source=response.request().postDataJSON();
  const live=structuredClone(source);
  const locator=original.visibilityKey.slice(4,original.visibilityKey.lastIndexOf(':'));
  live.save.map.vttPoiSourceIds??={};
  live.save.map.vttPoiSourceIds[locator]='c8f8185e-84aa-4f80-92ed-90d852c2d9f1';
  live.save.map.editorNames[locator]={ru:'Новая точка',en:'Replacement point'};
  live.pois.find(p=>p.visibilityKey===original.visibilityKey).authorFields={name:'Новая точка'};
  live.save.map.gmNotesByHexKey[hex]=privateReplacement;
  const edit=await context.request.post(origin+'/open',{headers:auth,data:{...live,resume:true,
    editRevision:state.revision,editBase:state.mapVersion,editId:'d'.repeat(36)}});
  assert.equal(edit.status(),200);
  state=await masterState();
  const replacement=atMonastery(state);
  assert.notEqual(replacement.noteId,original.noteId);
  assert.equal(replacement.fields.description,privateReplacement);
  assert.equal(atMonastery(await guestState())?.fields?.description,undefined);
  const clean=await browser.newContext({ignoreHTTPSErrors:true});
  const fresh=await clean.newPage();
  await fresh.goto(origin);
  await ready(fresh);
  await upload(fresh,'S0.json',{...source.save,vttMaster:{version:1,masterKey,snapshot:backup}});
  const choice=fresh.locator('[data-vtt-backup-choice]');
  await choice.waitFor();
  const policy=process.env.VTT_PRIVACY_POLICY || 'keep-newer';
  await choice.getByRole('radio',{name:policy==='keep-newer'?/Сохранить более новые записи|Keep newer notes/:/Восстановить всё из JSON|Restore everything from JSON/}).check();
  const restored=fresh.waitForResponse(r=>new URL(r.url()).pathname==='/open'&&r.request().postDataJSON()?.restoreBackup);
  await fresh.locator('[data-vtt-restore-confirm]').click();
  const applied=await restored;
  assert.equal(applied.status(),200);
  await choice.waitFor({state:'detached'});
  const guestAfter=await guestState();
  const guestPoint=atMonastery(guestAfter);
  assert.equal(guestPoint.noteId,original.noteId);
  const masterAfter=await masterState();
  const detachedName=masterAfter.detachedRecords?.find(item=>item.key===locator);
  const detachedNote=masterAfter.detachedRecords?.find(item=>item.key===hex && item.kind==='gmNotesByHexKey');
  assert.equal(detachedName?.value.ru,policy==='keep-newer' ? 'Новая точка' : undefined);
  assert.equal(detachedNote?.value,policy==='keep-newer' ? privateReplacement : undefined);
  assert.equal(JSON.stringify(guestAfter).includes(privateReplacement),false);
  assert.equal(new URL(await fresh.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href')).pathname,invitePath);
  await guest.reload();
  await guest.locator('[data-vtt-note-id="'+original.noteId+'"]').click();
  assert.equal(await guest.locator('#point-description').textContent(),oldDescription);
  await guest.locator('#player-archive-actions summary').click();
  const [download]=await Promise.all([guest.waitForEvent('download'),guest.locator('#export-player-archive').click()]);
  const archive=JSON.parse(await buffer(await download.createReadStream()));
  assert.equal(JSON.stringify(archive).includes(privateReplacement),false);
  assert.equal(archive.map.pois.find(p=>p.noteId===original.noteId).fields.description,oldDescription);
  await guest.screenshot({path:join(evidence,'player-restored-'+policy+'.jpg'),quality:82});
  const proof={case:'closed-replacement-description-stays-private',policy,target:hex,
    backupRevision:backup.revision,liveRevision:state.revision,restoredRevision:guestAfter.revision,
    originalId:original.noteId,replacementId:replacement.noteId,reattachedId:guestPoint.noteId,
    originalDescription:oldDescription,guestSawReplacementBeforeRestore:false,
    guestDescriptionAfterRestore:guestPoint.fields.description,
    actualGuestReceivedClosedDescription:guestPoint.fields.description===privateReplacement,
    restoreStatus:applied.status(),detachedName,privateNewerNoteSavedForMaster:!!detachedNote,archiveRetainsOnlySharedOriginal:true,sameInvitation:true};
  await writeFile(join(evidence,'replacement-privacy-'+policy+'.json'),JSON.stringify(proof,null,2)+'\n');
  console.log(JSON.stringify(proof));
  assert.equal(guestPoint.fields.description,oldDescription,
    'Restoring old point with keep-newer must not disclose closed description of a different point');
} finally {
  await browser?.close();
  await new Promise(done=>http.close(done));
  sqlite.close();
  await rm(temp,{recursive:true,force:true});
}
