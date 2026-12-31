import {joinPartyHero,leavePartyHero,activePartyHero} from './party-membership.mjs';
import {chromium} from 'playwright';
import {preview} from 'vite';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {day,dayBtn,dayText,requestRest,campConditions,campChecks,setCheckbox,disablePlan,rolePane,selectRole,roleClose} from './crows-day-ui.mjs';
import {chooseVttStart,waitVttResume,chooseClearCrowsWeather} from './vtt-start.mjs';

const server=await preview({build:{outDir:process.env.VTT_DIST_DIR??'dist'},preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const contexts=await Promise.all([{viewport:{width:1363,height:936}},{viewport:{width:390,height:844},hasTouch:true,isMobile:true}].map(v=>browser.newContext(v)));
const relay=createVttLoopbackFixture();await Promise.all(contexts.map(c=>relay.attach(c,{simulateRtc:true})));
const [gm,guest]=await Promise.all(contexts.map(c=>c.newPage()));
const errors=[];for(const p of [gm,guest]){p.setDefaultTimeout(20000);p.on('pageerror',e=>errors.push(e.message));}
const tab=(p,k)=>p.locator('[role=tab][data-vtt-tab="'+k+'"]').click();
const dialog=p=>p.getByRole('dialog',{name:'Отряд'});
const btn=(p,name)=>dialog(p).getByRole('button',{name,exact:true});
const waitText=(p,s)=>dialog(p).getByText(s,{exact:false}).first().waitFor();
const hero='Проклятый ворон',ration=crypto.randomUUID();
const bundle={schema:'hexcrawl-crows-hero',version:1,edition:'PT3',hero:{name:hero,description:'Miasma threshold fixture',crow:{edition:'PT3',version:1,stamina:3,maxStamina:7,mind:0,strength:1,agility:2,speed:5,effort:1,maxEffort:2,cruelty:11,miasmaMask:1|2|32,wound1:1,slotEntry1:ration,xp:0,level:1,restedXP:0}},items:[{id:ration,name:'Ration',quantity:4,gear:{width:1,stack:6,itemId:'crow-pt3-item-ration',catalogue:'Ration'}}],pets:[],cargo:[]};
async function exportHero(page){
 await tab(page,'characters');await page.locator('[data-crow-hero-tab]').filter({hasText:hero}).click();
 const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:/^(Выгрузить героя|Export character)$/}).click()]);
 return JSON.parse(await readFile(await download.path(),'utf8'));
}
try{
 const origin=server.resolvedUrls.local[0]+'?lang=ru';
 const fixture=regionFixture();fixture.ui.crowsEnabled=true;
 await gm.goto(origin);await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 await gm.locator('input[type=file]').first().setInputFiles({name:'miasma-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm);await chooseClearCrowsWeather(gm);
 await tab(gm,'settings');const invitation=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));invitation.searchParams.set('lang','ru');
 await guest.goto(invitation.href);await tab(guest,'characters');
 await guest.locator('#hero-player-name').filter({hasText:/Вы:/}).waitFor({state:'attached'});
 await guest.locator('.crow-create-toggle').click();const [picker]=await Promise.all([guest.waitForEvent('filechooser'),guest.getByRole('button',{name:'Загрузить',exact:true}).click()]);
 await picker.setFiles({name:'miasma.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bundle))});
 await guest.getByRole('button',{name:hero,exact:true}).waitFor();await guest.locator('[data-crow-miasma]').filter({hasText:'Жестокость: 11'}).waitFor();
 for(const name of ['Уныние','Ненасытность','Жажда насилия'])await guest.locator('[data-crow-miasma]').getByText(name,{exact:true}).waitFor();
 await guest.locator('[data-crow-miasma]').getByText(/1 пронзающий урон/).waitFor();
 await tab(gm,'characters');await gm.locator('[data-crow-hero-tab]').filter({hasText:hero}).waitFor();
 await tab(gm,'hexcrawl');await gm.locator('[data-party-open]').click();await joinPartyHero(dialog(gm),hero);await btn(gm,'Закрыть').click();
 for(const p of [gm,guest])await p.locator('.jr-crows-widget [data-party-cruelty="11"]').waitFor();
 await gm.locator('[data-party-open]').click();await dialog(gm).locator('[data-party-cruelty="11"]').waitFor();await btn(gm,'Закрыть').click();
 await dayBtn(gm,'Встречи').click();
 await dayBtn(gm,'Пропустить (решение мастера)').click();await dayText(gm,'Встречи в пути · 1/2');await dayBtn(gm,'Пропустить (решение мастера)').click();await dayText(gm,'Встречи в пути · 2/2');
 await requestRest(gm);await campConditions(gm);await setCheckbox(gm,'В Миазме',true);await disablePlan(gm,label=>!label.includes('Миазма'));
 await dayText(gm,'Рационы 2');
 const confirm=dayBtn(gm,'Подтвердить отдых');assert.equal(await confirm.isEnabled(),true);assert.equal(await day(gm).getByText('Необратимое превращение в NPC').count(),0,'no hidden pre-roll');
 const before=await exportHero(guest);assert.equal(before.hero.crow.cruelty,11);assert.equal(before.hero.crow.effort,1);assert.equal(before.items.find(x=>x.name==='Ration').quantity,4);
 // Seed deterministic dice only at actual start. No direct state manipulation.
 await gm.evaluate(()=>{window.__miasmaTestRandom=Math.random;Math.random=()=>0;});
 await confirm.click();await dayText(gm,'Необратимое превращение в NPC');
 await gm.evaluate(()=>{Math.random=window.__miasmaTestRandom;delete window.__miasmaTestRandom;});
 assert.equal(await confirm.count(),0,'no second confirmation');
 const during=await exportHero(guest);assert.equal(during.items.find(x=>x.name==='Ration').quantity,2,'food paid at start');assert.equal(during.hero.crow.cruelty,11);assert.equal(during.hero.crow.effort,1);
 await dayBtn(gm,'Подтвердить необратимую передачу мастеру').click();await dayText(gm,'Предыдущий отдых: 1');
 await guest.locator('[data-crow-hero-tab]').filter({hasText:hero}).waitFor({state:'detached'});
 await guest.locator('.jr-crows-widget [data-party-cruelty="11"]').waitFor({state:'detached'});
 const after=await exportHero(gm);
 assert.equal(after.hero.crow.miasmaPermanent,1);assert.equal(after.hero.crow.cruelty,0);assert.equal(after.hero.crow.miasmaMask,undefined);assert.equal(after.hero.crow.effort,2);assert.equal(after.items.find(x=>x.name==='Ration').quantity,2);
 await gm.locator('[data-crow-miasma]').filter({hasText:'Необратимое превращение в NPC'}).waitFor();
 await tab(gm,'characters');const assignment=gm.locator('details.vtt-hero-card').filter({has:gm.getByText('Назначения игрокам',{exact:true})});await assignment.locator('summary').first().click();const player=assignment.getByRole('combobox',{name:'Игрок',exact:true});await player.selectOption({index:1});const check=assignment.getByRole('checkbox',{name:new RegExp(hero)});assert.equal(await check.isDisabled(),true);assert.equal(await check.isChecked(),false);
 await gm.reload();await waitVttResume(gm);await tab(gm,'characters');await gm.locator('[data-crow-hero-tab]').filter({hasText:hero}).click();await gm.locator('[data-crow-miasma]').filter({hasText:'Необратимое превращение в NPC'}).waitFor();
 await guest.reload();await tab(guest,'characters');await guest.locator('#hero-player-name').filter({hasText:/Вы:/}).waitFor({state:'attached'});assert.equal(await guest.locator('[data-crow-hero-tab]').filter({hasText:hero}).count(),0);
 // Keep the converted NPC on the road and give its former player a new
 // character. The NPC remains a member, not an obligatory player role.
 const replacement='Новый проводник',newBundle={...bundle,hero:{...bundle.hero,name:replacement,crow:{...bundle.hero.crow,cruelty:0,miasmaMask:0,wound1:0}}};
 await guest.locator('.crow-create-toggle').click();const [replacementPicker]=await Promise.all([guest.waitForEvent('filechooser'),guest.getByRole('button',{name:'Загрузить',exact:true}).click()]);await replacementPicker.setFiles({name:'replacement.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(newBundle))});await guest.getByRole('button',{name:replacement,exact:true}).waitFor();
 await tab(gm,'characters');await gm.locator('[data-crow-hero-tab]').filter({hasText:replacement}).waitFor();await tab(gm,'hexcrawl');await gm.locator('[data-party-open]').click();await joinPartyHero(dialog(gm),replacement);await btn(gm,'Закрыть').click();await tab(guest,'hexcrawl');
 const status=p=>p.locator('[data-party-panel-status]');
 for(const p of [gm,guest])await status(p).getByText(/Не назначено 1 из 1/).waitFor();
 await rolePane(guest,[replacement]);await selectRole(guest,replacement,'normalRoute');await roleClose(guest);
 await status(gm).getByText('Мастер определяет случайные встречи',{exact:true}).waitFor();assert.equal(await status(gm).getByText(/Не назначено/).count(),0);
 // If the master voluntarily assigns the NPC, the actual ordered check
 // remains available to the master, while its private result stays hidden.
 await rolePane(gm,[hero]);await selectRole(gm,hero,'hunt');await roleClose(gm);
 const npcRoll=status(gm).getByRole('button',{name:'Проверить роль · '+hero,exact:true});await npcRoll.waitFor();await status(guest).getByText('Мастер завершает проверки',{exact:true}).waitFor();assert.equal(await status(guest).getByRole('button',{name:'Проверить роль · '+hero,exact:true}).count(),0);assert.equal(await status(guest).getByText('Проложите путь',{exact:true}).count(),0);
 await gm.evaluate(()=>{window.__roleRand=Math.random;Math.random=()=>.999});await npcRoll.click();await status(gm).getByText('Мастер определяет случайные встречи',{exact:true}).waitFor();await gm.evaluate(()=>{Math.random=window.__roleRand;delete window.__roleRand});await status(guest).getByText('Мастер завершает проверки',{exact:true}).waitFor({state:'detached'});
 assert.equal(await status(gm).getByText(/Не назначено/).count(),0);assert.equal(await guest.locator('[data-party-role]').filter({hasText:'III'}).count(),0);
 await requestRest(gm);await campChecks(gm);assert.equal(await day(gm).locator('.cp-plan-row').filter({hasText:'Миазма · '+hero}).count(),0,'permanent NPC is immune in next plan');
 assert.deepEqual(errors,[]);
 console.log('PASS full 13+ camp: 2 rations, explicit irreversible consent, atomic Effort/corruption/ownership, immutable NPC in GM sheet and no guest access after F5; immune in next camp; controlled transport.');
}catch(e){console.error(e.message);console.error(await gm.locator('body').innerText());console.error(await guest.locator('body').innerText());process.exitCode=1;}
finally{await browser.close();await new Promise(r=>server.httpServer.close(r));}
