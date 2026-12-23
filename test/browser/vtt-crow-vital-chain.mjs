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
const guestContext=await browser.newContext({viewport:{width:390,height:650},hasTouch:true});
await Promise.all([gmContext,guestContext].map(c=>loopback.attach(c)));
const [gm,guest]=await Promise.all([gmContext,guestContext].map(c=>c.newPage()));
for(const page of [gm,guest])page.setDefaultTimeout(20000);
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`).click();
const battle=p=>p.locator(baseline?'#vtt-panel-world .battle-scene-panel':'#vtt-panel-battle .battle-scene-panel');
const field=p=>p.locator('.battle-scene-board .battle-scene-stage');
const quick=p=>p.locator('.battle-field-quick [data-battle-selected]');
const baseline=process.env.VITALS_BASELINE==='1';
const capture=async (page,name)=>process.env.BATTLE_SCREENSHOT_DIR&&page.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/'+name+'.png'});
const settle=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function measure(page){
 return field(page).evaluate(stage=>{
  const full=stage.getBoundingClientRect(),c=stage.parentElement.getBoundingClientRect();
  const r={left:Math.max(full.left,c.left),top:Math.max(full.top,c.top),right:Math.min(full.right,c.right),bottom:Math.min(full.bottom,c.bottom)};r.width=r.right-r.left;r.height=r.bottom-r.top;
  const overlays=[...document.querySelectorAll('.battle-field-quick .battle-selected-head,.battle-field-quick .battle-selected-resources,.battle-field-quick .battle-selected-actions')].filter(e=>e.getClientRects().length&&!e.hidden&&!e.classList.contains('battle-sr-only')&&getComputedStyle(e).visibility!=='hidden');
  let covered=0;
  // Rasterize the union of visible HUD bounding boxes over the actual stage.
  const rects=overlays.map(e=>e.getBoundingClientRect());
  for(let y=r.top+.5;y<r.bottom;y++)for(let x=r.left+.5;x<r.right;x++)if(rects.some(b=>x>=b.left&&x<b.right&&y>=b.top&&y<b.bottom))covered++;
  const token=stage.querySelector('[aria-pressed=true][data-battle-token]');
  const t=token?.getBoundingClientRect();
  const tokenTap=t?document.elementFromPoint(t.x+t.width/2,t.y+t.height/2)?.closest('[data-battle-token]')===token:null;
  const hud=document.querySelector('.battle-selected-resources[data-battle-hud-scale]'),a=document.querySelector('.battle-field-quick .battle-selected-actions'),rail=document.querySelector('.battle-scene-actor-strip');
  const ar=a?.getBoundingClientRect(),rr=rail?.getBoundingClientRect(),hr=hud?.getBoundingClientRect();
  return {hudScale:Number(hud?.dataset.battleHudScale)||null, hudWidth:hr?.width??0,tokenWidth:t?.width??0,actionOnRail:ar&&rr?ar.top>=rr.top-1&&ar.bottom<=rr.bottom+1:null,cell:parseFloat(stage.style.getPropertyValue('--battle-size')),width:r.width,height:r.height,covered,percent:Math.round(1000*covered/(r.width*r.height))/10,tokenTap};
 });
}
try{
 const origin=server.resolvedUrls.local[0],file=regionFixture();file.ui.crowsEnabled=true;
 await gm.goto(new URL('/?lang=ru',origin).href);
 await gm.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
 await gm.locator('input[type=file]').first().setInputFiles({name:'battle.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
 await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
 await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();
 await chooseVttStart(gm);await tab(gm,'settings');
 const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));invite.searchParams.set('lang','ru');
 await guest.goto(invite.href);await tab(guest,'characters');
 await guest.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
 await guest.locator('.crow-create-menu .crow-create-toggle').click();
 const [picker]=await Promise.all([guest.waitForEvent('filechooser'),guest.getByRole('button',{name:'Загрузить',exact:true}).click()]);
 const sword=crypto.randomUUID(),armor=crypto.randomUUID(),shield=crypto.randomUUID();
 const bundle={schema:'hexcrawl-crows-hero',version:1,edition:'PT3',hero:{name:'Мора',description:'Mobile vital fixture',crow:{edition:'PT3',version:1,stamina:7,maxStamina:7,mind:1,strength:1,agility:2,speed:5,handEntry1:sword,handEntry2:shield,slotEntry1:armor,armorEntry:armor,wound1:1,wound7:2}},items:[
 {id:sword,name:'Sword',quantity:1,gear:{width:1,stack:1,itemId:'crow-pt3-item-sword',catalogue:'Sword'}},
 {id:armor,name:'Light Armor',quantity:1,gear:{width:2,stack:1,itemId:'crow-pt3-item-light-armor',catalogue:'Light armor',defenseRemaining:3}},
 {id:shield,name:'Shield',quantity:1,gear:{width:1,stack:1,itemId:'crow-pt3-item-shield',catalogue:'Shield',defenseRemaining:2}}],pets:[],cargo:[]};
 await picker.setFiles({name:'vitals.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bundle))});
 await guest.getByRole('button',{name:'Мора',exact:true}).waitFor();await guest.locator('[data-section=sheet]').click();
 if(!baseline){
  const chain=guest.locator('[data-crow-vital-chain]:visible');await chain.waitFor();
  assert.match(await chain.locator('[data-crow-wounds]').innerText(),/2\s*\/\s*10/);
  assert.match(await chain.locator('[data-crow-armor-summary]').innerText(),/5\s*\/\s*10/);
  await guest.locator('[data-crow-field="crow.wound7"]').selectOption('0');
  await guest.waitForFunction(()=>/1\s*\/\s*10/.test(document.querySelector('[data-crow-wounds]')?.textContent??''));
  await guest.locator('[data-crow-field="crow.wound9"]').selectOption('3');
  await guest.waitForFunction(()=>/2\s*\/\s*10/.test(document.querySelector('[data-crow-wounds]')?.textContent??''));
 }
 await tab(gm,baseline?'world':'battle');if(baseline)await gm.locator('[data-vtt-map-detail=battle]').click();
 await battle(gm).locator('[data-battle-new-scene]').click();
 await battle(gm).locator('[data-battle-board-source=blank]').click();
 await battle(gm).getByLabel('Клеток по горизонтали',{exact:true}).fill('20');
 await battle(gm).getByLabel('Клеток по вертикали',{exact:true}).fill('15');
 await battle(gm).getByRole('button',{name:/^(Создать поле|Создать)$/}).click();await field(gm).waitFor();
 const heroSource=gm.locator('[data-battle-hero-source]').getByRole('button',{name:'Мора',exact:true});
 const board=await field(gm).boundingBox();
 await heroSource.dragTo(field(gm),{targetPosition:{x:board.width*.35,y:board.height*.35}});
 const token=field(gm).getByRole('button',{name:'Мора',exact:true});await token.waitFor();
 // Open the bestiary and add a large opponent with multiple abilities.
 await battle(gm).getByRole('button',{name:'Бестиарий Crows',exact:true}).click();
 const searchInput=gm.locator('#vtt-panel-reference .battle-scene-panel input[type=search]');await searchInput.fill('Демон G');
 const demon=gm.locator('#vtt-panel-reference .battle-scene-panel button[data-battle-catalog-pick]').filter({hasText:'Демон G'}).first();await demon.waitFor();
 await demon.dragTo(field(gm),{targetPosition:{x:board.width*.65,y:board.height*.5}});
 const monster=field(gm).getByRole('button',{name:'Демон G',exact:true});await monster.waitFor();
 await gm.setViewportSize({width:390,height:650});
 await tab(gm,baseline?'world':'battle');await settle(gm);
 if(await monster.getAttribute('aria-pressed')==='true')await monster.click();
 if(await token.getAttribute('aria-pressed')==='true')await token.click();
 await gm.mouse.move(0,0);await settle(gm);
 await quick(gm).waitFor({state:'hidden'});const empty=await measure(gm);await capture(gm,'vitals-board-empty');
 await token.click();await quick(gm).waitFor();await settle(gm);const hero=await measure(gm);await capture(gm,'vitals-board-hero');
 assert.equal(hero.cell,empty.cell);assert.equal(hero.tokenTap,true);
 if(!baseline){
  const chain=quick(gm).locator('.battle-vital-chain');
  assert.deepEqual(await chain.locator('[data-crow-vital-icon]').evaluateAll(nodes=>nodes.map(n=>n.dataset.crowVitalIcon)),['armor','stamina','wounds']);
  assert.match(await chain.locator('[data-battle-vital=wounds]').innerText(),/2\s*\/\s*10/);
  assert.match(await chain.locator('[data-battle-vital=armor]').innerText(),/5\s*\/\s*10/);
  assert.equal(await chain.locator('.crow-vital-arrow').count(),2);
  assert.equal(await chain.locator('[data-crow-vital-icon=stamina]').getAttribute('title'),'Выносливость');
  assert.equal(hero.actionOnRail,true,'actions are on portrait dock outside the field');
  const remove=gm.locator('.battle-field-toolbar [data-battle-remove-selected]');await remove.waitFor();assert.equal(await quick(gm).getByRole('button',{name:/Убрать из участников боя/}).count(),0);
  const armorTotal=chain.locator('[data-battle-vital=armor] button');
  await armorTotal.click();
  const armorPiece=chain.locator('.battle-defense-pieces').getByRole('button',{name:'Лёгкая броня',exact:true});await armorPiece.click();
  let edit=chain.locator('.battle-defense-pieces input[data-battle-edit-value]');
  await edit.fill('4');await edit.press('Enter');
  await gm.waitForFunction(()=>document.querySelector('[data-battle-vital=armor] button')?.textContent==='6');
  await armorTotal.click();
  await tab(guest,'characters');
  await guest.waitForFunction(()=>/6\s*\/\s*10/.test(document.querySelector('[data-crow-armor-summary]')?.textContent??''));

 }

 console.log('VITALS_HERO',JSON.stringify({empty,hero}));
 if(!baseline){
  const center=await token.boundingBox();await gm.mouse.move(center.x+center.width/2,center.y+center.height/2);
  for(let i=0;i<5;i++){await gm.mouse.wheel(0,-120);await settle(gm);}
  const zoomed=await measure(gm);await capture(gm,'vitals-board-hero-zoom');
  assert.ok(zoomed.cell>hero.cell*1.9&&zoomed.hudScale>hero.hudScale&&zoomed.hudWidth>hero.hudWidth,JSON.stringify(zoomed));
  assert.equal(zoomed.actionOnRail,true);
  for(let i=0;i<5;i++){await gm.mouse.wheel(0,120);await settle(gm);}
  const restored=await measure(gm);assert.ok(Math.abs(restored.cell-hero.cell)<.1&&Math.abs(restored.hudWidth-hero.hudWidth)<1,JSON.stringify(restored));
  console.log('VITALS_ZOOM',JSON.stringify({hero,zoomed,restored}));
 }
 try{await monster.click({timeout:baseline?1200:20000});}
 catch(error){if(!baseline)throw error;console.log('BASELINE_ADJACENT_TARGET_BLOCKED',true);await token.click();await monster.click();}
 await settle(gm);const multi=await measure(gm);await capture(gm,'vitals-board-monster');
 assert.ok(Math.abs(multi.cell-empty.cell)<.1);assert.equal(multi.tokenTap,true);
 console.log('VITALS_MOBILE',JSON.stringify({empty,hero,multi}));
 // No action or resource change was attributed to another participant.
 if(!baseline){
  assert.ok(hero.percent<12&&multi.percent<12,JSON.stringify({hero,multi}));
  assert.equal(multi.actionOnRail,true);assert.equal(await quick(gm).locator('[data-battle-vital=armor]').count(),0,'unarmored monster omits shield');
  const actions=quick(gm).locator('.battle-ability-grid');
  assert.ok(await actions.evaluate(n=>n.scrollWidth>n.clientWidth+1));
  await tab(guest,'characters');
  await guest.locator('.crow-create-menu .crow-create-toggle').click();
  const [unarmoredPicker]=await Promise.all([guest.waitForEvent('filechooser'),guest.getByRole('button',{name:'Загрузить',exact:true}).click()]);
  const spare=crypto.randomUUID();
  const bare={...bundle,hero:{...bundle.hero,name:'Без брони',crow:{edition:'PT3',version:1,stamina:5,maxStamina:5,mind:1,strength:1,agility:2,speed:5,handEntry1:spare}},items:[{...bundle.items[0],id:spare}]};
  await unarmoredPicker.setFiles({name:'bare.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bare))});
  const bareSource=gm.locator('[data-battle-hero-source]').getByRole('button',{name:'Без брони',exact:true});await bareSource.waitFor();
  const area=await field(gm).boundingBox();await bareSource.dragTo(field(gm),{targetPosition:{x:area.width*.25,y:area.height*.65}});
  const bareToken=field(gm).getByRole('button',{name:'Без брони',exact:true});await bareToken.waitFor();await bareToken.click();
  const bareHUD=quick(gm).locator('.battle-vital-chain');await bareHUD.waitFor();
  assert.deepEqual(await bareHUD.locator('[data-crow-vital-icon]').evaluateAll(nodes=>nodes.map(n=>n.dataset.crowVitalIcon)),['stamina','wounds']);
  assert.equal(await bareHUD.locator('.crow-vital-arrow').count(),1);
  assert.equal(await bareHUD.locator('[data-battle-vital=armor]').count(),0);
  console.log('Unarmored hero and monster omit armor; stamina and wounds remain.');
 }
}catch(error){await capture(gm,'vitals-board-fail');await capture(guest,'vitals-guest-fail');throw error;}finally{await browser.close();await new Promise(r=>server.httpServer.close(r))}
