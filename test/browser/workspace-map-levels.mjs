import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {CROWS_SETTLEMENTS} from '../../src/crowsSettlements.ts';
import {newKnaveLayer} from '../../src/knaveClassic.ts';
import {openEditorDetail,openEditorTab,uploadEditorMap,mapSearch} from './editor-tabs.mjs';
import {setWorkspaceLanguage} from './workspace-language.mjs';

const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
const evidence=process.env.MAP_LEVELS_EVIDENCE;
const canned=async name=>JSON.parse(await readFile(new URL('../fixtures/'+name+'.json',import.meta.url)));
const level=(page,key)=>page.locator(`[data-editor-detail="${key}"]`);
const pane=(page,key)=>page.locator('#editor-detail-'+key);
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const editName=/^(Редактировать точку интереса|Edit point of interest)$/;
const addName=/^(Добавить точку интереса|Add point of interest)$/;
const pickerName=/^(Выберите точку интереса|Choose a point of interest)$/;
const undo=/^(Отменить|Undo)$/;
const choose=async(page,key)=>{
 const marker=page.locator(`[data-engraved-poi="${key}"]`);
 const hex=page.locator(`polygon.hex[data-hex-key="${key}"]`);
 const target=await marker.count()?marker:hex;
 await target.scrollIntoViewIfNeeded();
 // A separate road edge hit target may cross a point icon. Click an actual
 // unobstructed part of the desired marker/hex, not a synthetic event.
 const hit=await target.evaluate(node=>{const r=node.getBoundingClientRect();for(const fy of [.5,.3,.7,.15,.85])for(const fx of [.5,.3,.7,.15,.85]){const x=r.x+r.width*fx,y=r.y+r.height*fy;if(node.contains(document.elementFromPoint(x,y)))return {x,y};}return null;});
 assert.ok(hit,`Map target ${key} has a physical hit area`);await page.mouse.click(hit.x,hit.y);
 await page.locator(`[data-selected-hex="${key}"]`).waitFor({state:'attached'});
 await openEditorDetail(page,'hex');
};
async function load(page,data,selection=true){
 await uploadEditorMap(page,{name:'map-levels.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
 const cell=data.ui.selectedHex;
 if(selection&&cell)await page.locator(`[data-selected-hex="${cell.q},${cell.r}"]`).waitFor({state:'attached'});
 await openEditorTab(page,'hexcrawl');
}
async function pointCoordinatesOnlyInHex(page,key,lang,checkMove=false) {
 const detail=pane(page,'poi'), direct=page.locator(':is(.workspace-panel-commands,.workspace-collapsed-controls) .direct-mode');
 if(await direct.isVisible()&&await direct.getAttribute('aria-pressed')==='true')await direct.click();
 const [q,r]=key.split(',');
 const coordinates=`${q}/${r}`;
 const exact=`${lang==='ru'?'Координаты гекса':'Hex coordinates'}: ${coordinates}`;
 await openEditorDetail(page,'hex');
 assert.equal(await pane(page,'hex').getByText(exact,{exact:true}).count(),1);
 await openEditorDetail(page,'poi');
 assert.equal(await detail.getByText(exact,{exact:true}).count(),0,'Point does not repeat the labelled coordinates row');
 if(checkMove){
  const move=detail.locator('[data-poi-move]');
  assert.equal((await move.innerText()).trim(),coordinates+' ↗');
  await move.click();
  const targetQ=detail.getByRole('textbox',{name:/^(Новый гекс q|Target hex q)$/});
  const targetR=detail.getByRole('textbox',{name:/^(Новый гекс r|Target hex r)$/});
  assert.ok(await targetQ.isVisible());
  assert.ok(await targetR.isVisible());
  await targetQ.press('Escape');
  assert.equal(await targetQ.count(),0);
 }
}
async function pointLifecycle(page,lang,input,game='classic') {
 const detail=pane(page,'poi');
 const direct=page.locator(':is(.workspace-panel-commands,.workspace-collapsed-controls) .direct-mode');
 await openEditorDetail(page,'poi');
 const add=detail.getByRole('button',{name:addName});
 assert.equal(await direct.isVisible(),false,'no need to activate a separate Edit mode before adding a point');
 assert.equal(await add.count(),1,'one add button for the hex');
 if(input==='touch')await add.tap();else await add.press('Enter');
 const picker=detail.getByRole('combobox',{name:pickerName});
 await picker.waitFor();
 assert.equal(await picker.evaluate(el=>document.activeElement===el),true);
 assert.equal(await direct.isVisible(),false,'point picker opens directly');
 const choices=await picker.locator('option:not([value=""])').evaluateAll(nodes=>nodes.map(el=>({value:el.value,label:el.textContent.trim()})));
 assert.ok(choices.length>=2);
 const edit=detail.getByRole('button',{name:editName});
 await picker.selectOption(choices[0].value);
 await edit.waitFor();
 const displayed=choice=>game==='crows'&&CROWS_SETTLEMENTS[choice.value]
   ? CROWS_SETTLEMENTS[choice.value][lang] : choice.label.replace(/^\S+\s/,'');
 assert.equal((await edit.innerText()).trim(),displayed(choices[0]));
 await edit.click();
 assert.equal(await picker.inputValue(),choices[0].value,'first Add commits the canonical point type');
 await picker.selectOption(choices[1].value);
 assert.equal((await edit.innerText()).trim(),displayed(choices[1]));
 await edit.click();
 assert.equal(await picker.inputValue(),choices[1].value,'editing targets the same point');
 await picker.selectOption('');
 await add.waitFor();
 await button(page,undo).click();
 await edit.click();
 assert.equal(await picker.inputValue(),choices[1].value,'Undo restores the deleted point with edited type');
 await picker.press('Tab');
 assert.equal(await level(page,'poi').getAttribute('aria-selected'),'true');
}
try{
 if(evidence)await mkdir(evidence,{recursive:true});
 for(const [game,lang,width] of [['classic','ru',390],['crows','en',390],['knave','ru',1363],['mythic','en',390]].filter(([game])=>!process.env.MAP_LEVELS_GAME||game===process.env.MAP_LEVELS_GAME)){
  const touch=width<500;
  const context=await browser.newContext({viewport:{width,height:844},hasTouch:touch,isMobile:touch});
  try {
   const page=await context.newPage();page.setDefaultTimeout(14000);await page.goto(server.resolvedUrls.local[0]);
   await setWorkspaceLanguage(page,lang);
   const knave=game==='knave';
   const land=knave?await canned('classic-six-regions-seed42'):regionFixture(game==='mythic'?'mythic':'classic');
   const existing=knave?'0,1':'2,0', blank=knave?'-1,1':'1,0';
   if(game==='crows')land.ui.crowsEnabled=true;
   if(knave){
    land.ui.knaveEnabled=true;
    land.ui.selectedHex={q:0,r:1};
    land.map.knave=newKnaveLayer();
    land.map.gmNotesByHexKey={[existing]:'Exact note'};
   }
   if(game==='mythic')land.map.regions[0].pointOfInterestKinds['2,0']='monument';
   land.map.world={name:'Level fixture',description:'World setting only'};
   land.map.toponyms.names['region:1']={ru:'Северный регион',en:'North District',kind:'region',model:'germanic',revision:1};
   await load(page,land);
   assert.deepEqual(await page.locator('[data-editor-detail]').evaluateAll(nodes=>nodes.map(node=>node.dataset.editorDetail)),['world','realm','region','hex','poi','battles']);
   assert.equal(await level(page,'realm').isEnabled(),game==='mythic');
   if(game==='mythic') assert.equal(await level(page,'realm').getAttribute('aria-label'),'Kingdom');
   else assert.equal(await level(page,'realm').getAttribute('aria-label'),lang==='ru'?'Земли':'Lands');
   await openEditorDetail(page,'world');
   assert.match(await pane(page,'world').innerText(),/World setting only/);
   assert.doesNotMatch(await pane(page,'world').innerText(),/Northern Kingdom/);
   // Arrow navigation skips an unavailable Lands tab and activates the next valid level.
   await level(page,'world').press('ArrowRight');
   assert.equal(await level(page,game==='mythic'?'realm':'region').getAttribute('aria-selected'),'true');
   if(game==='mythic'){
    assert.match(await pane(page,'realm').innerText(),/Northern Kingdom/);
    await openEditorDetail(page,'realm');
    assert.equal(await level(page,'realm').getAttribute('aria-selected'),'true','Kingdom opens directly');
   }
   const region=lang==='ru'?'Северный регион':'North District';
   await openEditorDetail(page,'region');
   assert.equal(await level(page,'region').getAttribute('aria-selected'),'true','Region opens directly');
   assert.equal(await mapSearch(page).isVisible(),false,'removed search');
   assert.match(await pane(page,'region').innerText(),new RegExp(region));
   assert.equal(await pane(page,'region').locator('[data-region-editor]').count(),1);
   assert.doesNotMatch(await pane(page,'region').innerText(),/Биом гекса|Hex biome/);
   await choose(page,existing);
   assert.match(await pane(page,'hex').innerText(),/Биом гекса|Hex biome/);
   assert.equal(await pane(page,'hex').locator('[data-crows-environment]').count(),game==='crows'?1:0);
   assert.equal(await pane(page,'hex').locator('[data-knave-hex]').count(),game==='knave'?1:0);
   assert.match(await page.locator('.gm-notes').innerText(),/Exact note/);
   await openEditorDetail(page,'poi');
   assert.doesNotMatch(await page.locator('.gm-notes').innerText(),/Exact note/,'Point does not inherit the adjacent Hex note');
   await pointCoordinatesOnlyInHex(page,existing,lang,game==='classic');
   await choose(page,blank);
   await pointLifecycle(page,lang,touch?'touch':'keyboard',game);
   if(evidence)await page.screenshot({path:join(evidence,game+'-'+lang+'.png')});
   const other=lang==='ru'?'en':'ru';
   await setWorkspaceLanguage(page,other);
   assert.equal(await level(page,'realm').getAttribute('aria-label'),game==='mythic'?(other==='ru'?'Королевство':'Kingdom'):(other==='ru'?'Земли':'Lands'));
   assert.equal(await level(page,'region').getAttribute('aria-label'),other==='ru'?'Регион':'Region');
   assert.equal(await level(page,'poi').getAttribute('aria-label'),other==='ru'?'Точка интереса':'Point of interest');
   const levels=await page.locator('[data-editor-detail]').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect()));
   assert.equal(new Set(levels.map(r=>r.top)).size,1,'localized navigation remains in one row on phone or desktop');
   await setWorkspaceLanguage(page,lang);
   console.log(game,lang,'level hierarchy/keyboard, name result, selected land, GM note and direct point add/edit/delete/undo');
   if(game==='classic'){
    for(const terrain of ['lake','sea']){
     const water=await canned(terrain==='lake'?'classic-six-regions-seed42':'sea-pocket-map');
     const key=Object.keys(water.map.terrainByHexKey).find(key=>water.map.terrainByHexKey[key].terrainOverride===terrain
       && !Object.hasOwn(water.map.waterPoiByHexKey??{},key));
     const [q,r]=key.split(',').map(Number);
     water.ui.selectedHex={q,r};
     await load(page,water);
     await openEditorDetail(page,'hex');
     assert.match(await pane(page,'hex').innerText(),terrain==='lake'?/озеро/i:/море/i);
     assert.doesNotMatch(await pane(page,'hex').innerText(),/Биом гекса/);
     await pointLifecycle(page,lang,'touch');
     await pointCoordinatesOnlyInHex(page,key,lang,true);
     if(evidence)await page.screenshot({path:join(evidence,terrain+'.png')});
     console.log(terrain,'same Point tab and physical add/edit/delete/undo path');
    }
    const candidate=await canned('classic-six-regions-seed42');
    candidate.ui.selectedHex={q:0,r:0};
    await load(page,candidate);
    await openEditorDetail(page,'poi');
    assert.equal(await pane(page,'poi').locator('.workspace-point-pictogram').count(),1,'central point remains rendered');
    await pointCoordinatesOnlyInHex(page,'0,0',lang);
    candidate.ui.selectedHex=candidate.map.candidateHexes[0];
    candidate.map.world={name:'Candidate fixture',description:'Ungenerated candidate'};
    await load(page,candidate,false);
    await openEditorDetail(page,'world');
    await pane(page,'world').getByText('Ungenerated candidate',{exact:true}).waitFor();
    await openEditorDetail(page,'hex');
    await pane(page,'hex').getByText('Кандидат для нового региона',{exact:true}).waitFor();
    assert.equal(await level(page,'poi').isDisabled(),true,'an ungenerated candidate is not an actual map hex');
    candidate.ui.selectedHex={q:90,r:90};
    candidate.map.world={name:'Outside fixture',description:'Outside actual map'};
    await load(page,candidate,false);
    await pane(page,'world').getByText('Outside actual map',{exact:true}).waitFor();
    assert.equal(await level(page,'poi').isDisabled(),true,'an off-map selection does not fabricate a point or enabled tab');
    console.log('candidate and off-map do not enable Point');
   }
  } finally {await context.close();}
 }
} finally {await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));}
