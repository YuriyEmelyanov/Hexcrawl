import assert from 'node:assert/strict';
import {freshR4,tab,btn,heroBundle} from './crows-r4-fixture.mjs';
const {gm,guests:[a,b],errors,close}=await freshR4({heroSpecs:[{name:'Ada',owner:0,rations:1},{name:'Aren',owner:0,rations:1},{name:'Bor',owner:1,rations:1}],guestCount:2});
const party=p=>p.getByRole('dialog',{name:'Отряд'});
const panel=p=>party(p).locator('[data-vtt-roster]');
const travel=(p,h)=>party(p).locator('.jr-member-travel').and(p.getByRole('button',{name:new RegExp('^'+h+' · ')}));
const open=async p=>{if(!await party(p).isVisible())await p.locator('[data-party-widget]').click()};
const selectMove=async(p,h,label)=>{const field=panel(p).getByRole('combobox',{name:h,exact:true});if(!await field.isVisible())await travel(p,h).click();await field.selectOption({label});};
const carrier=(p,name)=>panel(p).locator('.jr-carrier').filter({has:p.getByText(name,{exact:true})});
const inspect=async(p,name,seats)=>{const head=carrier(p,name).locator('.jr-carrier-heading');await head.waitFor();if(await head.getAttribute('aria-expanded')!=='true')await head.click(); await carrier(p,name).getByText(new RegExp('Свободных мест '+seats)).waitFor();};
try {
 await tab(gm,'characters');await btn(gm,'Ada').click();await gm.locator('[data-section=pets]').click();const sheet=gm.locator('.crow-pet-pane');await sheet.getByRole('button',{name:'＋ Транспорт'}).click();assert.deepEqual(await sheet.getByRole('combobox',{name:'Тип транспорта'}).locator('option').evaluateAll(options=>options.map(o=>o.value)),['vehicle:cart','vehicle:wagon','vehicle:freight-wagon','vehicle:canoe','vehicle:rowboat','vehicle:keelboat']);await sheet.getByRole('combobox',{name:'Тип транспорта'}).selectOption('vehicle:canoe');await sheet.getByRole('button',{name:'Добавить',exact:true}).click();await sheet.locator('[data-crow-vehicle]').filter({hasText:'Каноэ'}).waitFor();await btn(gm,'Bor').click();await gm.locator('[data-section=pets]').click();await sheet.getByRole('button',{name:'＋ Транспорт'}).click();await sheet.getByRole('combobox',{name:'Тип транспорта'}).selectOption('vehicle:rowboat');await sheet.getByRole('button',{name:'Добавить',exact:true}).click();await sheet.locator('[data-crow-vehicle]').filter({hasText:'Вёсельная лодка'}).waitFor();await tab(gm,'hexcrawl');await open(gm);assert.equal(await panel(gm).locator('[data-vtt-roster-add]').count(),0);await inspect(gm,'Каноэ',2);
 await tab(a,'characters');await btn(a,'Ada').click();await a.locator('[data-section=pets]').click();
 const owner=a.locator('.crow-pet-pane');await owner.locator('[data-crow-vehicle]').filter({hasText:'Каноэ'}).waitFor();
 assert.equal(await owner.getByRole('button',{name:'＋ Транспорт'}).count(),0);
 await owner.getByRole('button',{name:'＋ Питомец'}).click();assert.equal(await owner.getByRole('combobox',{name:'Вид питомца'}).locator('option[value=camel]').count(),1);
 await owner.getByRole('button',{name:'Отмена',exact:true}).click();
 await tab(a,'hexcrawl');await Promise.all([open(a),open(b)]);
await inspect(a,'Каноэ',2);await inspect(b,'Каноэ',2);
 assert.equal(await travel(b,'Ada').isEnabled(),false,'foreign hero travel control cannot be operated');
 await selectMove(a,'Ada','Каноэ · Пассажир');await inspect(a,'Каноэ',1);await inspect(b,'Каноэ',1);
 await Promise.all([selectMove(a,'Aren','Каноэ · Пассажир'),selectMove(b,'Bor','Каноэ · Пассажир')]);await inspect(gm,'Каноэ',0);
 const passengers=await carrier(gm,'Каноэ').locator('.jr-carrier-riders').innerText();assert.match(passengers,/Ada/);assert.notEqual(passengers.includes('Aren'),passengers.includes('Bor'),'exactly one additional passenger');
 const winner=passengers.includes('Aren')?'Aren':'Bor';await selectMove(gm,winner,'Пешком');await inspect(gm,'Каноэ',1);await inspect(a,'Каноэ',1);await inspect(b,'Каноэ',1);
 await Promise.all([gm.reload(),a.reload(),b.reload()]);for(const p of [gm,a,b]){await tab(p,'hexcrawl');await open(p);await inspect(p,'Каноэ',1)}
 // The foreign driver is not the owner. Departure is rejected while a foreign
 // occupant remains, then the vehicle follows Ada without changing its ID.
 await selectMove(gm,'Ada','Пешком');
 await selectMove(gm,'Bor','Каноэ · Управлять');
 const canoeId=await carrier(gm,'Каноэ').getAttribute('data-carrier');
 await party(gm).getByRole('button',{name:'Ada на базу',exact:true}).click();
 await carrier(gm,'Каноэ').locator('.jr-carrier-heading').waitFor();
 assert.equal(await party(gm).getByRole('button',{name:'Ada на базу',exact:true}).count(),1);
 await selectMove(gm,'Bor','Пешком');
 await party(gm).getByRole('button',{name:'Ada на базу',exact:true}).click();
 await carrier(gm,'Каноэ').waitFor({state:'detached'});
 await carrier(b,'Каноэ').waitFor({state:'detached'});
 // The owner's independent projection may still be one attendance revision
 // behind the GM and the other guest. Observe her actual base state before
 // opening the cargo menu; do not treat an old projection as current.
 await carrier(a,'Каноэ').waitFor({state:'detached'});
 await party(a).getByRole('button',{name:'Ada в отряд',exact:true}).waitFor();
 // Ada owns private rations but is at base. Master and her controller can
 // load co-located Aren's rations, not Ada's, onto Bor's active rowboat.
 for(const p of [gm,a]){
   const boat=carrier(p,'Вёсельная лодка'),heading=boat.locator('.jr-carrier-heading');
   if(await heading.getAttribute('aria-expanded')!=='true')await heading.click();
   await boat.getByRole('button',{name:'+ Груз',exact:true}).click();
   const stock=boat.getByRole('combobox',{name:'Запас',exact:true});
   const options=await stock.locator('option').allTextContents();
   assert.ok(options.some(text=>text.includes('Aren')),'active controlled stock is offered');
   assert.ok(!options.some(text=>text.includes('Ada')),'base stock is not offered');
   await boat.getByRole('button',{name:'Отмена',exact:true}).click();
 }
 await party(gm).getByRole('button',{name:'Ada в отряд',exact:true}).click();
 await carrier(gm,'Каноэ').waitFor();await carrier(b,'Каноэ').waitFor();
 assert.equal(await carrier(gm,'Каноэ').getAttribute('data-carrier'),canoeId);
 await party(a).getByRole('button',{name:'Закрыть',exact:true}).click();
 await tab(a,'characters');await btn(a,'Ada').click();await a.locator('[data-section=pets]').click();
 const place=a.locator('.crow-pet-pane').getByRole('combobox',{name:'Место транспорта'});
 await place.waitFor();const park=await place.locator('option[value]:not([value=""])').first().getAttribute('value');
 assert.ok(park,'local owner stash available');await place.selectOption(park);
 await carrier(gm,'Каноэ').waitFor({state:'detached'});
 assert.equal(await place.inputValue(),park);
 await place.selectOption('');await carrier(gm,'Каноэ').waitFor();await carrier(b,'Каноэ').waitFor();
 const exported=await heroBundle(a,'Ada');assert.equal(exported.vehicles.length,1);assert.equal(exported.vehicles[0].type,'canoe');
 assert.equal(exported.vehicles[0].ownerId,undefined);assert.notEqual(exported.vehicles[0].id,canoeId);
 assert.deepEqual(errors,[]);console.log('PASS current integrated transport: create canoe, own and foreign authority, concurrent limited seats, relinquishing seat, cross-owner and F5 persistence.');
} finally {await close()}
