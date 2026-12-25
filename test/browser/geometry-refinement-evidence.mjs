import {openEditorSetting,openEditorTab} from './editor-tabs.mjs';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';

export async function assertScaleOnly(page,locale) {
 const selector=page.getByRole('combobox',{name:locale==='ru'?'Размер гекса':'Hex size',exact:true});
 await openEditorSetting(page,'[data-fine-step]',async()=>{
   assert.equal(await selector.inputValue(),'1');
   assert.equal(await selector.isVisible(),true);
 });
 assert.equal(await page.getByRole('button',{name:/^(Уточнить геометрию|Refine geometry|Apply|Применить)$/}).count(),0);
 assert.equal(await page.locator('[data-fine-preview],[data-geometry-preview],[data-geometry-preview-overlay]').count(),0);
}

// Enter the already saved 53-path/7-crossing world through the regular file input.
export async function checkGeometryRefinement({page,step,snap,button,lang,shot,manifest,out,fixture}){
 await lang('en');await page.setViewportSize({width:1500,height:1000});
 await page.locator('input[type=file]').setInputFiles({name:'geo2-legacy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await page.waitForFunction(()=>document.querySelector('[data-author-workspace]')?.getAttribute('aria-busy')==='false');
 await step.selectOption('6');const before=await snap();
 const history=()=>Promise.all(['Undo','Redo'].map(name=>button(name).isEnabled()));
 const beforeHistory=await history();
 await step.selectOption('1');await page.locator('[data-fine-world] [data-refined-geography]').waitFor();
 await assertScaleOnly(page,'en');
 const accepted=await snap(),g=accepted.map.physicalGrid.geometryRefinement;
 assert.deepEqual(g,fixture.map.physicalGrid.geometryRefinement);
 assert.deepEqual(accepted,before,'the selector does not rewrite a legacy document');
 assert.deepEqual(await history(),beforeHistory);
 assert.match(await page.locator('details.export-menu small').textContent(),/JSON v16/);
 assert.equal(g.riverPlan.paths.length,53);assert.equal(g.roads.crossings.length,7);
 assert.deepEqual(accepted.generation,before.generation);
 const artwork=page.locator('svg[data-render-phase] [data-refined-geography]');
 assert.equal(await artwork.locator('[data-fine-crossing]').count(),7);
 assert.ok(g.roads.crossings.some(c=>c.kind==='ford'&&c.fullness===2),'explicit legal F2 ford survives refinement');assert.ok(await artwork.locator('[data-refined-road] line[opacity="0.42"]').count(),'refined ford has visible weakened road paint');
 const signature=()=>artwork.evaluate(el=>({riverMasks:[...el.querySelector('mask').querySelectorAll('path')].map(n=>n.getAttribute('d')),visibleWater:[...el.closest('[data-fine-world]').querySelectorAll('[data-fine-terrain=lake] > polygon')].map(n=>[n.getAttribute('points'),n.getAttribute('fill')]),rivers:[...el.querySelectorAll('[data-refined-river]')].map(n=>[n.getAttribute('data-refined-river'),n.getAttribute('points'),n.getAttribute('stroke-width')]),roads:[...el.querySelectorAll('.roads-layer line')].map(n=>['x1','y1','x2','y2','opacity','stroke-dasharray'].map(k=>n.getAttribute(k))),rails:[...el.querySelectorAll('.roads-layer polyline')].map(n=>n.getAttribute('points'))}));
 const expected=await signature();assert.ok(expected.rivers.length&&expected.roads.length);assert.ok(expected.riverMasks.length&&expected.visibleWater.length,'accepted river masks and whole lake cells are present');
 for(const width of [1500,390,320]){
  await page.setViewportSize({width,height:1000});await assertScaleOnly(page,'en');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  await shot(`geo2-accepted-${width}.jpg`);
 }
 await step.selectOption('6');assert.equal(await page.locator('svg[data-render-phase] [data-refined-geography]').count(),0);
 assert.deepEqual(await snap(),before);assert.deepEqual(await history(),beforeHistory);
 await step.selectOption('1');await artwork.waitFor();assert.deepEqual(await signature(),expected);
 const pngs=[];const saveRefinedPng=async label=>{
  const visible=await signature();assert.deepEqual(visible,expected,'existing river masks and lake cells stay stable');
  await openEditorTab(page,'files');const menu=page.locator('details.export-menu');if(await menu.getAttribute('open')===null)await menu.locator('summary').click();
 await page.evaluate(()=>window.__oneSvg=null);
 const [download]=await Promise.all([page.waitForEvent('download'),button('PNG').click()]);
 await fs.copyFile(await download.path(),new URL(`${label}.png`,out));
 const svg=await page.evaluate(()=>window.__oneSvg);assert.ok(svg?.includes('data-refined-geography'));assert.ok(!svg.includes('data-geometry-preview'));
 const exported=await page.evaluate(text=>{const root=new DOMParser().parseFromString(text,'image/svg+xml'),el=root.querySelector('[data-refined-geography]');return {riverMasks:[...el.querySelector('mask').querySelectorAll('path')].map(n=>n.getAttribute('d')),visibleWater:[...el.closest('[data-fine-world]').querySelectorAll('[data-fine-terrain=lake] > polygon')].map(n=>[n.getAttribute('points'),n.getAttribute('fill')]),rivers:[...el.querySelectorAll('[data-refined-river]')].map(n=>[n.getAttribute('data-refined-river'),n.getAttribute('points'),n.getAttribute('stroke-width')]),roads:[...el.querySelectorAll('.roads-layer line')].map(n=>['x1','y1','x2','y2','opacity','stroke-dasharray'].map(k=>n.getAttribute(k))),rails:[...el.querySelectorAll('.roads-layer polyline')].map(n=>n.getAttribute('points'))};},svg);
 assert.deepEqual(exported,visible,'PNG uses actual accepted paths, water masks and crossings');
  pngs.push(label);
 };
 await saveRefinedPng('geo2-engraved');await shot('geo2-engraved.jpg');
 await openEditorSetting(page,'.rotate-map-button',control=>control.click());await saveRefinedPng('geo2-rotated');await openEditorSetting(page,'.rotate-map-button',control=>control.click());
 assert.deepEqual(await signature(),expected,'style and rotation preserve accepted choices');manifest.geo2_png=pngs;
 await page.locator('input[type=file]').setInputFiles({name:'geo2-roundtrip.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(await snap()))});
 assert.deepEqual((await snap()).map.physicalGrid.geometryRefinement,g);assert.deepEqual(await signature(),expected);
 // Existing source controls must commit dependent geometry automatically.
 // Six small UI profiles reuse one resolved rapid, with an injected prepare
 // failure to check the localized atomic error/Redo path independently of RNG.
 const rapid=g.riverPlan.rapids[0];assert.ok(rapid);
 for(const locale of ['ru','en'])for(const width of [1500,390,320]){
  await lang(locale);await page.setViewportSize({width,height:1000});await step.selectOption('6');
  const chooseRapid=async()=>{
   const edit=page.getByRole('button',{name:locale==='ru'?'Редактировать':'Edit',exact:true});if(await edit.count())await edit.click();
   await page.locator(`[data-river-map-edge="${rapid.riverId}:${rapid.sourceEdgeKey}"]`).press('Enter');
   await page.locator('.river-feature-control select').waitFor();
  };
  await chooseRapid();
  const control=page.locator('.river-feature-control select'),base=await snap();
  await control.selectOption('off');const changed=await snap();
  assert.equal(await page.locator('[data-geometry-preview]').count(),0,'ordinary edit adds no geometry proposal');
  assert.ok(!changed.map.physicalGrid.geometryRefinement.riverPlan.rapids.some(r=>r.riverId===rapid.riverId&&r.sourceEdgeKey===rapid.sourceEdgeKey));
  assert.deepEqual(changed.generation,base.generation);
  await button(locale==='ru'?'Отменить':'Undo').click();assert.deepEqual((await snap()).map,base.map);
  assert.equal(await button(locale==='ru'?'Повторить':'Redo').isEnabled(),true);
  await chooseRapid();await page.evaluate(()=>window.__failGeoPrepare=true);await control.selectOption('off');
  assert.deepEqual((await snap()).map,base.map,'failed preparation preserves the accepted document');
  assert.equal(await button(locale==='ru'?'Повторить':'Redo').isEnabled(),true,'failure preserves Redo');
  const message=(await page.locator('.direct-error').allTextContents()).join(' ');
  assert.match(message,locale==='ru'?/Карта сохранена без изменений/:/Map unchanged/);assert.doesNotMatch(message,/GEO2|prepare_|river_mouth/);assert.match(message,/detail-poi:1/);
  await shot(`geo2-source-error-${locale}-${width}.jpg`);
  await button(locale==='ru'?'Повторить':'Redo').click();assert.deepEqual((await snap()).map,changed.map);
  await button(locale==='ru'?'Отменить':'Undo').click();await step.selectOption('1');await page.locator('[data-fine-scene-preparing]').waitFor({state:'detached'});
  const importData=await snap();await page.evaluate(()=>{window.__releaseFineImport=null;window.__holdFineImport=true;});
  await page.locator('input[type=file]').setInputFiles({name:'geo2-busy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(importData))});
  await page.waitForFunction(()=>typeof window.__releaseFineImport==='function');
  assert.equal(await step.isEnabled(),false,'existing import busy guard blocks scale changes');
  await shot(`geo2-source-busy-${locale}-${width}.jpg`);await page.evaluate(()=>window.__releaseFineImport());
  await page.waitForFunction(()=>document.querySelector('[data-author-workspace]')?.getAttribute('aria-busy')==='false');
  assert.deepEqual((await snap()).map,importData.map);await assertScaleOnly(page,locale);
 }
 manifest.cases.push({id:'G209-AUTO-source-edit-error-busy-RU-EN',status:'pass',viewports:[1500,390,320],locales:['ru','en'],failure:'injected preparation failure',ordinarySuccess:'disable resolved rapid without additional geometry preview'});
 manifest.cases.push({id:'GEO2-UI-legacy-import-scale-history-roundtrip-PNG',status:'pass',sourcePaths:53,crossings:7,viewports:[1500,390,320]});
}
