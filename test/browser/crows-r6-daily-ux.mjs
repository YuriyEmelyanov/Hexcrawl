import assert from 'node:assert/strict';
import {freshR4,btn,tab,recordFrame} from './crows-r4-fixture.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
const armor=crypto.randomUUID();
const map=regionFixture();
map.ui.selectedHex={q:2,r:0};
map.map.regions[0].biomeId='open_plains';map.map.regions[0].heightLevel=1;map.map.roads=[];
delete map.map.crowsSettlements;
const {gm,guests:[a,b],errors,close,relay}=await freshR4({map,heroSpecs:[
 {name:'Ada',owner:0,rations:3},
 {name:'Bram',owner:1,rations:3,traits:{wound1:1,wound2:1,slotEntry2:armor},items:[{id:armor,name:'Light armor',quantity:1,gear:{width:2,stack:1,itemId:'crow-pt3-item-light-armor',catalogue:'Light armor',defenseRemaining:1}}]},
 {name:'Cleo',owner:0,rations:3}
],guestCount:2,clearWeather:true});
const widget=p=>p.locator('.jr-crows-widget');
const token=(p,n)=>widget(p).locator('[data-party-role]').and(widget(p).getByRole('button',{name:new RegExp('^'+n+'(?: ·|$)')}));
const modal=p=>p.locator('dialog.jr-dialog[open]');
const select=(p,n)=>modal(p).getByRole('combobox',{name:'Роль · '+n,exact:true});
const activity=(p,n)=>modal(p).getByRole('combobox',{name:'Занятие на отдыхе · '+n,exact:true});
const D=p=>p.locator('[data-crows-day-workspace]');
const expected=[];
let stage='start';
const log=(id,counts)=>{expected.push({id,...counts});console.log('MEASURE',id,JSON.stringify(counts));};
async function assign(p,n,task,group){
 await token(p,n).click();
 await select(p,n).selectOption(task);
 await modal(p).waitFor({state:'detached'});
 await widget(gm).getByRole('button',{name:n+' · '+group,exact:true}).waitFor();
}
async function cell(p,q,r){
 const pos=await p.evaluate(({q,r})=>{const matrix=document.querySelector('[data-room-layer]').getScreenCTM();const pt=new DOMPoint(28*Math.sqrt(3)*(q+r/2),42*r).matrixTransform(matrix);return {x:pt.x,y:pt.y};},{q,r});
 await p.mouse.click(pos.x,pos.y);
}
try{
 stage='C01: two roles, widget direct';
 await assign(a,'Ada','normalRoute','Проводник');
 await assign(b,'Bram','scoutDanger','Разведчик');
 assert.equal(await modal(a).count(),0);assert.equal(await modal(b).count(),0);
 assert.ok(await token(a,'Bram').isDisabled());
 log('C01',{players:4,gm:0});
 stage='C08: normal default, set fast, auto return';
 await gm.locator('[data-party-widget]').click();
 assert.equal(await modal(gm).getByRole('button',{name:/Обычно/}).getAttribute('aria-pressed'),'true');
 await modal(gm).getByRole('button',{name:/Быстро/}).click();
 await modal(gm).waitFor({state:'detached'});log('C08 pace',{players:0,gm:2});
 stage='C02: manual roll direct';
 await assign(a,'Ada','shortcut','Проводник');
 await gm.evaluate(()=>{window.__r6Random=Math.random;Math.random=()=>.999;});
 await token(a,'Ada').click();
 await modal(a).getByRole('button',{name:'Проверить роль',exact:true}).click();
 await modal(a).waitFor({state:'detached'});
 await widget(gm).getByRole('button',{name:/^Ada · Проводник · III$/}).waitFor();
 log('C02',{players:2,gm:0});
 assert.equal(relay.commands.filter(c=>c.op==='crow-role-roll'&&c.status===200).length,1);
 stage='World inspect does not propose';
 await tab(a,'world');assert.equal(await a.locator('#movement').getAttribute('aria-pressed'),'false');
 const oldProposal=relay.commands.filter(c=>c.kind==='propose-route').length;
 await cell(a,1,0);assert.equal(await a.locator('[data-vtt-tab=world]').getAttribute('aria-selected'),'true');
 assert.equal(relay.commands.filter(c=>c.kind==='propose-route').length,oldProposal);
 stage='C03: direct map move';
 await tab(a,'hexcrawl');assert.equal(await a.locator('#movement').getAttribute('aria-pressed'),'true');assert.equal(await a.locator('#movement').isVisible(),false);
 await a.locator('[data-vtt-next-hex="1,0"]').waitFor({state:'attached'});
 // Force two real planned encounters, not a fabricated encounter card.
 await gm.evaluate(()=>{Math.random=()=>.11;});
 await cell(a,1,0);
 await gm.locator('[data-vtt-confirm]').waitFor();await gm.locator('[data-vtt-confirm]').click();
 await gm.locator('[data-vtt-party="1,0"]').waitFor({state:'attached'});
 log('C03',{players:1,gm:1});
 stage='D03/D07: optional note and explicit share';
 await D(gm).getByRole('button',{name:'Встречи',exact:true}).click();
 const first=D(gm).locator('.cp-check').filter({has:gm.getByRole('button',{name:'Встреча разыграна',exact:true})}).first();
 await first.waitFor();
 assert.equal(await first.getByRole('textbox',{name:'Решение мастера'}).isVisible(),false);
 await first.getByRole('button',{name:'Встреча разыграна',exact:true}).click();
 await gm.waitForFunction(()=>document.querySelectorAll('[data-crows-day-workspace] .cp-check button').length>0);
 const second=D(gm).locator('.cp-check').filter({has:gm.getByRole('button',{name:'Встреча разыграна',exact:true})}).first();
 await second.waitFor();
 await second.getByText('Записать исход',{exact:true}).click();
 await second.getByRole('textbox',{name:'Решение мастера'}).fill('Разошлись мирно. Только этот исход.');
 await second.getByRole('button',{name:'Завершить и в чат',exact:true}).click();
 await tab(a,'chat');await a.locator('.vtt-chat').getByText(/Разошлись мирно. Только этот исход./).waitFor();
 await tab(a,'hexcrawl');
 stage='J10 landscape, camp button visible without a scroll';
 await a.setViewportSize({width:844,height:390});
 // A voluntary camp while there is still movement must remain available, not
 // just the exhausted-path shortcut. The fixed clear-weather fixture and fast
 // pace plus successful guide check leave at least one usable movement point.
 await D(a).locator('[data-party-panel-status]').getByText('Проложите путь',{exact:true}).waitFor();
 const campBtn=D(a).getByRole('button',{name:'Разбить лагерь',exact:true});
 assert.equal(await campBtn.count(),1,'one camp action in the panel, even with remaining movement');
 const rect=await campBtn.boundingBox();
 console.log('LANDSCAPE camp initial',JSON.stringify(rect));
 await recordFrame(a,'r6-landscape-camp');
 assert.ok(rect&&rect.y>=0&&rect.y+rect.height<=390,'camp control fully within initial viewport');
 await campBtn.click();await gm.locator('[data-crow-rest-plan-summary]').waitFor();
 log('J10 camp request',{players:1});
 stage='E03/E07/E08/E09 context choices';
 await a.setViewportSize({width:390,height:844});
 await token(a,'Ada').getAttribute('data-party-rest-activity').then(x=>assert.equal(x,'none'));
 await token(a,'Ada').click();assert.equal(await modal(a).getByRole('combobox',{name:'Роль · Ada'}).count(),0);
 await activity(a,'Ada').selectOption('goodSleep');await modal(a).waitFor({state:'detached'});
 await widget(gm).locator('[data-party-rest-activity=goodSleep]').waitFor();log('E03/E07',{players:2});
 await token(b,'Bram').click();await activity(b,'Bram').selectOption('repair');
 const repair=modal(b).getByRole('combobox',{name:'Починка · Bram',exact:true});
 await repair.locator('option').filter({hasText:'Light armor'}).waitFor({state:'attached'});
 await repair.selectOption({label:'Light armor · AD 1/5'});await modal(b).waitFor({state:'detached'});
 log('E08',{players:3});
 await token(a,'Cleo').click();await activity(a,'Cleo').selectOption('tend');
 await modal(a).getByRole('combobox',{name:'Уход за ранами · Cleo',exact:true}).selectOption({label:'Bram'});
 await modal(a).waitFor({state:'detached'});
 log('E09',{players:3});
 assert.equal(await a.locator('[data-party-rest-activity=repair]').count(),0);
 await gm.locator('[data-party-widget]').click();
 assert.equal(await modal(gm).locator('.cr-modes,.cr-panel').count(),0);
 assert.equal(await gm.locator('[data-party-camp]').count(),0,'planned rest is not yet a tent');
 await recordFrame(gm,'r6-draft-widget-expanded');
 assert.deepEqual(errors,[]);
 console.log('PASS Daily UX evidence',JSON.stringify(expected));
}catch(e){console.error('FAIL',stage,e.message,JSON.stringify(relay.commands.slice(-15)));await recordFrame(gm,'r6-daily-gm-error').catch(()=>{});await recordFrame(a,'r6-daily-guest-error').catch(()=>{});throw e;}finally{await close();}
