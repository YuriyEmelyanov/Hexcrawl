import {openEditorSetting,openEditorTab} from './editor-tabs.mjs';
import {setWorkspaceLanguage} from './workspace-language.mjs';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {stripVTControlCharacters} from 'node:util';
const server=spawn(process.execPath,[fileURLToPath(new URL('../../node_modules/vite/bin/vite.js',import.meta.url)),'preview','--host','127.0.0.1','--port','4176','--strictPort'],{cwd:new URL('../../',import.meta.url),stdio:['ignore','pipe','inherit']});
let browser;
try{
 await new Promise((resolve,reject)=>{let out='';const t=setTimeout(()=>reject(new Error('Forest preview timeout')),10000);server.stdout.on('data',d=>{out+=d;if(stripVTControlCharacters(out).includes('Local:')){clearTimeout(t);resolve();}});server.on('error',reject);});
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.route(/mc\.yandex/,r=>r.abort());
 await page.goto('http://127.0.0.1:4176/');
 await setWorkspaceLanguage(page,'ru');
  await openEditorSetting(page,'.world-seed-control input',async field=>{await field.fill('42');await field.press('Tab');});
 const save=JSON.parse(await fs.readFile(new URL('../fixtures/terrain-display-map.json',import.meta.url),'utf8'));
 const hexes=[];for(let q=-2;q<=2;q++)for(let r=-2;r<=2;r++)if(Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r))<=2)hexes.push({q,r});
 save.map.kingdoms=[];save.map.obstacles=[];save.map.rivers=[];save.map.roads=[];save.map.crossings=[];save.map.waterPoiByHexKey={};save.map.terrainByHexKey={};
 save.map.regions=[{...save.map.regions[0],id:1,hexes,centerHex:{q:0,r:0},anchorHex:{q:0,r:0},biomeId:'plain_deciduous_forest',generationMode:'classic',kingdomId:undefined,suppressCentralPoi:false,centralPoiKind:'capital',pointsOfInterest:[],pointOfInterestKinds:{}}];
 save.map.candidateHexes=[];save.map.biomeOverrideByHexKey={'0,0':'deciduous_woodland','2,-1':'dead_woodland','-2,1':'coniferous_woodland','1,0':'plain_mixed_forest','-1,0':'plain_coniferous_forest','2,0':'swamp_forest'};
 save.ui={...save.ui,generationMode:'classic',isMapRotated:false,selectedHex:null,mapScale:2};
 const load=async()=>{await page.locator('input[type=file]').setInputFiles({name:'forest.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(save))});await page.waitForTimeout(150);};
 await load();
 const signatures=()=>page.locator('.map-stage image.terrain-engraving').evaluateAll(nodes=>Object.fromEntries(
  nodes.map(n=>[n.parentElement.querySelector('[data-hex-key]').dataset.hexKey,n.dataset.engraving])
 ));
 const initial=await signatures();
 assert.equal(initial['-1,0'],'plain_coniferous_forest');
 assert.equal(initial['2,0'],'swamp_forest');
 assert.equal(initial['2,-1'],'dead_woodland');
 assert.equal(initial['0,0'],undefined,'POI replaces the central engraving');
 save.map.terrainByHexKey={'-1,0':{terrainOverride:'lake',lakeId:900}};
 await load();
 const before=await signatures();
 const {'-1,0': originalForest, ...untouchedEngravings} = initial;
 assert.equal(originalForest, 'plain_coniferous_forest');
 assert.deepEqual(before, untouchedEngravings);
 assert.equal(await page.locator('polygon[data-hex-key="-1,0"]').evaluate(node => getComputedStyle(node).fill), 'rgb(93, 145, 156)');
 await openEditorSetting(page,'.rotate-map-button',control=>control.click());
 assert.deepEqual(await signatures(),before);
 assert.ok(await page.locator('.map-stage image.terrain-engraving').first().evaluate(n=>Math.abs(n.getCTM().b)<.001));
 // The top grid must remain above terrain; the fog layer may cover it.
 assert.ok(await page.locator('.top-hex-grid').evaluate(n=>[...n.parentElement.querySelectorAll('image.terrain-engraving')].every(e=>Boolean(e.compareDocumentPosition(n)&Node.DOCUMENT_POSITION_FOLLOWING))));
 await openEditorSetting(page,'.rotate-map-button',control=>control.click());
 await openEditorTab(page,'files');const menu=page.locator('details.export-menu');if(await menu.getAttribute('open')===null)await menu.locator('summary').click();
 const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'PNG',exact:true}).click()]);
 const bytes=await fs.readFile(await download.path());assert.ok(bytes.length>10000);
 await fs.mkdir(new URL('../../reports/',import.meta.url),{recursive:true});await fs.writeFile(new URL('../../reports/terrain-v2-forest.png',import.meta.url),bytes);
 save.map.regions[0].hexes.push({q:3,r:0});save.map.biomeOverrideByHexKey['3,0']='deciduous_woodland';await load();
 await page.locator('[data-hex-key="3,0"]').waitFor({state:'attached'});
 const grown=await signatures();
 assert.equal(grown['3,0'],'deciduous_woodland');
 for(const [k,v]of Object.entries(before))assert.equal(grown[k],v);
 assert.deepEqual(errors,[]);console.log('Forest display: forest engravings and fill-only water, stable growth, rotation, top grid and real PNG export passed.');
}finally{if(browser)await browser.close();server.kill();}
