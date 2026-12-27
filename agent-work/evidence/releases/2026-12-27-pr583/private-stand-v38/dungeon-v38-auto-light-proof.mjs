import assert from 'node:assert/strict';
import {freshR4,tab,party,heroBundle} from './crows-r4-fixture.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
const map=regionFixture();map.map.regions[0].pointOfInterestKinds={'2,0':'ruins'};
const {gm,guests,errors,close,relay}=await freshR4({map});const [a,b]=guests;
const hand=p=>p.locator('[data-crow-place="hand:1"]:visible');const control=p=>p.locator('[data-crow-light]:visible');
let stage='generation';
try{
 const names=[],ids=[];
 for(const p of guests){
  await gm.evaluate(()=>{window.__testRandom=Math.random;Math.random=()=>0;});
  await tab(p,'characters');await p.locator('.crow-create-toggle').click();await p.getByRole('button',{name:'Сгенерировать',exact:true}).click();
  const card=p.locator('[data-crow-hero-tab]').first();await card.waitFor();const name=(await card.innerText()).trim();names.push(name);
  await gm.evaluate(()=>{Math.random=window.__testRandom;delete window.__testRandom;});
  await p.locator('[data-section=sheet]:visible').click();
  const torch=p.locator('[data-inventory-entry][data-crow-anchor=true]:visible').filter({hasText:'Факел'}).first();await torch.waitFor();ids.push(await torch.getAttribute('data-inventory-entry'));await torch.click();await p.getByRole('button',{name:'Переложить',exact:true}).click();await p.locator('button.crow-position-destination[data-crow-pack-focus="hand:1"]').click();await hand(p).filter({hasText:'Факел'}).waitFor();
  assert.equal(await control(p).count(),0,'no dungeon light commands on world map');
 }
 assert.notEqual(names[0],names[1]);
 stage='party and enter';await gm.waitForTimeout(3000);await tab(gm,'hexcrawl');await gm.locator('[data-party-open]').click();
 for(const n of names){const c=party(gm).getByRole('button',{name:new RegExp(n+' (взять|в отряд|take)','i')});if(await c.count()){await c.click();await c.waitFor({state:'detached'});}}
 await party(gm).getByRole('button',{name:'Закрыть',exact:true}).click();await tab(gm,'settings');await gm.locator('[data-vtt-dungeon-duration]').fill('1');await gm.locator('[data-vtt-dungeon-duration-save]').click();await gm.waitForFunction(()=>document.querySelector('[data-vtt-dungeon-duration-save]')?.disabled&&document.querySelector('[data-vtt-dungeon-duration]')?.disabled===false);await tab(gm,'hexcrawl');await gm.locator('[data-dungeon-start]:visible').click();await gm.locator('.vtt-dungeon-dialog[open] [data-dungeon-enter]').click();await gm.locator('[data-dungeon-clock]:visible').waitFor();await gm.locator('[data-dungeon-expand]:visible').click();
 const panel=gm.locator('[data-dungeon-workspace]:visible');await panel.locator('[data-dungeon-light]').first().waitFor();assert.equal(await panel.locator('[data-dungeon-light]').count(),2);
 for(const [i,p] of guests.entries()){await control(p).waitFor();assert.equal(await control(p).count(),1);assert.equal(await control(p).getAttribute('data-crow-light'),ids[i]);}
 stage='guest light and own visibility';await a.waitForTimeout(3000);await control(a).click();await control(a).filter({hasText:'Погасить'}).waitFor();await panel.locator(`[data-dungeon-light="${ids[0]}"]`).filter({hasText:'Погасить'}).waitFor();assert.equal(await control(b).getAttribute('aria-pressed'),'false');
 await b.waitForTimeout(3000);await control(b).click();await control(b).filter({hasText:'Погасить'}).waitFor();await panel.locator(`[data-dungeon-light="${ids[1]}"]`).filter({hasText:'Погасить'}).waitFor();await a.screenshot({path:'/tmp/dungeon-player-light-own-sheet.png'});
 stage='depletion';await gm.evaluate(()=>{window.__testRandom=Math.random;Math.random=()=>0;});await tab(gm,'characters');await gm.locator('[data-dungeon-clock][data-dungeon-turn="2"]:visible').waitFor({timeout:75000});await tab(gm,'hexcrawl');await gm.locator('[data-hexcrawl-local-tab=dungeon]').click();await panel.locator('[data-dungeon-light-result]').first().waitFor();await gm.evaluate(()=>{Math.random=window.__testRandom;delete window.__testRandom;});
 for(const p of guests){await control(p).waitFor({state:'detached'});await hand(p).filter({hasText:'Свободно'}).waitFor();}
 assert.equal(await panel.locator('[data-dungeon-light]').count(),0);assert.deepEqual(errors,[]);
 console.log('PASS generated starter torches ignited by two owners; real one-minute automatic DT while GM in Characters automatically rolls lights and EN, both torches deplete and disappear.');
}catch(e){console.error('BLOCKED',stage,e.message,JSON.stringify(relay.commands.slice(-15)));console.error((await gm.locator('body').innerText()).slice(0,2000));console.error((await a.locator('body').innerText()).slice(0,2200));process.exitCode=1;}
finally{await close();}
