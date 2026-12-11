import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {chooseVttStart} from './vtt-start.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1', port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH, headless:true});

async function clearRoomStorage(page) {
  // Only the isolated test profile is cleared. The separate editor's
  // confirmed-rooms store retains the recovery copy.
  await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('hexcrawl-vtt-rooms', 1);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction(['roomHeaders','roomSnapshots'], 'readwrite');
      transaction.objectStore('roomHeaders').clear();
      transaction.objectStore('roomSnapshots').clear();
      transaction.oncomplete = () => { db.close(); resolve(); };
      transaction.onerror = () => { db.close(); reject(transaction.error); };
    };
  }));
}

async function waitForRouteBackup(page) {
  await page.waitForFunction(() => new Promise(resolve => {
    const request = indexedDB.open('hexcrawl-vtt', 2);
    request.onerror = () => resolve(false);
    request.onsuccess = () => {
      const db = request.result;
      const rows = db.transaction('confirmed-rooms').objectStore('confirmed-rooms').getAll();
      rows.onsuccess = () => {
        db.close();
        resolve(rows.result.some(row => row.snapshot?.recovery?.routeHistory?.journal?.active?.turns?.at(-1)?.order === 2));
      };
      rows.onerror = () => { db.close(); resolve(false); };
    };
  }));
}

try {
  const fixture = JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json', import.meta.url), 'utf8'));
  fixture.ui.selectedHex = {q:0,r:1};
  for (const withFile of [false, true]) {
    const context = await browser.newContext({viewport:{width:980,height:760}, acceptDownloads:true});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const entry = page.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/});
    const fileInput = page.locator('input[type=file]').first();
    const journal = page.locator('[data-vtt-route-journal]');
    await page.goto(server.resolvedUrls.local[0]);
    await page.locator('.controls--transfer > button:not([disabled])').waitFor();
    await fileInput.setInputFiles({name:'route-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
    await page.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
    await entry.click();
    await chooseVttStart(page);
    await clickVttNeighbor(page, 2);
    await page.locator('[data-vtt-confirm]').click();
    await journal.locator('[data-vtt-end-expedition]').waitFor();
    let olderFile;
    if (withFile) {
      await page.locator('[data-vtt-tab="settings"]').click();
      const files = page.locator('[data-vtt-section="files"]');
      if (!await files.evaluate(node => node.open)) await files.locator(':scope > summary').click();
      const [download] = await Promise.all([page.waitForEvent('download'),
        files.getByRole('button',{name:/^(JSON игры мастера|Master game JSON)$/}).click()]);
      olderFile = await readFile(await download.path());
      await page.locator('[data-vtt-tab="hexcrawl"]').click();
    }
    await journal.locator('[data-vtt-end-expedition]').click();
    await clickVttNeighbor(page, 5);
    await page.locator('[data-vtt-confirm]').click();
    await waitForRouteBackup(page);
    await clearRoomStorage(page);
    await page.reload();
    if (withFile) await fileInput.setInputFiles({name:'older-game.json',mimeType:'application/json',buffer:olderFile});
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
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
