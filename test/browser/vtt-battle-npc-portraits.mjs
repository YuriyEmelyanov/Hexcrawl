import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart,waitVttResume} from './vtt-start.mjs';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});

try{
 for(const mode of ['classic','crows']){
const loopback=createVttLoopbackFixture();
const gmContext=await browser.newContext({viewport:{width:1363,height:936}});
const guestContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
await Promise.all([gmContext,guestContext].map(context=>loopback.attach(context)));
const [gm,guest]=await Promise.all([gmContext,guestContext].map(context=>context.newPage()));
for(const page of [gm,guest])page.setDefaultTimeout(20000);
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`).click();
const battle=p=>p.locator('#vtt-panel-hexcrawl .battle-scene-panel');
const field=p=>p.locator('.battle-scene-board .battle-scene-stage');
 const file=regionFixture();file.ui.crowsEnabled=mode==='crows';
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

 await battle(gm).getByRole('button',{name:'Свой противник',exact:true}).click();
 await battle(gm).getByLabel('Имя противника',{exact:true}).fill('Страж');
 if(mode==='crows'){
  const template=battle(gm).getByLabel('Боевой профиль',{exact:true});
  assert.equal(await template.inputValue(),'commoner');
  assert.equal(await template.locator('option').count(),39);
 }else assert.equal(await battle(gm).getByLabel('Боевой профиль',{exact:true}).count(),0);
 await battle(gm).getByRole('button',{name:'Добавить в список',exact:true}).click();
 const guard=gm.locator('[data-battle-participant]').filter({has:gm.getByRole('button',{name:'Страж',exact:true})});await guard.waitFor();
 const id=await guard.getAttribute('data-battle-participant');
 const original=await guard.locator('img').getAttribute('src');assert.match(original,mode==='classic'?/hero-\d+\.webp$/:/crows\/opponents\/commoner\.webp$/);
 assert.equal(await guest.locator('[data-battle-participant]').count(),0);
 await guard.getByRole('button',{name:'Страж',exact:true}).click();
 const guardCard=battle(gm).locator('[data-battle-advanced-participant]');
 const stage=field(gm),bounds=await stage.boundingBox();
 await stage.click({position:{x:Math.round(bounds.width*.4),y:Math.round(bounds.height*.4)}});
 const token=p=>field(p).locator(`[data-battle-token="${id}"] img`);
 await token(gm).waitFor();
 assert.equal(await token(gm).getAttribute('src'),original);
 await guardCard.getByText('Подробнее',{exact:true}).click();
 const picker=guardCard.locator('[data-battle-npc-avatar]');
 const selected=original.includes('hero-40.webp')?'hero-01':'hero-40';
 await picker.getByRole('button',{name:'Сменить портрет'}).click();await picker.locator(`[data-avatar="${selected}"]`).click();
 await guard.locator(`img[src$="${selected}.webp"]`).waitFor();
 if(mode==='crows'){
  await gm.locator('.battle-field-quick .battle-selected-actions').getByRole('button',{name:'Удар без оружия',exact:true}).waitFor();
  await guardCard.getByLabel('Боевой профиль',{exact:true}).selectOption('warrior-pike-power-10');
  await gm.locator('.battle-field-quick .battle-selected-actions').getByRole('button',{name:'Пика',exact:true}).waitFor();
  await guard.locator(`img[src$="${selected}.webp"]`).waitFor();
 }
 await guard.locator(`img[src$="${selected}.webp"]`).waitFor();
 const updated=await guard.locator('img').getAttribute('src');
 assert.ok(updated.endsWith(selected+'.webp'));
 assert.equal(await token(gm).getAttribute('src'),updated);
 await field(guest).waitFor({state:'hidden'});
 await gm.locator('[data-battle-share]:visible').click();await field(guest).waitFor();
 await token(guest).waitFor();
 assert.equal(await token(guest).getAttribute('src'),updated);
 assert.equal(await guest.locator('[data-battle-npc-avatar]').count(),0);
 await battle(gm).getByRole('button',{name:'К списку боёв',exact:true}).click();
 await field(guest).waitFor({state:'hidden'});
 await battle(gm).locator('[data-battle-open-scene]').filter({hasText:'Дозор'}).click();
 await token(gm).waitFor();assert.equal(await token(gm).getAttribute('src'),updated);
 await gm.locator('[data-battle-share]:visible').click();
 await token(guest).waitFor();assert.equal(await token(guest).getAttribute('src'),updated);
 await gmContext.close();await guestContext.close();
 console.log(mode+' custom NPC avatar: automatic, manual change, guest separation, persistent across pause/reopen.');
 }
} finally {await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));}
