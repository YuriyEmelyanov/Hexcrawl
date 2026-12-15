import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const base = JSON.parse(await fs.readFile('test/fixtures/classic-coastal-seed42.json'));
const port = '42195';
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', port, '--strictPort']);
const key = ({ q, r }) => `${q},${r}`;
const fromKey = value => {
  const [q, r] = value.split(',').map(Number);
  return { q, r };
};
const neighbors = ({ q, r }) => [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]].map(([dq, dr]) => key({ q: q + dq, r: r + dr }));
const occupied = save => new Set([...save.map.regions.flatMap(region => region.hexes.map(key)), ...Object.keys(save.map.terrainByHexKey)]);
const tests = [
  { name: 'standard', editRoad: () => {} },
  { name: 'permuted-segments', editRoad: road => road.segments.reverse() },
  { name: 'only-end-edge-direction-reversed', editRoad: road => {
    const edge = road.segments.at(-1);
    [edge.from, edge.to] = [edge.to, edge.from];
  } },
  { name: 'whole-road-reversed', editRoad: road => {
    road.segments.reverse().forEach(edge => { [edge.from, edge.to] = [edge.to, edge.from]; });
  } },
  { name: 'existing-destination', keepPoi: true, editRoad: () => {} },
];
let browser;
try {
  await new Promise((resolve, reject) => {
    server.stdout.on('data', data => { if (data.toString().includes('Local:')) resolve(); });
    server.on('error', reject);
    server.on('exit', code => reject(new Error(`Vite exit ${code}`)));
  });
  browser = await chromium.launch({ executablePath: '/tmp/chromium', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
  await page.route(/mc\.yandex/, route => route.abort());
  const dialogs = [];
  page.on('dialog', async dialog => { dialogs.push(dialog.message()); await dialog.accept(); });
  page.on('pageerror', error => console.log(JSON.stringify({ error: error.message })));
  const cell = coord => page.locator(`polygon.hex[data-hex-key="${coord}"]`);
  async function load(save) {
    const button = page.getByRole('button', { name: 'Load JSON', exact: true });
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button.click()]);
    await chooser.setFiles({ name: 'Save.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(save)) });
    await page.waitForFunction(() => document.querySelector('input[type=file]').value === '' && !document.querySelector('.controls--transfer > button').disabled);
  }
  async function snapshot() {
    const details = page.locator('details.export-menu');
    if (await details.getAttribute('open') === null) await details.locator('summary').click();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'JSON', exact: true }).click()]);
    return JSON.parse(await fs.readFile(await download.path()));
  }
  for (const test of tests) {
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.locator('.gen-params select').first().selectOption('auto');
    const input = structuredClone(base);
    input.generation.streams.geography = 1;
    const road = input.map.roads[0];
    for (const segment of road.segments) segment.kind = 'road';
    test.editRoad(road);
    if (!test.keepPoi) {
      const region = input.map.regions.find(({ id }) => id === 2);
      region.pointsOfInterest = region.pointsOfInterest.filter(coords => key(coords) !== '-1,3');
      delete region.pointOfInterestKinds['-1,3'];
    }
    await load(input);
    assert.deepEqual(dialogs, []);
    assert.equal(await cell('2,3').getAttribute('data-growth-kind'), 'marine');
    assert.equal(await cell('0,3').getAttribute('data-growth-kind'), 'land');
    const before = await snapshot();
    assert.deepEqual(before.map.roads, input.map.roads);
    assert.deepEqual(neighbors(fromKey('-1,3')).filter(coord => !occupied(before).has(coord)), ['0,3']);
    await cell('2,3').click();
    const alerts = await page.getByRole('alert').allTextContents();
    const after = await snapshot();
    const result = {
      name: test.name, anchor: after.map.terrainByHexKey['2,3']?.terrainOverride ?? null,
      added: occupied(after).size - occupied(before).size,
      destinationLand: after.map.regions.find(({ hexes }) => hexes.some(coords => key(coords) === '0,3'))?.id ?? null,
      destinationPoi: after.map.regions.flatMap(region => region.pointsOfInterest).map(key).includes('0,3'),
      destinationPoiKind: after.map.regions.find(({ id }) => id === 2).pointOfInterestKinds['0,3'] ?? null,
      destinationTerrain: after.map.terrainByHexKey['0,3'] ?? null,
      destinationCandidate: await cell('0,3').getAttribute('data-growth-kind'),
      roads: after.map.roads[0].segments.map(({from,to}) => [key(from),key(to)]),
      riverPathsPreserved: JSON.stringify(before.map.rivers) === JSON.stringify(after.map.rivers.slice(0, before.map.rivers.length)),
      alerts
    };
    await fs.writeFile(`adversarial-${test.name}-input.json`, JSON.stringify(input, null, 2));
    await fs.writeFile(`adversarial-${test.name}-after.json`, JSON.stringify(after, null, 2));
    console.log(JSON.stringify(result));
  }
} finally {
  await browser?.close();
  server.kill();
}
