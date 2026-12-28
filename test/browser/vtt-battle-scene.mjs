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
const battle=p=>p.locator('#vtt-panel-battle .battle-scene-panel');
const field=p=>p.locator('.battle-scene-board .battle-scene-stage');
const tools=p=>p.locator('.battle-field-tools');
const row=(p,id)=>p.locator(`[data-battle-participant="${id}"]`);
const selected=(p,id)=>p.locator(`[data-battle-selected="${id}"]`);
const heroSourceFor=(p,prettyName)=>p.locator('[data-battle-hero-source]').getByRole('button',{name:prettyName,exact:true});
const token=(p,id)=>field(p).locator(`[data-battle-token="${id}"]`);
const getPosition=async(p,id)=>token(p,id).evaluate(el=>[el.style.left,el.style.top]);
const key=async(p,x,y)=>{
 const stage=field(p);
 await stage.waitFor();
 const box=await stage.boundingBox();
 return {x:Math.round(box.width*x),y:Math.round(box.height*y)};
};
async function tapCell(p,x,y){await field(p).tap({position:await key(p,x,y)});}
async function dragTouchToken(p,id,x,y){
 const cdp=await guestContext.newCDPSession(p);
 await token(p,id).waitFor({state:'visible'});
 const {start,end}=await field(p).evaluate((stage,{id,x,y})=>{const el=stage.querySelector('[data-battle-token="'+CSS.escape(id)+'"]');if(!el)throw Error('Live token missing');const src=el.getBoundingClientRect(),board=stage.getBoundingClientRect();return {start:{x:Math.round(src.x+src.width/2),y:Math.round(src.y+src.height/2)},end:{x:Math.round(board.x+board.width*x),y:Math.round(board.y+board.height*y)}};},{id,x,y});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
 for(let i=1;i<=12;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:Math.round(start.x+(end.x-start.x)*i/12),y:Math.round(start.y+(end.y-start.y)*i/12)}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
}
async function clickCell(p,x,y){await field(p).click({position:await key(p,x,y)});}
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
 await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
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
 await tab(gm,'world');
 assert.equal(await gm.locator('.map-viewport').count(),1);
 await gm.locator('[data-vtt-map-detail=world]').click();
 await gm.locator('#vtt-detail-world').waitFor();
 await gm.locator('[data-vtt-map-detail=region]').click();
 await gm.locator('#vtt-detail-region').waitFor();
 await gm.locator('[data-vtt-map-detail=hex]').click();
 await gm.locator('#vtt-detail-hex').getByText(/Горы/).waitFor();
 await gm.locator('[data-vtt-map-inspector] .gm-notes').getByText(/Exact note/).waitFor();
 assert.equal(await guest.getByText(/Exact note/).count(),0);
 await gm.locator('[data-vtt-map-detail=poi]').click();
 await gm.locator('#vtt-detail-poi .place-card').waitFor();
 await gm.locator('[data-vtt-map-detail=battles]').click();
 await gm.locator('[data-battle-world-index]').waitFor();
 await gm.locator('[data-battle-world-index] [data-battle-new-scene]').click();
 await gm.locator('[data-vtt-tab=battle][aria-selected=true]').waitFor();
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
 const settings=battle(gm).locator('.battle-scene-advanced');
 await settings.locator('summary').click();
 assert.equal(await settings.locator('details').count(),0,'field settings have no nested disclosures');
 assert.equal(await settings.locator('.battle-scene-setting-group form').count(),2,'grid and map replacement displayed directly');
 assert.ok(await settings.locator('.battle-scene-setting-group form').first().getByLabel('Клеток по горизонтали',{exact:true}).isVisible());
 assert.ok(await settings.locator('[data-battle-map-replace] input[type=file]').isVisible());
 await settings.locator('summary').click();
 await Promise.all([tab(guest,'battle'),tab(other,'battle')]);await Promise.all([field(guest).waitFor({state:'hidden'}),field(other).waitFor({state:'hidden'})]);
 // Independent product path: named opponent, no preparatory exposure to players.
 const bestiary=battle(gm).getByRole('button',{name:'Бестиарий Crows',exact:true});
 assert.match(await bestiary.innerText(),/Бестиарий/);
 await bestiary.click();
 const catalog=gm.locator('#vtt-panel-reference .battle-scene-panel');
 const monsterSearch=catalog.locator('input[type=search]');
 await monsterSearch.fill('Демон G');
 const demon=catalog.locator('button[data-battle-catalog-pick]').filter({hasText:'Демон G'});
 assert.equal(await demon.count(),1);
 await dropCell(gm,demon,.30,.30);
 const demonToken=field(gm).getByRole('button',{name:'Демон G',exact:true});await demonToken.waitFor();
 const demonId=await demonToken.getAttribute('data-battle-token');
 const demonBounds=await demonToken.boundingBox();
 // A 2×2 token preserves the internal cell at the grab point. For this
 // placement scenario deliberately grab the first occupied cell; the
 // dedicated large-drag test covers grabbing its far corner.
 await demonToken.dragTo(field(gm),{sourcePosition:{x:Math.round(demonBounds.width/4),y:Math.round(demonBounds.height/4)},targetPosition:await key(gm,.55,.42)});
 await waitPosition(gm,demonId,['50%','33.3333%']);
 await demonToken.click();
 const ability=selected(gm,demonId).locator('[data-battle-ability=blade]');
 await ability.waitFor();
 assert.match(await ability.innerText(),/ближняя 3 кл\./i);
 assert.match(await ability.innerText(),/Урон II 9 \/ III 16/);
 assert.match(await ability.innerText(),/Захват средней/);
 const modal=gm.locator('dialog.battle-ability-dialog');
 await ability.getByRole('button',{name:'Подробнее: Лезвие'}).click();
 await modal.waitFor();
 assert.match(await modal.innerText(),/Захват средней или меньшей цели, без лимита целей/);
 assert.equal(await gm.locator('#vtt-panel-chat .vtt-chat li').filter({hasText:/Демон G.*Лезвие/}).count(),0);
 await modal.getByRole('button',{name:'Закрыть'}).click();
 if(process.env.BATTLE_SCREENSHOT_DIR)await gm.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/ability-desktop.png'});
 await gm.setViewportSize({width:320,height:844});
 const compactAbilities=selected(gm,demonId).locator('.battle-ability-grid');
 await compactAbilities.waitFor();
 const geometry=await compactAbilities.evaluate(n=>({client:n.clientWidth,scroll:n.scrollWidth,rows:new Set([...n.children].map(c=>c.offsetTop)).size,buttons:[...n.querySelectorAll('button')].map(b=>[b.offsetWidth,b.offsetHeight])}));
 assert.equal(geometry.rows,1,JSON.stringify(geometry));
 assert.ok(geometry.scroll>geometry.client+1,JSON.stringify(geometry));
 assert.ok(geometry.buttons.every(([w,h])=>w>=44&&h>=44),JSON.stringify(geometry));
 const resourceBox=await selected(gm,demonId).locator('.battle-selected-resources').boundingBox(),abilityBox=await compactAbilities.boundingBox();
 assert.ok(abilityBox.y>=resourceBox.y+resourceBox.height-1||resourceBox.y>=abilityBox.y+abilityBox.height-1,JSON.stringify({resourceBox,abilityBox}));
 if(process.env.BATTLE_SCREENSHOT_DIR)await gm.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/ability-mobile.png'});
 const wheelStageBefore=await field(gm).boundingBox();
 const mobileCdp=await gmContext.newCDPSession(gm);
 await mobileCdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
 const touchX=Math.round(abilityBox.x+abilityBox.width*.85),touchY=Math.round(abilityBox.y+abilityBox.height*.5);
 await mobileCdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:touchX,y:touchY}]});
 for(let d=5;d<=85;d+=5){await mobileCdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:touchX-d,y:touchY}]});await gm.waitForTimeout(20);}
 await mobileCdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await gm.waitForTimeout(150);
 await mobileCdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});
 assert.ok(await compactAbilities.evaluate(n=>n.scrollLeft)>20,'native touch scroll reveals further abilities');
 assert.deepEqual(await field(gm).boundingBox(),wheelStageBefore,'ability scroll does not move or scale battlefield');
 await compactAbilities.evaluate(n=>n.scrollLeft=0);await mobileCdp.detach();
 await gm.mouse.move(Math.round(abilityBox.x+abilityBox.width*.5),Math.round(abilityBox.y+abilityBox.height*.55));
 await gm.mouse.wheel(0,100);await gm.waitForTimeout(100);
 assert.ok(await compactAbilities.evaluate(n=>n.scrollLeft)>20,'wheel scrolls abilities rather than zooming board');
 assert.deepEqual(await field(gm).boundingBox(),wheelStageBefore);
 await compactAbilities.evaluate(n=>n.scrollLeft=0);
 await gm.setViewportSize({width:1363,height:936});
 const privateAttack=selected(gm,demonId).getByRole('button',{name:'Лезвие',exact:true});
 assert.equal(await privateAttack.isEnabled(),true);
 assert.match(await selected(gm,demonId).locator('.battle-selected-head').getAttribute('title'),/Только мастер/);
 await privateAttack.click();
 assert.equal(await battle(gm).getByRole('button',{name:'Чат',exact:true}).count(),0,'no duplicate battle chat');
 await tab(gm,'chat');
 await gm.locator('#vtt-panel-chat .vtt-chat li').filter({hasText:/Демон G.*Лезвие/}).waitFor();
 await tab(gm,'battle');
 await tools(gm).locator('[data-battle-remove-selected]').click();
 await demonToken.waitFor({state:'detached'});
 await gm.locator('.battle-field-toolbar [data-battle-share]').click();await Promise.all([field(guest).waitFor(),field(other).waitFor()]);
 for(const p of [guest,other]){
  await tab(p,'chat');
  assert.equal(await p.locator('#vtt-panel-chat .vtt-chat li').filter({hasText:/Демон G|Лезвие/}).count(),0,'private prepared roll never disclosed after sharing');
  await tab(p,'battle');
 }
 // Clear catalogue search before the existing general catalogue placement test.
 await bestiary.click();await monsterSearch.fill('');await tab(gm,'battle');
 assert.equal(await battle(gm).locator('.battle-scene-turn').count(),0);
 const heroSource=heroSourceFor(gm,prettyName);
 await dropCell(gm,heroSource,0.2,0.2);
 const heroMember=gm.locator('[data-battle-participant][data-side=hero]').filter({has:gm.getByRole('button',{name:prettyName,exact:true})});
 await heroMember.waitFor();
 const heroID=await heroMember.getAttribute('data-battle-participant');
 await waitPosition(guest,heroID,['12.5%','16.6667%']);
 // World navigation must not pause or replace the shared battle.
 const battleHexLink=battle(gm).locator('[data-battle-hex-link="2,0"]');
 await battleHexLink.click();await gm.locator('[data-vtt-tab=world][aria-selected=true]').waitFor();
 assert.equal(await field(gm).isVisible(),false);assert.equal(await field(guest).isVisible(),true);
 await tab(guest,'world');assert.equal(await field(guest).isVisible(),false);
 await tab(guest,'battle');await waitPosition(guest,heroID,['12.5%','16.6667%']);
 await gm.locator('polygon.hex[data-hex-key="1,0"]').first().click();
 await gm.locator('[data-vtt-inspected-hex="1,0"]').waitFor({state:'attached'});
 assert.equal(await gm.locator('[data-battle-world-index] [data-saved-battle-id]').count(),0);
 await tab(gm,'battle');await waitPosition(gm,heroID,['12.5%','16.6667%']);
 assert.equal(await gm.locator('[data-battle-share]').getAttribute('aria-pressed'),'true');
 assert.equal(await battle(gm).locator('[data-battle-hex-link]').getAttribute('data-battle-hex-link'),'2,0');
 await battle(gm).locator('[data-battle-hex-link="2,0"]').click();
 await gm.locator('#vtt-detail-hex').getByText(/2\/0/).waitFor();
 await tab(gm,'battle');

 await battle(gm).getByRole('button',{name:'Бестиарий Crows',exact:true}).click();
 await gm.locator('#vtt-panel-reference .vtt-reference-panel[open] .battle-scene-source-list').waitFor();
 const first=gm.locator('#vtt-panel-reference .battle-scene-source-list button.battle-scene-source').first();
 const opponentName=(await first.innerText()).trim();
 await dropCell(gm,first,.50,.40);
 await field(gm).locator('[data-side=opponent]').first().waitFor();
 await dropCell(gm,first,.72,.40);
 await tab(gm,'battle');
 const opponents=gm.locator('[data-battle-participant][data-side=opponent]');
 await opponents.nth(1).waitFor();
 const removed=await opponents.first().getAttribute('data-battle-participant');
 await token(gm,removed).click();
 await tools(gm).locator('[data-battle-remove-selected]').click();
 await row(gm,removed).waitFor({state:'detached'});
 assert.equal(await opponents.count(),1);
 assert.equal(await opponents.first().locator('img').count(),1);
 const opponentID=await opponents.first().getAttribute('data-battle-participant');
 const before=await getPosition(guest,opponentID);
 await token(guest,opponentID).tap();
 await tapCell(guest,.7,.7);
 assert.deepEqual(await getPosition(gm,opponentID),before);
 await token(guest,heroID).tap();
 const preTapPosition=await getPosition(guest,heroID);
 await tapCell(guest,.8,.7);
 assert.deepEqual(await getPosition(gm,heroID),preTapPosition,'tap cannot teleport an existing token');
 await dragTouchToken(guest,heroID,.8,.7);
 await waitPosition(gm,heroID,['75%','66.6667%']);
 // The token artwork and selected outline are inset from cell boundaries.
 const inset=await token(gm,heroID).evaluate(node=>{
   const style=getComputedStyle(node),stage=node.closest('.battle-scene-stage'),r=node.getBoundingClientRect(),g=stage.getBoundingClientRect();
   const size=parseFloat(getComputedStyle(stage).getPropertyValue('--battle-size'));
   const left=g.left+parseFloat(node.style.left)/100*g.width,top=g.top+parseFloat(node.style.top)/100*g.height;
   return {left:r.left-left,top:r.top-top,right:left+size-r.right,bottom:top+size-r.bottom,radius:style.borderTopLeftRadius};
 });
 assert.ok([inset.left,inset.top,inset.right,inset.bottom].every(v=>v>.25),JSON.stringify(inset));
 assert.equal(inset.radius,'22%');

 assert.equal(await battle(guest).locator('.battle-scene-stats').count(),0);
 await guest.setViewportSize({width:320,height:844});
 await guest.waitForFunction(()=>{
  const e=document.querySelector('.battle-scene-stage'),r=e?.getBoundingClientRect();
  return r&&r.width>200&&r.left>=0&&r.right<=innerWidth+.5;
 });
 const narrow=await field(guest).boundingBox();
 assert.ok(narrow.width>200 && narrow.x>=0 && narrow.x+narrow.width<=320.5,JSON.stringify(narrow));
 const fitGM=await field(gm).boundingBox(),gmBeforePan=await getPosition(gm,heroID);
 await gm.mouse.move(fitGM.x+fitGM.width*.45,fitGM.y+fitGM.height*.5);
 await gm.mouse.wheel(0,-420);
 await gm.waitForFunction(()=>document.querySelector('.battle-scene-stage')?.dataset.battleZoomed==='true');
 const scrollAt=await gm.locator('.battle-scene-canvas').evaluate(e=>e.scrollLeft);
 const wb=await gm.locator('.battle-scene-canvas').boundingBox();
 await gm.mouse.move(wb.x+wb.width*.5,wb.y+wb.height*.52);
 await gm.mouse.down();
 await gm.mouse.move(wb.x+wb.width*.5-45,wb.y+wb.height*.52,{steps:10});
 await gm.mouse.up();
 assert.notEqual(await gm.locator('.battle-scene-canvas').evaluate(e=>e.scrollLeft),scrollAt,'background drag pans');
 assert.deepEqual(await getPosition(gm,heroID),gmBeforePan,'panning never moves selected hero');
 for(let i=0;i<5;i++)await gm.mouse.wheel(0,420);
 await gm.waitForFunction(()=>document.querySelector('.battle-scene-stage')?.dataset.battleZoomed==='false');
 const pinchClient=await guestContext.newCDPSession(guest);
 const pinchBox=await field(guest).boundingBox(),px=Math.round(pinchBox.x+pinchBox.width*.5),py=Math.round(pinchBox.y+pinchBox.height*.52);
 const points=(d)=>[{x:px-d,y:py,id:1},{x:px+d,y:py,id:2}];
 await pinchClient.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points(25)});
 for(let d=30;d<=65;d+=5)await pinchClient.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:points(d)});
 await pinchClient.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert.ok((await field(guest).boundingBox()).width>narrow.width*1.25,'real two-finger pinch zooms');
 assert.deepEqual(await getPosition(gm,heroID),gmBeforePan,'pinch never moves hero');
 await pinchClient.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points(65)});
 for(let d=60;d>=25;d-=5)await pinchClient.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:points(d)});
 await pinchClient.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert.ok(Math.abs((await field(guest).boundingBox()).width-narrow.width)<2,'reverse pinch restores fit');
 await pinchClient.detach();
 for(const p of [gm,guest]){
  assert.equal(await field(p).locator('.battle-scene-marks').evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
  assert.equal(await field(p).locator('.battle-scene-image').evaluate(e=>e.naturalWidth),800);
  assert.equal(await p.locator('.battle-scene-zoom').count(),0,'wheel/pinch replace on-field +/- and percentage');
 }
 if(process.env.BATTLE_SCREENSHOT_DIR){await gm.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/gm-live.png'});await guest.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/guest-live.png'});}
 // Opponent stats and one-click action live on selected participant, not on the guest sheet.
 await token(gm,opponentID).click();
 await selected(gm,opponentID).locator('[data-battle-edit-value=stamina]').click();
 await selected(gm,opponentID).locator('input[data-battle-edit-value=stamina]').fill('0');
 await selected(gm,opponentID).getByRole('button',{name:'Готово'}).click();
 await selected(gm,opponentID).locator('button[data-battle-edit-value=stamina]').filter({hasText:'0'}).waitFor();
 const attack=selected(gm,opponentID).locator('.battle-selected-actions button').first();
 const attackName=await attack.getAttribute('aria-label')??await attack.textContent();await attack.click();
 assert.equal(await battle(gm).getByRole('button',{name:'Чат',exact:true}).count(),0,'no duplicate battle chat');
 await tab(gm,'chat');
 await gm.locator('#vtt-panel-chat').getByText(new RegExp(attackName)).waitFor();
 await tab(gm,'battle');
 // Real mouse stroke by GM, then guest text using native touch with the workspace panel closed.
 await guest.locator('.side-panel-toggle').tap();
 await guest.locator('.map-card.is-panel-collapsed').waitFor();
 await tools(gm).locator('[data-battle-mark-tool=pencil]').click();
 const mapBounds=await field(gm).boundingBox();
 await gm.mouse.move(mapBounds.x+mapBounds.width*.15,mapBounds.y+mapBounds.height*.15);
 await gm.mouse.down();
 await gm.mouse.move(mapBounds.x+mapBounds.width*.38,mapBounds.y+mapBounds.height*.32,{steps:8});
 await gm.mouse.up();
 await Promise.all([field(other),field(guest)].map(f=>f.locator('.battle-scene-mark-stroke').waitFor()));
 // Relative zoom scales both physical thickness and outline, without altering geometry.
 const stroke=field(gm).locator('.battle-scene-mark-stroke').first();
 const strokeState=()=>stroke.evaluate(n=>({width:parseFloat(getComputedStyle(n).strokeWidth),path:n.getAttribute('d'),color:getComputedStyle(n).stroke}));
 const originalStroke=await strokeState();
 const halo=field(gm).locator('.battle-scene-mark-outline').first();
 const outline=()=>halo.evaluate(n=>parseFloat(getComputedStyle(n).strokeWidth));
 const originalOutline=await outline();
 const bounds=await field(gm).boundingBox();
 await gm.mouse.move(bounds.x+bounds.width*.5,bounds.y+bounds.height*.5);await gm.mouse.wheel(0,-420);
 await gm.waitForFunction(()=>document.querySelector('.battle-scene-stage')?.dataset.battleZoomed==='true');
 const magnifiedStroke=await strokeState();
 assert.ok(magnifiedStroke.width>originalStroke.width*1.1,'wheel magnifies pencil thickness');
 assert.ok(await outline()>originalOutline*1.1,'wheel magnifies contrast outline');
 assert.equal(magnifiedStroke.path,originalStroke.path);assert.equal(magnifiedStroke.color,originalStroke.color);
 for(let i=0;i<5;i++)await gm.mouse.wheel(0,420);
 await gm.waitForFunction(()=>document.querySelector('.battle-scene-stage')?.dataset.battleZoomed==='false');
 assert.deepEqual(await strokeState(),originalStroke);
 assert.equal(await outline(),originalOutline);
 // The same thickness contract follows real two-finger pinch on narrow guest.
 const strokeGuest=field(guest).locator('.battle-scene-mark-stroke').first();
 const guestWidth=()=>strokeGuest.evaluate(n=>parseFloat(getComputedStyle(n).strokeWidth));
 const baseGuestWidth=await guestWidth(),pinchTest=await guestContext.newCDPSession(guest);
 const pinchRect=await field(guest).boundingBox(),cx=Math.round(pinchRect.x+pinchRect.width*.5),cy=Math.round(pinchRect.y+pinchRect.height*.55);
 const fingers=d=>[{x:cx-d,y:cy,id:1},{x:cx+d,y:cy,id:2}];
 const paintFrame=()=>guest.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
 const pinchMove=async(from,to)=>{await pinchTest.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:fingers(from)});
   await paintFrame();
   for(let d=from+(to>from?5:-5);to>from?d<=to:d>=to;d+=to>from?5:-5){
     await pinchTest.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:fingers(d)});
     await paintFrame();
   }
   await pinchTest.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await paintFrame();};
 // The browser may publish its CSS geometry after CDP acknowledges the touch.
 // Wait for the identical numerical contract, not for a looser zoom proxy.
 const waitGuestWidth=(base,reverse)=>guest.waitForFunction(({base,reverse})=>{
   const n=document.querySelector('.battle-scene-board .battle-scene-stage .battle-scene-mark-stroke');
   if(!n?.isConnected)return false;const width=parseFloat(getComputedStyle(n).strokeWidth);
   return reverse?Math.abs(width-base)<.1:width>base*1.25;
 },{base,reverse},{timeout:5000});
 await pinchMove(25,65);await waitGuestWidth(baseGuestWidth,false);
 assert.ok(await guestWidth()>baseGuestWidth*1.25,'pinch magnifies pencil thickness');
 await pinchMove(65,25);await waitGuestWidth(baseGuestWidth,true);assert.ok(Math.abs(await guestWidth()-baseGuestWidth)<.1,'reverse pinch restores pencil thickness');
 await pinchTest.detach();
 // Ignore synthetic pointer clicks generated at the end of the pinch gesture.
 await guest.waitForTimeout(280);

 // The text editor lives directly on the map, never in the toolbar/panel.
 await tools(gm).locator('[data-battle-mark-tool=text]').click();
 await clickCell(gm,.15,.60);
 const gmText=field(gm).locator('[data-battle-mark-text]');
 await gmText.waitFor();assert.equal(await gmText.evaluate(n=>n===document.activeElement),true);
 await gmText.fill('Cancelled desktop draft');await gmText.press('Escape');
 await gmText.waitFor({state:'hidden'});
 assert.equal(await field(other).locator('.battle-scene-mark-text').count(),0);
 await clickCell(gm,.15,.60);await gmText.fill('Desktop note');await gmText.press('Enter');
 await field(other).locator('.battle-scene-mark-text').filter({hasText:'Desktop note'}).waitFor();
 await tools(gm).locator('[data-battle-mark-tool=select]').click();
 await field(gm).locator('.battle-scene-mark-text').filter({hasText:'Desktop note'}).click();
 assert.equal(await field(gm).locator('.battle-scene-mark-text.is-selected').count(),1);
 assert.equal(await field(other).locator('.battle-scene-mark-text').count(),1,'selection never deletes');
 await gm.keyboard.press('Delete');await field(other).locator('.battle-scene-mark-text').waitFor({state:'detached'});
 await tools(guest).locator('[data-battle-mark-tool=text]').tap();
 await tapCell(guest,.25,.25);
 const guestText=field(guest).locator('[data-battle-mark-text]');
 await guestText.waitFor();assert.equal(await guestText.evaluate(n=>n===document.activeElement),true);
 assert.equal(await tools(guest).locator('[data-battle-mark-text]').count(),0);
 await guestText.fill('Danger here');
 // A second tap elsewhere retains both the typed draft and its original placement.
 await guest.setViewportSize({width:320,height:480});
 assert.ok((await field(guest).boundingBox()).height>40,'map remains present with short mobile keyboard viewport');
 const entry=field(guest).locator('.battle-scene-map-text-editor');
 const draftEntryBefore=await entry.boundingBox();const draftMapBounds=await field(guest).boundingBox();
 assert.ok(draftEntryBefore.x>=draftMapBounds.x-1&&draftEntryBefore.x+draftEntryBefore.width<=draftMapBounds.x+draftMapBounds.width+1,'inline entry fits board width');
 await tapCell(guest,.95,.8);assert.equal(await guestText.inputValue(),'Danger here');
 assert.ok(Math.abs((await entry.boundingBox()).x-draftEntryBefore.x)<2,'draft anchor stays in place');
 assert.equal(await field(other).locator('.battle-scene-mark-text').count(),0,'blur/repeated tap does not submit');
 if(process.env.BATTLE_SCREENSHOT_DIR)await guest.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/guest-inline-keyboard.png'});
 await entry.locator('button[type=submit]').tap();
 await guest.setViewportSize({width:320,height:844});
 await field(other).locator('.battle-scene-mark-text').filter({hasText:'Danger here'}).waitFor();
 await field(gm).locator('.battle-scene-mark-text').filter({hasText:'Danger here'}).waitFor();
 const placedText=await field(gm).locator('.battle-scene-mark-text').filter({hasText:'Danger here'}).evaluate(node=>({x:Number(node.getAttribute('x')),y:Number(node.getAttribute('y')),w:node.ownerSVGElement.viewBox.baseVal.width,h:node.ownerSVGElement.viewBox.baseVal.height}));
 assert.ok(Math.abs(placedText.x/placedText.w-.25)<.02&&Math.abs(placedText.y/placedText.h-.25)<.02,'saved text retains original clicked map coordinate after keyboard resize/repeated tap');
 if(process.env.BATTLE_SCREENSHOT_DIR)await gm.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/gm-marked.png'});
 const colors=await field(gm).locator('.battle-scene-mark').evaluateAll(nodes=>nodes.map(n=>n.style.getPropertyValue('--battle-mark-color')));
 assert.equal(new Set(colors).size,2);
 assert.equal(await tools(other).locator('[data-battle-mark-delete]').count(),0);
 await tools(other).locator('[data-battle-mark-tool=select]').tap();
 assert.equal(await field(other).locator('.battle-scene-mark.is-erasable').count(),0,'foreign marks cannot be selected');
 await tools(guest).locator('[data-battle-mark-tool=select]').tap();
 await field(guest).locator('.battle-scene-mark-text').filter({hasText:'Danger here'}).tap();
 assert.equal(await field(guest).locator('.battle-scene-mark-text.is-selected').count(),1);
 assert.equal(await field(gm).locator('.battle-scene-mark-text').count(),1,'select first; only explicit trash deletes');
 await tools(guest).locator('[data-battle-mark-delete]').tap();
 await field(gm).locator('.battle-scene-mark-text').waitFor({state:'detached'});
 assert.equal(await field(gm).locator('.battle-scene-mark-stroke').count(),1);
 // Genuine mobile touch stroke, rather than synthetic pointer callbacks.
 await tools(guest).locator('[data-battle-mark-tool=pencil]').tap();
 const cdp=await guestContext.newCDPSession(guest);
 const touchBounds=await field(guest).boundingBox();
 const start={x:Math.round(touchBounds.x+touchBounds.width*.15),y:Math.round(touchBounds.y+touchBounds.height*.7)};
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
 for(let i=1;i<=5;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start.x+i*8,y:start.y-i*4}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await field(gm).locator('.battle-scene-mark-stroke').nth(1).waitFor();
 await cdp.detach();
 // Select the actual stroke using its geometric midpoint, then explicitly delete.
 const strokePoint=async(p)=>field(p).locator('.battle-scene-mark-hit').first().evaluate(path=>{
   const point=path.getPointAtLength(path.getTotalLength()/2).matrixTransform(path.getScreenCTM());return {x:point.x,y:point.y};
 });
 await tools(guest).locator('[data-battle-mark-tool=select]').tap();
 const touchStroke=await strokePoint(guest);await guest.touchscreen.tap(touchStroke.x,touchStroke.y);
 assert.equal(await field(guest).locator('.battle-scene-mark-stroke.is-selected').count(),1);
 assert.equal(await field(other).locator('.battle-scene-mark-stroke').count(),2);
 await tools(guest).locator('[data-battle-mark-delete]').tap();
 await field(other).locator('.battle-scene-mark-stroke').nth(1).waitFor({state:'detached'});
 await field(gm).locator('.battle-scene-mark-stroke').nth(1).waitFor({state:'detached'});
 await tools(gm).locator('[data-battle-mark-tool=select]').click();
 const clickStroke=await strokePoint(gm);await gm.mouse.click(clickStroke.x,clickStroke.y);
 await tools(gm).locator('[data-battle-mark-delete]').click();
 await field(other).locator('.battle-scene-mark-stroke').waitFor({state:'detached'});
 await tools(gm).locator('[data-battle-mark-tool=select]').click();
 await tools(guest).locator('[data-battle-mark-tool=select]').tap();
 assert.equal(await guest.locator('.map-card.is-panel-collapsed').count(),1,'all annotation actions leave guest panel closed');
 await guest.locator('.side-panel-toggle').tap();
 await battle(gm).getByRole('button',{name:'К списку боёв',exact:true}).click();
 await field(gm).waitFor({state:'hidden'});await field(guest).waitFor({state:'hidden'});
 await battle(gm).locator('[data-battle-open-scene]').filter({hasText:'Мост у мельницы'}).click();
 await field(gm).waitFor();await field(guest).waitFor({state:'hidden'});
 await gm.getByRole('button',{name:'Показать игрокам',exact:true}).click();await field(guest).waitFor();
 await waitPosition(guest,heroID,['75%','66.6667%']);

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
 await field(gm).waitFor();await field(guest).waitFor({state:'hidden'});
 await gm.locator('.battle-field-toolbar [data-battle-share]').click();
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
 const gmMobile=await gmContext.newCDPSession(gm);
 await gm.setViewportSize({width:320,height:844});
 await gmMobile.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 async function touchGM(loc,ratio={x:.5,y:.5}){
  await loc.scrollIntoViewIfNeeded();
  // A prior confirmed movement can still be releasing the busy state and
  // drawing the new dock/panel. Require the actual same physical hit to
  // settle before the one raw touch; never retry the touch itself.
  const deadline=Date.now()+20000;
  let point;
  do {
   point=await loc.evaluate((el,ratio)=>new Promise(resolve=>{
    let prior,frames=0;const expires=performance.now()+20000;
    const sample=()=>{
     if(!el.isConnected||el.disabled||performance.now()>=expires)return resolve(null);
     const r=el.getBoundingClientRect(),x=Math.round(r.x+r.width*ratio.x),y=Math.round(r.y+r.height*ratio.y);
     if(!el.contains(document.elementFromPoint(x,y)))return resolve(null);
     frames=prior?.x===x&&prior?.y===y?frames+1:1;prior={x,y};
     if(frames>=5)return resolve(prior);
     requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
   }),ratio);
   if(!point)await gm.evaluate(()=>new Promise(r=>requestAnimationFrame(r)));
  }while(!point&&Date.now()<deadline);
  assert.ok(point,'physical tap target settled');
  const {x,y}=point;
  assert.ok(await loc.evaluate((el,{x,y})=>!el.disabled&&el.contains(document.elementFromPoint(x,y)),{x,y}),'physical tap target not covered');
  await gmMobile.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  await gmMobile.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 }
 if(process.env.BATTLE_SCREENSHOT_DIR)await gm.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/gm-320-portraits.png'});
 async function dragGM(source,target,ratio){
  // The real viewport resize and touch emulation queue layout and a room
  // projection update. Capture one stable physical source and destination,
  // not two independent bounding boxes sampled during the resize.
  const selector=await source.evaluate(el=>el.dataset.battleToken?
   '[data-battle-token="'+CSS.escape(el.dataset.battleToken)+'"]':
   '[data-battle-hero-source="'+CSS.escape(el.closest('[data-battle-hero-source]').dataset.battleHeroSource)+'"] button');
  const points=await gm.waitForFunction(({selector,ratio})=>{
   const from=document.querySelector(selector),to=document.querySelector('.battle-scene-board .battle-scene-stage');
   if(!from||!to||from.disabled){delete window.__battleDragSample;return false;}
   const a=from.getBoundingClientRect(),b=to.getBoundingClientRect();
   const x0=Math.round(a.x+a.width/2),y0=Math.round(a.y+a.height/2);
   const x1=Math.round(b.x+b.width*ratio.x),y1=Math.round(b.y+b.height*ratio.y);
   if(!from.contains(document.elementFromPoint(x0,y0))||!to.contains(document.elementFromPoint(x1,y1))){
    delete window.__battleDragSample;return false;
   }
   const prior=window.__battleDragSample,frames=prior?.x0===x0&&prior?.y0===y0&&prior?.x1===x1&&prior?.y1===y1?prior.frames+1:1;
   window.__battleDragSample={x0,y0,x1,y1,frames};
   if(frames<5)return false;
   delete window.__battleDragSample;return{x0,y0,x1,y1};
  },{selector,ratio});
  const {x0,y0,x1,y1}=await points.jsonValue();
  assert.ok(await source.evaluate((el,{x0,y0})=>!el.disabled&&el.contains(document.elementFromPoint(x0,y0)),{x0,y0}),'physical drag source remains reachable');
  assert.ok(await target.evaluate((el,{x1,y1})=>el.contains(document.elementFromPoint(x1,y1)),{x1,y1}),'physical drag destination remains on the field');
  await gmMobile.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:Math.round(x0),y:Math.round(y0),id:1}]});
  for(let i=1;i<=12;i++)await gmMobile.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{
   x:Math.round(x0+(x1-x0)*i/12),y:Math.round(y0+(y1-y0)*i/12),id:1
  }]});
  await gmMobile.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 }
 await dragGM(heroSourceFor(gm,prettyName),field(gm),{x:.22,y:.22});
 const blankRow=gm.locator('[data-battle-participant][data-side=hero]').first();
 await blankRow.waitFor();const blankHero=await blankRow.getAttribute('data-battle-participant');
 await waitPosition(guest,blankHero,['11.1111%','16.6667%']);
 await dragGM(token(gm,blankHero),field(gm),{x:.4,y:.26});
 await waitPosition(guest,blankHero,['33.3333%','16.6667%']);
 const bestiaryButton=battle(gm).getByRole('button',{name:'Бестиарий Crows',exact:true});
 assert.equal(await bestiaryButton.innerText(),'Бестиарий');
 await touchGM(bestiaryButton);
 await gm.locator('[data-battle-catalog-hint]').getByText(/Перетащите существо/).waitFor();
 await touchGM(gm.locator('#vtt-panel-reference .battle-scene-source-list button.battle-scene-source').first());
 await touchGM(field(gm),{x:.55,y:.22});
 const blankMonster=field(gm).locator('[data-side=opponent]').first();
 await blankMonster.waitFor();
 await touchGM(blankMonster);
 assert.equal(await gm.locator('[role=tab][data-vtt-tab=reference]').getAttribute('aria-selected'),'true','token selection does not switch workspace tabs');
 const quickAttack=gm.locator('.battle-field-quick [data-battle-selected] .battle-selected-actions button').first();
 await quickAttack.waitFor();
 const physicalTarget=locator=>locator.evaluate(el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));});
 assert.ok(await physicalTarget(quickAttack),'first attack visible and clickable without scrolling');
 assert.ok(await physicalTarget(gm.locator('.battle-field-quick [data-battle-selected] button[data-battle-edit-value=stamina]')),'current health directly clickable after selecting token');
 assert.equal(await gm.locator('.battle-scene-zoom').count(),0);
 if(process.env.BATTLE_SCREENSHOT_DIR)await gm.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/gm-320-quick-actions.png'});
 // Closed, full-screen map: touch selection, attack and input, bestiary placement, removal.
 await touchGM(gm.locator('.side-panel-toggle'));
 await gm.locator('.map-card.is-panel-collapsed').waitFor();
 const quick=gm.locator('.battle-field-quick [data-battle-selected]');
 await quick.waitFor();
 assert.ok(await physicalTarget(quick.locator('.battle-selected-actions button').first()),'attack is available on field without opening panel');
 await touchGM(quick.locator('.battle-selected-actions button').first());
 await battle(gm).locator('[data-battle-status]').filter({hasText:'Результат действия в чате.'}).waitFor({state:'attached'});
 await touchGM(quick.locator('button[data-battle-edit-value=stamina]'));
 await quick.locator('input[data-battle-edit-value=stamina]').fill('0');
 await touchGM(quick.getByRole('button',{name:'Готово'}));
 await quick.locator('button[data-battle-edit-value=stamina]').filter({hasText:'0'}).waitFor();
 assert.equal(await gm.locator('.map-card.is-panel-collapsed').count(),1);
 if(process.env.BATTLE_SCREENSHOT_DIR)await gm.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/gm-320-closed-quick.png'});
 await touchGM(tools(gm).locator('[data-battle-field-catalog]'));
 const fieldPicker=tools(gm).locator('.battle-field-picker');
 await fieldPicker.locator('input[type=search]').fill('Демон G');
 await touchGM(fieldPicker.locator('button[data-battle-catalog-pick]').filter({hasText:'Демон G'}));
 await fieldPicker.waitFor({state:'hidden'});
 await touchGM(field(gm),{x:.86,y:.42});
 const newMonster=field(gm).getByRole('button',{name:'Демон G',exact:true});
 await newMonster.waitFor();await touchGM(newMonster);
 const del=tools(gm).locator('[data-battle-remove-selected]');
 assert.match(await del.getAttribute('class'),/crow-roster-icon-trash/,'removal is identified as a trash action, not closing the card');
 await touchGM(newMonster);await quick.waitFor({state:'hidden'});
 assert.equal(await newMonster.count(),1,'second touch deselects, does not remove');
 await touchGM(newMonster);await touchGM(del);
 await newMonster.waitFor({state:'detached'});
 assert.equal(await gm.locator('.map-card.is-panel-collapsed').count(),1);
 if(process.env.BATTLE_SCREENSHOT_DIR)await gm.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/gm-320-closed.png'});
 await touchGM(gm.locator('.side-panel-toggle'));

 await gmMobile.detach();
 await gm.setViewportSize({width:1363,height:936});
 await tab(gm,'battle');
 await token(guest,blankHero).waitFor();
 await token(guest,blankHero).tap();
 const preBlankTap=await getPosition(guest,blankHero);
 await tapCell(guest,.8,.7);
 assert.deepEqual(await getPosition(gm,blankHero),preBlankTap);
 await dragTouchToken(guest,blankHero,.8,.7);
 await waitPosition(gm,blankHero,['77.7778%','66.6667%']);
 await battle(gm).getByRole('button',{name:'К списку боёв',exact:true}).click();
 await battle(gm).locator('[data-saved-battle-id]').nth(1).waitFor();
 assert.equal(await battle(gm).locator('[data-saved-battle-id]').count(),2);
 await tab(gm,'world');
 const gmTabs=gm.locator('[data-vtt-map-inspector] [role=tab]');
 assert.equal(await gmTabs.count(),6,'world hierarchy includes dedicated Battles tab');
 assert.equal(await guest.locator('[data-vtt-map-inspector]').count(),0,'no private inspector on guest');
 await gm.locator('[data-vtt-map-detail=hex]').click();
 const partyHex=await gm.locator('[data-vtt-party]').getAttribute('data-vtt-party');
 assert.equal(partyHex,'2,0');
 await gm.locator('polygon.hex[data-hex-key="1,0"]').first().click();
 await gm.locator('[data-vtt-inspected-hex="1,0"]').waitFor({state:'attached'});
 assert.equal(await gm.locator('[data-vtt-party]').getAttribute('data-vtt-party'),partyHex);
 await gm.locator('[data-vtt-map-detail=battles]').click();
 await gm.locator('[data-battle-world-index]').waitFor();
 assert.equal(await gm.locator('[data-battle-world-index] [data-saved-battle-id]').count(),0,'adjacent location has its own list');
 await gm.locator('[data-battle-world-index] [data-battle-new-scene]').click();
 await gm.locator('[data-vtt-tab=battle][aria-selected=true]').waitFor();
 await battle(gm).getByLabel('Название боя',{exact:true}).fill('Пещера');
 await battle(gm).locator('[data-battle-board-source=blank]').click();
 await battle(gm).getByLabel('Клеток по горизонтали',{exact:true}).fill('7');
 await battle(gm).getByLabel('Клеток по вертикали',{exact:true}).fill('5');
 await battle(gm).getByRole('button',{name:'Создать поле',exact:true}).click();
 await field(gm).waitFor();
 await gm.getByRole('button',{name:'Показать игрокам',exact:true}).waitFor();await field(guest).waitFor({state:'hidden'});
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
 await tab(gm,'world');
 await gm.locator('polygon.hex[data-hex-key="2,0"]').first().click({position:{x:10,y:28}});
 await gm.locator('[data-vtt-map-detail=battles]').click();
 assert.equal(await gm.locator('[data-battle-world-index] [data-saved-battle-id]').count(),2,'remote operations did not alter party-hex scene list');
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
  await gmTap(gm.locator('[data-vtt-map-detail=battles]'));
  await gm.locator('[data-battle-world-index]').waitFor();
  assert.equal(await gm.locator('[data-battle-world-index] [data-saved-battle-id]').count(),0);
  await gmTap(gm.locator('polygon.hex[data-hex-key="2,0"]').first());
  await gmTap(gm.locator('[data-vtt-map-detail=battles]'));
  await gm.locator('[data-battle-world-index] [data-saved-battle-id]').nth(1).waitFor();
  assert.equal(await gm.locator('[data-battle-world-index] [data-saved-battle-id]').count(),2);
  assert.ok(await gm.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 await gmTouch.detach();
 if(process.env.BATTLE_SCREENSHOT_DIR)await gm.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/gm-inspector-mobile.png'});
 console.log('Battle: import, compendium drag, instance stats and chat, guest touch move/denial, two registered guests and annotations, pause/resume, biome-colored blank field.');
} catch (error) {if(process.env.BATTLE_SCREENSHOT_DIR){await gm.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/gm-fail.png'}).catch(()=>{});await guest.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/guest-fail.png'}).catch(()=>{});}throw error;} finally {
 await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));
}

