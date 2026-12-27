import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {freshR4,tab,heroBundle} from './crows-r4-fixture.mjs';
import {waitVttResume} from './vtt-start.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
const torch=crypto.randomUUID(),spare=crypto.randomUUID(),lantern=crypto.randomUUID();
const gear=(id,name,kind,quantity)=>({id,name,quantity,gear:{width:1,stack:2,itemId:'crow-pt3-item-'+kind,catalogue:name}});
const map=regionFixture();map.map.regions[0].pointOfInterestKinds={'2,0':'ruins'};
const {gm,guests,errors,close}=await freshR4({map,heroSpecs:[{name:'Мира',owner:0,rations:0,items:[gear(torch,'Torch','torch',1),gear(spare,'Torch','torch',2)],traits:{handEntry1:torch,slotEntry1:spare}},{name:'Род',owner:1,rations:0,items:[gear(lantern,'Lantern','lantern',1)],traits:{handEntry1:lantern}}]});
const [a,b]=guests;const widget=p=>p.locator('[data-dungeon-clock]:visible');const dialog=()=>gm.locator('[data-dungeon-workspace]:visible');const field=p=>p.locator('.battle-scene-board .battle-scene-stage');const participants=()=>gm.locator('.battle-scene-actor-strip [data-battle-participant]');
let stage='entry';
try{
 for(const p of guests){await p.locator('[data-hexcrawl-local-tab=camp]').click();await p.locator('.cp-camp-request:visible').waitFor();}
 await gm.locator('[data-dungeon-start]:visible').click();await gm.locator('.vtt-dungeon-dialog[open] [data-dungeon-enter]').click();await widget(gm).waitFor();
 for(const p of guests){await widget(p).waitFor();assert.equal(await widget(p).locator('[role=timer]').innerText(),'');}
 // Dungeon context removes incompatible overland controls in each actual
 // guest workspace and in the party modal, but the same heroes remain usable.
 for(const [p,own] of [[gm,'Мира'],[a,'Мира'],[b,'Род']]){
  await p.locator('[data-party-inside]:visible').waitFor();await p.locator('[data-hexcrawl-local-tab=dungeon]:visible').click();
  await p.locator('[data-hexcrawl-local-tab=camp]:visible').waitFor();
  for(const selector of ['[data-hexcrawl-local-tab=movement]','[data-hexcrawl-local-tab=roles]','[data-party-role]','[data-party-decision]','[data-vtt-movement]','[data-vtt-relocate]'])assert.equal(await p.locator(selector+':visible').count(),0,selector);
  await p.locator('[data-party-inside]:visible').click();const party=p.getByRole('dialog',{name:'Отряд',exact:true});await party.waitFor();
  assert.equal(await party.locator('.jr-roster-role, .jr-party-shift, .jr-member-travel').count(),0);await party.getByRole('button',{name:own,exact:true}).click();await party.getByRole('button',{name:'Открыть лист героя',exact:true}).click();await p.locator('[data-crow-hero-tab]').filter({hasText:own}).waitFor();await tab(p,'hexcrawl');
 }
 await gm.locator('[data-dungeon-expand]:visible').click();await dialog().waitFor();assert.equal(await dialog().evaluate(el=>el.matches(':modal')),false);assert.equal(await dialog().locator('[data-dungeon-map-add]').isVisible(),true);
 for(const name of ['world','settings','reference','chat','characters','battle']){await tab(gm,name);assert.equal(await gm.locator('[data-vtt-tab='+name+']').getAttribute('aria-selected'),'true');}
 await tab(gm,'hexcrawl');await gm.locator('[data-hexcrawl-local-tab=visibility]').click();await gm.locator('[data-vtt-section=visibility]:visible').waitFor();await gm.locator('[data-hexcrawl-local-tab=dungeon]').click();await dialog().waitFor();await dialog().locator('[data-dungeon-op=share]').click();await a.locator('[data-dungeon-clock][data-dungeon-turn="1"]:visible').waitFor();await tab(gm,'characters');await gm.locator('[data-crow-hero-tab]').filter({hasText:'Мира'}).waitFor();await tab(gm,'hexcrawl');
 await gm.locator('[data-dungeon-expand]:visible').click();await dialog().waitFor();assert.equal(await dialog().locator('[data-dungeon-light]').count(),2);
 const light=dialog().locator('[data-dungeon-light]');for(let i=0;i<2;i++){const c=light.nth(i);await c.click();await c.filter({hasText:'Погасить'}).waitFor();}
 stage='end-turn and light';await gm.evaluate(()=>{window.__dunRandom=Math.random;Math.random=()=>0;});
 await dialog().locator('[data-dungeon-next-panel]').click();await dialog().locator('[data-dungeon-encounter]').waitFor();await gm.evaluate(()=>{Math.random=window.__dunRandom;delete window.__dunRandom;});
 await dialog().locator('[data-dungeon-last-check]').filter({hasText:'1/3'}).waitFor();assert.equal(await dialog().locator('[data-dungeon-light-result]').count(),2);assert.equal(await dialog().locator('[data-dungeon-light]').count(),0,'depleted light has no inert light action');await dialog().getByText(/Фонарь 0d6/).waitFor();
 for(const p of guests){await p.locator('[data-dungeon-clock][data-dungeon-turn="2"]:visible').waitFor();assert.equal(await p.locator('[data-dungeon-encounter]').count(),0);}
 await gm.screenshot({path:'/tmp/dungeon-widget-expanded.png'});
 await gm.setViewportSize({width:390,height:844});assert.ok(await dialog().evaluate(el=>{const b=el.getBoundingClientRect();return b.left>=0&&b.right<=innerWidth+1&&el.scrollWidth<=el.clientWidth+1;}),'dungeon workspace fits GM mobile width');await tab(gm,'chat');await tab(gm,'hexcrawl');await dialog().waitFor();await gm.screenshot({path:'/tmp/dungeon-widget-mobile.png'});await gm.setViewportSize({width:1363,height:936});
 stage='prepare battle';await dialog().locator('[data-dungeon-battle]').click();await field(gm).waitFor();assert.equal(await participants().count(),2);const ids=await participants().evaluateAll(ns=>ns.map(n=>n.dataset.battleParticipant));
 for(const p of guests){await tab(p,'battle');await field(p).waitFor({state:'hidden'});}
 const panel=gm.locator('#vtt-panel-battle .battle-scene-panel');await panel.getByRole('button',{name:'Свой противник',exact:true}).click();await panel.getByLabel('Имя противника',{exact:true}).fill('Страж');await panel.getByRole('button',{name:'Добавить в список',exact:true}).click();await participants().filter({has:gm.getByRole('button',{name:'Страж',exact:true})}).waitFor();
 const all=await participants().evaluateAll(ns=>ns.map(n=>n.dataset.battleParticipant));assert.deepEqual(all.slice(0,2),ids);
 const bounds=await field(gm).boundingBox();for(let i=0;i<all.length;i++){const entry=gm.locator('.battle-scene-actor-strip [data-battle-participant="'+all[i]+'"] button');await entry.dragTo(field(gm),{targetPosition:{x:Math.round(bounds.width*(.25+.23*i)),y:Math.round(bounds.height*.45)}});await field(gm).locator(`[data-battle-token="${all[i]}"]`).waitFor();}
 await gm.locator('[data-battle-share]:visible').click();for(const p of guests)await field(p).locator(`[data-battle-token="${all[2]}"]`).waitFor();
 stage='combat result and reload';await field(a).locator(`[data-battle-token="${ids[0]}"]`).tap();await a.getByRole('button',{name:'Рукопашная атака',exact:true}).tap();await tab(a,'chat');await tab(b,'chat');for(const p of guests)await p.locator('.vtt-chat li').filter({hasText:'Рукопашная атака'}).waitFor();
 await gm.reload();await waitVttResume(gm);await tab(gm,'hexcrawl');await gm.locator('[data-dungeon-expand]:visible').click();await dialog().locator('[data-dungeon-battle]').filter({hasText:'Открыть бой'}).waitFor();
 stage='return';await dialog().locator('[data-dungeon-resolve]').click();await dialog().locator('[data-dungeon-encounter]').waitFor({state:'detached'});for(const p of guests){await tab(p,'battle');await field(p).waitFor({state:'hidden'});}
 assert.equal(await dialog().getByRole('button',{name:'Герои и добыча',exact:true}).count(),0);await tab(gm,'characters');
 const mira=await heroBundle(a,'Мира'),rod=await heroBundle(b,'Род');assert.equal(mira.items.filter(x=>x.name==='Torch').reduce((n,x)=>n+x.quantity,0),2);assert.equal(rod.items.find(x=>x.name==='Lantern').gear.lightDice,0);
 stage='backup and exit';await tab(gm,'settings');const files=gm.locator('[data-vtt-game-files]');const [download]=await Promise.all([gm.waitForEvent('download'),files.getByRole('button',{name:'JSON игры мастера',exact:true}).click()]);const backup=JSON.parse(await readFile(await download.path(),'utf8'));assert.equal(backup.vttMaster.snapshot.dungeon.party.length,2);assert.equal(backup.vttMaster.snapshot.dungeonClock.turn,2);assert.deepEqual(backup.vttMaster.snapshot.dungeon.hex,{q:2,r:0});
 await tab(gm,'hexcrawl');await gm.locator('[data-dungeon-expand]:visible').click();await dialog().locator('[data-dungeon-exit]').click();await gm.locator('[data-dungeon-start]:visible').waitFor();for(const p of guests){await widget(p).waitFor({state:'hidden'});await tab(p,'hexcrawl');await p.locator('[data-hexcrawl-local-tab=camp]').click();await p.locator('.cp-camp-request:visible').waitFor();await p.locator('[data-party-role]:visible').first().waitFor();}assert.equal(await gm.locator('[data-vtt-position]').innerText(),'2,0');assert.deepEqual(errors,[]);console.log('PASS exact linked POI→turn/light/EN→paused scene with two real party heroes→shared opponent/action/chat→reload→return→portable hero gear, master backup→same hex exit; guest secret separation.');
}catch(e){console.error('BLOCKED',stage,e.message);console.error((await gm.locator('body').innerText()).slice(0,3500));console.error((await a.locator('body').innerText()).slice(0,1500));process.exitCode=1;}
finally{await close();}
