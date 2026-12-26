import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {openEditorDetail,openEditorTab,uploadEditorMap} from './editor-tabs.mjs';
import {setWorkspaceLanguage} from './workspace-language.mjs';

const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
const evidence=process.env.OWNER_NOTES_EVIDENCE;
if(evidence)await mkdir(evidence,{recursive:true});

try {
  for(const [width,height,locale] of [[1363,936,'en'],[390,844,'ru']]){
    const context=await browser.newContext({viewport:{width,height},hasTouch:width<900,isMobile:width<900,acceptDownloads:true});
    const page=await context.newPage();
    try{
      const fixture=regionFixture();
      fixture.map.gmNotesByHexKey={'2,0':'Legacy public description'};
      fixture.map.waterPoiByHexKey={'2,0':'shipwreck'};
      const labels=locale==='ru'
        ?{note:'Заметки мастера',add:'Добавить заметку',undo:'Отменить',redo:'Повторить',edit:'Редактировать'}
        :{note:'GM notes',add:'Add note',undo:'Undo',redo:'Redo',edit:'Edit'};
      const heading=page.locator(':is(.workspace-panel-commands,.workspace-collapsed-controls) .direct-mode');
      const note=page.locator('section.gm-notes');
      const text=page.getByRole('textbox',{name:labels.note,exact:true});
      const add=page.getByRole('button',{name:labels.add,exact:true});
      const selectHex=async coordinate=>{
        await page.locator(`.map-viewport polygon.hex[data-hex-key="${coordinate}"]`).click();
        await page.locator(`[data-selected-hex="${coordinate}"]`).waitFor({state:'attached'});
      };
      const write=async(message)=>{
        await add.click();
        await text.waitFor();
        assert.equal(await text.evaluate(el=>document.activeElement===el),true);
        assert.equal(await heading.isVisible(),false,'notes open directly without separate Edit mode');
        await text.fill(message);
        await text.press('Escape');
        await text.waitFor({state:'detached'});
      };
      const readNotes=async()=>{
        await openEditorTab(page,'files');
        const menu=page.locator('details.export-menu');
        if(await menu.getAttribute('open')===null)await menu.locator('summary').click();
        const [file]=await Promise.all([page.waitForEvent('download'),menu.locator('[data-export="map"]').click()]);
        const save=JSON.parse(await readFile(await file.path(),'utf8'));
        await menu.locator('summary').click();
        return save.map;
      };

      await page.goto(server.resolvedUrls.local[0]);
      await setWorkspaceLanguage(page,locale);
      assert.equal(await page.locator('[data-vtt-tab=hexcrawl]').count(),0,'World is intentionally unavailable until there is a map');
      await page.locator('polygon.start-candidate').click();
      await page.locator('polygon.hex:not(.candidate)[data-hex-key]').first().waitFor();
      await openEditorDetail(page,'world');
      assert.equal(await note.count(),0,'World has only name and description');
      await openEditorDetail(page,'hex');
      await write('Hex note on generated geography');
      await openEditorTab(page,'generation');
      await page.locator('.controls--region-management button').first().click();
      assert.equal(await page.locator('[data-vtt-tab=hexcrawl]').count(),0,'reset returns to import-only startup');
      await page.getByRole('button',{name:labels.undo,exact:true}).click();
      await openEditorDetail(page,'hex');
      assert.equal(await note.getByRole('button').innerText(),'Hex note on generated geography');
      await uploadEditorMap(page,{name:'notes-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
      await page.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
      await openEditorTab(page,'hexcrawl');
      await selectHex('1,0');
      await openEditorDetail(page,'hex');
      assert.equal(await page.locator('[data-editor-detail="poi"]').isEnabled(),true);
      await openEditorDetail(page,'poi');
      assert.equal(await page.locator('#editor-detail-poi .workspace-point-pictogram').count(),0);
      assert.ok(await page.locator('#editor-detail-poi').getByRole('button',{name:/^(Добавить точку интереса|Add point of interest)$/}).isVisible());
      assert.equal(await note.count(),0,'no owner exists in the empty Point tab');
      await openEditorDetail(page,'hex');
      assert.equal(await note.count(),1);
      const ordinary=locale==='ru'?'Заметка на обычном гексе':'Note on a plain hex';
      await write(ordinary);

      await page.locator('.map-viewport [data-engraved-poi="2,0"] circle').click();
      await page.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
      assert.equal(await page.locator('[data-editor-detail="poi"]').getAttribute('aria-selected'),'true');
      assert.equal(await note.count(),1);
      const draft=locale==='ru'?'Заметка у точки 🧭':'Note beside the point 🧭';
      await write(draft);
      const pointChoice=note.locator('select');
      await pointChoice.selectOption('waterPoi:2,0');
      const waterNote='Independent water point';
      await write(waterNote);
      await pointChoice.selectOption('poi:1:2,0');
      assert.equal(await note.getByRole('button').innerText(),draft);
      await openEditorDetail(page,'hex');
      assert.equal(await note.count(),1);
      assert.equal(await note.getByRole('button').innerText(),'Legacy public description');
      await note.getByRole('button').click();
      await text.fill('');
      await text.press('Escape');
      assert.equal(await note.getByRole('button').innerText(),labels.add,'cleared legacy note does not reappear');
      await page.getByRole('button',{name:labels.undo,exact:true}).click();
      assert.equal(await note.getByRole('button').innerText(),'Legacy public description');
      await page.getByRole('button',{name:labels.redo,exact:true}).click();
      assert.equal(await note.getByRole('button').innerText(),labels.add);
      await openEditorDetail(page,'poi');
      assert.equal(await note.getByRole('button').innerText(),draft);
      if(evidence){await note.scrollIntoViewIfNeeded();await page.screenshot({path:join(evidence,`point-${width}.png`)});}
      await openEditorDetail(page,'world');assert.equal(await note.count(),0,'World notes intentionally hidden');
      await openEditorDetail(page,'region');await write('Region note');
      assert.equal(await page.locator('[data-editor-detail="realm"]').isDisabled(),true,'no fake realm in Classic');
      const saved=await readNotes(),aliases=saved.gmEntityNotePoiIds;
      const expected={
        'hex:1,0':ordinary,'hex:2,0':'','region:1':'Region note',
        [`poi:${aliases['poi:1:2,0']}`]:draft,[`poi:${aliases['waterPoi:2,0']}`]:waterNote
      };
      assert.notEqual(aliases['poi:1:2,0'],aliases['waterPoi:2,0']);
      assert.deepEqual(saved.gmEntityNotes,expected);
      assert.deepEqual(saved.gmNotesByHexKey,{'2,0':'Legacy public description'},'new notes never overwrite grantable legacy text');
      if(width===1363){
        const isolated=regionFixture();
        await uploadEditorMap(page,{name:'move-note.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(isolated))});
        await page.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
        await openEditorDetail(page,'poi');
        await write('Note follows the existing point');
        await page.locator('[data-poi-move]').click();
        await page.getByRole('textbox',{name:'Target hex q',exact:true}).fill('3');
        await page.getByRole('textbox',{name:'Target hex r',exact:true}).fill('0');
        await page.locator('[data-world-save]').click();
        await page.locator('[data-selected-hex="3,0"]').waitFor({state:'attached'});
        await openEditorDetail(page,'poi');
        assert.equal(await note.getByRole('button').innerText(),'Note follows the existing point');
        await page.getByRole('button',{name:'Edit point of interest',exact:true}).click();
        await page.getByRole('combobox',{name:'Choose a point of interest',exact:true}).selectOption('');
        assert.equal(await note.count(),0,'deleting a point removes its note owner');
        await page.getByRole('button',{name:labels.undo,exact:true}).click();
        assert.equal(await note.getByRole('button').innerText(),'Note follows the existing point');
        await page.getByRole('button',{name:labels.redo,exact:true}).click();
        assert.equal(await note.count(),0);
        const pointButton=page.getByRole('button',{name:'Add point of interest',exact:true});
        await pointButton.click();
        await page.getByRole('combobox',{name:'Choose a point of interest',exact:true}).selectOption('village');
        assert.equal(await note.getByRole('button').innerText(),labels.add,'replacement point does not inherit the deleted point note');
        console.log('Visible POI note followed a move across regions; delete/undo/redo restored the correct owner and recreation started empty.');
      }
      const realm=regionFixture('mythic');
      await uploadEditorMap(page,{name:'realm-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(realm))});
      await page.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
      await openEditorDetail(page,'realm');
      await write('Realm note');
      assert.deepEqual((await readNotes()).gmEntityNotes,{'realm:1':'Realm note'});
      console.log(`Entity notes ${width} ${locale}: real Hex/Point clicks, distinct paired points, Realm/Region, hidden World notes, clear/Undo/Redo and JSON passed`);
    } finally {await context.close();}
  }
} finally {
  await browser.close();
  await new Promise(resolve=>server.httpServer.close(resolve));
}
