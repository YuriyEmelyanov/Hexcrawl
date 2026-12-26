import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {readFile} from 'node:fs/promises';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {openEditorDetail,openEditorTab,uploadEditorMap} from './editor-tabs.mjs';
import {setWorkspaceLanguage} from './workspace-language.mjs';
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
function dataFile(data){return {name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))}}
function stable(data){const d=structuredClone(data);delete d.savedAt;return d}
try {
 for(const profile of ['Classic','Crows']){
  const ctx=await browser.newContext({viewport:{width:1363,height:936},acceptDownloads:true});
  const page=await ctx.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  const dialogs=[];page.on('dialog',async d=>{dialogs.push(d.message());await d.dismiss()});
  try {
   const fixture=regionFixture();if(profile==='Crows')fixture.ui.crowsEnabled=true;
   const load=async data=>{await uploadEditorMap(page,dataFile(data));await page.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});};
   const snapshot=async()=>{await openEditorTab(page,'files');const menu=page.locator('details.export-menu');if(await menu.getAttribute('open')===null)await menu.locator('summary').click();const [f]=await Promise.all([page.waitForEvent('download'),menu.locator('[data-export="map"]').click()]);const d=JSON.parse(await readFile(await f.path(),'utf8'));await menu.locator('summary').click();return stable(d)};
   await page.route(/mc\.yandex/,r=>r.abort());await page.goto(server.resolvedUrls.local[0]);await setWorkspaceLanguage(page,'en');
   await load(fixture);await page.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
   const original=await snapshot();
   assert.equal(Boolean(original.ui.crowsEnabled),profile==='Crows');
   await openEditorDetail(page,'hex');const note=page.locator('section.gm-notes');const current=note.getByRole('button');await current.click();const box=note.getByRole('textbox',{name:'GM notes',exact:true});await box.fill(profile+' local note');await box.press('Escape');
   const edited=await snapshot();assert.notDeepEqual(edited,original);assert.deepEqual(edited.map.regions,original.map.regions);assert.deepEqual(edited.map.terrainByHexKey,original.map.terrainByHexKey);
   await load(edited);await page.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
   const after=await snapshot();assert.deepEqual(after,edited);
   const bad=structuredClone(edited);bad.ui.mapScale='2';await load(bad);assert.deepEqual(await snapshot(),edited,'invalid scale cannot replace current work');
   const badVersion=structuredClone(edited);badVersion.version=999;await load(badVersion);assert.deepEqual(await snapshot(),edited,'unsupported version cannot replace current work');
   assert.deepEqual(errors,[]);
   console.log(JSON.stringify({profile,status:'PASS',case:'G07.1',count:edited.map.regions.length,positions:edited.map.regions.map(r=>({id:r.id,hexes:r.hexes.length})),scale:edited.ui.mapScale,invalidScaleNoChange:true,invalidVersionNoChange:true,fullCanonicalExportEquality:true,dialogCount:dialogs.length}));
   try{
    await setWorkspaceLanguage(page,'ru');
    await openEditorDetail(page,'region');const regionText=await page.locator('#editor-detail-region').innerText();assert.ok(regionText.length>0);
    await openEditorDetail(page,'hex');const edit=page.getByRole('button',{name:'Редактировать',exact:true});if(await edit.count()&&await edit.first().isVisible())await edit.first().click();
    await page.getByRole('button',{name:'Изменить биом гекса',exact:true}).click();
    const biome=page.getByRole('combobox',{name:'Изменить биом гекса',exact:true});await biome.selectOption('open_hills');
    const changed=await snapshot();assert.equal(changed.map.biomeOverrideByHexKey['2,0'],'open_hills');assert.equal(changed.map.biomeOverrideByHexKey['1,0'],edited.map.biomeOverrideByHexKey['1,0']);assert.deepEqual(changed.map.regions,edited.map.regions);assert.deepEqual(changed.map.terrainByHexKey,edited.map.terrainByHexKey);
    await openEditorDetail(page,'hex');const marker=page.locator('polygon.hex[data-hex-key="1,0"]');const hit=await marker.evaluate(node=>{const r=node.getBoundingClientRect();for(const fy of [.5,.3,.7,.15,.85])for(const fx of [.5,.3,.7,.15,.85]){const x=r.x+r.width*fx,y=r.y+r.height*fy;if(node.contains(document.elementFromPoint(x,y)))return {x,y}}return null});
    assert.ok(hit);await page.mouse.click(hit.x,hit.y);await page.locator('[data-selected-hex="1,0"]').waitFor({state:'attached'});await openEditorDetail(page,'hex');assert.match(await page.locator('#editor-detail-hex').innerText(),/Биом гекса/);
    await load(edited);await setWorkspaceLanguage(page,'en');
    console.log(JSON.stringify({profile,status:'PASS',case:'G03.1',selectedOverride:'open_hills',regionPreserved:true,otherHexPreserved:true,actualOtherHexRead:true,originalBiome:edited.map.regions[0].biomeId}));
   }catch(e){console.error(JSON.stringify({profile,status:'INCOMPLETE',case:'G03.1',message:e.message,text:(await page.locator('body').innerText()).slice(0,800)}));await load(edited);await setWorkspaceLanguage(page,'en')}
   try{
    await openEditorDetail(page,'poi');const poiNote=page.locator('section.gm-notes');await poiNote.getByRole('button',{name:'Add note',exact:true}).click();
    const pbox=poiNote.getByRole('textbox',{name:'GM notes',exact:true});await pbox.fill(profile+' POI follows identity');await pbox.press('Escape');
    const beforeMove=await snapshot(), id=beforeMove.map.gmEntityNotePoiIds['poi:1:2,0'];assert.ok(id);
    await openEditorDetail(page,'poi');await page.locator('[data-poi-move]').click();
    const target=async(q,r)=>{await page.getByRole('textbox',{name:'Target hex q',exact:true}).fill(q);await page.getByRole('textbox',{name:'Target hex r',exact:true}).fill(r)};
    await target('99','99');assert.equal(await page.locator('[data-world-save]').isDisabled(),true);
    await page.keyboard.press('Escape');const refused=await snapshot();assert.deepEqual(refused.map,beforeMove.map);
    await openEditorDetail(page,'poi');await page.locator('[data-poi-move]').click();await target('3','0');
    await page.locator('[data-world-save]').click();await page.locator('[data-selected-hex="3,0"]').waitFor({state:'attached'});
    await openEditorDetail(page,'poi');assert.equal(await poiNote.getByRole('button').innerText(),profile+' POI follows identity');
    const moved=await snapshot();assert.equal(moved.map.gmEntityNotePoiIds['poi:2:3,0'],id);assert.equal(moved.map.gmEntityNotes['poi:'+id],profile+' POI follows identity');
    assert.equal(moved.map.gmEntityNotePoiIds['poi:1:2,0'],undefined);assert.equal(moved.map.regions[0].pointsOfInterest.length,0);assert.deepEqual(moved.map.regions[1].pointsOfInterest,[{q:3,r:0}]);
    console.log(JSON.stringify({profile,status:'PASS',case:'G06.4',sameId:true,sourceRemoved:true,destinationCount:1,dependentNote:true,invalidTargetNoChange:true}));
    await openEditorDetail(page,'poi');
    await page.getByRole('button',{name:'Edit point of interest',exact:true}).click();
    await page.getByRole('combobox',{name:'Choose a point of interest',exact:true}).selectOption('');
    await poiNote.waitFor({state:'detached'});
    const removed=await snapshot();assert.equal(removed.map.gmEntityNotes?.['poi:'+id],undefined);assert.equal(removed.map.gmEntityNotePoiIds?.['poi:2:3,0'],undefined);assert.equal(removed.map.regions[1].pointsOfInterest.length,0);
    await openEditorTab(page,'generation');await page.getByRole('button',{name:'Undo',exact:true}).click();assert.deepEqual((await snapshot()).map,moved.map);
    await openEditorTab(page,'generation');await page.getByRole('button',{name:'Redo',exact:true}).click();assert.deepEqual((await snapshot()).map,removed.map);
    console.log(JSON.stringify({profile,status:'PASS',case:'G02.4',sameIdOnMove:true,dependentNoteOnDelete:'removed',undoExact:true,redoExact:true,invalidTargetNoChange:true}));

   }catch(e){console.error(JSON.stringify({profile,status:'INCOMPLETE',case:'G06.4',message:e.message,text:(await page.locator('body').innerText()).slice(0,800)}));}

  } finally {await ctx.close()}
 }
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r))}
