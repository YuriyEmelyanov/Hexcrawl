import assert from 'node:assert/strict';
import {freshR4,tab} from './crows-r4-fixture.mjs';
const {gm,guests:[a,b],errors,close,relay}=await freshR4({guestCount:2});
const form=p=>p.locator('.vtt-chat [data-message]');
const row=(p,msg)=>p.locator('.vtt-chat li').filter({hasText:msg});
async function send(p,msg,mode='public') {await form(p).locator('select').selectOption(mode);await form(p).locator('[name=message]').fill(msg);await form(p).locator('button').click();}
async function no(p,msg){assert.equal(await row(p,msg).count(),0,`unauthorized client must not see ${msg}`)}
try {
 for(const p of [gm,a,b])await tab(p,'chat');
 await send(a,'Общий текст');for(const p of [gm,a,b])await row(p,'Общий текст').waitFor();
 await send(a,'Личное мастеру','gm');for(const p of [gm,a]){await row(p,'Личное мастеру').waitFor();assert.equal(await row(p,'Личное мастеру').getAttribute('data-chat-audience'),'private');}
 await no(b,'Личное мастеру');
 await send(a,'Только моя запись','self');await row(a,'Только моя запись').waitFor();await no(gm,'Только моя запись');await no(b,'Только моя запись');
 await send(gm,'Только заметка мастера','gm');await row(gm,'Только заметка мастера').waitFor();await no(a,'Только заметка мастера');await no(b,'Только заметка мастера');
 // Draft and destination must reload together; never silently default a private draft to public.
 await form(a).locator('select').selectOption('gm');await form(a).locator('[name=message]').fill('Черновик только мастеру');await a.reload();await tab(a,'chat');
 await form(a).locator('[name=message]').filter({}).waitFor();await a.waitForFunction(()=>document.querySelector('[data-message] input')?.value==='Черновик только мастеру');assert.equal(await form(a).locator('select').inputValue(),'gm');
 await form(a).locator('button').click();await row(gm,'Черновик только мастеру').waitFor();await row(a,'Черновик только мастеру').waitFor();await no(b,'Черновик только мастеру');
 await b.reload();await tab(b,'chat');await row(b,'Общий текст').waitFor();for(const m of ['Личное мастеру','Только моя запись','Только заметка мастера','Черновик только мастеру'])await no(b,m);
 await a.reload();await tab(a,'chat');await row(a,'Только моя запись').waitFor();await row(a,'Личное мастеру').waitFor();await no(a,'Только заметка мастера');
 assert.deepEqual(errors,[]);console.log('PASS plain public, GM guest, local self, master only + private draft target after reload; no third guest leakage, history visible to owner.');
}finally{await close();}
