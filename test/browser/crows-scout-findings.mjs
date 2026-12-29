import {selectSettingsPage} from './settings-tabs.mjs';
import {chromium} from 'playwright';
import {preview} from 'vite';
import assert from 'node:assert/strict';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart,waitVttResume} from './vtt-start.mjs';
import {day,dayBtn,dayText,rolePane,roleField,roleSave,roleClose,selectRole,openEncounterNote,roleResults,rollRole,requestRest,campConditions,campChecks,setCheckbox} from './crows-day-ui.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';
import {clock21} from './crows-r4-fixture.mjs';
const start=performance.now();
const stageLog=(s)=>console.log((performance.now()-start).toFixed(0)+'ms '+s);
const srv=await preview({build:{outDir:process.env.VTT_DIST_DIR??'dist'},preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const contexts=await Promise.all([{viewport:{width:1363,height:936}},{viewport:{width:390,height:844},hasTouch:true},{viewport:{width:1363,height:936}}].map(v=>browser.newContext(v)));
const relay=createVttLoopbackFixture();await Promise.all(contexts.map(c=>relay.attach(c)));
const [gm,p1,p2]=await Promise.all(contexts.map(c=>c.newPage()));
const errors=[]; for(const p of [gm,p1,p2]){p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));}
const tab=(p,k)=>p.locator('[role=tab][data-vtt-tab="'+k+'"]').click();
const dlg=p=>p.getByRole('dialog',{name:'Отряд'});
const btn=(p,name)=>dlg(p).getByRole('button',{name,exact:true});
const waitText=(p,s)=>dlg(p).getByText(s,{exact:false}).first().waitFor();
const checkText=async(p)=>console.log('PROCEDURE',await day(p).innerText());
const role=roleField;
const savePlayerRole=async (p,n,task)=>{await tab(p,'hexcrawl');await rolePane(p,[n]);await selectRole(p,n,task);await roleClose(p);stageLog('Player saved role: '+n+' '+task);};
const getRation=async (p,n,expect)=>{await tab(p,'characters');const ration=p.locator('#assigned-hero-form [data-inventory-entry]').filter({hasText:expect?new RegExp('Рацион ×'+expect):/Рацион ×\d+/}); if(!(await p.locator('#assigned-hero-form').isVisible())){await p.locator('[data-crow-hero-tab]').filter({hasText:n}).click();} await ration.first().waitFor();return await ration.first().innerText();};
let stage='startup';
try {
 const origin=srv.resolvedUrls.local[0]+'?lang=ru';
 const f=regionFixture();f.ui.crowsEnabled=true;f.ui.selectedHex={q:0,r:0};
 f.map.regions[0].hexes=[0,1,2,3,4,5].map(q=>({q,r:0}));f.map.regions[0].heightLevel=1;f.map.regions[0].biomeId='open_plains';f.map.regions[0].pointsOfInterest=[{q:0,r:0},{q:1,r:0},{q:2,r:0},{q:3,r:0}];f.map.regions[0].pointOfInterestKinds={'0,0':'village','1,0':'tower','2,0':'cave','3,0':'fort'};
 f.map.regions[1].hexes=[{q:6,r:0}];f.map.regions[1].centerHex={q:6,r:0};f.map.regions[1].anchorHex={q:6,r:0};
 f.map.biomeOverrideByHexKey={};f.map.roads=[];f.map.rivers=[];f.map.poiDiscovery={'poi:1:1,0':'interaction','poi:1:2,0':'exploration','poi:1:3,0':'exploration'};
 await gm.goto(origin);await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 await gm.locator('input[type=file]').first().setInputFiles({name:'recovery-test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(f))});
 await gm.locator('[data-selected-hex="0,0"]').waitFor({state:'attached'});await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm);
 await tab(gm,'settings');const invitation=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));invitation.searchParams.set('lang','ru');
 await selectSettingsPage(gm,'widgets');const clock=gm.getByRole('checkbox',{name:'Дневной лимит и календарь',exact:true});if(!(await clock.isChecked())){await clock.click();await gm.waitForFunction(()=>[...document.querySelectorAll('label')].some(l=>l.textContent.trim()==='Дневной лимит и календарь'&&l.querySelector('input').checked));}
 console.log('calendar start',await gm.locator('[data-vtt-calendar]').first().innerText()); await gm.locator('summary[data-vtt-weather]').first().click();await gm.getByRole('combobox',{name:'Выбрать погоду'}).selectOption('clear');await gm.locator('summary[data-vtt-weather][aria-label=Ясно]').waitFor();await gm.locator('summary[data-vtt-weather]').first().click();stageLog('GM chose clear weather');
 const heroNames=[];
 for(const p of [p1,p2]){
  await p.goto(invitation.href);await tab(p,'characters');await p.locator('#hero-player-name').filter({hasText:/Вы:/}).waitFor({state:'attached'});
  await p.locator('.crow-create-toggle').click();await p.getByRole('button',{name:'Сгенерировать',exact:true}).click();const gc=p.locator('[data-crow-hero-tab]').first();await gc.waitFor();heroNames.push((await gc.innerText()).trim());
  await tab(gm,'characters');await gm.locator('[data-crow-hero-tab]').filter({hasText:heroNames.at(-1)}).waitFor();
 }
 const [a,b]=heroNames; stageLog('Heroes generated '+heroNames.join(', '));
 stage='party';
 await tab(gm,'hexcrawl');await gm.locator('[data-party-open]').click();
 for(let i=0;i<heroNames.length;i++){await dlg(gm).getByRole('button',{name:new RegExp(heroNames[i]+' (взять|в отряд|take)','i')}).click();await dlg(gm).getByRole('button',{name:heroNames[i]+' на базу',exact:true}).waitFor();}
 await btn(gm,'Закрыть').click();
 const beforeRations=[await getRation(p1,a),await getRation(p2,b)];stageLog('Stock before: '+JSON.stringify(beforeRations));
 stage='roles';
 await savePlayerRole(p1,a,'scoutPlaces');await p2.waitForTimeout(900);await savePlayerRole(p2,b,'scoutShelter');
 await rolePane(gm,[a]);
 await role(gm,a).locator('option:checked').filter({hasText:'Искать места'}).waitFor({state:'attached'});
 await rolePane(gm,[b]);await role(gm,b).locator('option:checked').filter({hasText:'Искать укрытие'}).waitFor({state:'attached'});await roleClose(gm);await dayBtn(gm,'Роли').click();
 await rollRole(gm,b);await dayText(gm,'Корректировка результатов');await day(gm).getByText('Корректировка результатов',{exact:true}).click();
 // GM deliberately adjudicates successful shelter, needed to cover the rare branch. No hidden seeded random.
 const override=day(gm).locator('.cp-row').filter({has:gm.getByText(b,{exact:true})}).getByRole('button',{name:'3',exact:true});
 await override.click();await roleResults(gm,[b]);await dayText(gm,'Укрытие без Миазмы');await checkText(gm);
 await dayBtn(gm,'Встречи').click();await dayText(gm,'Разведка мест · 0');assert.equal(await day(gm).locator('[data-scout-point]').count(),0);stageLog('Both player roles and successful shelter resolved, scouting prompt visible');
 const travel=day(gm).locator('.cp-section').filter({hasText:'Встречи в пути'});
 for(let i=0;i<2;i++){
  await travel.getByRole('button',{name:'Пропустить (решение мастера)',exact:true}).click();await gm.waitForFunction(n=>document.querySelectorAll('.cp-check').length>=n,i+1);
  const check=travel.locator('.cp-check').nth(i);await check.waitFor();await gm.waitForTimeout(250);
  if(await check.getByRole('button',{name:'Встреча разыграна',exact:true}).count()){await openEncounterNote(check);await check.getByRole('textbox',{name:'Решение мастера'}).fill('Разведчики предупреждают об опасности; отряд обходит её.');await check.getByRole('button',{name:'Встреча разыграна',exact:true}).click();await check.getByRole('button',{name:'Встреча разыграна',exact:true}).waitFor({state:'detached'});}
 }
 await checkText(gm);
 stage='exploration movement';
 const cave=p1.locator('#map [data-poi] image[href$="/cave.svg"]');assert.equal(await cave.count(),0);
 await tab(p1,'hexcrawl');
 for(let i=1;i<=2;i++){
   await clickVttNeighbor(p1,0);await p1.locator('[data-proposal]').first().waitFor({state:'attached'});
   await gm.getByRole('button',{name:/Подтвердить ход|Confirm move/}).click();await gm.locator('[data-vtt-party="'+i+',0"]').waitFor();
   await p1.locator('[data-proposal]').first().waitFor({state:'detached'});
   stageLog('GM confirmed move '+i+', guest cave '+await cave.count());
 }
 stage='scout findings reveal';
 await dayBtn(gm,'Встречи').click();await dayText(gm,'Разведка мест · 1');
 const finding=day(gm).locator('[data-scout-point]');assert.equal(await finding.count(),1);
 assert.match(await finding.innerText(),/2,0/);assert.equal(await cave.count(),0,'no automatic spoiler');
 await finding.getByRole('button',{name:'Открыть игрокам'}).click();await cave.waitFor();await dayText(gm,'Разведка мест · 0');
 assert.equal(await p1.locator('#map [data-poi] image[href$="/tower.svg"]').count(),0);assert.equal(await p1.locator('#map [data-poi] image[href$="/fort.svg"]').count(),0);stageLog('Only traveled search POI disclosed; secret and future not visible');
 stage='shelter camp';
 // A six-hour rest only crosses midnight at a suitable start hour.
 // The default calendar time is random and may be hidden by presentation.
 await clock21(gm);
 await requestRest(gm);await campConditions(gm);
 const m=day(gm).getByRole('checkbox',{name:'В Миазме',exact:true});
 assert.equal(await m.isChecked(),false,'successful shelter automatically disables Miasma');await dayText(gm,'Укрытие найдено · вне Миазмы (авто)');
 await campChecks(gm);assert.ok(await day(gm).locator('.cp-plan-row').filter({hasText:'Обитатели укрытия'}).count(),'shelter check planned');
 const confirm=dayBtn(gm,'Подтвердить отдых');
 assert.equal(await confirm.isEnabled(),true);
 const dateButton=gm.locator('[data-vtt-calendar] button[aria-label^="Дата: "]');
 const dateBefore=await dateButton.innerText();
 await gm.locator('.vtt-calendar-hour').filter({hasText:/21:00|9 pm/}).waitFor();
 // Start the actual rest with a deterministic hit on the shelter/encounter.
 await gm.evaluate(()=>{window.__r4Random=Math.random;Math.random=()=>0;});
 await confirm.click();await dayText(gm,'Событие остановило отдых');
 await gm.evaluate(()=>{Math.random=window.__r4Random;delete window.__r4Random;});
 await dayBtn(gm,'Прервать отдых').click();await gm.locator('[data-crow-rest-interrupted]').waitFor();
 const interruptedRations=[await getRation(p1,a,5),await getRation(p2,b,5)];
 assert.notDeepEqual(interruptedRations,beforeRations,'R4 subtracts food at start even on interruption');
 stageLog('Interrupted: debits retained. No recovery receipt.');
 stage='rest';
 await requestRest(gm);await campChecks(gm);await dayBtn(gm,'Отключить все').click();
 await confirm.click();await dayText(gm,'Предыдущий отдых: 2');
 await checkText(gm);
 await gm.locator('.vtt-calendar-hour').filter({hasText:/03:00|3 am/}).waitFor();
 await gm.waitForFunction(old=>document.querySelector('[data-vtt-calendar] button[aria-label^="Дата: "]')?.textContent.trim()!==old,dateBefore.trim());
 const dateAfter=await dateButton.innerText();console.log('date before/after',JSON.stringify([dateBefore,dateAfter]));
 assert.notEqual(dateBefore,dateAfter);
 stage='reconnect';
 await gm.reload();await waitVttResume(gm);await tab(gm,'hexcrawl');await dayBtn(gm,'Лагерь').click();await dayText(gm,'Предыдущий отдых: 2');assert.equal(await confirm.count(),0);
 const afterRations=[await getRation(p1,a,5),await getRation(p2,b,5)];assert.deepEqual(afterRations,interruptedRations,'same-day retry does not debit twice');stageLog('After stocks '+JSON.stringify(afterRations));
 for(const p of [p1,p2]){await p.reload();await tab(p,'characters');await p.locator('#hero-player-name').filter({hasText:/Вы:/}).waitFor({state:'attached'});}
 const afterReload=[await getRation(p1,a,5),await getRation(p2,b,5)];assert.deepEqual(afterReload,afterRations);stageLog('Stock unchanged after reconnect and confirm blocked: '+JSON.stringify(afterReload));assert.deepEqual(errors,[]);
 console.log('PASS',stage, 'elapsed ms',performance.now()-start, 'external rule lookup 0ms (GM manual decisions as above)');
}catch(e){console.error('BLOCKED',stage,e.stack); console.error('GM',(await gm.locator('body').innerText()).slice(0,6000));console.error('P1',(await p1.locator('body').innerText()).slice(0,3500));console.error('P2',(await p2.locator('body').innerText()).slice(0,3500));process.exitCode=1;}
finally{await browser.close();await new Promise(r=>srv.httpServer.close(r));}
