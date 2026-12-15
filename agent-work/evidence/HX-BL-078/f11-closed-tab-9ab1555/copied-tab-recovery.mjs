import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {extname, resolve, sep} from 'node:path';
import {buffer} from 'node:stream/consumers';
// Build the exact workspace with npm run build:vtt-sites before running.
// Usage: node copied-tab-recovery.mjs /path/to/checkout [import|newgame]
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
  const [master] = await Promise.all([editor.waitForEvent('popup'), primary.click()]);
  await master.locator('#join').waitFor();
  const href=await master.locator('#join').getAttribute('href');
  const players=await Promise.all([loadPlayer(href),loadPlayer(href)]);
  await Promise.all([master,...players].map(p=>awaitPosition(p,'0,1')));
  await players[0].locator('[data-direction="2"]').click();
  await master.locator('[data-proposal="2"]').waitFor();
  await master.locator('#confirm').click();
  await Promise.all([master,...players].map(p=>awaitPosition(p,'0,0')));
  await editor.bringToFront();
  await editor.locator('.export-menu summary').click();
  const [download] = await Promise.all([editor.waitForEvent('download'),editor.getByRole('button',{name:/JSON игры мастера|Master game JSON/}).click()]);
  const privateFile=JSON.parse(await buffer(await download.createReadStream()));
  assert.equal(privateFile.vttMaster.snapshot.position.r,0);
  assert.equal('proposal' in privateFile.vttMaster.snapshot,false);
  await master.locator('[data-direction="5"]').click();
  await master.locator('[data-proposal="5"]').waitFor();
  await master.locator('#confirm').click();
  await Promise.all([master,...players].map(p=>awaitPosition(p,'0,1')));
  const oldLive = await db.prepare('SELECT count(*) AS total FROM vtt_rooms').first();
  assert.equal(oldLive.total,1);
  await Promise.all(players.map(player=>player.context().close()));
  await master.close();
  const independentEditor = await editor.context().newPage();
  await independentEditor.goto(url.href);
  await independentEditor.getByText(/Карта игры восстановлена|Game map restored/).waitFor();
  let outageChecks=0;
  await editor.route('**/open', route => {
    if (route.request().method() !== 'HEAD') return route.continue();
    outageChecks++;
    return route.fulfill({status:503,contentType:'text/plain',body:''});
  });

  const launch = editor.getByRole('button',{name:/^(Новая игра|New game)$/});
  await editor.bringToFront();
  const [liveMaster]=await Promise.all([editor.waitForEvent('popup'),launch.click()]);
  await liveMaster.locator('#join').waitFor();
  const liveLink=await liveMaster.locator('#join').getAttribute('href');
  assert.notEqual(liveLink,href);
  const additional=[await loadPlayer(liveLink),await loadPlayer(liveLink)];
  await Promise.all(additional.map(p=>awaitPosition(p,'0,1')));
  await liveMaster.locator('[data-direction="2"]').click();
  await liveMaster.locator('[data-proposal="2"]').waitFor();
  await liveMaster.locator('#confirm').click();
  await Promise.all([liveMaster,...additional].map(p=>awaitPosition(p,'0,0')));
  assert.ok(outageChecks > 0);
  const [copy] = await Promise.all([editor.waitForEvent('popup'),
    editor.evaluate(() => { window.open('about:blank', '_blank'); })]);
  await copy.route('**/open', route => route.request().method()==='HEAD'
    ? route.fulfill({status:503,body:''}) : route.continue());
  await copy.goto(url.href);
  await copy.getByRole('alert').filter({hasText:/Не удалось проверить комнату|Unable to check the room/}).waitFor();
  const [newerMaster] = await Promise.all([independentEditor.waitForEvent('popup'),
    independentEditor.getByRole('button',{name:/^(Новая игра|New game)$/}).click()]);
  await newerMaster.locator('#join').waitFor();
  await independentEditor.waitForFunction(() => {
    return !!sessionStorage.getItem('hexcrawl-vtt-editor-room:'+location.origin)
      && !sessionStorage.getItem('hexcrawl-vtt-sign-in-draft:'+location.origin);
  });
  const action=process.argv[3] || 'import';
  if (action === 'newgame') {
    const [copiedMaster] = await Promise.all([copy.waitForEvent('popup'),
      copy.getByRole('button',{name:/^(Новая игра|New game)$/}).click()]);
    await copiedMaster.locator('#join').waitFor();
    await copiedMaster.close();
  } else {
    await importMap(copy,fixture);
    await copy.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
    await copy.waitForFunction(() => sessionStorage.getItem('hexcrawl-vtt-sign-in-draft:'+location.origin) === null);
  }
  await copy.close();
  await newerMaster.close();
  await independentEditor.close();
  await liveMaster.close();
  await Promise.all(additional.map(player=>player.context().close()));
  await editor.unroute('**/open');
  await editor.reload();
  await editor.getByText(/Карта игры восстановлена|Game map restored/).waitFor();
  const [resumed] = await Promise.all([editor.waitForEvent('popup'),primary.click()]);
  await resumed.locator('#join').waitFor();
  const sameInvitation=await resumed.locator('#join').getAttribute('href')===liveLink;
  const keepsMove=await resumed.locator('#position').textContent()==='0,0';
  console.log(JSON.stringify({action,originalTabKeptPrunedActiveRoom:sameInvitation,keptConfirmedMove:keepsMove}));
  assert.equal(sameInvitation,true);
  assert.equal(keepsMove,true);
} finally {await browser?.close();await mf.dispose();}
