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
const battle=p=>p.locator('#vtt-panel-hexcrawl .battle-scene-panel');
const field=p=>p.locator('.battle-scene-board .battle-scene-stage');
try{
 const file=regionFixture();file.ui.crowsEnabled=false;
 await gm.goto(new URL('/?lang=ru',server.resolvedUrls.local[0]).href);
 await gm.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
 await gm.locator('input[type=file]').first().setInputFiles({name:'blank.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
 await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
 await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm);
 await tab(gm,'settings');
 const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
 invite.searchParams.set('lang','en');
 await guest.goto(invite.href);await tab(guest,'characters');
 await guest.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
 await tab(gm,'hexcrawl');
 await gm.locator('[data-vtt-map-detail=battle]').click();
 await battle(gm).locator('[data-battle-new-scene]').click();
 await battle(gm).getByLabel('Название боя',{exact:true}).fill('Дозор');
 await battle(gm).locator('[data-battle-board-source=blank]').click();
 assert.equal(await battle(gm).locator('input[type=file]').count(),0);
 await battle(gm).getByLabel('Клеток по горизонтали',{exact:true}).fill('9');
 await battle(gm).getByLabel('Клеток по вертикали',{exact:true}).fill('6');
 await battle(gm).getByRole('button',{name:'Создать поле',exact:true}).click();
 await field(gm).waitFor();await tab(guest,'hexcrawl');await field(guest).waitFor({state:'hidden'});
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
 await gm.locator('.battle-field-quick').getByText('Только мастер',{exact:true}).waitFor();
 await attack.click();
 assert.equal(await battle(gm).getByRole('button',{name:'Чат',exact:true}).count(),0,'no duplicate battle chat');
 await tab(gm,'chat');
 await gm.locator('#vtt-panel-chat').getByText(/Страж.*Атакует/).waitFor();
 await tab(guest,'chat');
 assert.equal(await guest.locator('#vtt-panel-chat').getByText(/Страж.*Атакует/).count(),0);
 await tab(gm,'hexcrawl');
 await gm.locator('.battle-field-toolbar [data-battle-share]').click();await field(guest).waitFor();
 await attack.click();
 await guest.locator('#vtt-panel-chat').getByText(/Страж.*Атакует/).waitFor();
 assert.equal(await guest.locator('#vtt-panel-chat').getByText(/Страж.*Атакует/).count(),1);
 // Classic control: the same roll-free action remains usable with both workspaces
 // collapsed, and its temporary feed remains audience-projected and durable.
 await tab(guest,'hexcrawl');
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
 await tab(gm,'hexcrawl');await tab(guest,'chat');
 await guest.locator('#vtt-panel-chat').getByText(/Страж.*Атакует/).nth(1).waitFor();
 assert.equal(await guest.locator('#vtt-panel-chat').getByText(/Страж.*Атакует/).count(),2);
 await gm.setViewportSize({width:1363,height:936});
 await battle(gm).getByRole('button',{name:'К списку боёв',exact:true}).click();
 await field(guest).waitFor({state:'hidden'});
 await battle(gm).locator('[data-battle-open-scene]').filter({hasText:'Дозор'}).click();await field(gm).waitFor();await field(guest).waitFor({state:'hidden'});await gm.locator('.battle-field-toolbar [data-battle-share]').click();
 await field(guest).waitFor();assert.equal(await field(guest).evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(153, 144, 123)');
 await field(guest).locator('[data-battle-token]').waitFor();
 if(process.env.BATTLE_SCREENSHOT_DIR)await gm.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/blank-gm.png'});
 console.log('Blank Classic battle: exact current biome, 9×6, no image request/render, manual NPC, no-dice action and persistence on resume.');
} catch(error){if(process.env.BATTLE_SCREENSHOT_DIR)await gm.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/blank-fail.png'}).catch(()=>{});throw error;}
finally {await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));}
