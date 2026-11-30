import assert from 'node:assert/strict';
import {execFileSync, spawn} from 'node:child_process';
import {buffer} from 'node:stream/consumers';
import {randomBytes} from 'node:crypto';
import {createServer as createHttpsServer} from 'node:https';
import {request as httpRequest} from 'node:http';
import {createServer as createNetServer} from 'node:net';
import {mkdir, mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {extname, isAbsolute, join, relative, resolve, sep} from 'node:path';
import {chromium} from 'playwright';
import {startPreview} from '../../scripts/vtt-preview/server.mjs';

const loopback = '127.0.0.1';
const evidenceDir = resolve('reports/HX-BL-078/production-https');
const contentTypes = new Map([
  ['.css', 'text/css; charset=utf-8'], ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'], ['.json', 'application/json; charset=utf-8'],
  ['.png', 'image/png'], ['.svg', 'image/svg+xml']
]);

function listen(server, port) {
  return new Promise((resolveListen, reject) => {
    server.once('error', reject);
    server.listen(port, loopback, () => {
      server.off('error', reject);
      resolveListen();
    });
  });
}

function close(server) {
  if (!server?.listening) return Promise.resolve();
  return new Promise((resolveClose, reject) => server.close(error => error ? reject(error) : resolveClose()));
}

async function reservePort() {
  const server = createNetServer();
  await listen(server, 0);
  const port = server.address().port;
  await close(server);
  return port;
}

function runBuild(env) {
  return new Promise((resolveBuild, reject) => {
    const child = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build'], {
      env: {...process.env, ...env}, stdio: 'inherit'
    });
    child.once('error', reject);
    child.once('exit', (code, signal) => code === 0 ? resolveBuild() :
      reject(new Error(`production build failed (${signal ?? code})`)));
  });
}

async function builtAssetsContain(value, directory = resolve('dist')) {
  for (const entry of await readdir(directory, {withFileTypes: true})) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (await builtAssetsContain(value, path)) return true;
    } else if ((await readFile(path)).includes(Buffer.from(value))) {
      return true;
    }
  }
  return false;
}

function tlsMaterial(directory) {
  const keyPath = join(directory, 'key.pem');
  const certPath = join(directory, 'cert.pem');
  execFileSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
    '-keyout', keyPath, '-out', certPath, '-subj', '/CN=127.0.0.1',
    '-addext', 'subjectAltName=IP:127.0.0.1'
  ], {stdio: 'ignore'});
  return Promise.all([readFile(keyPath), readFile(certPath)]).then(([key, cert]) => ({key, cert}));
}

function staticServer(tls, root) {
  return createHttpsServer(tls, async (req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'https://localhost').pathname);
      const requested = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
      const fromRoot = relative(root, requested);
      if (fromRoot === '..' || fromRoot.startsWith('..' + sep) || isAbsolute(fromRoot)) throw new Error('outside build');
      const body = await readFile(requested);
      res.writeHead(200, {'content-type': contentTypes.get(extname(requested)) ?? 'application/octet-stream',
        'cache-control': 'no-store'});
      res.end(body);
    } catch {
      res.writeHead(404, {'content-type': 'text/plain; charset=utf-8'});
      res.end('Not found');
    }
  });
}

function proxyServer(tls, target) {
  return createHttpsServer(tls, (req, res) => {
    const base = target();
    if (!base) {
      res.writeHead(503).end();
      return;
    }
    const destination = new URL(req.url, base);
    const upstream = httpRequest(destination, {
      method: req.method,
      headers: {...req.headers, host: destination.host}
    }, response => {
      res.writeHead(response.statusCode, response.headers);
      response.pipe(res);
    });
    upstream.once('error', error => {
      if (!res.headersSent) res.writeHead(502, {'content-type': 'text/plain; charset=utf-8'});
      res.end(error.message);
    });
    req.pipe(upstream);
  });
}

const temporary = await mkdtemp(join(tmpdir(), 'hexcrawl-vtt-production-'));
const storagePath = join(temporary, 'room.json');
const [editorPort, roomPort, playerPort] = await Promise.all([reservePort(), reservePort(), reservePort()]);
const editorOrigin = `https://${loopback}:${editorPort}`;
const roomOrigin = `https://${loopback}:${roomPort}`;
const playerOrigin = `https://${loopback}:${playerPort}`;
const forbiddenBuildSecret = 'HX078_REUSABLE_SERVER_SECRET_' + randomBytes(12).toString('hex');
let service;
let browser;
let editorServer;
let roomProxy;
let playerProxy;

try {
  const tls = await tlsMaterial(temporary);
  await runBuild({HEXCRAWL_VTT_PREVIEW_URL: roomOrigin, HEXCRAWL_VTT_PREVIEW_KEY: forbiddenBuildSecret});
  assert.equal(await builtAssetsContain(forbiddenBuildSecret), false,
    'a reusable server credential must never be shipped in public assets');
  const startRoom = () => startPreview({storagePath, playerPort: 0, playerOrigin,
    editorOrigin: () => editorOrigin});
  service = await startRoom();
  editorServer = staticServer(tls, resolve('dist'));
  roomProxy = proxyServer(tls, () => service?.base);
  playerProxy = proxyServer(tls, () => service?.playerBase);
  await Promise.all([
    listen(editorServer, editorPort), listen(roomProxy, roomPort), listen(playerProxy, playerPort)
  ]);

  browser = await chromium.launch({executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
    headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage']});
  const masterContext = await browser.newContext({ignoreHTTPSErrors: true, viewport: {width: 1120, height: 720}});
  const playerContext = await browser.newContext({ignoreHTTPSErrors: true, viewport: {width: 420, height: 700}});
  const editor = await masterContext.newPage();
  const player = await playerContext.newPage();
  await editor.goto(editorOrigin);
  await editor.locator('.controls--transfer > button:not([disabled])').waitFor();
  const fixture = JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json', import.meta.url), 'utf8'));
  fixture.ui.selectedHex = {q: 0, r: 1};
  await editor.locator('input[type=file]').setInputFiles({name: 'classic-map.json',
    mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(fixture))});
  await editor.locator('[data-selected-hex="0,1"]').waitFor({state: 'attached'});
  const launch = editor.getByRole('button', {name: /^(Гекскроул|Hexcrawl)$/});
  assert.ok(await launch.isVisible(), 'production build exposes the VTT entry');
  const [master] = await Promise.all([editor.waitForEvent('popup'), launch.click()]);
  await master.locator('#join').waitFor();
  assert.equal(new URL(master.url()).origin, roomOrigin);
  const playerLink = await master.locator('#join').getAttribute('href');
  assert.equal(new URL(playerLink).origin, playerOrigin);
  await player.goto(playerLink);
  const waitPosition = (page, expected) => page.waitForFunction(position =>
    document.querySelector('#position')?.value === position, expected);
  await Promise.all([waitPosition(master, '0,1'), waitPosition(player, '0,1')]);
  const beforeCells = await player.locator('[data-cell]').count();
  assert.ok(beforeCells > 0 && beforeCells < await master.locator('[data-cell]').count());
  const isState = response => new URL(response.url()).pathname === '/state';
  const previous = await player.waitForResponse(response =>
    isState(response) && response.request().method() === 'GET' && response.ok());
  const previousView = await previous.json();
  let sendProposal;
  const proposalHeld = new Promise(resolve => { sendProposal = resolve; });
  await player.route('**/state', async route => {
    if (route.request().method() === 'GET') return route.fulfill({json: previousView});
    await proposalHeld;
    await route.continue();
  });
  try {
    const applied = player.waitForResponse(response =>
      isState(response) && response.request().method() === 'POST');
    void applied.catch(() => {});
    await player.locator('[data-direction="2"]').click();
    await player.locator('#progress').filter({hasText: 'Отправка…'}).waitFor();
    assert.equal(await player.locator('#position').textContent(), '0,1');
    sendProposal();
    const proposal = await applied;
    assert.equal(proposal.status(), 200);
    const {view: playerView} = await proposal.json();
    assert.equal(playerView.proposal, 2);
    assert.ok(['playerPath', 'playerUrl', 'history', 'masterLines'].every(field => !Object.hasOwn(playerView, field)),
      'the command response uses the same restricted view as polling');
    await player.locator('[data-proposal="2"]').waitFor();
    await player.waitForResponse(response => isState(response) && response.request().method() === 'GET');
    assert.equal(await player.locator('[data-proposal="2"]').count(), 1, 'a stale poll cannot remove the new proposal');
    assert.equal(await player.locator('#position').textContent(), '0,1',
      'the proposal is drawn from the command response while polls carry the previous revision');
  } finally {
    sendProposal();
    await player.unrouteAll({behavior:'wait'});
  }
  await master.locator('[data-proposal="2"]').waitFor();
  await master.locator('#confirm').click();
  await Promise.all([waitPosition(master, '0,0'), waitPosition(player, '0,0')]);

  // A tab opened from the existing editor starts with a copy of its session
  // state. A second game must keep its binding separate after both reload.
  const [secondEditor] = await Promise.all([
    editor.waitForEvent('popup'),
    editor.evaluate(() => { window.open(location.href, '_blank'); })
  ]);
  await secondEditor.getByText(/^(Карта игры восстановлена\.|Game map restored\.)$/).waitFor();
  await secondEditor.locator('.controls--transfer > button:not([disabled])').waitFor();
  const secondFixture = structuredClone(fixture);
  secondFixture.ui.selectedHex = {q: 1, r: 1};
  await secondEditor.locator('input[type=file]').setInputFiles({name: 'second-map.json',
    mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(secondFixture))});
  await secondEditor.locator('[data-selected-hex="1,1"]').waitFor({state: 'attached'});
  const [secondMaster] = await Promise.all([
    secondEditor.waitForEvent('popup'),
    secondEditor.getByRole('button', {name: /^(Гекскроул|Hexcrawl)$/}).click()
  ]);
  await secondMaster.locator('#join').waitFor();
  const secondPlayerLink = await secondMaster.locator('#join').getAttribute('href');
  assert.notEqual(secondPlayerLink, playerLink, 'two games on the same map receive independent rooms');
  const secondPlayer = await playerContext.newPage();
  await secondPlayer.goto(secondPlayerLink);
  await Promise.all([waitPosition(secondMaster, '1,1'), waitPosition(secondPlayer, '1,1')]);
  await waitPosition(player, '0,0');

  await service.close();
  service = await startRoom();
  await Promise.all([master.reload(), player.reload(), secondMaster.reload(), secondPlayer.reload()]);
  await Promise.all([
    waitPosition(master, '0,0'), waitPosition(player, '0,0'),
    waitPosition(secondMaster, '1,1'), waitPosition(secondPlayer, '1,1')
  ]);
  assert.equal(player.url(), playerLink, 'the player keeps the same HTTPS room link after restart');
  assert.equal(secondPlayer.url(), secondPlayerLink, 'the second room keeps its own player link after restart');
  assert.ok(await player.locator('[data-cell]').count() < await master.locator('[data-cell]').count(),
    'the player still receives only the authorised projection');

  await Promise.all([master.close(), secondMaster.close()]);
  const reopen = async page => {
    await page.reload();
    await page.getByText(/^(Карта игры восстановлена\.|Game map restored\.)$/).waitFor();
    await page.bringToFront();
    const [room] = await Promise.all([
      page.waitForEvent('popup'), page.getByRole('button', {name: /^(Гекскроул|Hexcrawl)$/}).click()
    ]);
    await room.locator('#join').waitFor();
    return room;
  };
  let restoredMaster = await reopen(editor);
  const restoredSecond = await reopen(secondEditor);
  assert.ok(await restoredMaster.locator('#join').getAttribute('href') === playerLink, 'first editor keeps its own invitation');
  assert.ok(await restoredSecond.locator('#join').getAttribute('href') === secondPlayerLink, 'second editor keeps its own invitation');
  await Promise.all([waitPosition(restoredMaster, '0,0'), waitPosition(restoredSecond, '1,1')]);

  await editor.route('**/open', async route => {
    if (route.request().method() === 'POST') {
      await route.fulfill({status: 503, json: {error: 'Room storage unavailable'}});
    } else await route.continue();
  });
  await editor.bringToFront();
  await editor.getByRole('button', {name: /^(Новая игра|New game)$/}).click();
  await editor.getByRole('alert').filter({hasText: /Не удалось подключиться|Unable to connect/}).waitFor();
  await editor.unroute('**/open');
  await restoredMaster.close();
  restoredMaster = await reopen(editor);
  await waitPosition(restoredMaster, '0,0');
  assert.equal(await restoredMaster.locator('#join').getAttribute('href'), playerLink,
    'a failed new game does not detach the existing room after editor reload');
  await waitPosition(player, '0,0');

  const peerContext = await browser.newContext({ignoreHTTPSErrors: true});
  const peer = await peerContext.newPage();
  await peer.goto(playerLink);
  await waitPosition(peer, '0,0');

  await editor.bringToFront();
  await editor.locator('.export-menu summary').click();
  const [privateDownload] = await Promise.all([
    editor.waitForEvent('download'), editor.getByRole('button', {name: /^(JSON игры мастера|Master game JSON)$/}).click()
  ]);
  const file = JSON.parse(await buffer(await privateDownload.createReadStream()));
  assert.deepEqual(file.vttMaster.snapshot.position, {q: 0, r: 0});
  assert.equal(Object.hasOwn(file.vttMaster.snapshot, 'proposal'), false, 'the private file contains confirmed state');
  assert.equal(/^[A-Za-z0-9_-]{32}$/.test(file.vttMaster.masterKey), true);
  const [ordinaryDownload] = await Promise.all([
    editor.waitForEvent('download'), editor.getByRole('button', {name: 'JSON', exact: true}).click()
  ]);
  const ordinaryFile = JSON.parse(await buffer(await ordinaryDownload.createReadStream()));
  assert.equal(Object.hasOwn(ordinaryFile, 'vttMaster'), false, 'ordinary map export has no master authority');

  await restoredMaster.locator('[data-direction="5"]').click();
  await restoredMaster.locator('[data-proposal="5"]').waitFor();
  await restoredMaster.locator('#confirm').click();
  await Promise.all([waitPosition(restoredMaster, '0,1'), waitPosition(player, '0,1'), waitPosition(peer, '0,1')]);
  const freshContext = await browser.newContext({ignoreHTTPSErrors: true});
  const imported = await freshContext.newPage();
  await imported.goto(editorOrigin);
  await imported.locator('.controls--transfer > button:not([disabled])').waitFor();
  await imported.locator('input[type=file]').setInputFiles({name: 'master-game.json',
    mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file))});
  await imported.waitForURL(url => url.origin === roomOrigin && url.pathname === '/master');
  await waitPosition(imported, '0,1');
  await imported.locator('#resume-notice').waitFor();
  assert.equal(await imported.locator('#join').getAttribute('href'), playerLink);
  assert.equal(player.url(), playerLink);
  assert.equal(peer.url(), playerLink);
  await waitPosition(restoredSecond, '1,1');

  await testPrivateRecovery();
  await testExpiredFirstReservation();

  async function testPrivateRecovery() {
    const upload = (page, name, save) => page.locator('input[type=file]').setInputFiles({
      name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(save))
    });
    const unavailable = route => route.fulfill({status: 503, json: {error: 'Room storage unavailable'}});
    const pendingMessage = page => page.getByText(/Живая комната недоступна|The live room is unavailable/);

    const importEditor = await freshContext.newPage();
    await importEditor.goto(editorOrigin);
    await importEditor.locator('.controls--transfer > button:not([disabled])').waitFor();
    await importEditor.route('**/open', unavailable);
    await upload(importEditor, 'private-game.json', file);
    await pendingMessage(importEditor).waitFor();
    const [copy] = await Promise.all([
      importEditor.waitForEvent('popup'),
      importEditor.evaluate(() => { window.open('about:blank', '_blank'); })
    ]);
    await copy.route('**/open', unavailable);
    await copy.goto(editorOrigin);
    await pendingMessage(copy).waitFor();
    await upload(copy, 'ordinary-map.json', ordinaryFile);
    await copy.locator('.controls--transfer > button:not([disabled])').waitFor();
    await pendingMessage(copy).waitFor({state: 'hidden'});
    await copy.close();
    await importEditor.reload();
    await pendingMessage(importEditor).waitFor();
    await importEditor.unroute('**/open', unavailable);
    await importEditor.getByRole('button', {name: /Повторить подключение|Reconnect/}).click();
    await waitPosition(importEditor, '0,1');
    assert.equal(await importEditor.locator('#join').getAttribute('href'), playerLink,
      'editing the copied tab leaves the pending private import available in the original');
    await importEditor.close();

    const nextEditor = await freshContext.newPage();
    await nextEditor.goto(editorOrigin);
    await nextEditor.getByRole('button', {name: /^(Новая игра|New game)$/}).waitFor();
    await nextEditor.route('**/open', route => route.request().method() === 'HEAD' ? unavailable(route) : route.continue());
    const [stagedRoom] = await Promise.all([
      nextEditor.waitForEvent('popup'),
      nextEditor.getByRole('button', {name: /^(Новая игра|New game)$/}).click()
    ]);
    await stagedRoom.locator('#join').waitFor();
    assert.notEqual(await stagedRoom.locator('#join').getAttribute('href'), playerLink);
    await upload(nextEditor, 'chosen-game.json', file);
    await waitPosition(nextEditor, '0,1');
    assert.equal(await nextEditor.locator('#join').getAttribute('href'), playerLink);
    await Promise.all([stagedRoom.close(), nextEditor.close()]);

    const resumedEditor = await freshContext.newPage();
    await resumedEditor.goto(editorOrigin);
    await resumedEditor.getByText(/^(Карта игры восстановлена.|Game map restored.)$/).waitFor();
    const [resumedRoom] = await Promise.all([
      resumedEditor.waitForEvent('popup'),
      resumedEditor.getByRole('button', {name: /^(Гекскроул|Hexcrawl)$/}).click()
    ]);
    await waitPosition(resumedRoom, '0,1');
    assert.equal(await resumedRoom.locator('#join').getAttribute('href'), playerLink,
      'the next fresh editor follows the explicitly imported game');
    await resumedRoom.close();

    // The editor can lose confirmation while a later explicit game goes live.
    const anotherMap = JSON.parse(await readFile(new URL('../fixtures/engraved-classic-map.json', import.meta.url), 'utf8'));
    anotherMap.ui.selectedHex = {q: -3, r: 5};
    await upload(resumedEditor, 'another-map.json', anotherMap);
    await resumedEditor.locator('[data-selected-hex="-3,5"]').waitFor({state: 'attached'});
    await freshContext.route('**/activate', unavailable);
    const [abandoned, reserved] = await Promise.all([
      resumedEditor.waitForEvent('popup'),
      resumedEditor.waitForResponse(response => new URL(response.url()).pathname === '/open' &&
        response.request().method() === 'POST' && response.ok()),
      resumedEditor.getByRole('button', {name: /^(Гекскроул|Hexcrawl)$/}).click()
    ]);
    await abandoned.getByText(/Связь с комнатой потеряна|Connection to the room lost/).waitFor();
    const abandonedKey = (await reserved.json()).masterPath.split('#')[1];
    assert.ok(abandonedKey);
    await Promise.all([abandoned.close(), resumedEditor.close()]);
    await freshContext.unroute('**/activate', unavailable);

    const recoveringEditor = await freshContext.newPage();
    const failConfirmation = route => route.request().method() === 'HEAD'
      ? unavailable(route) : route.continue();
    await recoveringEditor.route('**/open', failConfirmation);
    await recoveringEditor.goto(editorOrigin);
    await recoveringEditor.getByText(/Не удалось проверить комнату|Unable to check the room/).waitFor();
    await recoveringEditor.unroute('**/open', failConfirmation);
    const failRecovery = route => {
      if (route.request().method() === 'POST') return unavailable(route);
      if (route.request().method() === 'HEAD' && route.request().headers().authorization === 'Bearer ' + abandonedKey) {
        return route.fulfill({status: 404, headers: {'access-control-allow-origin': editorOrigin}});
      }
      return route.continue();
    };
    const retry = recoveringEditor.getByRole('button', {name: /^(Гекскроул|Hexcrawl)$/});
    await recoveringEditor.route('**/open', failRecovery);
    await retry.click();
    await recoveringEditor.getByText(/Не удалось подключиться|Unable to connect/).waitFor();
    await recoveringEditor.unroute('**/open', failRecovery);
    await recoveringEditor.route('**/open', failConfirmation);
    const [explicitRoom] = await Promise.all([
      recoveringEditor.waitForEvent('popup'),
      recoveringEditor.getByRole('button', {name: /^(Новая игра|New game)$/}).click()
    ]);
    await waitPosition(explicitRoom, '-3,5');
    const explicitLink = await explicitRoom.locator('#join').getAttribute('href');
    assert.notEqual(explicitLink, playerLink);
    await explicitRoom.close();
    await retry.and(recoveringEditor.locator('button:enabled')).waitFor();
    await recoveringEditor.unroute('**/open', failConfirmation);
    const [retryRoom] = await Promise.all([recoveringEditor.waitForEvent('popup'), retry.click()]);
    await retryRoom.locator('#join').waitFor();
    assert.equal(await retryRoom.locator('#join').getAttribute('href'), explicitLink,
      'ordinary recovery in the earlier tab keeps the later explicitly activated game');
    await waitPosition(retryRoom, '-3,5');
    await Promise.all([retryRoom.close(), recoveringEditor.close()]);
  }

  async function testExpiredFirstReservation() {
    const context = await browser.newContext({ignoreHTTPSErrors: true});
    const initial = await context.newPage();
    const start = page => page.getByRole('button', {name: /^(Гекскроул|Hexcrawl)$/});
    const startResponse = page => page.waitForResponse(response =>
      new URL(response.url()).pathname === '/open' && response.request().method() === 'POST' && response.ok());
    try {
      await initial.goto(editorOrigin);
      await initial.locator('.controls--transfer > button:not([disabled])').waitFor();
      await initial.locator('input[type=file]').setInputFiles({name: 'unlinked-map.json',
        mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(ordinaryFile))});
      await context.route('**/activate', route => route.fulfill({status: 503}));
      const [pending, reservation] = await Promise.all([
        initial.waitForEvent('popup'), startResponse(initial), start(initial).click()
      ]);
      await pending.getByText(/Связь с комнатой потеряна|Connection to the room lost/).waitFor();
      const expiredRoom = (await reservation.json()).masterPath;
      assert.ok(expiredRoom);
      await Promise.all([pending.close(), initial.close()]);
      await context.unroute('**/activate');
      // Simulate the service reporting this unactivated reservation expired.
      let expiryChecks = 0;
      await context.route('**/open', route => {
        if (route.request().method() !== 'HEAD') return route.continue();
        expiryChecks += 1;
        return route.fulfill({status: 404, headers: {'access-control-allow-origin': editorOrigin}});
      });
      const recovered = await context.newPage();
      await recovered.goto(editorOrigin);
      await recovered.getByText(/Карта игры восстановлена|Game map restored/).waitFor();
      await recovered.locator('[data-selected-hex="0,1"]').waitFor({state: 'attached'});
      await recovered.close();
      const reopened = await context.newPage();
      await reopened.goto(editorOrigin);
      await reopened.getByText(/Карта игры восстановлена|Game map restored/).waitFor();
      await reopened.locator('[data-selected-hex="0,1"]').waitFor({state: 'attached'});
      assert.equal(expiryChecks, 1, 'later tabs recover the map without retrying the expired reservation');
      await context.unroute('**/open');
      const [master, reservationAfterExpiry] = await Promise.all([
        reopened.waitForEvent('popup'), startResponse(reopened), start(reopened).click()
      ]);
      await waitPosition(master, '0,1');
      await master.locator('#join').waitFor();
      assert.notEqual((await reservationAfterExpiry.json()).masterPath, expiredRoom);
    } finally {
      await context.close();
    }
  }

  const invalidContext = await browser.newContext({ignoreHTTPSErrors: true});
  const invalid = await invalidContext.newPage();
  await invalid.goto(editorOrigin);
  await invalid.locator('.controls--transfer > button:not([disabled])').waitFor();
  file.vttMaster.masterKey = randomBytes(24).toString('base64url');
  await invalid.locator('input[type=file]').setInputFiles({name: 'unavailable-room.json',
    mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file))});
  await invalid.getByRole('alert').filter({hasText: /Сохранение не даёт доступа|This save does not grant access/}).waitFor();
  assert.equal(new URL(invalid.url()).origin, editorOrigin, 'invalid authority leaves the map in the editor');
  await invalid.locator('[data-selected-hex="0,1"]').waitFor({state: 'attached'});

  await mkdir(evidenceDir, {recursive: true});
  await Promise.all([
    restoredMaster.screenshot({path: join(evidenceDir, 'master-after-restart.jpg'), quality: 76}),
    restoredSecond.screenshot({path: join(evidenceDir, 'second-master-after-restart.jpg'), quality: 76}),
    player.screenshot({path: join(evidenceDir, 'player-after-restart.jpg'), quality: 76}),
    imported.screenshot({path: join(evidenceDir, 'master-after-private-import.jpg'), quality: 80})
  ]);

  const replacementMap = JSON.parse(await readFile(new URL('../fixtures/engraved-classic-map.json', import.meta.url), 'utf8'));
  replacementMap.ui.selectedHex = {q: -3, r: 5};
  let releaseOpen;
  const waitForImport = new Promise(resolveImport => { releaseOpen = resolveImport; });
  let markServerReply;
  const serverReply = new Promise(resolveReply => { markServerReply = resolveReply; });
  await editor.route('**/open', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    try {
      const response = await route.fetch();
      markServerReply({status: response.status()});
      await waitForImport;
      await route.fulfill({response});
    } catch (error) {
      markServerReply({error});
      await route.abort();
    }
  });
  await editor.bringToFront();
  const cancellation = editor.waitForResponse(response =>
    new URL(response.url()).pathname === '/open' && response.request().method() === 'DELETE');
  const [replacementTab] = await Promise.all([
    editor.waitForEvent('popup'), editor.getByRole('button', {name: /^(Новая игра|New game)$/}).click()
  ]);
  const staleTabClosed = replacementTab.waitForEvent('close');
  try {
    const reply = await serverReply;
    assert.equal(reply.status, 200, reply.error?.message);
    await editor.locator('input[type=file]').setInputFiles({name: 'another-map.json',
      mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(replacementMap))});
    await editor.locator('[data-selected-hex="-3,5"]').waitFor({state: 'attached'});
  } finally {
    releaseOpen();
  }
  await staleTabClosed;
  assert.equal((await cancellation).status(), 204, 'the aborted launch reservation is released');
  await editor.locator('[data-selected-hex="-3,5"]').waitFor({state: 'attached'});
  await editor.unroute('**/open');
  await editor.reload();
  await editor.locator('.controls--transfer > button:not([disabled])').waitFor();
  assert.equal(await editor.getByText(/^(Карта игры восстановлена\.|Game map restored\.)$/).count(), 0,
    'a delayed new game does not put the replaced map back into the editor recovery cache');
  assert.equal(await editor.getByRole('button', {name: /^(Новая игра|New game)$/}).count(), 0);
  await Promise.all([waitPosition(player, '0,1'), waitPosition(peer, '0,1')]);
  assert.equal(player.url(), playerLink);
  assert.equal(peer.url(), playerLink);
  const result = {mode: 'production-https', editorOrigin: true, separateMasterAndPlayerOrigins: true,
    productionEntry: true, confirmedMove: true, roomRestart: true, samePlayerLink: true,
    authorisedProjectionAfterRestart: true, publicBundleSecretFree: true, isolatedRooms: true,
    sameMapEditorRecovery: true, linkedEditorTabsIsolated: true, privateMasterFileReopened: true,
    failedNewGameKeepsExistingRoom: true,
    delayedNewGameKeepsImportedEditorIndependent: true,
    delayedNewGameReservationReleased: true,
    copiedTabPreservesPendingPrivateImport: true, freshEditorFollowsExplicitImport: true,
    explicitGameOutranksEarlierFailedRecovery: true,
    firstExpiredReservationKeepsMapAcrossTabs: true,
    olderSavePreservesLatestTurn: true, originalInvitationForTwoPlayers: true, invalidSaveKeepsMap: true,
    from: '0,1', to: '0,0'};
  await writeFile(join(evidenceDir, 'result.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result));
} finally {
  await browser?.close().catch(() => {});
  await Promise.all([close(editorServer), close(roomProxy), close(playerProxy), service?.close()]);
  await rm(temporary, {recursive: true, force: true});
}
