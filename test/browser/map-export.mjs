import {openEditorTab} from './editor-tabs.mjs';
import {createHash} from 'node:crypto';
import {createOneMileDraftHarness,prepareLegacyRefinedSave} from '../helpers/generation-harness.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server = await preview({preview:{host:'127.0.0.1', port:0}});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
try {
  const open = async (data, locale='ru') => {
    const context = await browser.newContext({locale, viewport:{width:390,height:844}});
    await createVttLoopbackFixture().attach(context, {simulateRtc:true});
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    page.on('pageerror', console.error);
    await page.goto(server.resolvedUrls.local[0] + '?lang=' + locale);
    await page.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
    await page.locator('input[type=file]').setInputFiles({
      name:'map.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(data))
    });
    return page;
  };
  const fixture = JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url)));
  fixture.ui.selectedHex = {q:0,r:1};
  const title = 'Таблица встреч';
  fixture.referenceTables = {schema:'hexcrawl-reference-tables',version:1,cards:[],tables:[{
    id:crypto.randomUUID(),title,method:'uniform',public:false,
    rows:[{id:crypto.randomUUID(),text:'Путник у переправы'}]
  }]};
  const page = await open(fixture);
  await page.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  await openEditorTab(page,'files');
  const menu=page.locator('details.export-menu');
  const game = menu.locator('[data-export="game"]');
  await menu.locator('summary').click();
  assert.equal(await game.textContent(),'Карта + игра (JSON)');
  assert.equal(await menu.locator('[data-export="map"]').textContent(),'Только карта (JSON)');
  assert.ok(await game.isDisabled());
  await menu.locator('summary').click();
  await openEditorTab(page,'hexcrawl');await page.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(page);
  const download = async button => {
    const [file] = await Promise.all([button.page().waitForEvent('download'),button.click()]);
    return JSON.parse(await readFile(await file.path()));
  };
  await clickVttNeighbor(page,2);
  await page.locator('[data-vtt-confirm]').click();
  await page.locator('[data-vtt-end-expedition]').waitFor();
  await page.locator('[data-vtt-tab="settings"]').click();
  const files = page.locator('[data-vtt-section="files"]');
  if (!await files.evaluate(node => node.open)) await files.locator(':scope > summary').click();
  const master = await download(files.getByRole('button',{name:'JSON игры мастера',exact:true}));
  await page.locator('[data-vtt-map-edit]').click();await openEditorTab(page,'generation');
  await menu.locator('summary').click();
  const plain = await download(menu.locator('[data-export="map"]'));
  const full = await download(game);
  assert.ok(!('vttMaster' in plain) && !('referenceTables' in plain));
  assert.ok(JSON.stringify(full.vttMaster.snapshot).includes(title));
  assert.deepEqual(full.map,plain.map);
  assert.deepEqual(full.vttMaster.snapshot.position,{q:0,r:0});
  assert.ok(full.vttMaster.snapshot.recovery.routeHistory.journal);
  assert.deepEqual({...full,savedAt:master.savedAt},master,'identical master backup except for save time');
  assert.ok(!JSON.stringify(plain).includes(full.vttMaster.masterKey));
  const map = await open(plain,'en');
  await map.locator('[data-selected-hex]').waitFor({state:'attached'});await openEditorTab(map,'generation');
  assert.equal(await map.locator('[data-export="game"]').textContent(),'Map + game (JSON)');
  assert.ok(await map.locator('[data-export="game"]').isDisabled());
  const restored = await open(full);
  await restored.locator('[data-vtt-party="0,0"]').waitFor({state:'attached'});
  // Recreate old signed backups from a real game and the draft serializer.
  const h=createOneMileDraftHarness(42);
  h.render();
  h.setWindow({alert:message=>assert.fail(message),matchMedia:()=>({matches:false})});
  h.injectFunction('readTextFile',async file=>file.text);
  await h.render().handleImportJson({target:{files:[{text:JSON.stringify(plain)}],value:'map'}});
  assert.ok(h.render().applyOneMilePreview(h.render().previewOneMile()));
  const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
  const v15=h.render().createSaveData();
  const v16=prepareLegacyRefinedSave(h);
  assert.deepEqual([v15.version,v16.version],[15,16]);
  for(const old of [v15,v16]) {
    const grid=old.map.physicalGrid;
    grid.viewStep=6;
    const legacy={...structuredClone(full),version:old.version,map:{physicalGrid:grid,...full.map}};
    if(old.version===16) {
      legacy.oneMileDraft=v15.map.physicalGrid;
      legacy.oneMileDraftHistory=[{...v15.map.physicalGrid,viewStep:1}];
    }
    const {masterKey,snapshot}=legacy.vttMaster;
    snapshot.recovery.mapDigest=digest([snapshot.mapMode,legacy.map]);
    snapshot.mapVersion=snapshot.recovery.mapDigest+':'+Number(snapshot.rotated);
    delete snapshot.backupSeal;
    snapshot.backupSeal=digest(['vtt-master-backup-v1',masterKey,snapshot]);
    const editor=await open(legacy);
    await editor.locator('[data-vtt-party="0,0"]').waitFor({state:'attached'});
    await editor.locator('[data-vtt-map-edit]').click();
    await openEditorTab(editor,'files');
    const exports=editor.locator('details.export-menu');
    await openEditorTab(editor,'files');
    await exports.locator('summary').click();
    const detached=await download(exports.locator('[data-export="map"]'));
    assert.equal(detached.version,10);
    assert.deepEqual(detached.oneMileDraft,legacy.oneMileDraft ?? grid);
    if(legacy.oneMileDraftHistory) assert.deepEqual(detached.oneMileDraftHistory,[...legacy.oneMileDraftHistory,grid]);
    assert.ok(!detached.map.physicalGrid && !detached.vttMaster);
    const backup=await download(exports.locator('[data-export="game"]'));
    assert.deepEqual(backup.map,legacy.map);
    assert.deepEqual(backup.oneMileDraft,legacy.oneMileDraft);
    assert.deepEqual(backup.oneMileDraftHistory,legacy.oneMileDraftHistory);
    assert.deepEqual(backup.vttMaster.snapshot.position,{q:0,r:0});
    assert.ok(JSON.stringify(backup.vttMaster.snapshot).includes(title));
    assert.equal(backup.vttMaster.snapshot.recovery.mapDigest,digest([snapshot.mapMode,backup.map]));
    const reopened=await open(backup);
    await reopened.locator('[data-vtt-party="0,0"]').waitFor({state:'attached'});
    await reopened.context().close();

    // Both re-entry paths must keep the original room without an implicit edit.
    const play = editor.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/});
    const newGame = editor.getByRole('button',{name:/^(Новая игра|New game)$/});
    for (const reload of [false,true]) {
      if (reload) {
        await editor.reload();await editor.locator('[data-vtt-tab=hexcrawl]').waitFor({state:'attached'});await openEditorTab(editor,'hexcrawl');
        await newGame.waitFor();
      }
      if (await exports.count()&&await exports.evaluate(menu=>menu.open)) await exports.locator('summary').click();
      await openEditorTab(editor,'hexcrawl');await play.click();
      await editor.locator('[data-vtt-party],[data-vtt-start]').first().waitFor({state:'attached'});
      assert.equal(await editor.locator('[data-vtt-start]').count(),0,'resume must skip start selection');
      await editor.locator('[data-vtt-party="0,0"]').waitFor({state:'attached'});
      await editor.locator('[data-vtt-map-edit]').click();await openEditorTab(editor,'generation');
      await exports.locator('summary').click();
      const resumed=await download(exports.locator('[data-export="game"]'));
      assert.equal(resumed.vttMaster.masterKey,backup.vttMaster.masterKey);
      assert.equal(resumed.vttMaster.snapshot.revision,backup.vttMaster.snapshot.revision);
      assert.deepEqual(resumed.vttMaster.snapshot.recovery.routeHistory,backup.vttMaster.snapshot.recovery.routeHistory);
      assert.ok(JSON.stringify(resumed.vttMaster.snapshot).includes(title));
      assert.deepEqual(resumed.map,backup.map);
      assert.deepEqual(resumed.oneMileDraftHistory,backup.oneMileDraftHistory);
    }

    // An explicit new game must start on the detached native map.
    if(await exports.count()&&await exports.evaluate(menu=>menu.open))await exports.locator('summary').click();
    await openEditorTab(editor,'hexcrawl');await newGame.click();
    await chooseVttStart(editor);
    await editor.locator('[data-vtt-map-edit]').click();await openEditorTab(editor,'generation');
    await exports.locator('summary').click();
    const fresh=await download(exports.locator('[data-export="game"]'));
    assert.notEqual(fresh.vttMaster.masterKey,backup.vttMaster.masterKey);
    assert.equal(fresh.version,10);
    assert.ok(!fresh.map.physicalGrid);
    assert.deepEqual(fresh.oneMileDraft,detached.oneMileDraft);
    assert.deepEqual(fresh.oneMileDraftHistory,detached.oneMileDraftHistory);
    await editor.context().close();
    console.log('Legacy game round trip passed',old.version);
  }
  console.log('Map and game downloads and isolated imports passed');
} finally {
  await browser.close();
  await server.close();
}
