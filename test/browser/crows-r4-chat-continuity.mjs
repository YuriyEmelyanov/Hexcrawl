import assert from 'node:assert/strict';
import {freshR4,btn,tab,recordFrame,heroBundle,heroState} from './crows-r4-fixture.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {clock21} from './crows-r4-fixture.mjs';
import {dayBtn,dayText,campConditions,campChecks,setCheckbox} from './crows-day-ui.mjs';
import {waitVttResume} from './vtt-start.mjs';

const map=regionFixture();
map.map.crowsSettlements={starterGranted:true,byPoi:{'poi:1:2,0':{home:true,prosperity:0,buildings:[{type:'beacon',level:1}]}}};
const {gm,guests,errors,close}=await freshR4({map,heroSpecs:[{name:'Iona',owner:0,rations:3},{name:'Orin',owner:1,rations:3}]});
const pages=[gm,...guests];
const chat=p=>p.locator('.vtt-chat');
const rows=p=>chat(p).locator('ol > li');
const status=p=>chat(p).locator('p[role=status]');
const uncertain='Чат восстановлен; возможны пропуски';
const proven='Часть событий пропущена';
let stage='setup';
try {
 await clock21(gm);
 await dayBtn(gm,'Встречи').click();
 for(let i=0;i<2;i++){const skip=dayBtn(gm,'Пропустить (решение мастера)');if(await skip.count()){await skip.click();await gm.waitForTimeout(300);}}
 await dayBtn(guests[0],'Разбить лагерь').click();await gm.locator('[data-crow-rest-plan-summary]').waitFor();
 await campConditions(gm);await setCheckbox(gm,'В Миазме',false);await campChecks(gm);await dayBtn(gm,'Все в общий чат').click();
 stage='paused';
 const confirm=dayBtn(gm,'Подтвердить отдых');await confirm.and(gm.locator('button:enabled')).waitFor();
 await gm.evaluate(()=>{window.__r4CampRandom=Math.random;Math.random=()=>.1});
 await confirm.click();await dayText(gm,'Событие остановило отдых');
 await gm.evaluate(()=>{Math.random=window.__r4CampRandom;delete window.__r4CampRandom});
 // The authority fixes the elapsed clock during an interrupted rest.
 // Explain that deliberate lock in the real calendar editor rather than
 // leaving the master clicking a save that the authority will reject.
 await gm.locator('[data-vtt-calendar]').getByRole('button',{name:/^Дата:/}).click();
 const dateEditor=gm.locator('.vtt-calendar-editor');
 await dateEditor.locator('[data-vtt-calendar-rest-lock]').waitFor();
 assert.equal(await dateEditor.getByRole('button',{name:'Сохранить',exact:true}).isEnabled(),false);
 await dateEditor.getByRole('button',{name:'Отмена',exact:true}).click();
 await Promise.all(pages.map(p=>tab(p,'chat')));
 await Promise.all(pages.map(p=>rows(p).filter({hasText:/Отдых начат/}).first().waitFor()));
 await Promise.all(pages.map(p=>rows(p).filter({hasText:/23:00/}).first().waitFor()));
 const baseline=await rows(gm).allTextContents();
 console.log('before F5',baseline);
 for(const p of pages){assert.deepEqual(await rows(p).allTextContents(),baseline);assert(!((await status(p).innerText()).includes(proven)));}
 stage='reload while paused';
 // All three real browser contexts reload; actual app replay keeps the rest event chronology.
 await Promise.all(pages.map(p=>p.reload()));await waitVttResume(gm);await tab(gm,'hexcrawl');await dayBtn(gm,'Лагерь').click();await dayText(gm,'Событие остановило отдых');
 await gm.locator('[data-crows-day-workspace]').getByText('Записать исход',{exact:true}).click();await gm.locator('[data-crows-day-workspace]').getByRole('textbox',{name:'Решение мастера'}).fill('Путники ушли без боя');
 await dayBtn(gm,'Продолжить отдых').click();
 await Promise.all(pages.map(p=>tab(p,'chat')));
 await Promise.all(pages.map(p=>rows(p).filter({hasText:/Отдых завершён/}).first().waitFor()));
 await Promise.all(pages.map(p=>status(p).getByText(uncertain,{exact:false}).or(p.getByText(uncertain,{exact:false})).first().waitFor()));
 const after=await rows(gm).allTextContents();
 console.log('after F5',after);
 assert.equal(after.length,baseline.length+1);assert.deepEqual(after.slice(0,-1),baseline);assert.match(after.at(-1),/Отдых завершён.*03:00/);
 for(let i=0;i<pages.length;i++){const p=pages[i];assert.deepEqual(await rows(p).allTextContents(),after);const text=await status(p).innerText();assert.equal(text,uncertain);assert(!text.includes(proven));await recordFrame(p,`chat-continuity-${i}`);}
 stage='second F5';
 await Promise.all(pages.map(p=>p.reload()));await waitVttResume(gm);await Promise.all(pages.map(p=>tab(p,'chat')));
 await Promise.all(pages.map(p=>rows(p).filter({hasText:/Отдых завершён/}).first().waitFor()));
 await Promise.all(pages.map(p=>p.getByText(uncertain,{exact:false}).first().waitFor()));
 for(const p of pages){assert.deepEqual(await rows(p).allTextContents(),after);assert.equal(await status(p).innerText(),uncertain);}
 for(let i=0;i<guests.length;i++){const h=heroState(await heroBundle(guests[i],i?'Orin':'Iona'));assert.equal(h.stamina,7);assert.equal(h.rations,2);}
 assert.deepEqual(errors,[]);console.log('PASS full rest chronology after two F5, proven-loss warning absent, truthful uncertain-completeness message, own ration debit, zero JS errors');
}catch(e){console.error('BLOCKED',stage,e.message);console.error((await gm.locator('body').innerText()).slice(0,2500));throw e;}
finally{await close();}
