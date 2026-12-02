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

  const before=process.env.VTT_WALKTHROUGH_BEFORE==='true';
  const opened=await launch(fixture);
  try {
    assert.equal(opened.response.status(),200);
    await opened.page.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).waitFor();
    const playerLink=await opened.page.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
    for (const [layout,viewport] of [['desktop',{width:1120,height:800}],['mobile',{width:390,height:844}]]) {
      const guest=await browser.newContext({ignoreHTTPSErrors:true,viewport,...(layout==='mobile'&&{isMobile:true,hasTouch:true})});
      try {
        const page=await guest.newPage();
        await page.goto(playerLink);
        await waitPosition(page,'0,1');
        const poi=page.locator('[data-poi="0,1"]').first();
        await poi.waitFor();
        if (!before) await page.locator('[data-poi="0,1"][data-vtt-note-id]').click();
        const note=page.locator('#personal-note');
        if (before) assert.equal(await note.count(),0);
        else {
          await note.fill('У входа разбита ступень');
          await note.blur();
          await note.scrollIntoViewIfNeeded();
        }
        await page.screenshot({path:join(evidence,(before?'before-':'after-')+layout+'.jpg'),quality:82});
      } finally {await guest.close();}
    }
  } finally { await opened.context.close(); }
} finally {
  await browser?.close();
  await new Promise(done=>http.close(done));
  sqlite.close();
  await rm(temp,{recursive:true,force:true});
}
