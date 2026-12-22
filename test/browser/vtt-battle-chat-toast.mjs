import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback=createVttLoopbackFixture();
const gmContext=await browser.newContext({viewport:{width:1363,height:936},hasTouch:true});
const guestContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
const otherContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
await Promise.all([gmContext,guestContext,otherContext].map(context=>loopback.attach(context)));
const [gm,guest,other]=await Promise.all([gmContext,guestContext,otherContext].map(context=>context.newPage()));
for(const page of [gm,guest,other])page.setDefaultTimeout(20000);
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`).click();
const battle=p=>p.locator('#vtt-panel-hexcrawl .battle-scene-panel');
const field=p=>p.locator('.battle-scene-board .battle-scene-stage');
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
 await battle(gm).getByLabel('Клеток по вертикали',{exact:true}).fill('6');
 await battle(gm).getByRole('button',{name:/^(Создать поле|Создать)$/}).click();
 await field(gm).waitFor();
 const heroSource=gm.locator('[data-battle-hero-source]').getByRole('button',{name:'Мира',exact:true});
 await dropCell(gm,heroSource,0.35,0.60);
 const heroToken=field(gm).locator('[data-battle-token][aria-label=Мира]');await heroToken.waitFor();
 const heroID=await heroToken.getAttribute('data-battle-token');

 const baseline=process.env.VTT_TOAST_BASELINE==='1';
 const toast=p=>p.locator('[data-battle-chat-toast]');
 const closePanel=async p=>{if(await p.locator('.side-panel-toggle').getAttribute('aria-expanded')==='true')await p.locator('.side-panel-toggle').tap();
  await p.locator('.side-panel-toggle[aria-expanded=false]').waitFor();};
 const openPanel=async p=>{if(await p.locator('.side-panel-toggle').getAttribute('aria-expanded')==='false')await p.locator('.side-panel-toggle').tap();};
 const assertClosed=async p=>assert.equal(await p.locator('.side-panel-toggle').getAttribute('aria-expanded'),'false');
 async function readyChat(p){await p.waitForFunction(()=>{
  const b=document.querySelector('#vtt-panel-chat [data-message] button');return b&& !b.disabled;
 });}
 const quick=p=>p.locator('.battle-field-quick [data-battle-selected]');
 await Promise.all([gm,guest,other].map(readyChat));
 // The private setup is a real battle: only the master can see this action.
 const bestiary=battle(gm).getByRole('button',{name:'Бестиарий Crows',exact:true});
 await bestiary.click();
 const catalog=gm.locator('#vtt-panel-reference .battle-scene-panel');
 await catalog.locator('input[type=search]').fill('Демон G');
 await dropCell(gm,catalog.locator('button[data-battle-catalog-pick]').filter({hasText:'Демон G'}),.65,.65);
 const demon=field(gm).getByRole('button',{name:'Демон G',exact:true});await demon.waitFor();
 await tab(gm,'hexcrawl');
 if(!baseline){await gm.setViewportSize({width:320,height:844});await closePanel(gm);}
 await demon.tap();
 const privateAttack=quick(gm).getByRole('button',{name:'Лезвие',exact:true});await privateAttack.waitFor();
 const cameraBefore=await field(gm).boundingBox();
 await privateAttack.tap();
 await toast(gm).filter({hasText:/Демон G.*Лезвие.*Только мне/}).waitFor();
 if(!baseline){
  await assertClosed(gm);
  const notice=await toast(gm).boundingBox();
  assert.ok(notice);
  for(const row of await quick(gm).locator('.battle-selected-head:visible,.battle-selected-resources:visible,.battle-selected-actions:visible').all()){
   const rect=await row.boundingBox();
   assert.ok(rect&&rect.y>=notice.y+notice.height-1,'private notice does not cover token controls');
  }
  assert.deepEqual(await field(gm).boundingBox(),cameraBefore,'notice does not change the battlefield camera');
 }
 assert.equal(await toast(guest).count(),0);assert.equal(await toast(other).count(),0);
 if(process.env.BATTLE_SCREENSHOT_DIR)await gm.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/private-toast.png'});
 // The affordance (not the whole text card) is clickable; the chat retains all dice details.
 await toast(gm).getByRole('button',{name:/Открыть чат/}).tap();
 await gm.locator('#vtt-panel-chat:not([hidden]) .vtt-chat li').filter({hasText:/Демон G.*Лезвие/}).waitFor();
 assert.equal(await toast(gm).count(),0);
 await openPanel(gm);await tab(gm,'hexcrawl');
 await gm.locator('[data-battle-share]:visible').first().tap();
 await Promise.all([tab(guest,'hexcrawl'),tab(other,'hexcrawl')]);
 for(const p of [guest,other])await token(p,heroID).waitFor();
 for(const p of [guest,other]){await readyChat(p);assert.equal(await toast(p).count(),0);}
 // The shared field is now usable on touch screens with closed side panels.
 if(!baseline)await closePanel(gm);
 for(const p of [guest,other]){if(!baseline||p===other)await closePanel(p);}
 await token(gm,heroID).tap();await token(guest,heroID).tap();
 const attack=p=>quick(p).getByRole('button',{name:/^Атака:.*нож.*вблизи/i});
 for(const p of [gm,guest])await attack(p).waitFor();
 if(!baseline){await assertClosed(gm);await assertClosed(guest);}
 await attack(gm).tap();
 for(const p of [gm,guest,other])await toast(p).filter({hasText:/Мира атакует ножом.*Ступень/}).waitFor();
 const first=await toast(gm).locator('.battle-chat-notice-text').textContent();
 assert.ok(first&&/Урон:|Промах/.test(first));
 const box=await toast(other).boundingBox();assert.ok(box&&box.width<=390&&box.height<120);
 assert.ok(await toast(other).locator('.battle-chat-notice-text').evaluate(el=>{
  const box=el.getBoundingClientRect();return !el.closest('[data-battle-chat-toast]').contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));
 }),'preview text must not intercept field taps');
 if(!baseline){
  const toolBox=await gm.locator('.battle-field-tools').boundingBox(),noticeBox=await toast(gm).boundingBox(),actionBox=await gm.locator('.battle-field-quick .battle-selected-actions').boundingBox();
  assert.ok(toolBox&&noticeBox&&actionBox&&noticeBox.y>=toolBox.y+toolBox.height-1&&noticeBox.y+noticeBox.height<=actionBox.y,'toast clears field controls');
 }
 await attack(guest).tap();
 for(const p of [gm,guest,other]){
  await toast(p).getByRole('button',{name:/ещё 1/}).waitFor();
  if(!baseline||p===other)await assertClosed(p);
 }
 if(process.env.BATTLE_SCREENSHOT_DIR)await guest.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/guest-toast.png'});
 // One tap opens chat and the exact two public events are still there; no private NPC receipt.
 await toast(other).getByRole('button',{name:/Открыть чат/}).tap();
 await other.locator('#vtt-panel-chat:not([hidden]) .vtt-chat li').filter({hasText:/Мира атакует ножом/}).nth(1).waitFor();
 assert.equal(await other.locator('#vtt-panel-chat .vtt-chat li').filter({hasText:/Демон G.*Лезвие/}).count(),0);
 assert.equal(await toast(other).count(),0);
 // Reloading a live, collapsed player while the notice is still visible
 // must not replay old public/private events from the local cache or relay.
 if(baseline)await closePanel(guest);
 await guest.reload();await token(guest,heroID).waitFor();await readyChat(guest);
 await guest.waitForTimeout(1700);
 assert.equal(await toast(guest).count(),0,'no historical replay after reload');
 await toast(gm).waitFor({state:'detached',timeout:8500});
 // A later ordinary chat message is also delivered while the field is open.
 const input=other.locator('#vtt-panel-chat [name=message]');await input.fill('Сигнал у моста');
 await other.locator('#vtt-panel-chat [data-message] button').click();
 for(const p of [gm,guest])await toast(p).filter({hasText:'Сигнал у моста'}).waitFor();
 assert.equal(await toast(other).count(),0,'visible chat does not duplicate its own message as a notice');
 await toast(gm).waitFor({state:'detached',timeout:8500});
 await toast(guest).waitFor({state:'detached',timeout:8500});
 console.log('Battle chat: only new projected events; master-private NPC action, two shared attacks across three clients, compact pointer-transparent preview, click to full chat, no cache replay, six-second expiry.');
} catch(error){for(const [i,p] of [gm,guest,other].entries()){if(process.env.BATTLE_SCREENSHOT_DIR)await p.screenshot({path:process.env.BATTLE_SCREENSHOT_DIR+'/toast-fail-'+i+'.png'}).catch(()=>{});console.error(i,await p.locator('.battle-scene-panel').allTextContents(),await p.locator('[data-battle-chat-toast]').allTextContents(),await p.locator('.battle-scene-stage').count(),(await p.locator('#vtt-panel-chat .vtt-chat li').allTextContents()).slice(-6));}throw error;}
finally {await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));}
