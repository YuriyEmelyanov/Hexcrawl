import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {extname, resolve, sep} from 'node:path';
import {buffer} from 'node:stream/consumers';
// Build the checkout with npm run build:vtt-sites. Pass its path as the first argument.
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
  editor.setDefaultTimeout(15000);
  await Promise.all(players.map(player=>player.context().close()));
  await master.close();
  const profile = editor.context();
  const other = JSON.parse(await readFile(resolve(root,'test/fixtures/engraved-classic-map.json'),'utf8'));
  other.ui.selectedHex = {q:-3,r:5};
  await importMap(editor,other);
  await editor.locator('[data-selected-hex="-3,5"]').waitFor({state:'attached'});
  const waitForActivation = route => route.fulfill({status:503,body:'Temporary test outage'});
  await profile.route('**/activate',waitForActivation);
  const [reserved] = await Promise.all([editor.waitForEvent('popup'),primary.click()]);
  await reserved.getByText('Связь с комнатой потеряна',{exact:true}).waitFor();
  assert.equal((await db.prepare('SELECT COUNT(*) AS total FROM vtt_room_launches').first()).total,1);
  const reopened=await profile.newPage();
  await reserved.close();
  await editor.close();
  await profile.unroute('**/activate',waitForActivation);
  const outage = route => route.request().method()==='HEAD' ? route.fulfill({status:503,body:''}) : route.continue();
  await reopened.route('**/open',outage);
  await reopened.goto(url.href);
  await reopened.getByRole('alert').filter({hasText:/Не удалось проверить комнату|Unable to check the room/}).waitFor();
  await reopened.locator('[data-selected-hex="-3,5"]').waitFor({state:'attached'});
  await db.prepare('UPDATE vtt_room_launches SET expires_at = ?').bind(Date.now()-1000).run();
  await reopened.unroute('**/open',outage);
  let transient=0;
  const failedResume=route=>{
    if (route.request().method()==='POST') {
      transient++;
      return route.fulfill({status:503,body:''});
    }
    return route.continue();
  };
  await reopened.route('**/open',failedResume);
  const button=reopened.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/});
  await button.click();
  await reopened.getByRole('alert').filter({hasText:/Не удалось подключиться|Unable to connect/}).waitFor();
  assert.equal(transient,1);
  await reopened.unroute('**/open',failedResume);
  await reopened.route('**/open', outage);
  const newGame = reopened.getByRole('button',{name:/^(Новая игра|New game)$/});
  let activationQueued;
  let capturedActivation;
  const activationQueuedPromise = new Promise(resolve=>{activationQueued = resolve;});
  const holdActivation = async route=>{
    const request = route.request();
    if (!capturedActivation) {
      capturedActivation = {url: request.url(), method: request.method(), headers: await request.allHeaders()};
      await route.abort();
      activationQueued();
    } else {
      await route.abort();
    }
  };
  await profile.route('**/activate',holdActivation);
  const [replacement] = await Promise.all([reopened.waitForEvent('popup'),newGame.click()]);
  await Promise.race([activationQueuedPromise,new Promise((_, reject)=>{const timer=setTimeout(()=>reject(new Error('master never requested activation')),15000);timer.unref();})]);
  const replacementKey = capturedActivation.headers.authorization?.slice('Bearer '.length) ?? '';
  assert.equal(replacementKey.length,32);
  await replacement.close();
  await button.waitFor();
  await reopened.waitForFunction(() => [...document.querySelectorAll('.vtt-preview-entry button')].some(button => /^(Гекскроул|Hexcrawl)$/.test(button.textContent) && !button.disabled));
  await reopened.unroute('**/open', outage);
  assert.equal((await db.prepare('SELECT COUNT(*) AS total FROM vtt_rooms').first()).total,1);

  let sawReplacementHead;
  let allowOldResume;
  let sawOldResume;
  const allowOldResumePromise = new Promise(resolve=>{allowOldResume = resolve;});
  const sawOldResumePromise = new Promise(resolve=>{sawOldResume = resolve;});
  const postponeOldResume = async route=>{
    const key = route.request().headers().authorization?.slice('Bearer '.length);
    const method = route.request().method();
    if (method==='HEAD' && key===replacementKey) {
      const actual = await route.fetch();
      sawReplacementHead = actual.status();
      return route.fulfill({response:actual});
    }
    if (method==='POST' && key===privateFile.vttMaster.masterKey) {
      sawOldResume(true);
      await allowOldResumePromise;
    }
    return route.continue();
  };
  await reopened.route('**/open',postponeOldResume);
  const [retry] = await Promise.all([reopened.waitForEvent('popup'),button.click()]);
  await Promise.race([sawOldResumePromise,new Promise((_, reject)=>{const timer=setTimeout(()=>reject(new Error('A was not resumed')),15000);timer.unref();})]);
  let replacementLink;
  try {
    // A request already sent by the original master can complete after the
    // popup closes. Deliver that captured request to the unmodified Worker.
    const activation = await mf.dispatchFetch(capturedActivation.url, capturedActivation);
    assert.equal(activation.status,204);
    assert.equal((await db.prepare('SELECT COUNT(*) AS total FROM vtt_rooms').first()).total,2);
    const state = await mf.dispatchFetch(new URL('/state',url), {
      headers:{authorization:capturedActivation.headers.authorization}
    });
    assert.equal(state.status,200);
    const stateView = await state.json();
    replacementLink = new URL(stateView.playerPath,url).href;
  } finally {
    allowOldResume();
  }
  await retry.locator('#join').waitFor();
  const retryLink = await retry.locator('#join').getAttribute('href');
  const retryPosition = await retry.locator('#position').textContent();
  await reopened.unroute('**/open',postponeOldResume);
  const [secondRetry] = await Promise.all([reopened.waitForEvent('popup'),button.click()]);
  await secondRetry.locator('#join').waitFor();
  const secondRetryLink = await secondRetry.locator('#join').getAttribute('href');
  const secondRetryPosition = await secondRetry.locator('#position').textContent();
  const fresh = await profile.newPage();
  await fresh.goto(url.href);
  await fresh.getByText(/Карта игры восстановлена|Game map restored/).waitFor();
  const freshButton = fresh.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/});
  const [control] = await Promise.all([fresh.waitForEvent('popup'),freshButton.click()]);
  await control.locator('#join').waitFor();
  const freshLink = await control.locator('#join').getAttribute('href');
  const freshPosition = await control.locator('#position').textContent();
  const activeRooms = (await db.prepare('SELECT COUNT(*) AS total FROM vtt_rooms').first()).total;
  console.log(JSON.stringify({case:'replacement activates after retry starts and before older resume completes',
    replacementHead:sawReplacementHead??null, retryPosition, secondRetryPosition, freshPosition,
    retryMatchesOldGame:retryLink===href, secondRetryMatchesOldGame:secondRetryLink===href,
    freshMatchesReplacement:freshLink===replacementLink,activeRooms}));
  assert.notEqual(replacementLink,href);
  assert.equal(freshLink,replacementLink);
  assert.equal(activeRooms,2);
} finally {await browser?.close();await mf.dispose();}
