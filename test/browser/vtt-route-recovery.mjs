import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {chooseVttStart, vttMapRestored} from './vtt-start.mjs';
import {uploadEditorMap,openEditorTab} from './editor-tabs.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1', port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH, headless:true});
const loopback = createVttLoopbackFixture();

async function clearRoomStorage(page) {
  // Only the isolated test profile is cleared. The separate editor's
  // confirmed-rooms store retains the recovery copy.
  await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('hexcrawl-vtt-rooms', 2);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction(['roomHeaders','roomSnapshots','roomBattleAssets'], 'readwrite');
      transaction.objectStore('roomHeaders').clear();
      transaction.objectStore('roomSnapshots').clear();
      transaction.objectStore('roomBattleAssets').clear();
      transaction.oncomplete = () => { db.close(); resolve(); };
      transaction.onerror = () => { db.close(); reject(transaction.error); };
    };
  }));
}

async function waitForConfirmedRoom(page, expected) {
  // waitForFunction can stop at an async predicate's Promise, even when it
  // resolves to false. Await the IDB read before testing its result so an
  // early cache miss cannot authorize clearing the authoritative room.
  const deadline = performance.now() + 15000;
  let observed;
  do {
    observed = await page.evaluate(expected => new Promise((resolve, reject) => {
      const request = indexedDB.open('hexcrawl-vtt', 2);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const rows = db.transaction('confirmed-rooms').objectStore('confirmed-rooms').getAll();
        rows.onsuccess = () => {
          db.close();
          const summaries = rows.result.flatMap(row => {
            const snapshot = expected.minimal ? (row.schema === 1 ? row : undefined) : row.snapshot;
            const route = snapshot?.recovery?.routeHistory;
            if (!snapshot || (!expected.minimal && !route)) return [];
            return [{revision:snapshot.revision, position:snapshot.position, order:route?.journal?.active?.turns?.at(-1)?.order,
              empty:route?.journal === null}];
          });
          resolve({summaries, matched:summaries.some(snapshot =>
            (expected.order === undefined || snapshot.order === expected.order) &&
            (expected.revision === undefined || snapshot.revision >= expected.revision) &&
            (expected.empty === undefined || snapshot.empty === expected.empty) &&
            (expected.position === undefined ||
              (snapshot.position?.q === expected.position.q && snapshot.position?.r === expected.position.r)))});
        };
        rows.onerror = () => { db.close(); reject(rows.error); };
      };
    }), expected);
    if (observed.matched) return;
    await delay(50);
  } while (performance.now() < deadline);
  assert.fail('Expected a committed room cache entry: ' + JSON.stringify({expected, observed:observed.summaries}));
}

const waitForRouteBackup = (page, expected = {order:2}) => waitForConfirmedRoom(page, expected);

const entryButton = page => page.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/});
async function waitForRecoveredEditor(page) {
  // A fresh editor CTA can be present before the IndexedDB restore and room
  // check finish. Do not race recovery using the file input.
  await page.locator('[data-vtt-tab=hexcrawl]').waitFor({state:'attached'});await openEditorTab(page,'hexcrawl');await vttMapRestored(page).waitFor({state:'attached'});
  await entryButton(page).and(page.locator('button:enabled')).waitFor();
  assert.equal(await page.locator('[data-vtt-map-edit]').count(),0);
}
const at = (page, position) => page.locator('[data-vtt-party="' + position + '"]').waitFor({state:'attached'});
const importFile = (page, name, buffer) => uploadEditorMap(page, {name, mimeType:'application/json', buffer});

async function exportBackup(page) {
  await page.locator('[data-vtt-tab="settings"]').click();
  const files = page.locator('[data-vtt-section="files"]');
  if (!await files.evaluate(node => node.open)) await files.locator(':scope > summary').click();
  const [download] = await Promise.all([page.waitForEvent('download'),
    files.getByRole('button',{name:/^(JSON игры мастера|Master game JSON)$/}).click()]);
  const bytes = await readFile(await download.path());
  await page.locator('[data-vtt-tab="hexcrawl"]').click();
  return bytes;
}

async function restoreLive(context, oldPage, bytes, abortCacheWrite) {
  const page = await context.newPage();
  if (abortCacheWrite) {
    await page.addInitScript(() => {
      window.routeBackupAborts = 0;
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function(value, key) {
        if (this.name === 'confirmed-rooms' && typeof key === 'string' && key.startsWith('route-backup:') &&
            value.snapshot?.recovery?.routeHistory?.journal === null && window.routeBackupAborts === 0) {
          window.routeBackupAborts++;
          this.transaction.abort();
          return;
        }
        return put.call(this, value, key);
      };
    });
  }
  await page.goto(server.resolvedUrls.local[0]);
  await page.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
  await importFile(page,'rollback.json',bytes);
  const choice = page.locator('[data-vtt-backup-choice]');
  await choice.getByRole('radio',{name:/Восстановить всё из JSON|Restore everything from JSON/}).check();
  await page.locator('[data-vtt-restore-confirm]').click();
  await choice.waitFor({state:'detached'});
  await oldPage.close();
  return page;
}

try {
  const fixture = JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json', import.meta.url), 'utf8'));
  fixture.ui.selectedHex = {q:0,r:1};
  for (const blockFullBackup of [false, true]) {
    const context = await browser.newContext({viewport:{width:1100,height:800}, acceptDownloads:true});
    await loopback.attach(context);
    try {
      const page = await context.newPage();
      if (blockFullBackup) {
        await page.addInitScript(() => {
          const put = IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put = function(value, key) {
            if (window.blockFullBackup && this.name === 'confirmed-rooms' &&
                typeof key === 'string' && key.startsWith('route-backup:')) {
              this.transaction.abort();
              return;
            }
            return put.call(this, value, key);
          };
        });
      }
      await page.goto(server.resolvedUrls.local[0]);
      await page.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
      await importFile(page,'route-map.json',Buffer.from(JSON.stringify(fixture)));
      await page.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
      await entryButton(page).click();
      await chooseVttStart(page);
      await clickVttNeighbor(page,2);
      await page.locator('[data-vtt-confirm]').click();
      await at(page,'0,0');
      await waitForRouteBackup(page,{order:1});
      const before = JSON.parse(await exportBackup(page)).vttMaster;
      if (blockFullBackup) await page.evaluate(() => {window.blockFullBackup = true;});

      await page.locator('[data-vtt-tab="settings"]').click();
      const weatherText = page.locator('[data-vtt-weather-part="text"]');
      await weatherText.click();
      await page.locator('[data-vtt-weather-part="text"]:checked').waitFor();
      await page.locator('[data-vtt-tab="hexcrawl"]').click();
      const confirmed = JSON.parse(await exportBackup(page)).vttMaster;
      assert(confirmed.snapshot.revision > before.snapshot.revision);
      assert.notDeepEqual(confirmed.snapshot.weather,before.snapshot.weather);

      if (blockFullBackup) {
        await waitForConfirmedRoom(page, {minimal:true, revision:confirmed.snapshot.revision});
      } else {
        await waitForRouteBackup(page,{revision:confirmed.snapshot.revision,order:1});
      }
      await clearRoomStorage(page);
      await page.reload();
      // The room was deliberately removed. Automatic resume must not silently
      // create a replacement; this recovery continues only after explicit Play.
      await waitForRecoveredEditor(page);
      await entryButton(page).click();
      await at(page,'0,0');

      if (blockFullBackup) {
        await page.getByText(/Комната недоступна\. Показано последнее сохранённое положение|Room unavailable\. Showing the last saved position/).waitFor();
        console.log('Showed the latest confirmed position offline when the full backup was stale.');
      } else {
        const restored = JSON.parse(await exportBackup(page)).vttMaster;
        assert.deepEqual(restored.snapshot.weather,confirmed.snapshot.weather);
        assert.equal(restored.snapshot.recovery.routeHistory.journal.active.turns[0].id,
          confirmed.snapshot.recovery.routeHistory.journal.active.turns[0].id);
        assert.notEqual(restored.masterKey,confirmed.masterKey);
        console.log('Recovered the last confirmed settings and route after a change without movement.');
      }
    } finally {
      await context.close();
    }
  }
  for (const withFile of [false, true]) {
    const context = await browser.newContext({viewport:{width:1100,height:800}, acceptDownloads:true});
    await loopback.attach(context);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const entry = entryButton(page);
    const journal = page.locator('[data-vtt-route-journal]');
    await page.goto(server.resolvedUrls.local[0]);
    await page.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
    await importFile(page,'route-map.json',Buffer.from(JSON.stringify(fixture)));
    await page.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
    await entry.click();
    await chooseVttStart(page);
    await clickVttNeighbor(page, 2);
    await page.locator('[data-vtt-confirm]').click();
    await journal.locator('[data-vtt-end-expedition]').waitFor();
    let olderFile;
    if (withFile) {
      olderFile = await exportBackup(page);
      const older = JSON.parse(olderFile).vttMaster.snapshot;
      assert.deepEqual(older.position,{q:0,r:0},'the imported file predates the confirmed return');
      assert.equal(older.recovery.routeHistory.journal.active.turns.at(-1).order,1);
    }
    await journal.locator('[data-vtt-end-expedition]').click();
    await journal.locator('[data-vtt-end-expedition]').waitFor({state:'detached'});
    await clickVttNeighbor(page, 5);
    await page.locator('[data-vtt-confirm]').click();
    await at(page,'0,1');
    await waitForRouteBackup(page,{order:2,position:{q:0,r:1}});
    await clearRoomStorage(page);
    await page.reload();
    await waitForRecoveredEditor(page);
    if (withFile) await importFile(page,'older-game.json',olderFile);
    else await entry.click();
    await page.locator('[data-vtt-party="0,1"]').waitFor({state:'attached'});
    await journal.getByText(/^(Последний ход|Last move)/).click();
    await journal.getByText('0, 0 → 0, 1',{exact:false}).waitFor();
    await journal.locator('[data-vtt-route-archive]').click();
    await journal.getByRole('button',{name:/^(Вылазка|Expedition) 1/}).click();
    await journal.getByText(/^(Ход|Move) 1/).click();
    await journal.getByText('0, 1 → 0, 0',{exact:false}).waitFor();
    assert.deepEqual(errors, []);
    console.log(withFile ? 'Recovered the later cache with an older compatible file.' : 'Recovered from the cache alone.');
    await context.close();
  }
  for (const {withFile, abortCacheWrite} of [
    {withFile:false, abortCacheWrite:false},
    {withFile:true, abortCacheWrite:false},
    {withFile:false, abortCacheWrite:true}
  ]) {
    const context = await browser.newContext({viewport:{width:1100,height:800}, acceptDownloads:true});
    await loopback.attach(context);
    let page = await context.newPage();
    await page.goto(server.resolvedUrls.local[0]);
    await page.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
    await importFile(page,'route-map.json',Buffer.from(JSON.stringify(fixture)));
    await page.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
    await entryButton(page).click();
    await chooseVttStart(page);
    await at(page,'0,1');
    let original = withFile ? undefined : await exportBackup(page);
    await clickVttNeighbor(page,2);
    await page.locator('[data-vtt-confirm]').click();
    await at(page,'0,0');
    await waitForRouteBackup(page,{order:1});

    let selected;
    if (withFile) {
      original = await exportBackup(page);
      await page.locator('[data-vtt-relocate]').click();
      await page.locator('polygon.hex[data-hex-key="0,1"]').first().click();
      await page.locator('[data-vtt-relocate-confirm]').click();
      await at(page,'0,1');
      selected = await exportBackup(page);
    }

    page = await restoreLive(context, page, original, abortCacheWrite);
    await at(page, withFile ? '0,0' : '0,1');
    const rolledBack = JSON.parse(await exportBackup(page)).vttMaster.snapshot;
    await waitForRouteBackup(page,{revision:rolledBack.revision,empty:!withFile});
    if (abortCacheWrite) assert.equal(await page.evaluate(() => window.routeBackupAborts), 1);
    await clearRoomStorage(page);
    await page.reload();
    await waitForRecoveredEditor(page);
    if (withFile) await importFile(page,'selected-branch.json',selected);
    else await entryButton(page).click();
    await at(page,'0,1');
    const current = JSON.parse(await exportBackup(page)).vttMaster.snapshot;
    assert.deepEqual(current.position,{q:0,r:1});
    assert.equal(Boolean(current.recovery.routeHistory.journal),withFile);
    if (abortCacheWrite) console.log('Recovered the empty journal after retrying an aborted cache transaction.');
    else console.log(withFile ? 'Preserved the explicitly selected branch after a rollback.' : 'Recovered the empty journal after a rollback.');
    await context.close();
  }
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
