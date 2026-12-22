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
const allAttackRows=p=>p.locator('#vtt-panel-chat .vtt-chat li').filter({hasText:/Мира атакует ножом/i});
const privateRows=p=>allAttackRows(p).filter({hasText:'Только мне'});
const token=(p,id)=>field(p).locator(`[data-battle-token="${id}"]`);
const key=async(p,x,y)=>{
 const stage=field(p);
 await stage.waitFor();
 const box=await stage.boundingBox();
 return {x:Math.round(box.width*x),y:Math.round(box.height*y)};
};
async function dropCell(p,source,x,y){
 await source.dragTo(field(p),{targetPosition:await key(p,x,y)});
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
 invite.searchParams.set('lang','ru');
 await Promise.all([guest.goto(invite.href),other.goto(invite.href)]);
 await Promise.all([tab(guest,'characters'),tab(other,'characters')]);
 for(const p of [guest,other])await p.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
 const menu=guest.locator('.crow-create-menu');
 await menu.locator('.crow-create-toggle').click();
 const [picker]=await Promise.all([guest.waitForEvent('filechooser'),guest.getByRole('button',{name:'Загрузить',exact:true}).click()]);
 const knife=crypto.randomUUID();
 const bundle={schema:'hexcrawl-crows-hero',version:1,edition:'PT3',
  hero:{name:'Мира',description:'Private card fixture',crow:{edition:'PT3',version:1,stamina:2,maxStamina:7,mind:1,strength:1,agility:2,
    speed:5,handEntry1:knife}},
  items:[{id:knife,name:'Knife',quantity:1,gear:{width:1,stack:1,catalogue:'Knife'}}],pets:[],cargo:[]};
 await picker.setFiles({name:'quick-actions.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bundle))});
 await guest.getByRole('button',{name:'Мира',exact:true}).waitFor();
 await guest.locator('[data-section=sheet]').click();
 await guest.locator('[data-crow-place="hand:1"]').locator('..').getByRole('button',{name:/^Бросок атаки в чат/}).first().waitFor();
 await tab(gm,'hexcrawl');
 await gm.locator('[data-vtt-map-detail=battle]').click();
 await battle(gm).locator('[data-battle-new-scene]').click();
 const name=battle(gm).getByLabel('Название боя',{exact:true});if(await name.isVisible())await name.fill('Брод');
 await battle(gm).locator('[data-battle-board-source=blank]').click();
 await battle(gm).getByLabel('Клеток по горизонтали',{exact:true}).fill('8');
 await battle(gm).getByLabel('Клеток по вертикали',{exact:true}).fill('24');
 await battle(gm).getByRole('button',{name:/^(Создать поле|Создать)$/}).click();
 await field(gm).waitFor();
 const heroSource=gm.locator('[data-battle-hero-source]').getByRole('button',{name:'Мира',exact:true});
 await dropCell(gm,heroSource,0.4,0.3);
 const heroToken=field(gm).locator('[data-battle-token][aria-label=Мира]');await heroToken.waitFor();
 const heroID=await heroToken.getAttribute('data-battle-token');
 await Promise.all([tab(guest,'hexcrawl'),tab(other,'hexcrawl')]);
 assert.equal(await gm.locator('.battle-field-toolbar [data-battle-share]').getAttribute('aria-pressed'),'false');
 assert.equal(await field(guest).isVisible(),false,'private board not shown on creation');
 assert.equal(await field(other).isVisible(),false);
 // A GM can rehearse her own placed hero's action, privately, before sharing.
 const desktopBefore=await field(gm).boundingBox();
 await heroToken.hover();
 await gm.locator('.battle-field-quick .battle-selected-resources').waitFor();
 const desktopHover=await field(gm).boundingBox();
 assert.deepEqual(desktopHover,desktopBefore,'hover preserves map camera');
 // Click the editable resource itself from hover, without opening another panel.
 await gm.locator('.battle-field-quick button[data-battle-edit-value=hero-stamina]').click();
 const hoverInput=gm.locator('.battle-field-quick input[data-battle-edit-value=hero-stamina]');
 assert.equal(await hoverInput.inputValue(),'2');await hoverInput.press('Escape');
 await heroToken.click(); // deselect after edit
 await heroToken.click();
 const desktopSelected=await field(gm).boundingBox();
 assert.deepEqual(desktopSelected,desktopBefore,'desktop selection preserves map camera');
 const privateAttack=gm.locator('.battle-field-quick [data-battle-selected]').getByRole('button',{name:/^Атака:.*нож.*вблизи/i});
 await privateAttack.waitFor();
 assert.equal(await privateAttack.isEnabled(),true,'GM private preparation must not disable a held knife');
 await privateAttack.click();
 await battle(gm).locator('[data-battle-status]').filter({hasText:'Результат в чате мастера.'}).waitFor();
 await gm.locator('.side-panel-toggle').click();
 await gm.locator('.map-card.is-panel-collapsed').waitFor();
 const privateClosed=gm.locator('.battle-field-quick [data-battle-selected]').getByRole('button',{name:/^Атака:.*нож.*вблизи/i});
 assert.ok(await privateClosed.isEnabled(),'GM private action is enabled with panel closed');
 await privateClosed.click();
 await battle(gm).locator('[data-battle-status]').filter({hasText:'Результат в чате мастера.'}).waitFor({state:'attached'});
 await gm.locator('.side-panel-toggle').click();
 for(const p of [gm,guest,other])await tab(p,'chat');
 await privateRows(gm).nth(1).waitFor();
 for(const p of [guest,other])assert.equal(await allAttackRows(p).count(),0,'private activation must not reach guests');
 await Promise.all([tab(gm,'hexcrawl'),tab(guest,'hexcrawl'),tab(other,'hexcrawl')]);
 assert.equal(await field(guest).isVisible(),false);assert.equal(await field(other).isVisible(),false);
 const share=gm.locator('.battle-field-toolbar [data-battle-share]');
 assert.equal(await gm.locator('.battle-field-toolbar').getByRole('button',{name:'Чат',exact:true}).count(),0);
 assert.match(await share.innerText(),/Показать игрокам/,'share action must be discoverable');
 await share.click();
 await gm.locator('[data-battle-share][aria-pressed=true]').waitFor();console.log('Shared confirmation');
 for(const [i,p] of [guest,other].entries()){await tab(p,'hexcrawl');await token(p,heroID).waitFor();console.log('Guest sees board',i);}
 await token(other,heroID).tap();
 assert.equal(await other.locator('.battle-field-quick').getByRole('button',{name:/^(Атака|Выносливость)/}).count(),0);
 await token(guest,heroID).tap();
 if(await token(gm,heroID).getAttribute('aria-pressed')!=='true')await token(gm,heroID).click();
 const quick=p=>p.locator('.battle-field-quick [data-battle-selected]');
 const stamina=p=>quick(p).locator('button[data-battle-edit-value=hero-stamina]');
 const attack=p=>quick(p).getByRole('button',{name:/^Атака:.*нож.*вблизи/i});
 for(const p of [gm,guest])await attack(p).waitFor();
 async function edit(p,value){
  await stamina(p).click();
  const field=quick(p).locator('input[data-battle-edit-value=hero-stamina]');await field.fill(String(value));await field.press('Enter');
 }
 async function waitStamina(value){
  for(const p of [gm,guest])await p.waitForFunction(value=>document.querySelector('button[data-battle-edit-value=hero-stamina]')?.textContent===String(value),value);
 }
 await edit(gm,4);await waitStamina(4);
 await edit(guest,6);await waitStamina(6);
 assert.equal(await stamina(other).count(),0,'unassigned guest never receives quick controls');
 await attack(gm).click(); await attack(guest).click();
 for(const p of [gm,guest,other])await tab(p,'chat');
 const rows=p=>allAttackRows(p).filter({hasNotText:'Только мне'});
 for(const p of [gm,guest,other])await rows(p).nth(1).waitFor();
 const exact=await rows(gm).allTextContents();
 assert.equal(exact.length,2);
 const keys=await rows(gm).evaluateAll(list=>list.map(row=>row.dataset.chatScrollKey));
 assert.equal(new Set(keys).size,2,'two independent and unique dice events');
 for(const text of exact){
   assert.match(text,/Дальность: 1 кл\./);
   const matched=text.match(/2d10\+2: (\d+), (\d+) = (\d+)/);assert.ok(matched,text);
   const [,a,b,total]=matched.map(Number);assert.equal(total,a+b+2);
   const raw=a+b;
   const tier=raw<=3?1:raw>=19?3:total<=11?1:total<=16?2:3;
   assert.match(text,new RegExp('Ступень '+tier));
   if(tier===1)assert.match(text,/Промах/);else assert.match(text,new RegExp('Урон: '+(tier===2?4:6)));
 }
 console.log('Exact results',exact);
 assert.equal(await privateRows(gm).count(),2);
 for(const p of [guest,other])assert.equal(await privateRows(p).count(),0);
 for(const p of [guest,other])assert.deepEqual((await rows(p).allTextContents()).map(s=>s.slice(s.indexOf('Мира атакует'))),exact.map(s=>s.slice(s.indexOf('Мира атакует'))));
 for(const p of [gm,guest]){await tab(p,'characters');if(p===gm)await gm.locator('.crow-hero-tabs').getByRole('button',{name:'Мира',exact:true}).click();if(!await p.locator('.crow-play-header').isVisible())await p.locator('[data-section=sheet]').click();await p.waitForFunction(()=>document.querySelector('[data-crow-field="crow.stamina"]')?.value==='6');}
 for(const p of [gm,guest,other])await tab(p,'hexcrawl');
 if(process.env.BATTLE_SCREENSHOT_DIR)await gm.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/quick-gm.png'});
 await gm.setViewportSize({width:320,height:844});
 assert.equal(await gm.locator('.battle-scene-zoom').count(),0,'no redundant battlefield zoom controls');
 if(process.env.BATTLE_SCREENSHOT_DIR)await gm.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/quick-gm-320.png'});

 if(process.env.BATTLE_SCREENSHOT_DIR)await guest.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/quick-guest.png'});
 // Assigned hero's actions and editable stamina are reachable directly from the field while the workspace rail is closed.
 const fieldQuick=p=>p.locator('.battle-field-quick [data-battle-selected]');
 for(const p of [gm,guest,other]){
  await p.locator('.side-panel-toggle').click();await p.locator('.map-card.is-panel-collapsed').waitFor();
  // Selection toggles; ensure selected via physical token click/tap.
  const t=token(p,heroID);if(await t.getAttribute('aria-pressed')!=='true')await t.click();
  await fieldQuick(p).waitFor();
  const geometry=()=>field(p).evaluate(e=>({width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height,cell:parseFloat(e.style.getPropertyValue('--battle-size'))}));
  const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  await settle();const selected=await geometry(); const chip=p.locator('.battle-field-quick .battle-selected-resources'); if(p!==other){const a=await chip.boundingBox(),b=await t.boundingBox(); assert.ok(a.y+a.height<=b.y+0.5,'resource chips above token');}
  await t.click();await p.mouse.move(0,0);await fieldQuick(p).waitFor({state:'hidden'});await settle();const deselected=await geometry();
  console.log('Selection dimensions',await p.evaluate(()=>innerWidth),selected,deselected);
  assert.ok(Math.abs(selected.cell-deselected.cell)<0.01,'selection does not resize grid cells');
  assert.ok(Math.abs(selected.width-deselected.width)<0.1&&Math.abs(selected.height-deselected.height)<0.1,'selection does not resize physical map');
  await t.click();await fieldQuick(p).waitFor();
 }
 assert.equal(await fieldQuick(other).locator('[data-battle-edit-value],.battle-selected-actions button').count(),0,'closed panel never exposes another player’s hero controls');
 const activeGuest=fieldQuick(guest);
 await guest.setViewportSize({width:768,height:1024});
 assert.ok(await activeGuest.getByRole('button',{name:/^Атака:.*нож.*вблизи/i}).isVisible(),'tablet closed side retains abilities');
 await guest.setViewportSize({width:390,height:844});
 await activeGuest.locator('button[data-battle-edit-value=hero-stamina]').tap();
 await activeGuest.locator('input[data-battle-edit-value=hero-stamina]').fill('5');
 await activeGuest.getByRole('button',{name:'Применить',exact:true}).tap();
 for(const p of [guest,gm])await fieldQuick(p).locator('button[data-battle-edit-value=hero-stamina]').filter({hasText:'5'}).waitFor();
 await activeGuest.getByRole('button',{name:/^Атака:.*нож.*вблизи/i}).tap();
 for(const p of [gm,guest,other])assert.equal(await p.locator('.map-card.is-panel-collapsed').count(),1);
 for(const p of [gm,guest,other]){await p.locator('.side-panel-toggle').click();await tab(p,'chat');await rows(p).nth(2).waitFor();}
 assert.equal(await privateRows(gm).count(),2);
 for(const p of [guest,other])assert.equal(await allAttackRows(p).count(),3,'sharing and subsequent attacks never expose private rolls');

 console.log('Selected Crows token master + controller quick stamina persisted 2 → 4 → 6; assigned attacks each delivered one exact chat effect to every participant, third guest controls hidden.');
} catch(error){for(const [i,p] of [gm,guest,other].entries()){if(process.env.BATTLE_SCREENSHOT_DIR)await p.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/quick-fail-'+i+'.png'}).catch(()=>{});console.error(i,await p.locator('.battle-scene-panel').allTextContents(),await p.locator('.battle-scene-stage').count(),await p.locator('[data-battle-token]').count(),(await p.locator('#vtt-panel-chat .vtt-chat li').allTextContents()).slice(-6));}throw error;}
finally {await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));}
