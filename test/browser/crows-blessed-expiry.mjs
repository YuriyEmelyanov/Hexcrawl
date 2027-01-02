import assert from 'node:assert/strict';
import {freshR4,tab,heroBundle} from './crows-r4-fixture.mjs';
import {waitVttResume} from './vtt-start.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
const map=regionFixture();map.map.regions[0].pointOfInterestKinds={'2,0':'ruins'};
const {gm,guests:[a,b],errors,close,relay}=await freshR4({map,heroSpecs:[{name:'Ada',owner:0,rations:3,traits:{Blessed:1}},{name:'Bram',owner:1,rations:3,traits:{Weakened:1}}]});
const clock=turn=>gm.locator('[data-dungeon-clock][data-dungeon-turn="'+turn+'"]:visible');
const box=()=>gm.locator('[data-dungeon-workspace]:visible');
const field=(p,k)=>p.locator('[data-crow-field="crow.'+k+'"]:visible');
async function sheet(p,name){await tab(p,'characters');await p.locator('[data-crow-hero-tab]').filter({hasText:name}).click();await p.locator('[data-section=sheet]').click();}
async function state(p,name,key,value){await sheet(p,name);await field(p,key).and(p.locator('input:'+ (value?'checked':'not(:checked)'))).waitFor();}
async function toggle(p,name,key,value){await sheet(p,name);const el=field(p,key);if(await el.isChecked()!==value)await el.click();await state(p,name,key,value);}
async function dungeon(){await tab(gm,'hexcrawl');await gm.locator('[data-hexcrawl-local-tab=dungeon]').click();await box().waitFor();}
async function rng(n){await gm.evaluate(n=>{window.__blessRandom??=Math.random;Math.random=()=>n;},n);}
async function rest(minute,turn){await tab(gm,'hexcrawl');await gm.locator('[data-hexcrawl-local-tab=camp]').click();await gm.locator('[data-dungeon-rest-request]:visible').click();await gm.locator('[data-crow-rest-start]').waitFor();if(!await gm.locator('[data-dungeon-rest-minute]').isVisible())await gm.locator('[data-camp-detail=conditions]').click();await gm.locator('[data-dungeon-rest-minute]').fill(String(minute));await gm.locator('[data-dungeon-rest-minute]').blur();await gm.waitForFunction(m=>document.querySelector('[data-dungeon-rest-minute]')?.value===String(m),minute);await rng(0);await gm.locator('[data-crow-rest-start]:enabled').click();await gm.locator('[data-crow-camp-event]').waitFor();await gm.getByRole('button',{name:'Прервать отдых',exact:true}).click();await clock(turn).waitFor();}
try{
 await gm.locator('[data-dungeon-start]:visible').click();await gm.locator('.vtt-dungeon-dialog[open] [data-dungeon-enter]').click();await clock(1).waitFor();await dungeon();
 await state(a,'Ada','Blessed',true);await state(b,'Bram','Weakened',true);assert.equal(await b.locator('[data-crow-hero-tab]').filter({hasText:'Ada'}).count(),0);
 await dungeon();await rng(.99);await box().locator('[data-dungeon-next-panel]').click();await clock(2).waitFor();
 await state(a,'Ada','Blessed',false);await state(gm,'Ada','Blessed',false);await state(b,'Bram','Weakened',true);
 await toggle(a,'Ada','Blessed',true);await state(gm,'Ada','Blessed',true);
 await rest(60,3);await state(a,'Ada','Blessed',true);await state(b,'Bram','Weakened',true);
 await rest(180,4);await state(a,'Ada','Blessed',false);await state(gm,'Ada','Blessed',false);await state(b,'Bram','Weakened',true);
 await a.reload();await state(a,'Ada','Blessed',false);assert.equal((await heroBundle(a,'Ada')).hero.crow.Blessed??0,0);
 await toggle(a,'Ada','Blessed',true);await state(gm,'Ada','Blessed',true);assert.equal(await field(a,'blessedManual').count(),0);
 await toggle(gm,'Ada','blessedManual',true);await state(a,'Ada','blessedManual',true);assert.equal(await field(a,'blessedManual').isDisabled(),true);
 await dungeon();await rng(.99);await box().locator('[data-dungeon-next-panel]').click();await clock(5).waitFor();await state(a,'Ada','Blessed',true);await state(gm,'Ada','blessedManual',true);
 await toggle(gm,'Ada','blessedManual',false);await a.waitForFunction(()=>!Array.from(document.querySelectorAll('[data-crow-field="crow.blessedManual"]')).some(el=>el.getClientRects().length));await dungeon();await rng(.99);await box().locator('[data-dungeon-next-panel]').click();await clock(6).waitFor();await state(a,'Ada','Blessed',false);await state(b,'Bram','Weakened',true);
 await gm.reload();await waitVttResume(gm);await state(gm,'Ada','Blessed',false);assert.deepEqual(errors,[]);
 console.log('PASS actual GM + two mobile guests: default Blessed expires at DT boundary and exact rest midpoint, before midpoint retained, other condition/foreign sheet unchanged, manual-duration GM exception, reload.');
}catch(e){console.error('COMMANDS',JSON.stringify(relay.commands.slice(-15)));console.error('GM',(await gm.locator('body').innerText()).slice(0,3200));console.error('A',(await a.locator('body').innerText()).slice(0,2500));throw e;}finally{await close();}
