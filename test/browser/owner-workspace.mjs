import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {readFile,mkdir} from 'node:fs/promises';
import {setWorkspaceLanguage} from './workspace-language.mjs';
import {openEditorTab} from './editor-tabs.mjs';
const server=await preview({preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
const origin=server.resolvedUrls.local[0], fixture=await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url));
try{
 for(const [width,height,lang] of [[1363,936,'en'],[390,844,'ru'],[320,700,'ru'],[844,390,'en']]){
  const context=await browser.newContext({viewport:{width,height},hasTouch:width<900,isMobile:width<900});
  const page=await context.newPage();page.setDefaultTimeout(7500);await page.goto(origin);await setWorkspaceLanguage(page,lang);
  const dock=page.locator('.vtt-panel-header:visible');
  const mainTab=key=>dock.locator(`[data-vtt-tab="${key}"]`);
  const detail=key=>page.locator(`[data-editor-detail="${key}"]`);
  const search=page.getByRole('searchbox',{name:lang==='ru'?'Поиск по имени':'Search names'});
  const commands=page.locator('.workspace-map-commands');
  const hit=async(locator,label)=>{
   await locator.waitFor();
   const target=await locator.evaluate(node=>{const r=node.getBoundingClientRect(),v=visualViewport;const x=r.left+r.width/2,y=r.top+r.height/2;return {x,y,hit:node.contains(document.elementFromPoint(x,y)),usable:x>=0&&x<v.width&&y>=0&&y<v.height};});
   if(!target.hit)console.error('hit miss',await locator.evaluate(node=>[node,document.querySelector('#map-names-catalog'),document.querySelector('.side-panel'),document.querySelector('.map-names')].filter(Boolean).map(el=>[el.className,el.getBoundingClientRect().toJSON(),getComputedStyle(el).overflow,el.scrollTop]),target));
   assert.ok(target.hit&&target.usable,`${width} ${label}: ${JSON.stringify(target)}`);
  };
  assert.deepEqual(await dock.locator('[data-vtt-tab]').evaluateAll(nodes=>nodes.map(node=>node.dataset.vttTab)),['generation','settings']);
  assert.equal(await mainTab('generation').getAttribute('aria-selected'),'true');
  assert.equal(await page.locator('.workspace-map-commands:visible').count(),0);
  assert.equal(await page.locator('.world-seed-control input').isVisible(),true);
  assert.equal(await page.locator('.hex-coordinate-toggle').isVisible(),false);
  assert.equal(await page.locator('a[href*="youtube"],a[href*="t.me"]').filter({visible:true}).count(),0);
  const seed=page.getByRole('textbox',{name:lang==='ru'?'Сид мира':'World seed',exact:true});await seed.fill('42');await seed.press('Tab');await openEditorTab(page,'settings');
  assert.equal(await page.locator('button[data-workspace-language]').count(),2);
  assert.equal(await page.locator('.rotate-map-button').isVisible(),true);
  assert.equal(await page.locator('.hex-coordinate-toggle').isVisible(),true);
  assert.equal(await page.locator('.workspace-about a:visible svg').count(),2);
  await openEditorTab(page,'generation');
  await page.locator('polygon.hex.candidate[data-hex-key]').first().click();
  await commands.locator('.controls--region-management button').last().waitFor();
  await hit(commands.locator('.controls--region-management button').last(),'delete last region');
  if(await page.locator('[data-vtt-enter-game]').count())await hit(page.locator('[data-vtt-enter-game]'),'Play does not overlap Delete');
  await openEditorTab(page,'files');
  const [picker]=await Promise.all([page.waitForEvent('filechooser'),page.locator(':is(.startup-load-map,.controls--transfer > button)').click()]);
  await picker.setFiles({name:'six-regions.json',mimeType:'application/json',buffer:fixture});
  await mainTab('hexcrawl').waitFor();
  await page.locator('[data-selected-hex="-1,-5"]').waitFor({state:'attached'});
  await openEditorTab(page,'hexcrawl');
  const footerY=(await search.boundingBox()).y;
  for(const key of ['world','realm','region','hex','poi']) await hit(detail(key),'visible level '+key);
  const levelRows=await page.locator('.editor-detail-tabs button').evaluateAll(nodes=>[...new Set(nodes.map(button=>button.getBoundingClientRect().top))]);
  assert.equal(levelRows.length,1,`${width} all five level labels fit the regular dock width`);
  if(process.env.OWNER_WORKSPACE_EVIDENCE){await mkdir(process.env.OWNER_WORKSPACE_EVIDENCE,{recursive:true});await page.screenshot({path:`${process.env.OWNER_WORKSPACE_EVIDENCE}/details-${width}.png`});}
  await detail('world').click();assert.equal(await page.locator('#editor-detail-world [data-world-info]').isVisible(),true);
  assert.ok(Math.abs((await search.boundingBox()).y-footerY)<2,'search stays at panel bottom when World is shorter');
  await detail('region').click();assert.equal(await page.locator('#editor-detail-region').getAttribute('hidden'),null);
  assert.equal(await detail('realm').isDisabled(),true,'Classic map has no invented Lands entity');
  await detail('hex').click();assert.equal(await page.locator('#editor-detail-hex').getAttribute('hidden'),null);
  await detail('poi').click();assert.equal(await page.locator('#editor-detail-poi .workspace-point-pictogram').first().isVisible(),true);
  assert.equal(await page.locator('[data-selected-hex="-1,-5"]').count(),1);
  await hit(search,'bottom search');
  await search.click();assert.equal(await search.getAttribute('aria-expanded'),'true');
  const popup=await page.locator('#map-names-catalog').boundingBox(),field=await search.boundingBox();
  assert.ok(popup.y+popup.height<=field.y+2);
  const firstResult=page.locator('.map-name-result:not([disabled])').first();
  const query=await firstResult.locator('strong').innerText();
  await search.fill(query);await hit(firstResult,'result link is visible without scrolling');
  if(width===844){
   // Emulate an OS keyboard reducing the visible viewport but not the layout viewport.
   await page.evaluate(()=>{
    Object.defineProperty(visualViewport,'height',{configurable:true,value:248});
    visualViewport.dispatchEvent(new Event('resize'));
   });
   await hit(firstResult,'first search result stays above the simulated keyboard');
   await hit(page.locator('.map-names__close'),'search close stays above the simulated keyboard');
   await page.evaluate(()=>{
    delete visualViewport.height;
    visualViewport.dispatchEvent(new Event('resize'));
   });
  }
  await search.fill('saved query');
  await page.locator('.map-names__close').click();
  assert.equal(await search.getAttribute('aria-expanded'),'false');assert.equal(await search.inputValue(),'saved query');
  assert.equal(await search.evaluate(node=>node===document.activeElement),true);
  await search.click();await search.press('Escape');
  assert.equal(await search.getAttribute('aria-expanded'),'false');
  assert.equal(await detail('poi').getAttribute('aria-selected'),'true');
  assert.equal(await page.locator('[data-selected-hex="-1,-5"]').count(),1);
  await page.locator(':is(.workspace-panel-commands,.workspace-collapsed-controls) .direct-mode').click();
  const poiName=page.locator('#editor-detail-poi button[data-name-key]').first();
  await poiName.click();
  const draft=page.getByRole('textbox',{name:lang==='ru'?'Название':'Name',exact:true});
  await draft.fill('Name draft to preserve');
  await search.click();await search.fill('saved query');
  await page.locator('#map-names-catalog select').click();
  await page.locator('#map-names-catalog select').selectOption('all');
  await page.locator('.map-names__close').click();
  assert.equal(await draft.inputValue(),'Name draft to preserve','opening and closing Search does not finish a name draft');
  await detail('world').click();await detail('poi').click();
  assert.equal(await draft.inputValue(),'Name draft to preserve','map level tabs do not finish a name draft');
  await draft.press('Escape');
  await detail('world').click();
  await page.locator('.road-map-target').first().press('Enter');
  assert.equal(await detail('hex').getAttribute('aria-selected'),'true','actual map keyboard selection reveals its road controls');
  await page.locator(':is(.workspace-panel-commands,.workspace-collapsed-controls) .direct-mode').click();
  if(width===1363||width===320){
   const other=lang==='ru'?'en':'ru';
   await setWorkspaceLanguage(page,other);
   for(const key of ['world','realm','region','hex','poi']) await hit(detail(key),'visible level '+key+' in '+other);
   const otherRows=await page.locator('.editor-detail-tabs button').evaluateAll(nodes=>[...new Set(nodes.map(button=>button.getBoundingClientRect().top))]);
   assert.equal(otherRows.length,1,`${width} all five level labels fit in ${other}`);
   await setWorkspaceLanguage(page,lang);
  }
  if(width>900){
   const rail=await dock.boundingBox();
   await page.mouse.move(rail.x+rail.width/2,rail.y+4);await page.mouse.down();
   await page.mouse.move(width*.68,rail.y+4,{steps:10});await page.mouse.up();
   assert.equal(await page.locator('[data-author-workspace]').getAttribute('data-panel-side'),'right');
   await hit(commands.locator('button').first(),'right-side panel, opposite commands');
  }
  await dock.locator('.side-panel-toggle').click();
  await hit(commands.locator('button').first(),'collapsed commands');
  if(process.env.OWNER_WORKSPACE_EVIDENCE){await mkdir(process.env.OWNER_WORKSPACE_EVIDENCE,{recursive:true});await page.screenshot({path:`${process.env.OWNER_WORKSPACE_EVIDENCE}/workspace-${width}.png`});}
  await context.close();console.log(width,height,lang,'generation → map → Files → settings; hierarchy, hit targets, close search passed');
 }
 const crows=await browser.newPage({viewport:{width:1363,height:936}});
 await crows.goto(origin);
 const data=JSON.parse(fixture);data.ui.crowsEnabled=true;
 data.map.world={name:'Crow country',description:'World details shown without another disclosure.'};
 const load=async file=>{
  await openEditorTab(crows,'files');
  const [dialog]=await Promise.all([crows.waitForEvent('filechooser'),crows.locator(':is(.startup-load-map,.controls--transfer > button)').click()]);
  await dialog.setFiles({name:'crows-map.json',mimeType:'application/json',buffer:file});
  await crows.locator('polygon.hex[data-hex-key="-1,-5"]').waitFor();
  await openEditorTab(crows,'hexcrawl');
 };
 await load(Buffer.from(JSON.stringify(data)));
 await crows.locator('[data-editor-detail=world]').click();
 assert.ok(await crows.getByText('World details shown without another disclosure.',{exact:true}).isVisible());
 assert.equal(await crows.locator('#editor-detail-world details[data-world-info]').count(),0);
 await crows.locator('[data-editor-detail=hex]').click();
 assert.ok(await crows.locator('[data-crows-environment]').isVisible());
 await crows.locator(':is(.workspace-panel-commands,.workspace-collapsed-controls) .direct-mode').click();
 const checkbox=crows.locator('[data-crows-environment] input[type=checkbox]:enabled:not(:checked)').first();
 const trait=await checkbox.locator('..').innerText();await checkbox.check();
 if(await crows.locator('[data-crows-environment] input[type=checkbox]:disabled:checked').count()) {
   assert.equal(await crows.locator('[data-crows-environment] input[type=checkbox]:disabled:checked').first().isDisabled(),true);
 }
 await crows.locator(':is(.workspace-panel-commands,.workspace-collapsed-controls) .direct-mode').click();
 assert.match(await crows.locator('[data-crows-environment]').innerText(),new RegExp(trait.trim()));
 await openEditorTab(crows,'files');
 await crows.locator('details.export-menu summary').click();
 const [item]=await Promise.all([crows.waitForEvent('download'),crows.locator('[data-export=map]').click()]);
 await load(await readFile(await item.path()));
 await crows.locator('[data-editor-detail=hex]').click();
 assert.match(await crows.locator('[data-crows-environment]').innerText(),new RegExp(trait.trim()));
 await crows.close();console.log('Crows inline World and manual biome environment edit/JSON round-trip passed');
 const knave=await browser.newPage({viewport:{width:1363,height:936}});
 await knave.goto(origin);
 const knaveMap=JSON.parse(fixture);
 const {newKnaveLayer}=await import('../../src/knaveClassic.ts');
 knaveMap.ui.knaveEnabled=true;knaveMap.ui.selectedHex={q:-1,r:1};knaveMap.map.knave=newKnaveLayer();
 await knave.locator('input[type=file]').setInputFiles({name:'knave.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(knaveMap))});
 await knave.locator('[data-selected-hex="-1,1"]').waitFor({state:'attached'});
 await openEditorTab(knave,'hexcrawl');await knave.locator('[data-editor-detail=hex]').click();
 assert.ok(await knave.locator('[data-knave-hex]').isVisible(),'ordinary dry hex exposes Knave difficulty outside the POI tab');
 await knave.locator('[data-editor-detail=poi]').click();
 assert.ok(await knave.getByRole('button',{name:/^(Добавить точку интереса|Add point of interest)$/}).isVisible(),'ordinary hex offers point creation without inventing a point');
 assert.equal(await knave.locator('#editor-detail-poi .workspace-point-pictogram').count(),0);
 await knave.close();console.log('Knave terrain difficulty stays available on a dry hex without POI');
} finally {await browser.close();await new Promise(r=>server.httpServer.close(r));}
