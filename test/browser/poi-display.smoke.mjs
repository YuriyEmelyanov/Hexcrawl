import {openEditorSetting,openEditorTab} from './editor-tabs.mjs';
import {setWorkspaceLanguage} from './workspace-language.mjs';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';

// An old-format save exercises actual import, rendering, controls and PNG export.
const manifest = JSON.parse(await fs.readFile(new URL('../../public/poi/v2/manifest.json', import.meta.url), 'utf8'));
const hexes = Array.from({ length: 42 }, (_, i) => ({ q: i % 7, r: Math.floor(i / 7) }));
const key = hex => `${hex.q},${hex.r}`;
const landKinds = Object.keys(manifest.land);
const waterKinds = Object.keys(manifest.water);
const centerHex = hexes[0];
const pointsOfInterest = hexes.slice(1, landKinds.length + 1);
const pointOfInterestKinds = Object.fromEntries(landKinds.slice(1).map((kind, i) => [key(pointsOfInterest[i]), kind]));
const waterHexes = [...hexes.slice(33, 38), { q: 7, r: 2 }];
const terrainByHexKey = Object.fromEntries(waterHexes.map((hex, i) => [key(hex), i === 5 ? { terrainOverride: 'sea' } : { terrainOverride: 'lake', lakeId: i + 1 }]));
const savedMap = {
  schema: 'hexcrawl-map', version: 2, savedAt: '2026-09-25T00:00:00.000Z',
  map: {
    regions: [{ id: 1, hexes, centerHex, anchorHex: centerHex, targetSize: 42, finalSize: 42,
      sizeCategory: 'vast_land', sizeLabel: 'Обширный край', biomeLandType: 'settled', heightLevel: 1,
      biomeId: 'plain_deciduous_forest', biomeLabel: 'Равнинный лиственный лес', biomePrimaryEmoji: '🌳',
      biomeSecondaryEmojis: [], biomeEmojiLabel: '🌳', centralPoiKind: 'capital', pointsOfInterest, pointOfInterestKinds }],
    candidateHexes: [], rivers: [], roads: [], crossings: [], terrainByHexKey,
    waterPoiByHexKey: Object.fromEntries(waterKinds.map((kind, i) => [key(waterHexes[i]), kind]))
  },
  counters: { nextLakeId: 6, nextRoadId: 1 },
  ui: { selectedHex: centerHex, isMapRotated: false, mapScale: 2 }
};

const draft = process.env.HEXCRAWL_ONE_MILE_DRAFT === '1';
const server = spawn(process.execPath, [fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url)), 'preview', ...(draft ? ['--outDir','dist-one-mile-draft'] : []), '--host', '127.0.0.1', '--port', '4174', '--strictPort'], {
  cwd: new URL('../../', import.meta.url), stdio: ['ignore', 'pipe', 'inherit']
});
let browser;
try {
  await new Promise((resolve, reject) => {
    let output = '';
    const timeout = setTimeout(() => reject(new Error(`Preview did not start: ${output}`)), 10000);
    server.stdout.on('data', data => {
      output += String(data);
      if (stripVTControlCharacters(output).includes('Local:')) { clearTimeout(timeout); resolve(); }
    });
    server.on('error', reject);
    server.on('exit', code => reject(new Error(`Preview exited: ${code}`)));
  });
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  const imageFetches = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', async dialog => { errors.push(dialog.message()); await dialog.dismiss(); });
  page.on('response', response => { if (response.url().includes('/poi/') && !response.ok()) errors.push(`${response.status()} ${response.url()}`); });
  page.on('request', request => { if (request.resourceType() === 'fetch') imageFetches.push(request.url()); });
  await page.route(/mc\.yandex/, route => route.abort());
  await page.goto('http://127.0.0.1:4174/');
  await setWorkspaceLanguage(page,'ru');
  await openEditorSetting(page,'.world-seed-control input',async field=>{await field.fill('42');await field.press('Tab');});
  await page.locator('input[type=file]').setInputFiles({ name: 'poi-display.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(savedMap)) });
  await page.waitForFunction(() => document.querySelectorAll('image.poi-marker').length === 39);
  const svgPois = page.locator('image.poi-marker');
  assert.equal(await page.locator('.biome-display-toggle,.poi-display-toggle').count(),0);
  assert.ok(await page.locator('image[data-engraving="plain_deciduous_forest"]').count());
  for (const hex of waterHexes.slice(0,5)) {
    assert.equal(await page.locator(`[data-hex-key="${key(hex)}"]`).locator('..').locator('image.terrain-engraving').count(),0);
  }
  assert.equal(await page.locator('text.poi-marker,text.biome-marker').count(),0);
  assert.equal(await page.locator('[data-engraved-poi] > circle').count(),39);
  const expectedHrefs = [...landKinds.map(kind => `/poi/v2/land/${kind}.svg`), ...waterKinds.map(kind => `/poi/v2/water/${kind}.svg`), '/poi/v2/unknown.svg'].sort();
  assert.deepEqual((await svgPois.evaluateAll(nodes => nodes.map(node => node.getAttribute('href')))).sort(), expectedHrefs);
  const assetResults = await page.evaluate(async hrefs => Promise.all(hrefs.map(async href => {
    const response = await fetch(href);
    return response.ok && response.headers.get('content-type')?.includes('image/svg+xml') && (await response.text()).includes('<svg');
  })), expectedHrefs);
  assert.ok(assetResults.every(Boolean), 'Every rendered marker must load a real SVG asset');

  async function download(format) {
    const label = format === 'JSON' ? /^(Только карта|Map only) / : format;
    const prior=await page.locator('[data-vtt-tab][aria-selected=true]').getAttribute('data-vtt-tab');
    await openEditorTab(page,'files');
    const menu=page.locator('details.export-menu');
    if (await menu.getAttribute('open') === null) await menu.locator('summary').click();
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: label, exact: true }).click()]);
    const data=await fs.readFile(await file.path());
    if(prior)await openEditorTab(page,prior);return data;
  }
  const capital = page.locator('image.poi-marker[href$="/land/capital.svg"]');
  assert.equal(Number(await capital.getAttribute('width')),28*.62);
  const markerPosition = () => capital.evaluate(node => ({ x: +node.getAttribute('x') + +node.getAttribute('width') / 2, y: +node.getAttribute('y') + +node.getAttribute('height') / 2 }));
  const before = await markerPosition();
  const mapHeight = await page.locator('.map-viewport .map-stage > svg[data-render-phase]').evaluate(node => node.viewBox.baseVal.height);
  await openEditorSetting(page,'.rotate-map-button',control=>control.click());
  const after = await markerPosition();
  assert.ok(Math.abs(after.x - (mapHeight - before.y)) < 0.001);
  assert.ok(Math.abs(after.y - before.x) < 0.001);
  assert.equal(await capital.evaluate(node => node.getCTM().b), 0, 'POI remains upright after rotation');

  const markerBoxes = await page.locator('image.poi-marker[href$="/capital.svg"], image.poi-marker[href$="/water/shipwreck.svg"]').evaluateAll(nodes => nodes.map(node => ({ x: +node.getAttribute('x'), y: +node.getAttribute('y'), width: +node.getAttribute('width'), height: +node.getAttribute('height') })));
  await page.evaluate(() => {
    const serialize = XMLSerializer.prototype.serializeToString;
    XMLSerializer.prototype.serializeToString = function (node) {
      const legend = node.querySelector?.('[data-map-legend]');
      if (legend) window.exportedLegend = {
        placement: legend.dataset.mapLegend,
        labels: [...legend.querySelectorAll('[data-legend-entry]')].map(entry => entry.dataset.legendEntry)
      };
      return serialize.call(this, node);
    };
  });
  imageFetches.length = 0;
  const png = await download('PNG');
  const legend = await page.evaluate(() => window.exportedLegend);
  assert.ok(['bottom', 'right'].includes(legend.placement));
  assert.equal(new Set(legend.labels).size, legend.labels.length);
  for (const label of ['Равнинный лиственный лес', 'Столица', 'Озеро', 'Море', 'Кораблекрушение']) {
    assert.ok(legend.labels.includes(label), `Missing legend entry: ${label}`);
  }
  if (process.env.HX063_EDITOR_PNG) await fs.writeFile(process.env.HX063_EDITOR_PNG, png);
  assert.equal(new Set(imageFetches).size, imageFetches.length, 'Each repeated tile or icon is fetched once per export');
  const darkPixelCounts = await page.evaluate(async ({ data, boxes }) => {
    const image = new Image(); image.src = `data:image/png;base64,${data}`; await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
    const context = canvas.getContext('2d'); context.drawImage(image, 0, 0);
    return boxes.map(box => {
      const pixels = context.getImageData(Math.floor(box.x * 2), Math.floor(box.y * 2), Math.floor(box.width * 2), Math.floor(box.height * 2)).data;
      let count = 0;
      for (let i = 0; i < pixels.length; i += 4) if (pixels[i] === 38 && pixels[i + 1] === 51 && pixels[i + 2] === 43 && pixels[i + 3] === 255) count++;
      return count;
    });
  }, { data: png.toString('base64'), boxes: markerBoxes });
  assert.ok(darkPixelCounts.length === 2 && darkPixelCounts.every(count => count > 20), `Land and sea SVGs must appear in exported pixels: ${darkPixelCounts}`);
  const savedAfter = JSON.parse((await download('JSON')).toString());
  assert.deepEqual(savedAfter.map.regions, savedMap.map.regions);
  assert.deepEqual(savedAfter.map.waterPoiByHexKey, savedMap.map.waterPoiByHexKey);
  await setWorkspaceLanguage(page,'en');await openEditorTab(page,'settings');
  assert.equal(await page.locator('.hex-coordinate-toggle[aria-label="Show coordinates"],.hex-coordinate-toggle[data-command-label="Coords"]').count(),1);
  await download('PNG');
  const englishLegend = await page.evaluate(() => window.exportedLegend.labels);
  assert.ok(englishLegend.includes('Lowland deciduous forest') && englishLegend.includes('Shipwreck'));
  assert.equal(await page.locator('.biome-display-toggle,.poi-display-toggle').count(),0);
  await setWorkspaceLanguage(page,'ru');
  await openEditorTab(page,'settings');
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.locator('.controls--display').scrollIntoViewIfNeeded();
    assert.ok(await page.locator('.controls--display').evaluate(node => node.scrollWidth <= node.clientWidth), `Controls overflow at ${width}px`);
    const controls = [page.locator('.hex-coordinate-toggle')];
    assert.equal(await page.locator('.fine-step').count(), draft ? 1 : 0);
    if (draft) controls.push(page.locator('.fine-step'));
    for (const toggle of controls) {
      const box = await toggle.boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= width, `Toggle outside viewport at ${width}px`);
    }
  }
  // Two broad land colours and a lake: check exported pixels, not just SVG attributes.
  await page.setViewportSize({ width: 1440, height: 1000 });
  const colorMap = structuredClone(savedMap);
  colorMap.map.waterPoiByHexKey = {};
  colorMap.map.regions[0].biomeId = 'open_plains';
  colorMap.map.regions[0].pointsOfInterest = [];
  colorMap.map.regions[0].pointOfInterestKinds = {};
  colorMap.map.biomeOverrideByHexKey = Object.fromEntries(hexes.filter(hex => hex.q >= 4).map(hex => [key(hex), 'semi_desert']));
  await page.locator('input[type=file]').setInputFiles({ name: 'color-map.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(colorMap)) });
  await page.waitForFunction(() =>
    document.querySelector('polygon[data-hex-key="1,2"]')?.style.fill === 'rgb(178, 183, 107)');
  assert.equal(await page.locator('image[data-engraving="open_plains"]').count(), 0);
  const samples = await page.locator('.map-viewport .map-stage > svg[data-render-phase]').evaluate(svg => {
    const center = key => {
      const box = svg.querySelector(`[data-hex-key="${key}"]`).getBBox();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const a = center('3,2'), b = center('4,2');
    const mid = (a.x + b.x) / 2;
    return [{...center('1,2'),y:a.y-17}, {x:mid-3,y:a.y}, {x:mid+3,y:a.y}, {...center('5,2'),y:a.y-17}, {...center('6,4'),y:center('6,4').y-17}];
  });
  const terrainPng = await download('PNG');
  const rgb = await page.evaluate(async ({ data, samples }) => {
    const image = new Image(); image.src = `data:image/png;base64,${data}`; await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
    const ctx = canvas.getContext('2d'); ctx.drawImage(image, 0, 0);
    return samples.map(p => [...ctx.getImageData(Math.round(p.x * 2), Math.round(p.y * 2), 1, 1).data].slice(0, 3));
  }, {data: terrainPng.toString('base64'), samples});
  assert.ok(Math.abs(rgb[0][0] - 178) <= 2, `Plains center keeps palette colour: ${rgb}`);
  assert.ok(rgb[1][0] > rgb[0][0] && rgb[1][0] < rgb[2][0] && rgb[2][0] < rgb[3][0], `Both sides of the boundary blend gradually: ${rgb}`);
  assert.ok(Math.abs(rgb[3][0] - 198) <= 2, `Dry center keeps palette colour: ${rgb}`);
  assert.ok(rgb[4].every((v,i)=>Math.abs(v-[93,145,156][i])<=2), `Lake center reaches the deep water plateau: ${rgb[4]}`);
  await setWorkspaceLanguage(page,'en');await openEditorTab(page,'settings');
  assert.equal(await page.locator('.biome-display-toggle,.poi-display-toggle').count(),0);
  if (process.env.POI_QA_SCREENSHOT) await page.locator('.controls--display').screenshot({ path: process.env.POI_QA_SCREENSHOT });
  const riverMap = JSON.parse(await fs.readFile(new URL('../fixtures/classic-six-regions-seed42.json', import.meta.url)));
  const fineMap = page.locator(draft?'[data-fine-world]':'svg[data-render-phase="ready"]');
  const waterfall = fineMap.locator('image[href="/waterfall-color.svg"]');
  for (const state of ['on','off']) {
    riverMap.map.riverFeatures.waterfalls = [{vertexKey:'-169.741,-182',state}];
    await page.locator('input[type=file]').setInputFiles({name:'waterfall-map.json',mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify(riverMap))});
    await page.waitForFunction(() => document.querySelector('[data-author-workspace]')?.getAttribute('aria-busy')==='false');
    if (draft && await page.locator('[data-fine-step]').inputValue() !== '1') {
      await openEditorSetting(page,'[data-fine-step]',control=>control.selectOption('1'));
    }
    await fineMap.waitFor();
    await waterfall.waitFor({state:state==='on'?'attached':'detached'});
    await download('PNG');
    const rows = await page.evaluate(() => window.exportedLegend.labels.filter(label => label === 'Waterfall'));
    assert.deepEqual(rows,state==='on'?['Waterfall']:[],'export includes a waterfall entry only while its artwork is drawn');
  }
  assert.deepEqual(errors, []);
  console.log('POI display passed: 39 SVGs, one SVG presentation, old save, upright rotation, PNG pixels, JSON preservation, RU/EN, 320/390px controls.');
} finally {
  if (browser) await browser.close();
  server.kill();
}
