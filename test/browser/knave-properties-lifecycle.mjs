import {openEditorDetail,openEditorTab} from './editor-tabs.mjs';
import {setWorkspaceLanguage,toggleWorkspaceLanguage} from './workspace-language.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createGenerationState} from '../../src/worldRandom.ts';
import {newKnaveLayer} from '../../src/knaveClassic.ts';
import {knaveContentFixture} from '../helpers/knave-fixture.mjs';

// One DOM lifecycle scenario, extending the existing tags workflow. The Node
// import case checks transaction data; this checks native controls and gates.
export async function runKnavePropertiesLifecycle({page,snapshot,root}) {
 const out=new URL('reports/HX-BL-041/KNAVE2-CLASSIC1/',root);await fs.mkdir(out,{recursive:true});
 await page.reload();await setWorkspaceLanguage(page,'ru');
 const mode=value=>page.locator('input[name=world-mode][value='+JSON.stringify(value)+']');
 await openEditorTab(page,'generation');
 const empty=await snapshot();await mode('knave').check();const chosen=await snapshot();
 assert.deepEqual(chosen.generation,empty.generation);assert.ok(chosen.map.knave);
 assert.equal(await mode('knave').isChecked(),true);
 await mode('mythic').check();assert.equal(await mode('mythic').isChecked(),true);assert.deepEqual((await snapshot()).generation,chosen.generation);
 await mode('knave').check();assert.equal(await mode('knave').isChecked(),true);
 // The shared fixture is v7. Upgrade its complete required v9/v10 envelope,
 // including empty sea identities, before asking the real importer to load it.
 const data=regionFixture();data.version=10;data.generation=createGenerationState(42);data.map.seas=[];data.map.nextSeaId=1;data.map.editorNames={};data.map.knave=newKnaveLayer();
 data.ui.knaveEnabled=true;data.map.regions[0].pointOfInterestKinds['2,0']='ruins';data.map.knave.content=knaveContentFixture('poi:1:2,0');
 await page.locator('input[type=file]').setInputFiles({name:'knave-v10.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
 await page.locator('[data-author-workspace][aria-busy=false]').waitFor();
 await openEditorTab(page,'generation');
 assert.equal(await mode('knave').isChecked(),true);assert.equal(await mode('knave').isDisabled(),true);
 assert.equal(await page.locator('.knave-profile-help').count(),0);
 const beforeProfile=await snapshot();
 const loadVariant=async value=>{await page.locator('input[type=file]').setInputFiles({name:'variant.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))});await page.locator('[data-author-workspace][aria-busy=false]').waitFor();return snapshot();};
 const plain=structuredClone(beforeProfile);plain.ui.knaveEnabled=false;
 const plainProfile=await loadVariant(plain);
 assert.deepEqual(plainProfile.map,beforeProfile.map,'legacy plain profile retains authored Knave content');assert.deepEqual(plainProfile.generation,beforeProfile.generation);assert.equal(plainProfile.ui.knaveEnabled,false);
 const mixed=structuredClone(beforeProfile);mixed.ui.generationMode='mythic';
 const afterMode=await loadVariant(mixed);assert.deepEqual(afterMode.map,beforeProfile.map,'mixed save keeps accepted content and map');assert.deepEqual(afterMode.generation,beforeProfile.generation);
 assert.deepEqual(await loadVariant(beforeProfile),beforeProfile);
 await openEditorDetail(page,'poi');
 const info=page.locator('.info-block--hex'),panel=info.locator('[data-knave-panel]');
 const difficulty=info.locator('[data-knave-hex]').getByRole('combobox',{name:'Проходимость',exact:true});
 const cancel=info.locator('.knave-cancel');
 assert.match(await panel.innerText(),/При прохождении/);
 assert.equal(await panel.locator('.knave-result').count(),2);assert.equal(await panel.locator('.knave-source, .knave-result summary').count(),0);
 assert.doesNotMatch(await panel.innerText(),/Источник|Source|совместимый пул|compatible pool|↻ pick|↻ выбор/);
 // UI2 reuses the MB result line, with honest filtered selection and a real
 // d100 trait. These DOM checks protect visible order and accepted commands.
 const primary=panel.locator('[data-knave-part="primary"]'),trait=panel.locator('[data-knave-part="trait"]'),traitDie=trait.locator('.tag-die'),pick=primary.locator('.tag-pick');
 assert.equal(await primary.locator('.tag-die').count(),0,'filtered source row is not presented as original d100');assert.equal(await pick.count(),1);assert.match(await pick.getAttribute('aria-label'),/Бросок/i);assert.equal(await pick.innerText(),'↻');
 for(const row of [primary,trait])assert.equal(await row.evaluate(el=>{const label=el.querySelector('.tag-label'),action=el.querySelector('.tag-die,.tag-pick'),result=el.querySelector('.tag-result');return !!label?.textContent?.trim()&&!!(label.compareDocumentPosition(action)&Node.DOCUMENT_POSITION_FOLLOWING)&&!!(label.compareDocumentPosition(result)&Node.DOCUMENT_POSITION_FOLLOWING);}),true,'purpose before action and result');
 const initialRoll=await snapshot(),key='poi:1:2,0',initialCounter=initialRoll.map.knave.content.rollCounters[key];
 assert.equal(Number(await traitDie.locator('svg text').textContent()),initialRoll.map.knave.content.byPoi[key].trait.roll);
 // UI2-FOCUS-001: Escape restores the invoking die; ordinary blur keeps the
 // newly chosen control. Neither dismissal spends a draw or traps the keyboard.
 await traitDie.focus();await page.keyboard.press('Shift+F10');await trait.getByRole('menuitem').waitFor({state:'visible'});await pick.focus();assert.equal(await trait.getByRole('menuitem').count(),0);assert.equal(await pick.evaluate(el=>document.activeElement===el),true,'outside blur keeps intended focus');
 await traitDie.focus();await page.keyboard.press('Shift+F10');await trait.getByRole('menuitem').waitFor({state:'visible'});await page.keyboard.press('Escape');assert.equal(await trait.getByRole('menuitem').count(),0);assert.equal(await traitDie.evaluate(el=>document.activeElement===el),true,'Escape restores invoking die');
 await page.keyboard.press('Space');const rerolled=await snapshot();
 assert.deepEqual(rerolled.map.knave.content.byPoi[key].site,initialRoll.map.knave.content.byPoi[key].site);assert.equal(rerolled.map.knave.content.rollCounters[key].trait,initialCounter.trait+1);assert.equal(rerolled.map.knave.content.rollCounters[key].primary,initialCounter.primary);assert.deepEqual(rerolled.generation,initialRoll.generation);
 await page.getByRole('button',{name:'Отменить',exact:true}).click();assert.deepEqual(await snapshot(),initialRoll);await page.getByRole('button',{name:'Повторить',exact:true}).click();assert.deepEqual(await snapshot(),rerolled);
 await page.waitForTimeout(350);await traitDie.focus();await page.keyboard.press('Shift+F10');await page.getByRole('menuitem',{name:'Перебросить оба',exact:true}).click();const pair=await snapshot();assert.equal(pair.map.knave.content.rollCounters[key].primary,initialCounter.primary+1);assert.equal(pair.map.knave.content.rollCounters[key].trait,initialCounter.trait+2);assert.equal(pair.map.knave.content.rollCounters[key].category,initialCounter.category);
 await page.getByRole('button',{name:'Отменить',exact:true}).click();assert.deepEqual(await snapshot(),rerolled,'both actions share one Undo');await page.getByRole('button',{name:'Повторить',exact:true}).click();assert.deepEqual(await snapshot(),pair);
 await toggleWorkspaceLanguage(page);assert.equal((await page.locator('html').getAttribute('lang')).toUpperCase(),'EN');assert.match(await trait.locator('.tag-label').innerText(),/Place trait/);assert.doesNotMatch(await trait.innerText(),/RU|[А-Яа-яЁё]/);assert.doesNotMatch(await panel.innerText(),/Source|compatible pool|↻ pick/);assert.deepEqual(await snapshot(),pair,'language switch does not reroll');await toggleWorkspaceLanguage(page);assert.equal((await page.locator('html').getAttribute('lang')).toUpperCase(),'RU');assert.match(await trait.locator('.tag-label').innerText(),/Особенность места/);
 const before=await snapshot();const legacyEdit=page.getByRole('button',{name:'Редактировать',exact:true});if(await legacyEdit.isVisible())await legacyEdit.click();
 const discovery=panel.getByRole('combobox',{name:'Обнаружение',exact:true});
 await discovery.focus();await discovery.selectOption('interaction');assert.equal(await traitDie.isDisabled(),true,'dirty Knave draft blocks reroll');assert.equal(await pick.isDisabled(),true);
 assert.equal(await panel.getByRole('textbox',{name:'Улика',exact:true}).count(),0);assert.deepEqual(await snapshot(),before,'export excludes uncommitted discovery draft');
 await page.locator('polygon.hex[data-hex-key="1,0"]').dispatchEvent('click');
 const dialog=page.getByRole('alertdialog');await dialog.getByRole('button',{name:'Остаться',exact:true}).click();
 await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Обнаружение');
 assert.equal(await discovery.inputValue(),'interaction');assert.equal(await discovery.evaluate(el=>document.activeElement===el),true,'Stay restores focus to the Knave editor');

 await openEditorDetail(page,'hex');
 await difficulty.selectOption('difficult');
 await openEditorDetail(page,'poi');
 const metrics=[];
 for(const width of [1500,390,320]){
   await page.setViewportSize({width,height:1100});await panel.scrollIntoViewIfNeeded();
   const size=await info.evaluate(el=>({client:el.clientWidth,scroll:el.scrollWidth}));assert.ok(size.scroll<=size.client+1,JSON.stringify({width,...size}));
   // KNC-REV-001: actual, nonoverlapping hit targets, not just legible text.
   const targets=panel.locator('.tag-die, .tag-pick').or(cancel);
   const hitAreas=[];
   for(const target of await targets.all()){
     await target.scrollIntoViewIfNeeded();
     const hit=await target.evaluate(el=>{const b=el.getBoundingClientRect();return {width:b.width,height:b.height,points:[[b.left+2,b.top+2],[b.right-2,b.bottom-2]].every(([x,y])=>{const hit=document.elementFromPoint(x,y);return hit===el||el.contains(hit);})};});
     const minimumHeight=await target.evaluate(el=>el.classList.contains('knave-cancel')?44:32);
     assert.ok(hit.width>=44&&hit.height>=minimumHeight&&hit.points,JSON.stringify({width,minimumHeight,...hit}));hitAreas.push(hit);
   }
   const rows=await panel.locator('.knave-result').evaluateAll(els=>els.map(el=>{const box=el.getBoundingClientRect(),style=getComputedStyle(el);return {top:box.top,bottom:box.bottom,height:box.height,margin:Number.parseFloat(style.marginTop)};}));
   assert.ok(rows.every(row=>row.margin===0),'result rows have no added blank spacing');
   assert.ok(rows[1].top<=rows[0].bottom+1,'content rows remain adjacent');
   assert.ok(rows[1].top>=rows[0].bottom-1,'reroll targets do not overlap');
   metrics.push({width,...size,hitAreas,rows});await info.screenshot({path:fileURLToPath(new URL(`draft-${width}.png`,out))});
 }
 await cancel.click({position:{x:4,y:40}});
 assert.deepEqual(await snapshot(),before,'Cancel lower hit target discards draft without document changes');
 await discovery.selectOption('interaction');
 await openEditorDetail(page,'hex');
 await difficulty.selectOption('difficult');
 await openEditorDetail(page,'poi');
 const legacyDone=page.getByRole('button',{name:'Готово',exact:true});
 if(await legacyDone.isVisible())await legacyDone.click();else await page.locator('[data-world-save]').click();
 const accepted=await snapshot();
 assert.equal(accepted.map.poiDiscovery['poi:1:2,0'],'interaction');
 assert.equal(accepted.map.knave.difficultyByHex['2,0'],'difficult');assert.deepEqual(accepted.generation,before.generation);
 assert.match(await panel.innerText(),/Секретное место/);assert.equal(await panel.locator('script').count(),0);
 await info.screenshot({path:fileURLToPath(new URL('accepted-320.png',out))});
 // Explicit World Save creates a checkpoint, so the prior transaction may
 // only be inspected in the independent Generation history.
 assert.equal(await page.getByRole('button',{name:'Отменить',exact:true}).count(),0);
 await openEditorTab(page,'generation');
 await page.getByRole('button',{name:'Отменить',exact:true}).click();assert.deepEqual(await snapshot(),before);
 await page.getByRole('button',{name:'Повторить',exact:true}).click();assert.deepEqual(await snapshot(),accepted);
 await openEditorDetail(page,'poi');if(await legacyEdit.isVisible())await legacyEdit.click();
 await discovery.selectOption('exploration');await page.keyboard.press('Escape');
 assert.deepEqual(await snapshot(),accepted);assert.equal(await discovery.inputValue(),'interaction');
 await discovery.selectOption('passage');await page.locator('polygon.hex[data-hex-key="1,0"]').dispatchEvent('click');
 await dialog.getByRole('button',{name:'Отбросить',exact:true}).click();await page.waitForTimeout(30);
 assert.deepEqual((await snapshot()).map,accepted.map);assert.equal(await panel.getByRole('combobox',{name:'Обнаружение',exact:true}).count(),0);
 await page.locator('input[type=file]').setInputFiles({name:'knave-roundtrip.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(accepted))});
 await page.waitForFunction(()=>document.querySelector('[data-author-workspace]')?.getAttribute('aria-busy')==='false');assert.deepEqual(await snapshot(),accepted);
 await fs.writeFile(new URL('metrics.json',out),JSON.stringify(metrics,null,2));
 console.log('KNAVE2-CLASSIC1 + ROLLUI2 browser properties: profile choice/lock, secret without clue, accepted-only export, save/discard/Escape, UndoRedo, shared discovery, 1500/390/320, roundtrip passed');
}
