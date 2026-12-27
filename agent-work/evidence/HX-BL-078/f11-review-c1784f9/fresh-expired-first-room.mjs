import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {extname, resolve, sep} from 'node:path';
// npm run build:vtt-sites in the checkout before passing its path here.
const root = resolve(process.argv[2] || process.cwd());
const require = createRequire(resolve(root, 'package.json'));
const {chromium} = require('playwright');
const {Miniflare} = require(process.env.MINIFLARE_ENTRY || 'miniflare');
const assetRoot = resolve(root, 'dist/client');
const types = {'.html':'text/html', '.js':'application/javascript', '.mjs':'application/javascript', '.json':'application/json', '.css':'text/css', '.svg':'image/svg+xml', '.png':'image/png'};
const mf = new Miniflare({modules: true, script: await readFile(resolve(root, 'dist/server/index.js'), 'utf8'),
  compatibilityDate: '2026-01-01', d1Databases: {DB: 'f11-vtt'}, serviceBindings: {ASSETS: async request => {
    const path = new URL(request.url).pathname;
    const file = resolve(assetRoot, '.' + (path === '/' ? '/index.html' : path));
    if (!file.startsWith(assetRoot + sep)) return new Response(null, {status: 404});
    try {return new Response(await readFile(file), {headers: {'content-type': types[extname(file)] ?? 'application/octet-stream'}});}
    catch {return new Response(null, {status: 404});}
  }}});
let browser;
try {
  const url = await mf.ready;
  const db = await mf.getD1Database('DB');
  const sql = await readFile(resolve(root,'drizzle/0001_vtt_pilot_rooms.sql'),'utf8');
  await db.prepare(sql.trim().replace(/;$/,'')).run();
  const launchSql = await readFile(resolve(root,'drizzle/0002_vtt_room_launches.sql'),'utf8');
  await db.prepare(launchSql.trim().replace(/;$/,'')).run();
  browser = await chromium.launch({headless:true, executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--renderer-process-limit=3','--disable-site-isolation-trials']});
  const openEditor = async () => {const c = await browser.newContext({viewport:{width:1120,height:720}});const page = await c.newPage();await page.goto(url.href);await page.locator('.controls--transfer > button:not([disabled])').waitFor();return page;};
  const importMap = (page,file) => page.locator('input[type=file]').setInputFiles({name:'map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
  const awaitPosition = (page,p) => page.waitForFunction(x=>document.querySelector('#position')?.value===x,p);
  const loadPlayer = async (href) => {const c=await browser.newContext({viewport:{width:420,height:700}});const page=await c.newPage();await page.goto(href);return page;};
  const editor = await openEditor();
  const fixture = JSON.parse(await readFile(resolve(root,'test/fixtures/classic-six-regions-seed42.json'),'utf8'));
  fixture.ui.selectedHex = {q:0,r:1};
  await importMap(editor,fixture);
  await editor.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  const primary = editor.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/});
  await editor.context().route('**/activate',route=>route.fulfill({status:503}));
  const [waiting]=await Promise.all([editor.waitForEvent('popup'),primary.click()]);
  await waiting.getByText('Связь с комнатой потеряна',{exact:true}).waitFor();
  await waiting.close();
  await editor.context().unroute('**/activate');
  assert.equal((await db.prepare('SELECT count(*) AS total FROM vtt_rooms').first()).total,0);
  await db.prepare('UPDATE vtt_room_launches SET expires_at = ?').bind(Date.now()-1).run();
  const reopened = await editor.context().newPage();
  await editor.close();
  await reopened.goto(url.href);
  await reopened.locator('.controls--transfer > button:not([disabled])').waitFor();
  const mapRetained = await reopened.locator('[data-selected-hex="0,1"]').count() > 0;
  const canContinue = await reopened.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).isEnabled();
  console.log(JSON.stringify({case:'first inactive reservation expired before reopening a new tab',mapRetained,canContinue}));
  assert.equal(mapRetained&&canContinue,true,'loaded map remains available after unactivated reservation expires');
  const [master]=await Promise.all([reopened.waitForEvent('popup'),reopened.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click()]);
  await master.locator('#join').waitFor();
  await awaitPosition(master,'0,1');
  assert.equal((await db.prepare('SELECT count(*) AS total FROM vtt_rooms').first()).total,1);
  assert.equal((await db.prepare('SELECT count(*) AS total FROM vtt_room_launches').first()).total,0);
  console.log(JSON.stringify({case:'expired reservation confirmed missing before ordinary start',oneActiveRoom:true,expiredReservationPruned:true,position:'0,1'}));
} finally {await browser?.close();await mf.dispose();}
