import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback=createVttLoopbackFixture();
const gmContext=await browser.newContext({viewport:{width:1363,height:936}});
const guestContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
const otherContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
await Promise.all([gmContext,guestContext,otherContext].map(context=>loopback.attach(context)));
const [gm,guest,other]=await Promise.all([gmContext,guestContext,otherContext].map(context=>context.newPage()));
for(const page of [gm,guest,other])page.setDefaultTimeout(20000);
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`).click();
const battle=p=>p.locator('#vtt-panel-hexcrawl .battle-scene-panel');
const field=p=>p.locator('.battle-scene-board .battle-scene-stage');
const row=(p,id)=>p.locator(`[data-battle-participant="${id}"]`);
const token=(p,id)=>field(p).locator(`[data-battle-token="${id}"]`);
const getPosition=async(p,id)=>token(p,id).evaluate(el=>[el.style.left,el.style.top]);
const key=async(p,x,y)=>{
 const stage=field(p);
 await stage.waitFor();
 const box=await stage.boundingBox();
 return {x:Math.round(box.width*x),y:Math.round(box.height*y)};
};
async function tapCell(p,x,y){await field(p).tap({position:await key(p,x,y)});}
async function dropCell(p,source,x,y){
 await source.dragTo(field(p),{targetPosition:await key(p,x,y)});
}
async function waitPosition(p,id,expected){
 await p.waitForFunction(([id,pos])=>{
  const el=document.querySelector('[data-battle-token="'+CSS.escape(id)+'"]');
  return el && JSON.stringify([el.style.left,el.style.top])===JSON.stringify(pos);
 },[id,expected]);
}
try {
 const origin=server.resolvedUrls.local[0],file=regionFixture();
 file.ui.crowsEnabled=true;
 await gm.goto(new URL('/?lang=ru',origin).href);
 await gm.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
 await gm.locator('input[type=file]').first().setInputFiles({name:'battle.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
 await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
 await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();
 await chooseVttStart(gm);
 await tab(gm,'settings');
 const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
 invite.searchParams.set('lang','en');
 await Promise.all([guest.goto(invite.href),other.goto(invite.href)]);
 await Promise.all([tab(guest,'characters'),tab(other,'characters')]);
 await other.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
 await guest.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
 await guest.locator('.crow-create-menu .crow-create-toggle').click();
 await guest.getByRole('button',{name:/^(Generate|Сгенерировать)$/}).click();
 const heroButton=guest.locator('#assigned-heroes [aria-pressed=true]');
 await heroButton.waitFor();
 const prettyName=(await heroButton.textContent()).trim();
 assert.ok(prettyName);
 await tab(gm,'hexcrawl');
 assert.equal(await gm.locator('.map-viewport').count(),1);
 await gm.locator('[data-vtt-map-detail=world]').click();
 await gm.locator('#vtt-detail-world').waitFor();
 await gm.locator('[data-vtt-map-detail=region]').click();
 await gm.locator('#vtt-detail-region').waitFor();
 await gm.locator('[data-vtt-map-detail=hex]').click();
 await gm.locator('#vtt-detail-hex').getByText(/Горы/).waitFor();
 await gm.locator('#vtt-detail-hex').getByText(/Exact note/).waitFor();
 assert.equal(await guest.getByText(/Exact note/).count(),0);
 await gm.locator('[data-vtt-map-detail=poi]').click();
 await gm.locator('#vtt-detail-poi .place-card').waitFor();
 await gm.locator('[data-vtt-map-detail=battle]').click();
 await battle(gm).locator('[data-battle-new-scene]').click();
 await battle(gm).getByLabel('Название боя',{exact:true}).fill('Мост у мельницы');
 const image=await gm.evaluate(()=>{
  const canvas=document.createElement('canvas');canvas.width=800;canvas.height=600;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#ddca9e';ctx.fillRect(0,0,800,600);
  return canvas.toDataURL('image/png').split(',')[1];
 });
 await battle(gm).locator('input[type=file]').setInputFiles({name:'field.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')});
 await battle(gm).getByLabel('Клеток по горизонтали',{exact:true}).fill('8');
 await battle(gm).getByRole('button',{name:'Загрузить карту',exact:true}).click();
 await field(gm).waitFor();
 await Promise.all([tab(guest,'hexcrawl'),tab(other,'hexcrawl')]);await Promise.all([field(guest).waitFor(),field(other).waitFor()]);
 await battle(gm).getByRole('button',{name:'Герои',exact:true}).click();
 const heroSource=battle(gm).locator('.battle-scene-source-list .battle-scene-source').filter({hasText:prettyName});
 await dropCell(gm,heroSource,0.2,0.2);
 const heroMember=battle(gm).locator('[data-battle-participant]').filter({hasText:prettyName});
 await heroMember.waitFor();
 const heroID=await heroMember.getAttribute('data-battle-participant');
 await waitPosition(guest,heroID,['12.5%','16.6667%']);
 await tab(gm,'reference');
 const ref=gm.locator('#vtt-panel-reference').getByText('Бестиарий Crows',{exact:true});
 await ref.click();
 const first=gm.locator('#vtt-panel-reference .battle-scene-source-list button.battle-scene-source').first();
 const opponentName=(await first.innerText()).trim();
 await dropCell(gm,first,.50,.40);
 await field(gm).locator('[data-side=opponent]').first().waitFor();
 await dropCell(gm,first,.72,.40);
 await tab(gm,'hexcrawl');
 const all=battle(gm).locator('[data-battle-participant]'), opponents=all.filter({hasNotText:prettyName});
 await opponents.nth(1).waitFor();
 const removed=await opponents.first().getAttribute('data-battle-participant');
 await opponents.first().locator('.battle-scene-participant').click();
 await row(gm,removed).getByRole('button',{name:/^Убрать из участников боя/}).click();
 await row(gm,removed).waitFor({state:'detached'});
 assert.equal(await opponents.count(),1);
 assert.equal(await opponents.first().locator('img').count(),1);
 const opponentID=await opponents.first().getAttribute('data-battle-participant');
 const before=await getPosition(guest,opponentID);
 await token(guest,opponentID).tap();
 await tapCell(guest,.7,.7);
 assert.deepEqual(await getPosition(gm,opponentID),before);
 await token(guest,heroID).tap();
 await tapCell(guest,.8,.7);
 await waitPosition(gm,heroID,['75%','66.6667%']);
 assert.equal(await battle(guest).locator('.battle-scene-stats').count(),0);
 await guest.setViewportSize({width:320,height:844});
 const narrow=await field(guest).boundingBox();
 assert.ok(narrow.width>200 && narrow.x>=0 && narrow.x+narrow.width<=320);
 for(const p of [gm,guest]){
  assert.equal(await field(p).locator('.battle-scene-marks').evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
  assert.equal(await field(p).locator('.battle-scene-image').evaluate(e=>e.naturalWidth),800);
  const old=await field(p).boundingBox();
  await p.locator('.battle-scene-zoom button').last().click();
  assert.ok((await field(p).boundingBox()).width>old.width);
  await p.locator('.battle-scene-zoom button').nth(1).click();
  assert.ok(Math.abs((await field(p).boundingBox()).width-old.width)<2);
 }
 if(process.env.BATTLE_SCREENSHOT_DIR){await gm.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/gm-live.png'});await guest.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/guest-live.png'});}
 // Opponent stats and one-click action live on selected participant, not on the guest sheet.
 await row(gm,opponentID).locator('.battle-scene-participant').click();
 await row(gm,opponentID).locator('[data-battle-edit-value=stamina]').click();
 await row(gm,opponentID).locator('input[data-battle-edit-value=stamina]').fill('0');
 await row(gm,opponentID).getByRole('button',{name:'Готово'}).click();
 await row(gm,opponentID).locator('button[data-battle-edit-value=stamina]').filter({hasText:'0'}).waitFor();
 const attack=row(gm,opponentID).locator('.battle-scene-action-details button').first();
 const attackName=await attack.textContent();await attack.click();
 await battle(gm).getByRole('button',{name:'Чат',exact:true}).click();
 await gm.locator('#vtt-panel-chat').getByText(new RegExp(attackName)).waitFor();
 await tab(gm,'hexcrawl');
 // Real mouse stroke by GM, then guest text using native touch. No action may move a token.
 await battle(gm).locator('[data-battle-mark-tool=pencil]').click();
 const mapBounds=await field(gm).boundingBox();
 await gm.mouse.move(mapBounds.x+mapBounds.width*.15,mapBounds.y+mapBounds.height*.15);
 await gm.mouse.down();
 await gm.mouse.move(mapBounds.x+mapBounds.width*.38,mapBounds.y+mapBounds.height*.32,{steps:8});
 await gm.mouse.up();
 await Promise.all([field(other),field(guest)].map(f=>f.locator('.battle-scene-mark-stroke').waitFor()));
 await battle(guest).locator('[data-battle-mark-tool=text]').tap();
 await tapCell(guest,.25,.25);
 await battle(guest).locator('[data-battle-mark-text]').fill('Danger here');
 await battle(guest).locator('.battle-scene-mark-text-form button[type=submit]').tap();
 await field(other).locator('.battle-scene-mark-text').filter({hasText:'Danger here'}).waitFor();
 await field(gm).locator('.battle-scene-mark-text').filter({hasText:'Danger here'}).waitFor();
 if(process.env.BATTLE_SCREENSHOT_DIR)await gm.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/gm-marked.png'});
 const colors=await field(gm).locator('.battle-scene-mark').evaluateAll(nodes=>nodes.map(n=>n.style.getPropertyValue('--battle-mark-color')));
 assert.equal(new Set(colors).size,2);
 assert.equal(await battle(other).locator('[data-battle-mark-tool=erase]').count(),0);
 await battle(guest).locator('[data-battle-mark-tool=erase]').tap();
 await battle(guest).locator('.battle-scene-mark-tools + .battle-scene-strip select').waitFor();
 assert.equal(await battle(guest).locator('.battle-scene-mark-tools + .battle-scene-strip select option').count(),1);
 await battle(guest).locator('.battle-scene-mark-tools + .battle-scene-strip button').tap();
 await field(gm).locator('.battle-scene-mark-text').waitFor({state:'detached'});
 assert.equal(await field(gm).locator('.battle-scene-mark-stroke').count(),1);
 // Genuine mobile touch stroke, rather than synthetic pointer callbacks.
 await battle(guest).locator('[data-battle-mark-tool=pencil]').tap();
 const cdp=await guestContext.newCDPSession(guest);
 const touchBounds=await field(guest).boundingBox();
 const start={x:Math.round(touchBounds.x+touchBounds.width*.15),y:Math.round(touchBounds.y+touchBounds.height*.7)};
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
 for(let i=1;i<=5;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start.x+i*8,y:start.y-i*4}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await field(gm).locator('.battle-scene-mark-stroke').nth(1).waitFor();
 await cdp.detach();
 await battle(guest).locator('[data-battle-mark-tool=erase]').tap();
 await battle(guest).locator('.battle-scene-mark-tools + .battle-scene-strip button').tap();
 await field(other).locator('.battle-scene-mark-stroke').nth(1).waitFor({state:'detached'});
 await battle(gm).locator('[data-battle-mark-tool=erase]').click();
 await battle(gm).locator('.battle-scene-mark-tools + .battle-scene-strip button').click();
 await field(other).locator('.battle-scene-mark-stroke').waitFor({state:'detached'});
 await battle(gm).locator('[data-battle-mark-tool=select]').click();
 await battle(gm).locator('.battle-scene-turn select').nth(0).selectOption('turns');
 await battle(gm).locator('.battle-scene-turn select').nth(1).selectOption(heroID);
 await gm.waitForFunction(id=>document.querySelector('[data-battle-token="'+CSS.escape(id)+'"]')?.dataset.active==='true',heroID);
 await battle(gm).getByRole('button',{name:'К списку боёв',exact:true}).click();
 await field(gm).waitFor({state:'hidden'});await field(guest).waitFor({state:'hidden'});
 await battle(gm).locator('[data-battle-open-scene]').filter({hasText:'Мост у мельницы'}).click();
 await field(gm).waitFor();await field(guest).waitFor({state:'hidden'});
 await battle(gm).getByRole('button',{name:'Начать бой',exact:true}).click();await field(guest).waitFor();
 await waitPosition(guest,heroID,['75%','66.6667%']);
 assert.equal(await battle(gm).locator('.battle-scene-turn select').nth(1).inputValue(),heroID);
 assert.ok(opponentName.length);
 // Fixture's party starts on hex 2,0 with mountains override.
 assert.equal(await gm.locator('[data-vtt-party]').getAttribute('data-vtt-party'),'2,0');
 await battle(gm).getByRole('button',{name:'К списку боёв',exact:true}).click();
 await battle(gm).locator('[data-battle-new-scene]').click();
 await battle(gm).getByLabel('Название боя',{exact:true}).fill('Вторая битва');
 await battle(gm).locator('[data-battle-board-source=blank]').click();
 await battle(gm).getByLabel('Клеток по горизонтали',{exact:true}).fill('9');
 await battle(gm).getByLabel('Клеток по вертикали',{exact:true}).fill('6');
 await battle(gm).getByRole('button',{name:'Создать поле',exact:true}).click();
 for(const p of [gm,guest,other]){
  const stage=p.locator('.battle-scene-stage[data-battle-blank]');
  await stage.waitFor();
  const drawn=await stage.evaluate(e=>({
   color:getComputedStyle(e).backgroundColor, ratio:e.clientWidth/e.clientHeight,
   raster:e.querySelector('.battle-scene-image').hasAttribute('src'),
   region:e.closest('[data-battle-open]')!=null
  }));
  assert.equal(drawn.color,'rgb(153, 144, 123)','exact mountain color');
  assert.ok(Math.abs(drawn.ratio-1.5)<.03,'native 9×6 field aspect');
  assert.equal(drawn.raster,false,'blank stage never creates an image source');
  assert.equal(drawn.region,true,'normal battle viewport remains active');
 }
 await battle(gm).getByRole('button',{name:'Герои',exact:true}).click();
 await dropCell(gm,battle(gm).locator('.battle-scene-source-list .battle-scene-source').filter({hasText:prettyName}).first(),.2,.2);
 const blankHero=await battle(gm).locator('[data-battle-participant]').filter({hasText:prettyName}).first().getAttribute('data-battle-participant');
 await token(guest,blankHero).waitFor();
 await token(guest,blankHero).tap();
 await tapCell(guest,.8,.7);
 await waitPosition(gm,blankHero,['77.7778%','66.6667%']);
 await battle(gm).getByRole('button',{name:'К списку боёв',exact:true}).click();
 await battle(gm).locator('[data-saved-battle-id]').nth(1).waitFor();
 assert.equal(await battle(gm).locator('[data-saved-battle-id]').count(),2);
 const gmTabs=gm.locator('[data-vtt-map-inspector] [role=tab]');
 assert.equal(await gmTabs.count(),6,'one shared map hierarchy plus Battle');
 assert.equal(await guest.locator('[data-vtt-map-inspector]').count(),0,'no private inspector on guest');
 await gm.locator('[data-vtt-map-detail=hex]').click();
 const partyHex=await gm.locator('[data-vtt-party]').getAttribute('data-vtt-party');
 assert.equal(partyHex,'2,0');
 await gm.locator('polygon.hex[data-hex-key="1,0"]').first().click();
 await gm.locator('[data-vtt-inspected-hex="1,0"]').waitFor({state:'attached'});
 assert.equal(await gm.locator('[data-vtt-party]').getAttribute('data-vtt-party'),partyHex);
 await gm.locator('[data-vtt-map-detail=battle]').click();
 assert.equal(await battle(gm).locator('[data-saved-battle-id]').count(),0,'adjacent location has its own list');
 await battle(gm).locator('[data-battle-new-scene]').click();
 await battle(gm).getByLabel('Название боя',{exact:true}).fill('Пещера');
 await battle(gm).locator('[data-battle-board-source=blank]').click();
 await battle(gm).getByLabel('Клеток по горизонтали',{exact:true}).fill('7');
 await battle(gm).getByLabel('Клеток по вертикали',{exact:true}).fill('5');
 await battle(gm).getByRole('button',{name:'Создать поле',exact:true}).click();
 await field(gm).waitFor();
 await battle(gm).getByRole('button',{name:'Начать бой',exact:true}).waitFor();await field(guest).waitFor({state:'hidden'});
 await battle(gm).getByRole('button',{name:'К списку боёв',exact:true}).click();
 const saved=battle(gm).locator('[data-saved-battle-id]');
 await saved.getByRole('button',{name:'Переименовать'}).click();
 await saved.getByLabel('Название боя',{exact:true}).fill('Ущелье');
 await saved.getByRole('button',{name:'Применить',exact:true}).click();
 await saved.getByRole('button',{name:'Ущелье',exact:true}).waitFor();
 gm.once('dialog',dialog=>dialog.dismiss());await saved.getByRole('button',{name:'Удалить',exact:true}).click();
 assert.equal(await saved.count(),1);
 gm.once('dialog',dialog=>dialog.accept());await saved.getByRole('button',{name:'Удалить',exact:true}).click();
 await saved.waitFor({state:'detached'});
 await gm.locator('[data-vtt-map-inspector]').getByRole('button',{name:'К отряду',exact:true}).click();
 assert.equal(await battle(gm).locator('[data-saved-battle-id]').count(),2,'remote operations did not alter party-hex scene list');
 // Mobile GM: inspect the map without moving the party; all six detail tabs fit/reach.
 const gmTouch=await gmContext.newCDPSession(gm);
 await gmTouch.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 async function gmTap(target){
  await target.scrollIntoViewIfNeeded();
  const b=await target.boundingBox();assert.ok(b);
  const x=Math.round(b.x+b.width/2),y=Math.round(b.y+b.height/2);
  assert.ok(await target.evaluate((e,{x,y})=>{const hit=document.elementFromPoint(x,y);return e===hit||e.contains(hit);},{x,y}),'visible touch target');
  await gmTouch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  await gmTouch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 }
 for(const width of [390,320]){
  await gm.setViewportSize({width,height:844});
  await gmTap(gm.locator('[data-vtt-map-detail=hex]'));
  assert.equal(await gm.locator('[data-vtt-map-detail=hex]').getAttribute('aria-selected'),'true');
  await gmTap(gm.locator('polygon.hex[data-hex-key="1,0"]').first());
  await gm.locator('[data-vtt-inspected-hex="1,0"]').waitFor({state:'attached'});
  assert.equal(await gm.locator('[data-vtt-party]').getAttribute('data-vtt-party'),partyHex);
  await gmTap(gm.locator('[data-vtt-map-detail=battle]'));
  assert.equal(await battle(gm).locator('[data-saved-battle-id]').count(),0);
  await gmTap(gm.locator('[data-vtt-map-inspector]').getByRole('button',{name:'К отряду',exact:true}));
  await battle(gm).locator('[data-saved-battle-id]').nth(1).waitFor();
  assert.equal(await battle(gm).locator('[data-saved-battle-id]').count(),2);
  assert.ok(await gm.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 await gmTouch.detach();
 if(process.env.BATTLE_SCREENSHOT_DIR)await gm.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/gm-inspector-mobile.png'});
 console.log('Battle: import, compendium drag, instance stats and chat, guest touch move/denial, two registered guests and annotations, pause/resume, biome-colored blank field.');
} catch (error) {if(process.env.BATTLE_SCREENSHOT_DIR){await gm.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/gm-fail.png'}).catch(()=>{});await guest.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/guest-fail.png'}).catch(()=>{});}throw error;} finally {
 await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));
}

