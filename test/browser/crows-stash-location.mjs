import assert from 'node:assert/strict';
import {freshR4,tab,btn,recordFrame} from './crows-r4-fixture.mjs';
import {waitVttResume} from './vtt-start.mjs';

const {gm,guests:[owner,other],relay,errors,close}=await freshR4({heroSpecs:[{name:'Мира',owner:0},{name:'Рен',owner:1}]});
const openStash=async(page,hero)=>{await tab(page,'characters');await btn(page,hero).click();await page.locator('[data-section=home]').click();};
const card=(p,name)=>p.locator('[data-crow-stash-card]').filter({hasText:name});
const moveParty=async key=>{
 await tab(gm,'hexcrawl');await gm.locator('[data-vtt-relocate]').click();await gm.locator('polygon.hex[data-hex-key="'+key+'"]').first().click();
 await gm.locator('[data-vtt-relocation-target="'+key+'"]').waitFor({state:'attached'});
 await gm.locator('[data-vtt-relocate-confirm]').click();await gm.locator('[data-vtt-party="'+key+'"]').waitFor({state:'attached'});
};
const create=async(p,name,shared=false)=>{
 await btn(p,'+ Схрон').click();await p.getByLabel('Название схрона',{exact:true}).fill(name);
 if(shared)await p.getByRole('checkbox',{name:'Доступ для всех'}).check();
 await btn(p,'Создать схрон').click();await card(p,name).waitFor();
 return card(p,name).getAttribute('data-crow-stash-card');
};
const add=async(p,holder,name)=>{
 await holder.getByRole('button',{name:'Добавить в схрон',exact:true}).click();
 const form=holder.locator('[data-inventory-action="inventory-add"]');
 await form.getByRole('textbox').fill(name);await form.getByRole('spinbutton').fill('3');await form.getByRole('button',{name:'Добавить вещь'}).click();
 const row=holder.locator('[data-inventory-entry]').filter({hasText:name});await row.waitFor();return row.getAttribute('data-inventory-entry');
};
try {
 await openStash(owner,'Мира');await openStash(other,'Рен');
 assert.equal(await owner.locator('[data-crow-stash-card="shared"]').count(),0);
 const realHome=card(owner,'Дом Мира');await realHome.waitFor();
 assert.equal(await card(other,'Дом Мира').count(),0);
 const homeId=await realHome.getAttribute('data-crow-stash-card');
 const homeItem=await add(owner,realHome,'Семейный предмет');
 const privateId=await create(owner,'Личный клад А');
 const privateStore=owner.locator('[data-crow-stash-card="'+privateId+'"]');
 const privateItem=await add(owner,privateStore,'Факел у моста');
 assert.equal(await card(other,'Личный клад А').count(),0);
 await openStash(gm,'Мира');await card(gm,'Личный клад А').locator('[data-inventory-entry="'+privateItem+'"]').waitFor();
 const publicId=await create(gm,'Общий у лагеря',true);
 const publicStore=gm.locator('[data-crow-stash-card="'+publicId+'"]');
 const publicItem=await add(gm,publicStore,'Общие дрова');
 await card(owner,'Общий у лагеря').locator('[data-inventory-entry="'+publicItem+'"]').waitFor();
 await card(other,'Общий у лагеря').locator('[data-inventory-entry="'+publicItem+'"]').waitFor();
 assert.equal(await owner.getByRole('button',{name:'Изменить гекс',exact:true}).count(),0);
 assert.equal(await owner.getByRole('button',{name:'Выбрать гекс на карте',exact:true}).count(),0);
 assert.equal(await owner.locator('[data-crow-stash-location]').count(),1,'one current hex context, not repeated on every stash');
 await recordFrame(owner,'stash-owner-at-home');
 // The held real UI command races with a confirmed movement performed by the GM.
 const row=privateStore.locator('[data-inventory-entry="'+privateItem+'"]');
 await row.click();await privateStore.getByRole('button',{name:'Переложить',exact:true}).click();
 const held=relay.holdNextRequest(fields=>{try{const a=JSON.parse(fields.body);return a.kind==='inventory-transfer'&&a.entryId===privateItem;}catch{return false;}});
 await privateStore.locator('.crow-position-destination[data-crow-pack-focus="pack:3"]').click();
 await held.arrived;await moveParty('1,0');held.release();
 await owner.waitForFunction(()=>document.querySelector('[data-crow-stash-card]')===null);
 await other.waitForFunction(()=>document.querySelector('[data-crow-stash-card]')===null);
 const until=Date.now()+10000;while(!relay.commands.some(c=>c.kind==='inventory-transfer'&&c.status===409)&&Date.now()<until)await new Promise(r=>setTimeout(r,50));
 const transfer=relay.commands.filter(c=>c.kind==='inventory-transfer');assert.ok(transfer.some(x=>x.status===409),'held remote withdrawal rejected by host');
 assert.equal(await card(owner,'Дом Мира').count(),0);assert.equal(await owner.locator('[data-inventory-entry="'+privateItem+'"]').count(),0);
 await openStash(gm,'Мира');assert.equal(await gm.locator('[data-crow-stash-card]').count(),0,'GM cannot access other hex storage');
 await recordFrame(owner,'stash-owner-away');
 await Promise.all([gm.reload(),owner.reload(),other.reload()]);await waitVttResume(gm);
 await openStash(owner,'Мира');await openStash(other,'Рен');await openStash(gm,'Мира');
 for(const p of [owner,other,gm])assert.equal(await p.locator('[data-crow-stash-card]').count(),0);
 const bId=await create(owner,'Личный клад Б');await card(owner,'Личный клад Б').waitFor();await card(gm,'Личный клад Б').waitFor();
 await moveParty('2,0');
 await card(owner,'Личный клад А').waitFor();await card(other,'Общий у лагеря').waitFor();
 assert.equal(await card(owner,'Личный клад Б').count(),0);assert.equal(await owner.locator('[data-crow-stash-card="'+bId+'"]').count(),0);
 assert.equal(await card(owner,'Личный клад А').locator('[data-inventory-entry="'+privateItem+'"]').count(),1);
 assert.equal(await owner.locator('[data-crow-stash-card="'+homeId+'"]').locator('[data-inventory-entry="'+homeItem+'"]').count(),1);
 assert.equal(await card(other,'Общий у лагеря').locator('[data-inventory-entry="'+publicItem+'"]').count(),1);
 assert.equal(await card(other,'Личный клад А').count(),0);
 await tab(owner,'hexcrawl');await owner.locator('[data-party-widget]').click();
 const dialog=owner.getByRole('dialog',{name:'Отряд'});await dialog.waitFor();
 assert.equal(await dialog.locator('.jr-caches').count(),0);assert.doesNotMatch(await dialog.innerText(),/Личный клад|Общий у лагеря|Дом Мира/);
 await recordFrame(owner,'stash-party-no-storage');
 assert.deepEqual(errors,[]);
 console.log('PASS Crows: private home and local stores, shared explicit GM stash, two guests, held withdrawal 409 after actual move, no remote access even GM, F5+return same ids and stock, no party storage section.');
} finally {await close();}
