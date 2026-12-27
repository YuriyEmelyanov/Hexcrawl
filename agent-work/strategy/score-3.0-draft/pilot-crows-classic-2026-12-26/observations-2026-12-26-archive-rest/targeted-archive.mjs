import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const cell=(page,key)=>page.locator(`#map [data-cell="${key}"]`);
const point=(page,key)=>page.locator(`#map [data-poi="${key}"]`);
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`);
const selectTab=async(page,key)=>{if(await tab(page,key).getAttribute('aria-selected')!=='true')await tab(page,key).click();};
const clickMarker=async(page,key)=>{
 const circle=page.locator(`[data-engraved-poi="${key}"] circle`).first();
 const screen=await circle.evaluate(node=>new DOMPoint(node.cx.baseVal.value,node.cy.baseVal.value).matrixTransform(node.getScreenCTM()).toJSON());
 await page.mouse.click(screen.x,screen.y);
};
try {
 for(const crows of [false,true]){
  const loop=createVttLoopbackFixture({traceCommands:true});
  const contexts=await Promise.all([browser.newContext({viewport:{width:1363,height:936}}),browser.newContext({viewport:{width:390,height:844},hasTouch:true})]);
  try{
   await Promise.all(contexts.map(c=>loop.attach(c)));
   const [gm,guest]=await Promise.all(contexts.map(c=>c.newPage()));
   const errors=[];for(const p of [gm,guest])p.on('pageerror',e=>errors.push(e.message));
   const file=regionFixture();
   file.ui.crowsEnabled=crows;file.ui.selectedHex={q:0,r:0};
   const coords=[[0,0],[1,0],[2,0],[3,0],[3,1],[4,0],[4,1],[5,0]];
   const r1=file.map.regions[0],r2=file.map.regions[1];
   r1.hexes=coords.map(([q,r])=>({q,r}));r1.centerHex=r1.anchorHex={q:0,r:0};
   r1.biomeId='open_plains';r1.heightLevel=1;r1.pointsOfInterest=[{q:0,r:0},{q:1,r:0},{q:5,r:0}];r1.pointOfInterestKinds={'0,0':'village','1,0':'tower','5,0':'tower'};
   r2.hexes=[{q:6,r:0}];r2.centerHex=r2.anchorHex={q:6,r:0};r2.pointsOfInterest=[];r2.pointOfInterestKinds={};
   file.map.biomeOverrideByHexKey=Object.fromEntries(coords.map(([q,r])=>[`${q},${r}`,'plain_mixed_forest']));
   file.map.biomeOverrideByHexKey['5,0']='open_plains';file.map.biomeOverrideByHexKey['6,0']='plain_mixed_forest';
   file.map.poiDiscovery={'poi:1:0,0':'passage','poi:1:1,0':'landmark','poi:1:5,0':'interaction'};
   file.map.gmEntityNotes={world:'PRIVATE-GM-ONLY'};file.map.gmNotesByHexKey={'0,0':'PUBLISHED-PLACE','5,0':'HIDDEN-SECRET-TOWER-4582'};
   file.map.roads=[];file.map.crossings=[];file.map.rivers=[];file.map.terrainByHexKey={};
   await gm.goto(new URL('/?lang=ru',server.resolvedUrls.local[0]).href);
   await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
   await gm.locator('input[type=file]').first().setInputFiles({name:'world-context.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
   await gm.locator('[data-selected-hex="0,0"]').waitFor({state:'attached'});
   await selectTab(gm,'hexcrawl');
   await gm.locator('[data-editor-detail="hex"]').click();
   assert.equal(await gm.locator('[data-vtt-area-mode]').count(),0,'no visibility actions before play');
   assert.equal(await gm.locator('[data-vtt-overview-height]').count(),0);
   await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).first().click();await chooseVttStart(gm);
   await selectTab(gm,'settings');
   await guest.goto(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
   await guest.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
   await selectTab(gm,'world');await selectTab(guest,'world');
   async function playerArchive(stage){
    await selectTab(guest,'settings');
    const section=guest.locator('#player-archive-actions');
    if(await section.evaluate(e=>e instanceof HTMLDetailsElement&&!e.open))await section.locator(':scope > summary').click();
    const [download]=await Promise.all([guest.waitForEvent('download'),section.locator('#export-player-archive').click()]);
    const bytes=await readFile(await download.path(),'utf8');const saved=JSON.parse(bytes);
    assert.equal(saved.schema,'hexcrawl-player-map');assert.equal(saved.mode,crows?'crows':'classic');assert.equal(saved.version,1);
    assert.ok(saved.map.cells.some(p=>p.q===0&&p.r===0),'known location remains');
    assert.ok(saved.map.pois.some(p=>p.q===0&&p.r===0),'known village remains');
    assert.ok(!saved.map.cells.some(p=>p.q===5&&p.r===0),'hidden hex removed from document');
    assert.ok(!saved.map.pois.some(p=>p.q===5&&p.r===0),'hidden marker removed from document');
    for(const text of ['PRIVATE-GM-ONLY','HIDDEN-SECRET-TOWER-4582','masterKey','playerPath','gmNotesByHexKey','gmEntityNotes']) assert.ok(!bytes.includes(text),'secret leaked '+text);
    if(stage==='before') assert.ok(!bytes.includes('PUBLISHED-PLACE'),'unknown note must not appear in archive');
    else assert.ok(bytes.includes('PUBLISHED-PLACE'),'revealed point prose must survive archive');
    console.log(JSON.stringify({profile:crows?'CROWS':'CLASSIC',stage,cells:saved.map.cells.length,pois:saved.map.pois.length,knownNote:bytes.includes('PUBLISHED-PLACE'),secret:false,archiveMode:saved.mode,downloadName:download.suggestedFilename()}));
    await selectTab(guest,'world');
   }
   assert.equal(await guest.locator('#vtt-panel-world input[type=search],#vtt-panel-world [role=searchbox]').count(),0,'no World search surface'); 
   assert.equal(await guest.getByText('HIDDEN-SECRET-TOWER-4582',{exact:true}).count(),0);
   await playerArchive('before');
   // A06: two GM clicks, no eye mode, publish exactly the existing point description.
   const eye=gm.locator('[data-vtt-visibility-dock-toggle]');
   assert.equal(await eye.getAttribute('aria-expanded'),'false');
   await clickMarker(gm,'0,0');
   const grant=gm.locator('[data-vtt-point-field="description"]:visible').first();
   await grant.click();await grant.and(gm.locator('[aria-pressed=true]')).waitFor();
   await point(guest,'0,0').locator('circle').click();
   await guest.locator('#point-description').filter({hasText:'PUBLISHED-PLACE'}).waitFor();
   assert.equal(await guest.getByText('PRIVATE-GM-ONLY',{exact:true}).count(),0);
   assert.equal(await point(guest,'5,0').count(),0);
   assert.equal(await guest.getByText('HIDDEN-SECRET-TOWER-4582',{exact:true}).count(),0);
   await playerArchive('after');
   // Master backup has full private content, not the guest archive.
   await selectTab(gm,'settings');
   const files=gm.locator('[data-vtt-game-files]');
   const [masterDownload]=await Promise.all([gm.waitForEvent('download'),files.getByRole('button',{name:'JSON игры мастера',exact:true}).click()]);
   const masterBackup=JSON.parse(await readFile(await masterDownload.path(),'utf8'));
   assert.equal(masterBackup.map.gmEntityNotes.world,'PRIVATE-GM-ONLY');
   assert.equal(masterBackup.map.gmNotesByHexKey['5,0'],'HIDDEN-SECRET-TOWER-4582');
   assert.deepEqual(masterBackup.vttMaster.snapshot.position,{q:0,r:0});
   console.log(JSON.stringify({profile:crows?'CROWS':'CLASSIC',masterBackupPrivateRetained:true,position:masterBackup.vttMaster.snapshot.position}));
   await selectTab(gm,'world');
   assert.deepEqual(errors,[]);
  }finally{await Promise.all(contexts.map(c=>c.close()));}
 }
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r));}
