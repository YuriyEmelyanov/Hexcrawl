import assert from 'node:assert/strict';
import {freshR4,btn,tab,heroBundle,heroState,clock21} from './crows-r4-fixture.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
// An isolated room with two owners, four heroes and no live participation
// from the second owner during camp. Equivalent means previously known food,
// never an inference from disappearing inventory or a transfer from another PC.
const map=regionFixture();
map.map.crowsSettlements={starterGranted:true,byPoi:{'poi:1:2,0':{home:true,prosperity:0,buildings:[{type:'beacon',level:1}]}}};
const {gm,guests:[a,b],errors,close}=await freshR4({map,heroSpecs:[
 {name:'Ада',owner:0,rations:1},{name:'Арен',owner:0,rations:0},
 {name:'Бор',owner:1,rations:1},{name:'Бел',owner:1,rations:0}
],guestCount:2});
const contextB=b.context(),urlB=b.url();
try {
 await gm.evaluate(()=>{Math.random=()=>.999;});
 await btn(gm,'Встречи').click();
 for(let i=0;i<2;i++){let skip=btn(gm,'Пропустить (решение мастера)');if(await skip.count()){await skip.click();await gm.waitForFunction(()=>document.querySelector('[data-crows-day-workspace]')?.innerText.includes('Пропущено мастером'));}}
 await b.close();
 // A dated six-hour rest before midnight closes the food day; without
 // that boundary the rules correctly defer the starvation wound.
 await clock21(gm);
 await btn(gm,'Лагерь').click();await btn(gm,'Разбить лагерь').click();
 await gm.locator('[data-crow-rest-plan-summary]').waitFor();
 await gm.locator('[data-camp-detail=recovery]').click();await gm.locator('[data-camp-person="Арен"]').waitFor();
 const food=gm.getByRole('combobox',{name:'Пища · Арен',exact:true});
 await food.selectOption('equivalent');
 await gm.getByText('Не хватает еды: Бел. Отдых остальных продолжится.',{exact:false}).waitFor();
 await btn(gm,'Подтвердить отдых').click();
 // The immediate receipt is visible; the separately approved previous-day
 // history contains the same summary but remains hidden until explicitly opened.
 const gmReceipt=gm.locator('[data-crow-rest-receipt]');
 await gmReceipt.getByText('Предыдущий отдых: 3',{exact:false}).waitFor({state:'visible'});
 const history=gm.locator('[data-crow-previous-history]');
 await history.getByText('Предыдущий отдых: 3',{exact:false}).waitFor({state:'attached'});
 assert.equal(await history.isVisible(),false);
 const ada=heroState(await heroBundle(a,'Ада')),aren=heroState(await heroBundle(a,'Арен'));
 assert.equal(ada.rations,0);assert.equal(ada.stamina,7);assert.equal(aren.rations,0);assert.equal(aren.stamina,7);
 const returning=await contextB.newPage();returning.setDefaultTimeout(20000);returning.on('pageerror',e=>errors.push(e.message));
 await returning.goto(urlB);await tab(returning,'hexcrawl');await btn(returning,'Лагерь').click();
 const receipt=returning.locator('[data-crow-guest-rest-receipt]');await receipt.waitFor();
 const text=await receipt.innerText();assert.match(text,/Бор · восстановился/);assert.match(text,/Бел · нет еды/);assert.doesNotMatch(text,/Ада|Арен/);
 const bor=heroState(await heroBundle(returning,'Бор')),bel=heroState(await heroBundle(returning,'Бел'));
 assert.equal(bor.rations,0);assert.equal(bor.stamina,7);assert.equal(bel.rations,0);assert.equal(bel.stamina,3);assert.ok(Object.values(bel.wounds).includes(2));assert.ok(Object.values(bel.wounds).includes(3));
 assert.deepEqual(errors,[]);console.log('PASS offline owner rejoined: 2 personal ration debits, 1 prior equivalent meal, 1 hunger exception, 3 recovered, own private receipt and exact sheets.');
} finally {await close();}
