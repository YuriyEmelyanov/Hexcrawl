import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {preview} from 'vite';
import {chromium} from 'playwright';
import {openEditorDetail,openEditorTab,uploadEditorMap,mapSearch} from './editor-tabs.mjs';
import {setWorkspaceLanguage} from './workspace-language.mjs';
import {chooseVttStart,vttMapRestored} from './vtt-start.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {emptyTags,rollTag} from '../../src/tags/engine.ts';
import {mythicDefinitions} from '../../src/tags/mythic.ts';

const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
const evidence=process.env.HEX_WATERLINE_EVIDENCE;
const fixture=async name=>JSON.parse(await readFile(new URL('../fixtures/'+name+'.json',import.meta.url)));
const hex=page=>page.locator('#editor-detail-hex');
const coord=key=>{const [q,r]=key.split(',').map(Number);return {q,r};};
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const edit=page=>page.locator(':is(.workspace-panel-commands,.workspace-collapsed-controls) .direct-mode');
const line=page=>hex(page).locator('[data-hex-waterline]');
async function imported(page,data,key){
 data.ui.selectedHex=coord(key);
 await uploadEditorMap(page,{name:'waterline.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
 await page.locator(`[data-selected-hex="${key}"]`).waitFor({state:'attached'});
 await page.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 await openEditorDetail(page,'hex');
}
async function checkLine(page,type,label){
 await line(page).waitFor();
 assert.equal(await line(page).count(),1);
 assert.equal(await line(page).getAttribute('data-hex-waterline'),type);
 const selectedText=await line(page).evaluate(el=>{const clone=el.cloneNode(true);for(const select of clone.querySelectorAll('select')){const original=el.querySelector('select');select.replaceWith(document.createTextNode(original.selectedOptions[0].textContent));}return clone.innerText??clone.textContent;});
 assert.match(selectedText.trim(),label);
 assert.doesNotMatch(await hex(page).innerText(),/Поверхность:|Surface:|Биом гекса:|Hex biome:/);
 assert.ok(await hex(page).evaluate(el=>el.scrollWidth<=el.clientWidth+1),'water line does not overflow its panel');
}

try {
 if(evidence)await mkdir(evidence,{recursive:true});
 for(const [width,height,lang] of [[390,844,'ru'],[1363,936,'en']]){
  const context=await browser.newContext({viewport:{width,height},hasTouch:width<500,isMobile:width<500});
  await createVttLoopbackFixture().attach(context);
  const page=await context.newPage();page.setDefaultTimeout(20000);
  try{
   await page.goto(server.resolvedUrls.local[0]);await setWorkspaceLanguage(page,lang);
   let map=await fixture('lake-reentry-map');
   await imported(page,map,'1,-1');
   const key='1,-1';
   const biomeLabel=/Биом гекса:|Hex biome:/;
   const region=map.map.regions.find(region=>region.hexes.some(pos=>pos.q===1&&pos.r===-1));
   assert.ok(region,'river fixture has an ordinary dry hex in a region');
   const biome=hex(page).locator('.direct-line').filter({hasText:biomeLabel});
   assert.equal(await biome.count(),1,'show the actual biome even when it comes from the Region');
   const inherited=(await biome.innerText()).trim();
   assert.match(inherited,/(Биом гекса|Hex biome):\s*\S/);
   assert.doesNotMatch(inherited,/как в регионе|inherit region|локально|local$/i);
   if(evidence)await page.screenshot({path:join(evidence,'inherited-biome-'+width+'.png')});
   if(await edit(page).isVisible())await edit(page).click();
   assert.match(await hex(page).innerText(),biomeLabel,'Edit keeps the current biome and the existing edit control');
   assert.ok(await hex(page).getByRole('button',{name:/^(Изменить биом гекса|Edit hex biome)$/}).isVisible());
   if(await edit(page).isVisible())await edit(page).click();
   map.map.biomeOverrideByHexKey={...map.map.biomeOverrideByHexKey,[key]:region.biomeId};
   await imported(page,map,key);
   assert.equal((await biome.innerText()).trim(),inherited,'an explicit equal override displays identically to the inherited biome');
   map.map.biomeOverrideByHexKey[key]=region.biomeId==='mountains'?'open_plains':'mountains';
   await imported(page,map,key);
   await biome.waitFor();
   assert.notEqual((await biome.innerText()).trim(),inherited,'a different biome is shown by its name');
   assert.match(await biome.innerText(),region.biomeId==='mountains'?/Равнины|Plains/i:/Горы|Mountains/i);
   assert.doesNotMatch(await biome.innerText(),/как в регионе|inherit region|локально|local$/i);
   assert.doesNotMatch(await hex(page).innerText(),/Высота:|Height:/);
   assert.equal(await hex(page).locator('[data-water-panel] select.water-kind-value').inputValue(),'land','one direct editable surface control on dry hex');
   assert.equal(await hex(page).locator('[data-water-panel]').count(),1);
   await openEditorDetail(page,'region');
   assert.equal(await page.locator('#editor-detail-region').getByRole('button',{name:/^(Высота региона|Region height) /}).count(),1,'one direct editable region height, no duplicate Hex height');
   if(await edit(page).isVisible())await edit(page).click();
   await page.locator('#editor-detail-region').getByRole('button',{name:/^(Высота региона|Region height) /}).click();
   assert.ok(await page.locator('[data-region-height]').isVisible(),'height can still be edited explicitly');
   await page.keyboard.press('Escape');
   if(await edit(page).isVisible()&&await edit(page).getAttribute('aria-pressed')==='true')if(await edit(page).isVisible())await edit(page).click();
   await openEditorDetail(page,'hex');
   const fullness=lang==='ru'?'полноводность':'fullness';
   assert.equal((await hex(page).locator('[data-nearby-river-fullness="1"]').innerText()).trim(),`· ${fullness}: 2 / 3`);
   assert.equal((await hex(page).locator('[data-nearby-river-fullness="2"]').innerText()).trim(),`· ${fullness}: 1`);
   if(evidence){
    await hex(page).locator('[data-nearby-river-fullness="2"]').scrollIntoViewIfNeeded();
    await page.screenshot({path:join(evidence,'rivers-'+width+'.png')});
   }

   // Both cells belong to the same named lake; one lies outside every region.
   map=await fixture('classic-coastal-seed42');
   map.map.toponyms.names['lake:1']={ru:'Тестовое зеркало',en:'Test Mirror',kind:'lake',model:'germanic',revision:1};
   map.map.tags=rollTag(map.map.tags??emptyTags(),{kind:'lake',id:1},mythicDefinitions['mb.water'],42);
   map.map.waterPoiByHexKey['-3,3']='rocks';
   await imported(page,map,'-3,2');
   const original=lang==='ru'?'Тестовое зеркало':'Test Mirror';
   const updated=lang==='ru'?'Новое зеркало':'New Mirror';
   await checkLine(page,'lake',lang==='ru'?/^💧 Озеро\s+Тестовое зеркало/:/^💧 Lake\s+Test Mirror/);
   assert.equal(await line(page).getByText(original,{exact:true}).count(),1);
   const tags=line(page).locator('.tag-mode');
   assert.equal(await tags.count(),1);
   await tags.locator('summary').click();
   assert.equal(await line(page).locator('[data-tag="mb.water"][data-tag-owner="lake:1"]:visible').count(),1);
   await tags.locator('summary').click();
   if(await edit(page).isVisible())await edit(page).click();
   await line(page).locator('button[data-name-key="lake:1"]').click();
   const name=page.getByRole('textbox',{name:lang==='ru'?'Название':'Name',exact:true});
   await name.fill(updated);await name.press('Enter');
   assert.equal(await line(page).getByText(updated,{exact:true}).count(),1);
   await button(page,lang==='ru'?'Отменить':'Undo').click();
   assert.equal(await line(page).getByText(original,{exact:true}).count(),1);
   await button(page,lang==='ru'?'Повторить':'Redo').click();
   const lakeHex=page.locator('polygon.hex[data-hex-key="-3,2"]');
   await lakeHex.click();
   assert.equal(await mapSearch(page).isVisible(),false,'removed map search');
   assert.equal(await page.locator('[data-editor-detail=hex]').getAttribute('aria-selected'),'true');
   assert.equal(await line(page).getByText(updated,{exact:true}).count(),1);
   if(evidence)await page.screenshot({path:join(evidence,'lake-edited-'+width+'.png')});
   if(await edit(page).isVisible()&&await edit(page).getAttribute('aria-pressed')==='true')if(await edit(page).isVisible())await edit(page).click();
   // Enter the same local game, return to its editor and F5; no imported data
   // is re-injected after refresh.
   await page.locator('[data-vtt-enter-game]').click();
   await chooseVttStart(page);
   await page.locator('[data-vtt-map-edit]').click();
   await page.reload();await vttMapRestored(page).waitFor();
   await openEditorDetail(page,'hex');
   await lakeHex.click();
   assert.equal(await line(page).getByText(updated,{exact:true}).count(),1);

   await imported(page,map,'-3,3');
   await checkLine(page,'lake',new RegExp(original));
   assert.equal(await page.locator('[data-editor-detail=region]').isDisabled(),true);
   assert.equal(await line(page).getByText(original,{exact:true}).count(),1);
   await openEditorDetail(page,'poi');
   assert.match(await page.locator('#editor-detail-poi').innerText(),/Скалы|Rocks/);
   assert.equal(await page.locator('#editor-detail-poi .workspace-point-pictogram').count(),1);

   map=await fixture('classic-six-regions-seed42');
   await imported(page,map,'3,-7');
   await checkLine(page,'lake',/^💧/);
   map=await fixture('sea-pocket-map');
   await imported(page,map,'-13,0');
   await checkLine(page,'sea',lang==='ru'?/^🌊 Море/:/^🌊 Sea/);
   console.log(width,lang,'land + two rivers (multiple local values), lake inside/outside region, small lake, sea, name edit/direct selection/undo/redo/F5');
  } finally {await context.close();}
 }
 // Use the ordinary generation path for the real, fully flooded Great Lake footprint.
 const page=await browser.newPage({viewport:{width:1363,height:936}});
 await page.goto(server.resolvedUrls.local[0]);await setWorkspaceLanguage(page,'en');
 await openEditorTab(page,'generation');
 const seed=page.getByRole('textbox',{name:'World seed',exact:true});await seed.fill('42');await seed.press('Tab');
 await openEditorTab(page,'generation');
 await page.locator('.gen-biome-picker summary').click();await page.locator('[data-biome-option='+JSON.stringify('great_lake')+']').click();
 await page.locator('polygon.hex.candidate[data-hex-key="0,0"]').click();
 await openEditorTab(page,'hexcrawl');await page.locator('[data-vtt-enter-game]:enabled').waitFor();
 await openEditorDetail(page,'hex');
 await line(page).waitFor();
 await checkLine(page,'lake',/^💧 Great Lake\s+\S/);
 assert.equal(await page.locator('[data-editor-detail=region]').isDisabled(),true);
 if(evidence)await page.screenshot({path:join(evidence,'great-lake.png')});
 console.log('Great Lake generated with the existing UI; its own named row appears once');
} finally {await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));}
