import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';
const server=await preview({build:{outDir:process.env.VTT_DIST_DIR??'dist'},preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback=createVttLoopbackFixture();
const contexts=await Promise.all([browser.newContext({viewport:{width:1363,height:936}}),browser.newContext({viewport:{width:1363,height:936}})]);
await Promise.all(contexts.map(c=>loopback.attach(c)));
const [gm,guest]=await Promise.all(contexts.map(c=>c.newPage()));
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`);
for(const page of [gm,guest])page.setDefaultTimeout(20000);
try{
 const file=regionFixture();file.ui.crowsEnabled=true;file.ui.selectedHex={q:0,r:0};
 file.map.regions[0].hexes=[0,1,2,3,4,5].map(q=>({q,r:0}));file.map.regions[0].heightLevel=1;file.map.regions[0].biomeId='open_plains';
 file.map.regions[0].pointsOfInterest=[];file.map.regions[0].pointOfInterestKinds={};file.map.regions[1].hexes=[{q:6,r:0}];file.map.regions[1].centerHex={q:6,r:0};file.map.regions[1].anchorHex={q:6,r:0};
 file.map.biomeOverrideByHexKey={'4,0':'swamp','5,0':'swamp'};file.map.roads=[];file.map.rivers=[];file.map.crossings=[];
 await gm.goto(new URL('/?lang=ru',server.resolvedUrls.local[0]).href);
 await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 await gm.locator('input[type=file]').first().setInputFiles({name:'swamp.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
 await gm.locator('[data-selected-hex="0,0"]').waitFor({state:'attached'});
 await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm);
 await tab(gm,'settings').click();await guest.goto(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
 await guest.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
 await tab(gm,'hexcrawl').click();await tab(guest,'hexcrawl').click();
 const cell=guest.locator('#map [data-cell="4,0"][data-legend-terrain="swamp"]');
 assert.equal(await cell.count(),0);
 await gm.locator('[data-vtt-visibility-dock-toggle]').click();await gm.locator('[data-vtt-visibility-layer=hex]').click();
 async function select(){const hex=gm.locator('polygon.hex[data-hex-key="4,0"]');const bounds=await hex.boundingBox();assert.ok(bounds);await gm.mouse.click(bounds.x+bounds.width/2,bounds.y+bounds.height/2);await gm.locator('[data-vtt-selection-count]').filter({hasText:'1'}).waitFor();}
 await select();await gm.locator('[data-vtt-visibility-show]').click();await cell.waitFor();
 await select();await gm.locator('[data-vtt-visibility-dock]').getByRole('button',{name:'Авто',exact:true}).click();
 await cell.waitFor({state:'detached'});
 await guest.screenshot({path:process.env.SWAMP_EVIDENCE??'/tmp/swamp-auto-v40.png'});
 await select();await gm.locator('[data-vtt-visibility-show]').click();await cell.waitFor();await select();await gm.locator('[data-vtt-visibility-hide]').click();await cell.waitFor({state:'detached'});await select();await gm.locator('[data-vtt-visibility-dock]').getByRole('button',{name:'Авто',exact:true}).click();await cell.waitFor({state:'detached'});
 console.log('PASS swamp visibility Show→Auto and Show→Hide→Auto: unseen terrain is hidden.');
}finally{await Promise.all(contexts.map(c=>c.close()));await browser.close();await new Promise(r=>server.httpServer.close(r))}
