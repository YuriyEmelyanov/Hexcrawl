import assert from 'node:assert/strict';
import {freshR4,tab} from './crows-r4-fixture.mjs';
const {gm,guests:[a,b],errors,close}=await freshR4({heroSpecs:[{name:'Ada',owner:0,rations:1},{name:'Aren',owner:0,rations:1},{name:'Bor',owner:1,rations:1}],guestCount:2});
const party=p=>p.getByRole('dialog',{name:'Отряд'});
const panel=p=>party(p).locator('[data-vtt-roster]');
const travel=(p,h)=>party(p).locator('.jr-member-travel').and(p.getByRole('button',{name:new RegExp('^'+h+' · ')}));
const open=async p=>{if(!await party(p).isVisible())await p.locator('[data-party-widget]').click()};
const selectMove=async(p,h,label)=>{await travel(p,h).click();await panel(p).getByRole('combobox',{name:h,exact:true}).selectOption({label});};
const carrier=(p,name)=>panel(p).locator('.jr-carrier').filter({has:p.getByText(name,{exact:true})});
const inspect=async(p,name,seats)=>{const head=carrier(p,name).locator('.jr-carrier-heading');await head.waitFor();if(await head.getAttribute('aria-expanded')!=='true')await head.click(); await carrier(p,name).getByText(new RegExp('Свободных мест '+seats)).waitFor();};
try {
 await open(gm);await panel(gm).locator('[data-vtt-roster-add]').click();await panel(gm).getByRole('combobox',{name:'Транспорт',exact:true}).selectOption({label:'Каноэ'});await panel(gm).getByRole('button',{name:'Добавить транспорт',exact:true}).click();await inspect(gm,'Каноэ',2);
 await Promise.all([open(a),open(b)]);await inspect(a,'Каноэ',2);await inspect(b,'Каноэ',2);
 assert.equal(await travel(b,'Ada').isEnabled(),false,'foreign hero travel control cannot be operated');
 await selectMove(a,'Ada','Каноэ · Пассажир');await inspect(a,'Каноэ',1);await inspect(b,'Каноэ',1);
 await Promise.all([selectMove(a,'Aren','Каноэ · Пассажир'),selectMove(b,'Bor','Каноэ · Пассажир')]);await inspect(gm,'Каноэ',0);
 const passengers=await carrier(gm,'Каноэ').locator('.jr-carrier-riders').innerText();assert.match(passengers,/Ada/);assert.notEqual(passengers.includes('Aren'),passengers.includes('Bor'),'exactly one additional passenger');
 const winner=passengers.includes('Aren')?'Aren':'Bor';await selectMove(gm,winner,'Пешком');await inspect(gm,'Каноэ',1);await inspect(a,'Каноэ',1);await inspect(b,'Каноэ',1);
 await Promise.all([gm.reload(),a.reload(),b.reload()]);for(const p of [gm,a,b]){await tab(p,'hexcrawl');await open(p);await inspect(p,'Каноэ',1)}
 assert.deepEqual(errors,[]);console.log('PASS current integrated transport: create canoe, own and foreign authority, concurrent limited seats, relinquishing seat, cross-owner and F5 persistence.');
} finally {await close()}
