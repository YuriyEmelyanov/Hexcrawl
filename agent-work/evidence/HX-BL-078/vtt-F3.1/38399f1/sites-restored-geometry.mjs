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
try {
  await new Promise((done,fail)=>http.once('error',fail).listen(0,'127.0.0.1',done));
  origin='https://127.0.0.1:'+http.address().port;
  await mkdir(evidence,{recursive:true});
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  const fixture=JSON.parse(await readFile(resolve('test/fixtures/classic-six-regions-seed42.json'),'utf8'));
  fixture.ui.selectedHex={q:0,r:1};
  const realHex=fixture.map.regions.flatMap(r=>r.hexes).find(hex=>!fixture.map.regions.some(r=>[r.centerHex,...r.pointsOfInterest]
    .some(p=>p?.q===hex.q&&p?.r===hex.r)));
  assert.ok(realHex);
  const keyOf=({q,r})=>q+','+r;
  const largeNote='Большая авторская запись 🗺️ '+randomBytes(1_200_000).toString('base64');
  const results=[];
  const waitPosition=(page,position)=>page.waitForFunction(pos=>
    (document.querySelector('[data-vtt-position]')?.textContent??document.querySelector('#position')?.value)===pos,position);
  const invite=page=>page.getByRole('link',{name:/^(Ссылка игроков|Player link)$/});

  for(const policy of ['replace-all','keep-newer']) {
    const keep=policy==='keep-newer';
    const masterCtx=await browser.newContext({ignoreHTTPSErrors:true});
    const freshCtx=await browser.newContext({ignoreHTTPSErrors:true,...(keep&&{viewport:{width:400,height:850},hasTouch:true,isMobile:true})});
    const peers=await Promise.all([browser.newContext({ignoreHTTPSErrors:true}),browser.newContext({ignoreHTTPSErrors:true})]);
    try {
      const editor=await masterCtx.newPage();
      await editor.goto(origin);
      const ready=page=>page.locator('.controls--transfer > button:not([disabled])').waitFor();
      const upload=(page,name,save)=>page.locator('input[type=file]').setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(save))});
      await ready(editor);
      await upload(editor,'classic-seed42.json',fixture);
      await editor.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
      const opened=editor.waitForResponse(r=>new URL(r.url()).pathname==='/open'&&r.request().method()==='POST'&&r.ok());
      await editor.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
      const response=await opened;
      const source=response.request().postDataJSON();
      const {masterPath}=await response.json();
      await invite(editor).waitFor();
      const link=await invite(editor).getAttribute('href');
      const playerPath=new URL(link).pathname;
      const masterKey=masterPath.slice('/master#'.length);
      const auth={origin,authorization:'Bearer '+masterKey};
      const get=async path=>(await masterCtx.request.get(origin+path,{headers:auth})).json();
      const setup=await get('/state');
      const point=setup.pois.find(p=>p.q===0&&p.r===1&&p.visibilityKey);
      assert.ok(point);
      const show=await masterCtx.request.post(origin+'/state',{headers:auth,
        data:{kind:'set-object-visibility',revision:setup.revision,targets:[point.visibilityKey],visibility:'show'}});
      assert.equal(show.status(),200);
      const backup=await get('/open?backup=1');
      let newest=source;
      let noteKey=keyOf(realHex);
      if (keep) {
        await editor.getByRole('button',{name:/^(Создание карты|Map tools)$/}).click();
        await editor.locator('polygon.hex.candidate[data-hex-key="-2,1"]').dispatchEvent('click');
        await editor.locator('polygon.hex[data-hex-key="-2,1"]:not(.candidate)').waitFor({state:'attached'});
        const synced=editor.waitForResponse(r=>new URL(r.url()).pathname==='/open'&&r.request().method()==='POST'&&
          Number.isSafeInteger(r.request().postDataJSON()?.editRevision)&&r.ok());
        await editor.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
        newest=(await synced).request().postDataJSON();
        await invite(editor).waitFor();
        const previousHexes=new Set(source.save.map.regions.flatMap(r=>r.hexes).map(keyOf));
        const newRegions=newest.save.map.regions;
        const added=newRegions.flatMap(r=>r.hexes).find(hex=>!previousHexes.has(keyOf(hex))&&
          !newRegions.some(r=>[r.centerHex,...r.pointsOfInterest].some(p=>p&&keyOf(p)===keyOf(hex))));
        assert.ok(added,'normal editor expanded the actual map');
        noteKey=keyOf(added);
      }
      const first=await get('/state');
      const large=structuredClone(newest.save);
      large.map.gmNotesByHexKey[noteKey]=largeNote;
      const editing={...newest,save:large,resume:true,editRevision:first.revision,editBase:first.mapVersion,editId:'e'.repeat(36)};
      const size=Buffer.byteLength(JSON.stringify(editing));
      assert.ok(size>1024*1024&&size<4*1024*1024);
      const edit=await masterCtx.request.post(origin+'/open',{headers:auth,data:editing});
      assert.equal(edit.status(),200);
      assert.equal((await get('/open?document=1')).save.map.gmNotesByHexKey[noteKey],largeNote);
      const action=async(kind,revision)=>{
        const res=await masterCtx.request.post(origin+'/state',{headers:auth,
          data:{kind,revision,...(kind==='propose-route'&&{route:[2]})}});
        assert.equal(res.status(),200);
        return (await res.json()).view;
      };
      const edited=await get('/state');
      const proposed=await action('propose-route',edited.revision);
      const moved=await action('confirm',proposed.revision);
      assert.deepEqual(moved.position,{q:0,r:0});

      const guests=await Promise.all(peers.map(p=>p.newPage()));
      await Promise.all(guests.map(page=>page.goto(link)));
      await Promise.all(guests.map(page=>waitPosition(page,'0,0')));
      const notes=['Ступень №1','Ступень №2'];
      const localNote=page=>page.locator('#personal-note');
      for(let i=0;i<guests.length;i++){
        await guests[i].locator('[data-vtt-note-id="'+point.noteId+'"]').click();
        assert.equal(await localNote(guests[i]).inputValue(),'');
        await localNote(guests[i]).fill(notes[i]);
      }
      const guestHeaders={'x-preview-room':playerPath};
      assert.equal((await peers[0].request.get(origin+'/open?document=1',{headers:guestHeaders})).status(),404);
      const starts=masterPartReads;
      const guestState=await (await peers[0].request.get(origin+'/state',{headers:guestHeaders})).json();
      assert.equal(masterPartReads,starts,'guest polls avoid the private document query');
      assert.equal(guestState.save,undefined);
      assert.equal(guestState.detachedRecords,undefined);
      assert.ok(!JSON.stringify(guestState).includes('Большая авторская запись'));

      const fresh=await freshCtx.newPage();
      await fresh.goto(origin);
      await ready(fresh);
      await upload(fresh,'old-master.json',{...source.save,vttMaster:{version:1,masterKey,snapshot:backup}});
      await waitPosition(fresh,'0,0');
      const choice=fresh.locator('[data-vtt-backup-choice]');
      const confirm=fresh.locator('[data-vtt-restore-confirm]');
      await choice.waitFor();
      if (keep) await fresh.locator('polygon.hex[data-hex-key="'+noteKey+'"]:not(.candidate)').waitFor({state:'attached'});
      assert.equal((await get('/state')).revision,moved.revision);
      const name=keep?/Сохранить более новые записи|Keep newer notes/:/Восстановить всё из JSON|Restore everything from JSON/;
      if (!keep) {
        await action('propose-route',moved.revision);
        await choice.getByRole('radio',{name}).check();
        await confirm.click();
        await fresh.locator('[data-vtt-restore-message]').filter({hasText:/Комната обновилась|The room changed/}).waitFor();
        assert.ok(await confirm.isDisabled());
        await Promise.all(guests.map(g=>waitPosition(g,'0,0')));
      }
      await choice.getByRole('radio',{name}).check();
      await choice.scrollIntoViewIfNeeded();
      await fresh.screenshot({path:join(evidence,policy+'.jpg'),quality:78});
      await confirm.click();
      await choice.waitFor({state:'detached'});
      await Promise.all([waitPosition(fresh,'0,1'),...guests.map(g=>waitPosition(g,'0,1'))]);
      const restored=await get('/open?document=1');
      assert.equal(restored.snapshot.revision,moved.revision+(keep?1:2));
      assert.equal(restored.save.map.gmNotesByHexKey[noteKey],source.save.map.gmNotesByHexKey[noteKey]);
      if (keep) {
        await fresh.locator('polygon.hex[data-hex-key="'+noteKey+'"]:not(.candidate)').waitFor({state:'detached'});
        assert.equal(restored.detachedRecords.find(r=>r.key===noteKey)?.value,largeNote);
        assert.equal((await get('/state')).detachedRecords.find(r=>r.key===noteKey)?.value,largeNote);
        const projected=await (await peers[0].request.get(origin+'/state',{headers:guestHeaders})).json();
        assert.equal(projected.detachedRecords,undefined);
      }
      assert.equal(await invite(fresh).getAttribute('href'),link);
      for(let i=0;i<guests.length;i++){
        await guests[i].reload();
        await waitPosition(guests[i],'0,1');
        await guests[i].locator('[data-vtt-note-id="'+point.noteId+'"]').click();
        assert.equal(await localNote(guests[i]).inputValue(),notes[i]);
      }
      const again=await action('propose-route',restored.snapshot.revision);
      await action('confirm',again.revision);
      await Promise.all(guests.map(g=>waitPosition(g,'0,0')));
      results.push({policy,bytes:size,initial:backup.revision,beforeConfirmation:moved.revision,restored:restored.snapshot.revision,
        roomAndInvitationPreserved:true,guestContexts:2,masterOnlyStorage:true,freshBrowserReadLatest:true,personalNotesOfBothGuestsKept:true,
        forcedStaleRevisionBeforeConfirmation:!keep,largeDetachedNotePreserved:keep});
    } finally {
      await Promise.all([masterCtx.close(),freshCtx.close(),...peers.map(p=>p.close())]);
    }
  }
  await writeFile(join(evidence,'result.json'),JSON.stringify(results,null,2)+'\n');
  console.log(JSON.stringify(results));
} finally {
  await browser?.close();
  await new Promise(done=>http.close(done));
  sqlite.close();
  await rm(temp,{recursive:true,force:true});
}
