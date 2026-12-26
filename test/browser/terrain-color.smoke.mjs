import {openEditorDetail,openEditorSetting,openEditorTab} from './editor-tabs.mjs';
import {setWorkspaceLanguage} from './workspace-language.mjs';
import {adjacentSeaGrowthFixture} from '../helpers/sea-fixture.mjs';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { MANUAL_BIOMES } from '../../src/rendering/manualBiomes.ts';
const server = spawn(process.execPath, [fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url)), 'preview', '--host', '127.0.0.1', '--port', '4175', '--strictPort'], {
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
  await page.addInitScript(() => {
    const create = URL.createObjectURL;
    URL.createObjectURL = function(blob) {
      if (blob.type.startsWith('image/svg+xml')) {
        blob.text().then(svg => {
          if (svg.includes('export-engraving-') && !svg.includes('data-editor-only=')) window.terrainPngSource = svg;
        });
      }
      return create.call(this, blob);
    };
  });
  await page.goto('http://127.0.0.1:4175/');
  await setWorkspaceLanguage(page,'ru');
  await openEditorSetting(page,'.world-seed-control input',async field=>{await field.fill('42');await field.press('Tab');});
  const fixture=JSON.parse(await fs.readFile(new URL('../fixtures/terrain-display-map.json',import.meta.url),'utf8'));
  fixture.ui.mapScale=1;
  const importMap=async save=>{
    await page.locator('input[type=file]').setInputFiles({name:'terrain.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(save))});
    await page.waitForFunction(()=>document.querySelector('input[type=file]').value==='');
    await page.waitForFunction(()=>document.querySelector('[data-author-workspace]')?.getAttribute('aria-busy')==='false');
  };
  let lastDownloadAt = 0;
  async function download(format) {
    const label = format === 'JSON' ? /^(Только карта|Map only) / : format;
    const pause = 200 - (Date.now() - lastDownloadAt);
    if (pause > 0) await new Promise(resolve=>setTimeout(resolve, pause));
    const prior=await page.locator('[data-vtt-tab][aria-selected=true]').getAttribute('data-vtt-tab');
    await openEditorTab(page,'files');
    const menu=page.locator('details.export-menu');
    if(await menu.getAttribute('open')===null) await menu.locator('summary').click();
    const [file]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:label,exact:true}).click()]);
    lastDownloadAt = Date.now();
    const data=await fs.readFile(await file.path());
    if(prior)await openEditorTab(page,prior);return data;
  }
  const overlays=()=>page.locator('.map-stage image.terrain-engraving').evaluateAll(nodes=>Object.fromEntries(
    nodes.map(n=>[n.parentElement.querySelector('[data-hex-key]').dataset.hexKey,n.getAttribute('href')])
  ));
  await importMap(fixture);
  assert.equal(await page.locator('.biome-display-toggle').count(),0);
  const before=await overlays();
  assert.ok(Object.keys(before).length>0);
  const features=await page.locator('.map-viewport .map-stage > svg[data-render-phase]').evaluate(svg=>({
    river:getComputedStyle(svg.querySelector('.river-polyline')).stroke,
    marks:getComputedStyle(svg.querySelector('.river-direction-arrow')).stroke,
    waterfall:[...svg.querySelectorAll('.river-waterfall')].map(n=>n.getAttribute('href'))
  }));
  assert.equal(features.river,'rgb(21, 157, 172)');
  assert.equal(features.marks,'rgb(139, 219, 221)');
  assert.ok(features.waterfall.every(h=>h==='/waterfall-color.svg'));
  const png=await download('PNG');
  await fs.mkdir(new URL('../../reports/',import.meta.url),{recursive:true});
  await fs.writeFile(new URL('../../reports/terrain-v2-map.png',import.meta.url),png);
  const saved=JSON.parse((await download('JSON')).toString());
  for(const layer of ['regions','rivers','roads','terrainByHexKey'])assert.deepEqual(saved.map[layer],fixture.map[layer],layer);
  await importMap(saved);assert.deepEqual(await overlays(),before,'JSON reload preserves engravings');
  await openEditorSetting(page,'.rotate-map-button',control=>control.click());
  assert.deepEqual(await overlays(),before);
  assert.ok(await page.locator('.map-stage image.terrain-engraving').first().evaluate(n=>Math.abs(n.getCTM().b)<.001),'Artwork remains upright');
  await download('PNG');

  const sample=structuredClone(saved);
  sample.map.kingdoms=[];sample.map.obstacles=[];sample.map.rivers=[];sample.map.roads=[];sample.map.crossings=[];
  sample.map.waterPoiByHexKey={};sample.map.biomeOverrideByHexKey={};sample.map.terrainByHexKey={};
  const hexes=[];for(let r=0;r<13;r++)for(let q=0;q<18;q++)hexes.push({q,r});
  const biomes=['open_plains','open_hills','mountains','swamp','semi_desert','plain_deciduous_forest'];
  sample.map.regions=biomes.map((biomeId,i)=>({...saved.map.regions[0],id:i+1,generationMode:'classic',kingdomId:undefined,suppressCentralPoi:false,
    hexes:hexes.filter(h=>Math.floor(h.q/3)===i),centerHex:{q:i*3+1,r:5},anchorHex:{q:i*3+1,r:5},biomeId,
    pointsOfInterest:[],pointOfInterestKinds:{},centralPoiKind:'capital'}));
  for(const h of hexes){const d=Math.max(Math.abs(h.q-11),Math.abs(h.r-9),Math.abs(h.q-11+h.r-9));
    if(d<=3 && !(h.q===10&&h.r===9))sample.map.terrainByHexKey[`${h.q},${h.r}`]={terrainOverride:'lake',lakeId:1};}
  sample.map.terrainByHexKey['1,2']={terrainOverride:'lake',lakeId:2};
  for(let q=0;q<5;q++)sample.map.terrainByHexKey[`${q},10`]={terrainOverride:'lake',lakeId:3};
  sample.ui={...sample.ui,generationMode:'classic',isMapRotated:false,selectedHex:null,mapScale:1};
  await importMap(sample);
  const variants=new Set(Object.values(await overlays()));
  for (const id of biomes) {
    assert.equal(variants.has(`/terrain/engravings/${id}.png`), !['open_plains', 'semi_desert'].includes(id), id);
  }
  assert.equal(variants.has('/terrain/engravings/lake.png'), false);
  const atlas=await download('PNG');
  await fs.writeFile(new URL('../../reports/terrain-v2-atlas.png',import.meta.url),atlas);
  // Sample clear water inside the broad lake and beside its island, avoiding grid strokes.
  const points=await page.locator('.map-viewport .map-stage > svg[data-render-phase]').evaluate(svg=>{
    const c=(key,dx=0)=>{const b=svg.querySelector(`[data-hex-key="${key}"]`).getBBox();return{x:b.x+b.width/2+dx,y:b.y+b.height/2-17};};
    const lake=svg.querySelector('[data-hex-key="1,2"]').getBBox();
    const land=svg.querySelector('[data-hex-key="2,2"]').getBBox();
    const edge=lake.x+lake.width;
    return [c('12,9'),c('1,2'),c('10,9'),...[-7,-2,2,7].map(dx=>({x:edge+dx,y:land.y+land.height/2}))];
  });
  const pixels=await page.evaluate(async({data,points})=>{
    const im=new Image();im.src=`data:image/png;base64,${data}`;await im.decode();
    const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d');x.drawImage(im,0,0);
    return points.map(p=>[...x.getImageData(Math.round(p.x*2),Math.round(p.y*2),1,1).data].slice(0,3));
  },{data:atlas.toString('base64'),points});
  for(const pixel of pixels.slice(0,2))assert.ok(pixel.every((v,i)=>Math.abs(v-[93,145,156][i])<3),`Full-cell lake palette: ${pixels}`);
  assert.ok(pixels[2][0]>100,`Island stays land coloured: ${pixels}`);
  const redRamp=pixels.slice(3).map(pixel=>pixel[0]);
  assert.ok(redRamp.every((red,i)=>!i||red>redRamp[i-1]),`Lake and land blend progressively in PNG: ${redRamp}`);
  const stable=await overlays();
  // Expanding a map does not shuffle old cells. Also check a manual biome override.
  sample.map.regions[0].hexes.push({q:-1,r:0});sample.map.biomeOverrideByHexKey['0,0']='mountains';
  await importMap(sample);const grown=await overlays();
  for(const [key,href]of Object.entries(stable))if(key!=='0,0')assert.equal(grown[key],href);
  assert.match(grown['0,0'],/mountains[.]png/);

  // HX-BL-021: use the actual selector and generator, then export and re-open
  // the new biome. The existing atlas only covers the old map variants.
  const evidence = (name) => new URL('../../reports/terrain-v2-f1-' + name, import.meta.url);
  await openEditorTab(page,'generation');
  await page.getByRole('button', {name:'Сбросить карту', exact:true}).click();
  await openEditorSetting(page,'.world-seed-control input',async field=>{await field.fill('42');await field.press('Tab');});
  const choices = page.locator('.gen-biome-picker');
  assert.equal(await choices.locator('[aria-pressed=true]').getAttribute('data-biome-option'), 'auto');
  for (const [id, biome] of Object.entries(MANUAL_BIOMES)) {
    assert.equal(await choices.locator('[data-biome-option="' + id + '"] span').textContent(), biome.ru);
  }
  await page.screenshot({path:fileURLToPath(evidence('before.png'))});
  await openEditorTab(page,'generation');await page.locator('.gen-params select').first().selectOption('locality');
  await openEditorTab(page,'generation');await page.locator('.gen-coast-field select').selectOption('mainland');
  await choices.locator('summary').click();await choices.locator('[data-biome-option=dunes]').click();
  await page.locator('polygon.hex.candidate').first().dispatchEvent('click');
  await page.locator('.map-stage image.terrain-engraving[href="/terrain/engravings/dunes.png"]').first().waitFor();
  const dunes = JSON.parse(await download('JSON'));
  assert.equal(dunes.map.regions[0].biomeId, 'dunes');
  assert.equal(dunes.generation.masterSeed, 42);
  await importMap(dunes);
  assert.deepEqual(JSON.parse(await download('JSON')).map, dunes.map);
  await page.screenshot({path:fileURLToPath(evidence('dunes-desktop.png'))});
  await fs.writeFile(evidence('dunes-export.png'), await download('PNG'));
  const dryHex = dunes.map.regions[0].hexes.find(({q,r})=>!dunes.map.terrainByHexKey[q + ',' + r]?.terrainOverride);
  const key = dryHex.q + ',' + dryHex.r;
  await page.locator('polygon.hex[data-hex-key="' + key + '"]').dispatchEvent('click');
  await openEditorDetail(page,'hex');
  const legacyEdit=page.getByRole('button', {name:'Редактировать', exact:true});
  if(await legacyEdit.isVisible())await legacyEdit.click();
  await page.getByRole('button', {name:'Изменить биом гекса', exact:true}).click();
  await page.getByRole('combobox', {name:'Изменить биом гекса', exact:true}).selectOption('savanna');
  const edited = JSON.parse(await download('JSON'));
  assert.deepEqual(edited.map, {...dunes.map, biomeOverrideByHexKey:{[key]:'savanna'}});
  assert.deepEqual(edited.generation, dunes.generation);
  await page.getByRole('button', {name:'Отменить', exact:true}).click();
  assert.deepEqual(JSON.parse(await download('JSON')).map, dunes.map);
  await page.getByRole('button', {name:'Повторить', exact:true}).click();
  assert.deepEqual(JSON.parse(await download('JSON')).map, edited.map);
  const checkNarrow = async (locale) => {
    await openEditorTab(page,'generation');
    for (const width of [390, 320]) {
      await page.setViewportSize({width, height:950});
      const row = page.locator('.gen-params');
      await choices.locator('summary').click();await choices.locator('[data-biome-option=snow_plains]').click();
      assert.equal(await choices.locator('summary span').textContent(), MANUAL_BIOMES.snow_plains[locale]);
      const layout = await row.evaluate(element => {
        const context = document.createElement('canvas').getContext('2d');
        const style = getComputedStyle(element);
        const innerWidth = element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        const frame = element.getBoundingClientRect();
        const fields = [...element.querySelectorAll('select')].map(select => {
          const box = select.getBoundingClientRect();
          const font = getComputedStyle(select);
          context.font = `${font.fontWeight} ${font.fontSize} ${font.fontFamily}`;
          // Reserve space for Chromium's native closed-select indicator.
          const textWidth = select.clientWidth - parseFloat(font.paddingLeft) - parseFloat(font.paddingRight) - 20;
          return {
            width: box.width,
            inside: box.left >= frame.left && box.right <= frame.right + 1,
            clipped: [...select.options].map(option => option.text).filter(text => context.measureText(text).width > textWidth),
          };
        });
        const biome=element.querySelector('.gen-biome-picker').getBoundingClientRect();
        return {innerWidth, fields, biomeWidth:biome.width, biomeInside:biome.left>=frame.left&&biome.right<=frame.right+1};
      });
      assert.ok(layout.fields.every(field => field.inside), `${locale} ${width}: controls fit the panel`);
      assert.ok(layout.biomeInside&&Math.abs(layout.biomeWidth - layout.innerWidth) <= 1, 'biome occupies a full row');
      assert.deepEqual(layout.fields.flatMap(field => field.clipped), [], `${locale} ${width}: closed selector labels fit`);
      await row.scrollIntoViewIfNeeded();
      const suffix = locale === 'ru' ? '' : '-en';
      await page.screenshot({path:fileURLToPath(evidence(`dunes-narrow-${width}${suffix}.png`))});
    }
  };
  await checkNarrow('ru');
  await page.setViewportSize({width:1440, height:1000});
  await setWorkspaceLanguage(page,'en');
  for (const [id, biome] of Object.entries(MANUAL_BIOMES)) {
    assert.equal(await choices.locator('[data-biome-option="' + id + '"] span').textContent(), biome.en);
  }
  await checkNarrow('en');
  await page.setViewportSize({width:1440, height:1000});

  // Keep the original lakes, rivers, roads, bridges and POIs. The adjacent
  // pairs skip POI cells, where the map intentionally hides engravings.
  const mixed = JSON.parse(await fs.readFile(new URL('../fixtures/classic-six-regions-seed42.json', import.meta.url), 'utf8'));
  const pairs = {
    desert: ['-1,1', '-1,2'], dunes: ['0,-1', '-1,-1'], lowland_jungle: ['-2,2', '-2,3'],
    jungle_hills: ['0,3', '-1,3'], jungle_mountains: ['1,0', '2,0'], savanna: ['3,-1', '4,-2'],
    mushroom_forest: ['2,-2', '1,-2'], snow_plains: ['4,-3', '4,-4'],
    snow_hills: ['1,-3', '2,-3'], snow_mountains: ['-1,-2', '-2,-2'],
  };
  mixed.ui.selectedHex = null;
  mixed.map.biomeOverrideByHexKey = Object.fromEntries(
    Object.entries(pairs).flatMap(([biome, keys]) => keys.map(key => [key, biome]))
  );
  await importMap(mixed);
  const mixedStart = JSON.parse(await download('JSON'));
  for (const layer of ['regions', 'rivers', 'roads', 'crossings', 'terrainByHexKey', 'biomeOverrideByHexKey']) {
    assert.deepEqual(mixedStart.map[layer], mixed.map[layer], layer);
  }
  const history = () => Promise.all(['Undo', 'Redo'].map(async name=>{const control=page.getByRole('button',{name,exact:true});return await control.count()>0&&await control.isEnabled();}));
  const originalHistory = await history();
  const svg = page.locator('.map-viewport .map-stage > svg[data-render-phase]');
  const sourceLakeKeys = Object.entries(mixed.map.terrainByHexKey)
    .filter(([, terrain]) => terrain.terrainOverride === 'lake').map(([key]) => key);
  const readScene = (liveSvg, {exported, sourceLakeKeys}) => {
    const root = exported ? new DOMParser().parseFromString(window.terrainPngSource, 'image/svg+xml').documentElement : liveSvg;
    const rows = (selector, attrs) => [...root.querySelectorAll(selector)]
      .filter(node => !node.closest('[data-editor-only]'))
      .map(node => attrs.map(attr => node.getAttribute(attr)));
    const images = [...root.querySelectorAll('image.terrain-engraving')];
    const placements = exported
      ? rows('use[href^="#export-engraving-"]', ['transform']).flat()
      : images.map(image => {
        const shift = `translate(${image.getAttribute('x')} ${image.getAttribute('y')})`;
        const size = `scale(${image.getAttribute('width')} ${image.getAttribute('height')})`;
        const rotation = image.getAttribute('transform');
        return [rotation, shift, size].filter(Boolean).join(' ');
      });
    const layers = {
      placements,
      lake: root.querySelector('[data-fine-world]')
        ? rows('[data-fine-terrain="lake"] polygon', ['points', 'fill'])
        : sourceLakeKeys.flatMap(key => rows(`polygon[data-hex-key="${key}"]`, ['points', 'fill'])),
      rivers: rows('.rivers-layer .river-polyline', ['x1', 'x2', 'y1', 'y2', 'points', 'stroke-width']),
      roads: rows('.roads-layer line, .roads-layer polyline', ['x1', 'x2', 'y1', 'y2', 'points']),
      crossings: rows('.river-crossing, [data-fine-crossing]', ['class', 'data-fine-crossing', 'data-crossing-kind']),
      points: rows('[data-engraved-poi] circle', ['cx', 'cy', 'r', 'fill']),
    };
    return {layers, biomeIds: images.map(image => image.dataset.engraving)};
  };
  const scale = page.locator('[data-fine-step]');
  const draft=process.env.HEXCRAWL_ONE_MILE_DRAFT==='1';
  for (const miles of draft?['6','1']:['6']) {
    if (draft && await scale.inputValue() !== miles) await scale.selectOption(miles);
    if (miles === '1') await page.locator('[data-fine-world]').waitFor({timeout:60000});
    for (const orientation of ['initial', 'rotated']) {
      if (orientation === 'rotated') {await openEditorSetting(page,'.rotate-map-button',control=>control.click());}
      await page.waitForFunction(() => document.querySelector('svg[data-render-phase="ready"] image.terrain-engraving'));
      const {biomeIds, layers: scene} = await svg.evaluate(readScene, {exported:false, sourceLakeKeys});
      for (const id of ['open_plains', 'snow_plains', 'desert', 'semi_desert', 'lake', 'sea']) {
        assert.ok(!biomeIds.includes(id), `${miles} mi ${orientation}: ${id} uses fill only`);
      }
      for (const biome of Object.keys(MANUAL_BIOMES).filter(id => !['desert', 'snow_plains'].includes(id))) {
        assert.ok(biomeIds.filter(id => id === biome).length >= 2, `${miles} mi ${orientation}: repeat ${biome}`);
      }
      for (const layer of ['lake', 'rivers', 'roads', 'crossings', 'points']) {
        assert.ok(scene[layer].length > 0, `${miles} mi ${orientation}: ${layer}`);
      }
      await page.screenshot({path:fileURLToPath(evidence(`mixed-${miles}mi-${orientation}-screen.png`))});
      await page.evaluate(() => { window.terrainPngSource = undefined; });
      const exportPng = await download('PNG');
      assert.equal(exportPng.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
      await page.waitForFunction(() => !!window.terrainPngSource);
      const {layers: rasterSource} = await svg.evaluate(readScene, {exported:true, sourceLakeKeys});
      assert.deepEqual(rasterSource, scene, `${miles} mi ${orientation}: PNG source matches the visible layers`);
      await fs.writeFile(evidence(`mixed-${miles}mi-${orientation}-export.png`), exportPng);
      const afterExport = JSON.parse(await download('JSON'));
      assert.deepEqual(afterExport.map, mixedStart.map);
      assert.deepEqual(afterExport.generation, mixedStart.generation);
      assert.deepEqual(await history(), originalHistory);
    }
    await openEditorSetting(page,'.rotate-map-button',control=>control.click());
  }
  if(draft)await scale.selectOption('6');
  await page.locator('[data-fine-world]').waitFor({state:'detached'});
  const roundTrip = JSON.parse(await download('JSON'));
  assert.deepEqual(roundTrip.map, mixedStart.map);
  assert.deepEqual(roundTrip.generation, mixedStart.generation);
  assert.deepEqual(await history(), originalHistory);

  const coast = JSON.parse(await fs.readFile(new URL('../fixtures/classic-coastal-seed42.json', import.meta.url), 'utf8'));
  Object.assign(coast.map.biomeOverrideByHexKey, {
    '-3,-2': 'desert', '-2,-2': 'semi_desert', '-3,-1': 'snow_plains', '-2,-1': 'dunes',
  });
  coast.ui.selectedHex = null;
  coast.ui.mapScale = 1;
  await importMap(coast);
  const fills = {
    '-2,0': '#B2B76B', '-3,-1': '#E3E9E2', '-3,-2': '#D5B980', '-2,-2': '#C6B17D',
    '-3,2': '#5D919C', '0,2': '#426E85', '3,3': '#29485B',
  };
  for (const [key, hex] of Object.entries(fills)) {
    const cell = svg.locator(`polygon[data-hex-key="${key}"]`);
    const rgb = Array.from(hex.slice(1).matchAll(/../g), ([channel]) => Number.parseInt(channel, 16));
    assert.equal(await cell.evaluate(node => getComputedStyle(node).fill), `rgb(${rgb.join(', ')})`, key);
    assert.equal(await cell.locator('..').locator('image.terrain-engraving').count(), 0, key);
  }
  assert.equal(await svg.locator('[data-sea-depth="deep"][data-hex-key="3,3"]').count(), 1);
  assert.equal(await svg.locator('[data-hex-key="-2,-1"] ~ image[data-engraving="dunes"]').count(), 1);
  assert.ok(await svg.locator('[data-engraved-poi] image').count());
  const shown = JSON.parse(await download('JSON'));
  assert.deepEqual(shown.map.biomeOverrideByHexKey, coast.map.biomeOverrideByHexKey);
  await page.locator('.map-viewport').scrollIntoViewIfNeeded();
  await page.screenshot({path: fileURLToPath(evidence('HX084-desktop.png'))});
  await page.setViewportSize({width:390,height:844});
  await page.locator('.map-viewport').scrollIntoViewIfNeeded();
  await page.screenshot({path: fileURLToPath(evidence('HX084-mobile.png'))});
  await page.setViewportSize({width:1440,height:1000});

  await page.evaluate(() => { window.terrainPngSource = undefined; });
  const coastPng = await download('PNG');
  await page.waitForFunction(() => !!window.terrainPngSource);
  const exportedCoast = await page.evaluate(keys => {
    const root = new DOMParser().parseFromString(window.terrainPngSource, 'image/svg+xml');
    return keys.map(key => {
      const polygon = root.querySelector(`polygon[data-hex-key="${key}"]`);
      return [polygon.style.fill, polygon.parentElement.querySelectorAll('use[href^="#export-engraving-"]').length];
    });
  }, Object.keys(fills));
  assert.deepEqual(exportedCoast, Object.values(fills).map(hex => [
    `rgb(${Array.from(hex.slice(1).matchAll(/../g), ([channel]) => Number.parseInt(channel, 16)).join(', ')})`, 0,
  ]));
  await fs.writeFile(evidence('HX084-export.png'), coastPng);
  await importMap(shown);
  assert.deepEqual(JSON.parse(await download('JSON')).map, shown.map);
  const sharedOcean = adjacentSeaGrowthFixture();
  await importMap(sharedOcean);await openEditorTab(page,'generation');
  const tie = svg.locator('polygon[data-hex-key="-2,3"][data-growth-kind="marine"]');
  await tie.click();
  const acceptedWater = svg.locator('polygon[data-hex-key="-2,3"][data-sea-depth]');
  await acceptedWater.waitFor({state:'visible'});
  const joined = JSON.parse(await download('JSON'));
  assert.deepEqual(joined.map.seas.map(sea => sea.id), [7,12]);
  assert.deepEqual(joined.map.editorNames, sharedOcean.map.editorNames);
  assert.deepEqual(joined.map.seas.find(sea => sea.id === 12).hexKeys, sharedOcean.map.seas[1].hexKeys);
  assert.ok(joined.map.seas.find(sea => sea.id === 7).hexKeys.includes('-2,3'));
  assert.equal(joined.map.nextSeaId, sharedOcean.map.nextSeaId);
  await importMap(joined);
  assert.deepEqual(JSON.parse(await download('JSON')).map, joined.map);
  await page.screenshot({path: fileURLToPath(evidence('HX064-same-ocean-two-seas.png'))});
  console.log('HX-BL-064 two named seas remain distinct after coastal growth and JSON reload.');
  assert.deepEqual(errors,[]);
  console.log('HX-BL-084: seven fills, coastal/deep distinction, remaining engravings and POIs, desktop/mobile, PNG layers and JSON passed.');
  console.log('Terrain v2: engraved catalogue, stable artwork, old/Mythic saves, water colours, lake/island pixels, rotation, map expansion, PNG exports passed.');
} finally {if(browser)await browser.close();server.kill();}
