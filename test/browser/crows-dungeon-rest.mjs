import assert from 'node:assert/strict';
import {freshR4,tab,heroBundle} from './crows-r4-fixture.mjs';
import {waitVttResume} from './vtt-start.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
const torch=crypto.randomUUID(),lantern=crypto.randomUUID();
const gear=(id,name,kind)=>({id,name,quantity:1,gear:{width:1,stack:2,itemId:'crow-pt3-item-'+kind,catalogue:name}});
const map=regionFixture();map.map.regions[0].pointOfInterestKinds={'2,0':'ruins'};
const {gm,guests,errors,close}=await freshR4({map,heroSpecs:[{name:'Мира',owner:0,rations:3,items:[gear(torch,'Torch','torch')],traits:{handEntry1:torch,wound1:1,effort:0}},{name:'Род',owner:1,rations:3,items:[gear(lantern,'Lantern','lantern')],traits:{handEntry1:lantern,wound1:1,effort:0}}]});
const [a,b]=guests,dialog=()=>gm.locator('[data-dungeon-workspace]:visible');
let stage='enter';
try{
 await gm.locator('[data-dungeon-start]:visible').click();await gm.locator('.vtt-dungeon-dialog[open] [data-dungeon-enter]').click();await gm.locator('[data-dungeon-expand]:visible').click();
 for(let i=0;i<2;i++){const c=dialog().locator('[data-dungeon-light]').nth(i);await c.click();await c.filter({hasText:'Погасить'}).waitFor();}
 stage='guest request';for(const p of guests){await tab(p,'hexcrawl');await p.locator('[data-dungeon-rest-request]:visible').waitFor();assert.equal(await p.locator('[data-party-role]:visible').count(),0);}
 await a.locator('[data-dungeon-rest-request]:visible').tap();
 for(const [p,own,other] of [[a,'Мира','Род'],[b,'Род','Мира']]){
  const select=p.getByLabel('Занятие на отдыхе · '+own,{exact:true});await select.waitFor();assert.equal(await p.getByLabel('Занятие на отдыхе · '+other,{exact:true}).count(),0);await select.selectOption('goodSleep');await gm.waitForFunction(name=>document.querySelector('[data-camp-person="'+name+'"]')?.textContent?.includes('Крепкий сон'),own);
 }
 stage='default draft and own food';
 await gm.locator('[data-dungeon-rest-miasma="false"][aria-pressed=true]').waitFor();
 assert.equal(await gm.locator('[data-crow-rest-start]').isEnabled(),true,'no extra exposure selection');
 assert.equal(await gm.locator('[data-crow-rest-plan-summary]').getByText(/Аудитория|План:/).count(),0);
 assert.equal(await gm.locator('[data-camp-person="Мира"] select').count(),0,'GM does not have individual forms expanded by default');
 const food=a.getByRole('group',{name:'Питание · Мира'});
 await food.getByRole('button',{name:'Без еды',exact:true}).click();
 await gm.locator('[data-camp-person="Мира"]').getByText(/Без еды/).waitFor();
 assert.equal(await b.getByRole('group',{name:'Питание · Мира'}).count(),0);
 await food.getByRole('button',{name:'Запасы',exact:true}).click();
 await gm.locator('[data-camp-person="Мира"]').getByText(/−1 рацион/).waitFor();
 await gm.locator('[data-dungeon-rest-miasma="true"]').click();
 await gm.locator('[data-dungeon-rest-miasma="true"][aria-pressed=true]').waitFor();
 await gm.locator('[data-dungeon-rest-miasma="false"]').click();
 await gm.locator('[data-dungeon-rest-miasma="false"][aria-pressed=true]').waitFor();
 stage='interrupt before midpoint';await gm.locator('[data-camp-detail=conditions]').click();await gm.locator('[data-dungeon-rest-minute]').fill('60');await gm.locator('[data-dungeon-rest-minute]').blur();await gm.locator('[data-dungeon-rest-minute]').waitFor();
 await gm.evaluate(()=>{window.__restoreRandom=Math.random;Math.random=()=>0;});await gm.locator('[data-crow-rest-start]').click();await gm.locator('[data-crow-camp-event]').waitFor();await gm.evaluate(()=>{Math.random=window.__restoreRandom;delete window.__restoreRandom;});
 for(const p of guests)await p.getByText('Отряд отдыхает',{exact:false}).first().waitFor();await gm.locator('[data-dungeon-resting]:visible').waitFor();
 await gm.getByRole('button',{name:'Подготовить бой',exact:true}).click();await gm.locator('.battle-scene-board .battle-scene-stage').waitFor();await tab(gm,'hexcrawl');await gm.getByRole('button',{name:'Прервать отдых',exact:true}).click();await gm.locator('[data-crow-rest-interrupted]').waitFor();await gm.locator('[data-dungeon-clock][data-dungeon-turn="2"]:visible').waitFor();
 const afterInterrupt=await heroBundle(a,'Мира');assert.equal(afterInterrupt.hero.crow.stamina,3);assert.equal(afterInterrupt.items.find(x=>x.name==='Torch').quantity,1);assert.equal(afterInterrupt.items.filter(x=>x.name==='Ration').reduce((n,x)=>n+x.quantity,0),2);await tab(a,'hexcrawl');
 await gm.locator('[data-dungeon-rest-request]:visible').click();await gm.locator('[data-dungeon-rest-miasma="false"][aria-pressed=true]').waitFor();
 stage='quiet rest after interruption';
 await gm.evaluate(()=>{window.__restoreRandom=Math.random;Math.random=()=>.99;});await gm.locator('[data-crow-rest-start]').click();await gm.locator('[data-crow-rest-receipt]').waitFor();await gm.evaluate(()=>{Math.random=window.__restoreRandom;delete window.__restoreRandom;});
 for(const p of guests)await p.locator('[data-crow-guest-rest-receipt]:visible').waitFor();
 stage='receipt';const mira=await heroBundle(a,'Мира'),rod=await heroBundle(b,'Род');assert.equal(mira.hero.crow.stamina,7);assert.equal(rod.hero.crow.stamina,7);assert.equal(mira.hero.crow.effort,2);assert.equal(rod.hero.crow.effort,2);assert.equal(mira.items.find(x=>x.name==='Torch'),undefined);assert.equal(rod.items.find(x=>x.name==='Lantern').gear.lightDice,0);
 await gm.reload();await waitVttResume(gm);await tab(gm,'hexcrawl');await gm.locator('[data-dungeon-clock][data-dungeon-turn="3"]:visible').waitFor();
 await gm.locator('[data-hexcrawl-local-tab=camp]').click();await gm.locator('[data-dungeon-rest-request]:visible').waitFor();await gm.setViewportSize({width:390,height:844});await gm.screenshot({path:'/tmp/dungeon-rest-gm-mobile.png'});await a.screenshot({path:'/tmp/dungeon-rest-guest-mobile.png'});
 assert.deepEqual(errors,[]);console.log('PASS two distinct guest owners request/choose own camp activity from actual dungeon, outside Miasma default and single-click override, interrupted linked scene then quiet rest, light/STA/effort receipts, private role controls, F5 fresh DT.');
}catch(e){console.error('BLOCKED',stage,e.message);console.error((await gm.locator('body').innerText()).slice(0,3500));console.error((await a.locator('body').innerText()).slice(0,1700));process.exitCode=1;}
finally{await close();}
