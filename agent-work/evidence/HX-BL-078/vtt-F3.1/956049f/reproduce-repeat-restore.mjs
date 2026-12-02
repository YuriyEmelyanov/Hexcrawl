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

  const hex = '0,1';
  const originalDescription = 'Описание исходной точки, открытое в S0';
  const laterDescription = 'Изменённое описание той же точки';
  fixture.map.gmNotesByHexKey[hex] = originalDescription;
  const {page, context, response} = await launch(fixture);
  assert.equal(response.status(), 200);
  const {masterPath} = await response.json();
  const masterKey = masterPath.slice('/master#'.length);
  const auth = {origin, authorization: 'Bearer ' + masterKey};
  const source = response.request().postDataJSON();
  const pointAtHex = state => state.pois.find(p => p.q === 0 && p.r === 1 && p.icon.endsWith('/monastery.svg'));
  const retrieve = async (ctx, url, headers) => {
    const r = await ctx.request.get(origin + url, {headers});
    assert.equal(r.status(), 200);
    return r.json();
  };
  const master = () => retrieve(context, '/state', auth);
  const saved = () => retrieve(context, '/open?backup=1', auth);
  const document = () => retrieve(context, '/open?document=1', auth);
  const change = async action => {
    const {revision} = await master();
    const r = await context.request.post(origin + '/state', {headers: auth, data: {...action, revision}});
    assert.equal(r.status(), 200);
  };
  const sync = async (description, editId, newIdentity) => {
    const state = await master();
    const currentDocument = await document();
    const save = structuredClone(currentDocument.save);
    if (newIdentity) {
      save.map.vttPoiSourceIds ??= {};
      save.map.vttPoiSourceIds[locator] = newIdentity;
    }
    save.map.gmNotesByHexKey[hex] = description;
    const r = await context.request.post(origin + '/open', {headers:auth,data:{...source,save,resume:true,
      editRevision:state.revision,editBase:state.mapVersion,editId}});
    assert.equal(r.status(), 200, await r.text());
    return pointAtHex(await master());
  };
  const restore = async (save, snapshot, policy, keepPage = false) => {
    const clean = await browser.newContext({ignoreHTTPSErrors: true});
    try {
      const fresh = await clean.newPage();
      await fresh.goto(origin);
      await ready(fresh);
      await upload(fresh, 'saved.json', {...save, vttMaster: {version:1, masterKey, snapshot}});
      const choice = fresh.locator('[data-vtt-backup-choice]');
      await choice.getByRole('radio',{name:policy==='keep-newer'?/Сохранить более новые записи|Keep newer notes/:/Восстановить всё из JSON|Restore everything from JSON/}).check();
      const replied = fresh.waitForResponse(r => new URL(r.url()).pathname === '/open' && r.request().postDataJSON()?.restoreBackup);
      await fresh.locator('[data-vtt-restore-confirm]').click();
      assert.equal((await replied).status(), 200);
      await choice.waitFor({state:'detached'});
      return keepPage ? {fresh, clean, doc:await document()} : document();
    } finally {
      if (!keepPage) await clean.close();
    }
  };
  const original = pointAtHex(await master());
  const locator = original.visibilityKey.slice(4, original.visibilityKey.lastIndexOf(':'));
  await change({kind:'set-visibility-mode', mode:'remembered'});
  await change({kind:'set-object-visibility', targets:[original.visibilityKey], visibility:'show'});
  await change({kind:'set-poi-fields', noteId:original.noteId, fields:['description'], open:true});
  const backup = await saved();
  const originalSave = (await document()).save;
  const invitePath = new URL(await page.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href')).pathname;
  const guests = await browser.newContext({ignoreHTTPSErrors: true});
  const guest = await guests.newPage();
  await guest.goto(origin + invitePath);
  const guestState = () => retrieve(guests, '/state', {'x-preview-room':invitePath});
  assert.equal(pointAtHex(await guestState()).fields.description, originalDescription);
  const policyResults = [];
  for (const [policy, editId, expected] of [['replace-all', 'a'.repeat(36), originalDescription], ['keep-newer', 'b'.repeat(36), laterDescription]]) {
    assert.equal((await sync(laterDescription, editId)).noteId, original.noteId);
    const live = await master();
    assert.equal(pointAtHex(await guestState()).fields.description, laterDescription);
    const after = await restore(originalSave, backup, policy);
    const afterGuest = await guestState();
    assert.equal(afterGuest.visibilityMode, 'remembered');
    assert.equal(pointAtHex(afterGuest).noteId, original.noteId);
    assert.equal(after.save.map.gmNotesByHexKey[hex], expected);
    assert.equal(pointAtHex(afterGuest).fields.description, expected);
    assert.equal(after.detachedRecords.some(record => record.kind === 'gmNotesByHexKey'), false);
    policyResults.push({policy, originalId:original.noteId, backupRevision:backup.revision, liveRevision:live.revision,
      restoredRevision:after.snapshot.revision, expectedDescription:expected, actualGuestDescription:pointAtHex(afterGuest).fields.description});
  }
  await writeFile(join(evidence, 'same-id-open-description-ui-run.json'), JSON.stringify({mode:'remembered',hex,policies:policyResults}, null, 2) + '\n');
  const detachedDescriptions = [];
  const replacements = ['Отдельная закрытая запись первой заменяющей точки', 'Другая закрытая запись второй заменяющей точки'];
  let editor = (await restore(originalSave, backup, 'replace-all', true)).fresh;
  const applyEditThroughEditor = async (editor, description) => {
    const getButton = name => editor.getByRole('button', {name});
    await editor.bringToFront();
    await getButton(/^(Создание карты|Map tools)$/).click();
    await editor.locator('polygon.hex[data-hex-key="0,1"]').dispatchEvent('click');
    await editor.locator('[data-poi-done]').click();
    const editPoint = getButton(/^(Редактировать точку интереса|Edit point of interest)$/);
    const type = editor.getByRole('combobox', {name:/^(Выберите точку интереса|Choose a point of interest)$/});
    await editPoint.click();
    const previousType = await type.inputValue();
    assert.ok(previousType);
    await type.selectOption('');
    await editor.locator('[data-vtt-poi-owner="' + locator + '"]').waitFor({state:'detached'});
    await editPoint.click();
    await type.selectOption(previousType);
    await editor.locator('[data-vtt-poi-owner="' + locator + '"]').waitFor({state:'attached'});
    const notes = editor.locator('button.gm-notes__text');
    if (await notes.isHidden()) await editor.locator('[data-poi-done]').click();
    await notes.click();
    const textarea = editor.locator('#gm-notes-text');
    await textarea.fill(description);
    await textarea.press('Escape');
    await editor.locator('[data-poi-done]').click();
    const readSync = editor.waitForResponse(r => new URL(r.url()).pathname === '/open' && r.request().method() === 'POST' && Number.isSafeInteger(r.request().postDataJSON()?.editRevision));
    await getButton(/^(Гекскроул|Hexcrawl)$/).click();
    const synced = await readSync;
    assert.equal(synced.status(), 200, await synced.text());
    const editedMap = synced.request().postDataJSON().save.map;
    assert.match(editedMap.vttPoiSourceIds[locator], /^[0-9a-f-]{36}$/);
    assert.equal(editedMap.gmNotesByHexKey[hex], description);
    return {point:pointAtHex(await master()), sourceId:editedMap.vttPoiSourceIds[locator]};
  };
  for (const [index, description] of replacements.entries()) {
    const {point:replacement, sourceId} = await applyEditThroughEditor(editor, description);
    assert.notEqual(replacement.noteId, original.noteId);
    assert.equal(replacement.fields.description, description);
    assert.equal(JSON.stringify(await guestState()).includes(description), false);
    const live = await master();
    await editor.context().close();
    const restored = await restore(originalSave, backup, 'keep-newer', true);
    const {fresh, doc} = restored;
    assert.equal(pointAtHex(await guestState()).fields.description, originalDescription);
    const detached = doc.detachedRecords.filter(record => record.kind === 'gmNotesByHexKey' && record.key === hex);
    assert.equal(detached.some(record => record.value === description), true);
    const details = fresh.locator('[data-vtt-detached-records]');
    await details.getByText(description, {exact:true}).waitFor({state:'attached'});
    if (await details.getAttribute('open') === null) await details.locator('summary').click();
    const visibleRecords = await details.locator('li').allTextContents();
    assert.ok(visibleRecords.includes(description));
    await details.scrollIntoViewIfNeeded();
    await fresh.screenshot({path:join(evidence, 'repeated-restore-' + (index + 1) + '.jpg'), quality:82});
    detachedDescriptions.push({noteId:replacement.noteId, sourceId, liveRevision:live.revision, restoredRevision:doc.snapshot.revision,
      records:detached, visibleRecords, description});
    editor = fresh;
  }
  assert.notEqual(detachedDescriptions[0].noteId, detachedDescriptions[1].noteId);
  assert.deepEqual(detachedDescriptions[1].records.map(record => record.value), replacements);
  assert.deepEqual(detachedDescriptions[1].visibleRecords, replacements);
  assert.deepEqual(detachedDescriptions[1].records.map(record => record.pointIds[0]), detachedDescriptions.map(record => record.sourceId));
  const backupWithNotes = await saved();
  assert.deepEqual(backupWithNotes.recovery.detachedRecords.map(record => record.value), replacements);
  const liveWithNotes = await document();
  await change({kind:'set-visibility-mode', mode:'current'});
  const repeated = await restore(liveWithNotes.save, backupWithNotes, 'keep-newer');
  assert.deepEqual(repeated.detachedRecords.map(record => record.value), replacements);
  const guestVisible = await guestState();
  assert.equal(pointAtHex(guestVisible).fields.description, originalDescription);
  assert.equal(replacements.some(description => JSON.stringify(guestVisible).includes(description)), false);
  await guest.reload();
  await guest.locator('[data-vtt-note-id="'+original.noteId+'"]').click();
  await guest.locator('#player-archive-actions summary').click();
  const [archiveDownload] = await Promise.all([guest.waitForEvent('download'),guest.locator('#export-player-archive').click()]);
  const archive = JSON.parse(await buffer(await archiveDownload.createReadStream()));
  assert.equal(replacements.some(description => JSON.stringify(archive).includes(description)), false);
  const evidenceRecord = {mode:'remembered',hex,originalId:original.noteId,backupRevision:backup.revision,restorePolicy:'keep-newer',
    preservedFirstDetachedRecord:true, repeatedRestoreDeduplicated:true, masterBackupContainsBoth:true,
    guestAndArchiveExcludeBoth:true, events:detachedDescriptions};
  await writeFile(join(evidence, 'repeated-detached-records-ui.json'), JSON.stringify(evidenceRecord, null, 2) + '\n');
  console.log(JSON.stringify({sameIdControl:'passed', repeatedRestore:evidenceRecord}));
} finally {
  await browser?.close();
  await new Promise(done=>http.close(done));
  sqlite.close();
  await rm(temp,{recursive:true,force:true});
}
