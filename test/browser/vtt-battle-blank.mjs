import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart,waitVttResume} from './vtt-start.mjs';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback=createVttLoopbackFixture();
const gmContext=await browser.newContext({viewport:{width:1363,height:936}});
const guestContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
await Promise.all([gmContext,guestContext].map(context=>loopback.attach(context)));
const [gm,guest]=await Promise.all([gmContext,guestContext].map(context=>context.newPage()));
for(const page of [gm,guest])page.setDefaultTimeout(20000);
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`).click();
const battle=p=>p.locator('#vtt-panel-battle .battle-scene-panel');
const field=p=>p.locator('.battle-scene-board .battle-scene-stage');
async function savedBattle(page){
 return page.evaluate(()=>new Promise((resolve,reject)=>{
  const opening=indexedDB.open('hexcrawl-vtt-rooms',2);
  opening.onerror=()=>reject(opening.error);
  opening.onsuccess=()=>{
   const db=opening.result,tx=db.transaction('roomSnapshots');
   const query=tx.objectStore('roomSnapshots').getAll();
   tx.onabort=()=>{db.close();reject(tx.error);};
   tx.oncomplete=()=>{db.close();const scene=query.result.find(room=>room.battleScene)?.battleScene;
    resolve(scene&&{id:scene.id,name:scene.name,hex:scene.hex,status:scene.status});};
  };
 }));
}
try{
 const file=regionFixture();file.ui.crowsEnabled=false;
 await gm.goto(new URL('/?lang=ru',server.resolvedUrls.local[0]).href);
 await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 await gm.locator('input[type=file]').first().setInputFiles({name:'blank.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
 await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
 await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm);
 await tab(gm,'settings');
 const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
 invite.searchParams.set('lang','en');
 const registration=loopback.holdNextRequest(fields=>fields.view==='heroes'&&fields.method==='POST'&&JSON.parse(fields.body).kind==='register-hero-player');
 await guest.goto(invite.href);await tab(guest,'characters');await registration.arrived;
 await tab(gm,'battle');

 await battle(gm).locator('[data-battle-new-scene]').click();
 // A real player registration redraws the setup while the GM is editing.
 // The selected default name must remain editable without clicking again.
 const nameInput=battle(gm).getByLabel('Название боя',{exact:true});
 await nameInput.selectText();
 const priorName=await nameInput.inputValue();
 await nameInput.evaluate(input=>{window.__battleNameBeforeRegistration=input;});
 registration.release();
 await guest.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
 await gm.waitForFunction(()=>!window.__battleNameBeforeRegistration.isConnected);
 assert.deepEqual(await nameInput.evaluate(input=>[document.activeElement===input,input.selectionStart,input.selectionEnd]),[true,0,priorName.length]);
 await gm.keyboard.type('Дозор');assert.equal(await nameInput.inputValue(),'Дозор');
 await battle(gm).locator('[data-battle-board-source=blank]').click();
 assert.equal(await battle(gm).locator('input[type=file]').count(),0);
 await battle(gm).getByLabel('Клеток по горизонтали',{exact:true}).fill('9');
 await battle(gm).getByLabel('Клеток по вертикали',{exact:true}).fill('6');
 await battle(gm).getByRole('button',{name:'Создать поле',exact:true}).click();
 await field(gm).waitFor();await tab(guest,'battle');await field(guest).waitFor({state:'hidden'});
 const created=await savedBattle(gm);
 assert.ok(created?.id);assert.deepEqual({name:created.name,hex:created.hex,status:created.status},{name:'Дозор',hex:{q:2,r:0},status:'paused'});
 assert.equal(await battle(gm).locator('.battle-scene-heading>strong').textContent(),'Дозор');
 assert.equal(await battle(gm).getByRole('button',{name:'Бестиарий Crows',exact:true}).count(),0);
 for(const p of [gm]){
  assert.equal(await field(p).getAttribute('data-battle-blank'),'');
  assert.equal(await field(p).evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(153, 144, 123)');
  assert.equal(await field(p).locator('.battle-scene-image').isVisible(),false);
  const a=await field(p).boundingBox();assert.ok(Math.abs(a.width/a.height-1.5)<.01);
 }
 await battle(gm).getByRole('button',{name:'Свой противник',exact:true}).click();
 await battle(gm).getByLabel('Имя противника',{exact:true}).fill('Страж');
 await battle(gm).getByRole('button',{name:'Добавить в список',exact:true}).click();
 const guard=gm.locator('[data-battle-participant]').filter({has:gm.getByRole('button',{name:'Страж',exact:true})});await guard.waitFor();
 assert.equal(await guest.locator('[data-battle-participant]').count(),0);
 await guard.getByRole('button',{name:'Страж',exact:true}).click();
 const guardCard=battle(gm).locator('[data-battle-advanced-participant]');
 const stage=field(gm),bounds=await stage.boundingBox();
 await stage.click({position:{x:Math.round(bounds.width*.4),y:Math.round(bounds.height*.4)}});
 await field(guest).waitFor({state:'hidden'});
 await guardCard.getByText('Подробнее',{exact:true}).click();
 await guardCard.getByLabel('Новое действие',{exact:true}).fill('Атакует');
 await guardCard.getByRole('button',{name:'Добавить действие'}).click();
 const attack=gm.locator('.battle-field-quick .battle-selected-actions').getByRole('button',{name:'Атакует',exact:true});
 await attack.waitFor();assert.equal(await attack.isEnabled(),true);
 assert.match(await gm.locator('.battle-field-quick .battle-selected-head').getAttribute('title'),/Только мастер/);
 await attack.click();
 assert.equal(await battle(gm).getByRole('button',{name:'Чат',exact:true}).count(),0,'no duplicate battle chat');
 await tab(gm,'chat');
 await gm.locator('#vtt-panel-chat').getByText(/Страж.*Атакует/).waitFor();
 await tab(guest,'chat');
 assert.equal(await guest.locator('#vtt-panel-chat').getByText(/Страж.*Атакует/).count(),0);
 await tab(gm,'battle');
 await gm.locator('.battle-field-toolbar [data-battle-share]').click();await field(guest).waitFor();
 await attack.click();
 await tab(guest,'chat');
 await guest.locator('#vtt-panel-chat').getByText(/Страж.*Атакует/).waitFor();
 assert.equal(await guest.locator('#vtt-panel-chat').getByText(/Страж.*Атакует/).count(),1);
 // Classic control: the same roll-free action remains usable with both workspaces
 // collapsed, and its temporary feed remains audience-projected and durable.
 await tab(guest,'battle');
 await gm.setViewportSize({width:320,height:844});
 const gmToggle=gm.locator('.side-panel-toggle');const guestToggle=guest.locator('.side-panel-toggle');
 await gmToggle.click();await guestToggle.tap();
 await gm.waitForFunction(()=>document.querySelector('.side-panel-toggle')?.getAttribute('aria-expanded')==='false');
 await guest.waitForFunction(()=>document.querySelector('.side-panel-toggle')?.getAttribute('aria-expanded')==='false');
 const fieldActions=gm.locator('.battle-field-quick [data-battle-selected]');
 if(!await fieldActions.isVisible())await field(gm).getByRole('button',{name:'Страж',exact:true}).click();
 const fieldAttack=fieldActions.locator('.battle-selected-actions').getByRole('button',{name:'Атакует',exact:true});
 await fieldAttack.waitFor();
 assert.ok(await fieldAttack.evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),'closed 320px field action visible');
 await fieldAttack.click();
 for(const page of [gm,guest]){
  const notice=page.locator('[data-battle-chat-notice]').filter({hasText:/Страж.*Атакует/});
  await notice.waitFor();
  assert.equal(await page.locator('.side-panel-toggle').getAttribute('aria-expanded'),'false');
 }
 if(process.env.BATTLE_SCREENSHOT_DIR)await gm.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/blank-closed-320.png'});
 await gmToggle.click();await guestToggle.tap();
 await tab(gm,'battle');await tab(guest,'chat');
 await guest.locator('#vtt-panel-chat').getByText(/Страж.*Атакует/).nth(1).waitFor();
 assert.equal(await guest.locator('#vtt-panel-chat').getByText(/Страж.*Атакует/).count(),2);
 await gm.setViewportSize({width:1363,height:936});
 await battle(gm).getByRole('button',{name:'К списку боёв',exact:true}).click();
 await field(guest).waitFor({state:'hidden'});
 await battle(gm).locator('[data-battle-hex-link="2,0"]').waitFor();
 const regional=battle(gm).locator(`[data-saved-battle-id="${created.id}"] [data-battle-open-scene]`);
 await regional.waitFor();assert.equal(await regional.textContent(),'Дозор');
 assert.deepEqual(await savedBattle(gm),created,'same authoritative battle after pause, not a renamed or different scene');
 await regional.click();await field(gm).waitFor();await field(guest).waitFor({state:'hidden'});
 assert.equal(await battle(gm).locator('.battle-scene-heading>strong').textContent(),'Дозор');
 await gm.locator('.battle-field-toolbar [data-battle-share]').click();
 await field(guest).waitFor();assert.equal(await field(guest).evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(153, 144, 123)');
 await field(guest).locator('[data-battle-token]').waitFor();
 if(process.env.BATTLE_SCREENSHOT_DIR)await gm.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/blank-gm.png'});
 console.log('Blank Classic battle: exact current biome, 9×6, no image request/render, manual NPC, no-dice action and persistence on resume.');
} catch(error){if(process.env.BATTLE_SCREENSHOT_DIR)await gm.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/blank-fail.png'}).catch(()=>{});throw error;}
finally {await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));}
