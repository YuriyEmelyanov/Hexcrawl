import assert from 'node:assert/strict';
import {freshR4,heroBundle,tab} from './crows-r4-fixture.mjs';
import {dayBtn,rolePane,selectRole,roleClose,roleDialog} from './crows-day-ui.mjs';
import {waitVttResume} from './vtt-start.mjs';

const full=Array.from({length:16},(_,i)=>({id:crypto.randomUUID(),name:'Full '+(i+1),quantity:1,gear:{width:1,stack:1}}));
const {gm,guests:[a,b],errors,close}=await freshR4({clearWeather:true,heroSpecs:[{name:'Ada',owner:0,rations:1,traits:{strength:4,mind:4}},{name:'Bora',owner:1,rations:0,items:full,traits:Object.fromEntries(full.map((i,n)=>[n<10?'slotEntry'+(n+1):n<14?'beltEntry'+(n-9):'handEntry'+(n-13),i.id]))}]});
const panel=p=>p.locator('[data-crow-treasure-panel]');
// A constant draw makes both d10 faces 4 and d100 34, regardless of
// incidental browser RNG calls. Ada's +4 and clear weather give tier II.
const rng=async p=>p.evaluate(()=>{window.__oldRandom??=Math.random;Math.random=()=>.335;});
let stage='';
try{
 stage='guest scout actual roll; result is owner scoped';
 await rolePane(a,['Ada']);await selectRole(a,'Ada','treasure');await roleClose(a);
 await rng(gm);await rolePane(a,['Ada']);
 await roleDialog(a).getByRole('button',{name:'Проверить роль',exact:true}).click();
 await roleDialog(a).locator('[data-crow-role-treasure]').filter({hasText:'34'}).waitFor();
 assert.match(await roleDialog(a).innerText(),/2d10 · 4 \+ 4 → 12/);
 assert.match(await roleDialog(a).innerText(),/Ступень 2/);
 await roleClose(a);await b.locator('.jr-crows-widget [data-party-role]').and(b.getByRole('button',{name:/^Bora · /})).click();await roleDialog(b).waitFor();assert.equal(await roleDialog(b).locator('[data-crow-role-treasure]').count(),0);await roleClose(b);
 let saved=await heroBundle(a,'Ada');const found=saved.items.find(i=>i.treasureFind);
 assert.ok(found);assert.match(found.treasureFind.en,/Cold.weather/i);assert.equal(found.gear.itemId,'crow-pt3-item-cold-weather-gear');
 stage='full recipient and retry/reload, no duplicate';
 await tab(gm,'hexcrawl');await dayBtn(gm,'Встречи').click();
 await panel(gm).locator('[data-crow-treasure-packed]').filter({hasText:'Ada'}).waitFor();
 const heroSelect=panel(gm).getByRole('combobox',{name:'Получатель добычи',exact:true});
 await heroSelect.selectOption({label:'Bora'});await rng(gm);await panel(gm).locator('[data-crow-treasure-roll=minor]').click();
 await panel(gm).locator('[data-crow-treasure-pending]').waitFor();
 const pending=await panel(gm).locator('[data-crow-treasure-pending]').getAttribute('data-crow-treasure-pending');
 let other=await heroBundle(b,'Bora');assert.equal(other.items.filter(i=>i.treasureFind).length,0);
 await gm.reload();await waitVttResume(gm);await tab(gm,'hexcrawl');await dayBtn(gm,'Встречи').click();
 const row=panel(gm).locator('[data-crow-treasure-pending="'+pending+'"]');
 await row.waitFor();await row.getByRole('combobox',{name:'Получатель добычи',exact:true}).selectOption({label:'Ada'});await row.getByRole('button',{name:'В инвентарь',exact:true}).click();await row.waitFor({state:'detached'});
 saved=await heroBundle(a,'Ada');assert.equal(saved.items.filter(i=>i.treasureFind).length,2);
 assert.ok(saved.items.some(i=>i.treasureFind?.id===pending));assert.deepEqual(errors,[]);
 console.log('PASS scout guest roll -> actual d100, own inventory, other owner privacy, full backpack pending, reload + GM reassignment, unique portable find ids');
}catch(e){console.error('BLOCKED',stage,e);console.error((await gm.locator('body').innerText()).slice(0,2500));console.error((await a.locator('body').innerText()).slice(0,2500));process.exitCode=1;}
finally{await close();}
