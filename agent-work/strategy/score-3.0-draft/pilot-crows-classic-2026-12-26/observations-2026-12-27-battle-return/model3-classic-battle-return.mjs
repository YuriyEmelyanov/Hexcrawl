import {uploadEditorMap} from './editor-tabs.mjs';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart,waitVttResume} from './vtt-start.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';

const site=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true,
  args:['--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns']});
const origin=site.resolvedUrls.local[0], loopback=createVttLoopbackFixture();
const GM=/^(В игру|Play|Гекскроул|Hexcrawl)$/;
const tabs=page=>page.locator('.crow-hero-tabs');
const tab=(page,key)=>page.locator('[role=tab][data-vtt-tab="'+key+'"]').click();
const plus=page=>page.locator('.crow-create-toggle:visible');
const field=(page,name)=>page.locator('.classic-hero-identity').getByRole('textbox',{name});
const openEdit=(page,name)=>page.locator('.classic-hero-identity').getByRole('button',{name});
const editName=/^(Изменить имя|Edit name)$/;
const editDesc=/^(Изменить описание|Edit description)$/;
const add=/^(Новый персонаж|New character)$/;
const restore=/^(Вернуть из архива|Restore from archive)$/;
const archive=/^(Архивировать персонажа|Archive character)$/;
const confirm=/^(Убрать в архив|Move to archive)$/;
const see=(page,name)=>tabs(page).getByRole('button',{name,exact:true});
async function page(viewport,lang,mobile=false) {
 const ctx=await browser.newContext({viewport,hasTouch:mobile,isMobile:mobile});
 await ctx.addInitScript(lang=>localStorage.setItem('hexcrawl-ui-language',lang),lang);
 await loopback.attach(ctx);
 const p=await ctx.newPage();p.setDefaultTimeout(16000);return p;
}

try{
 const gm=await page({width:1363,height:930},'ru'), guest=await page({width:390,height:844},'en',true),
  other=await page({width:390,height:844},'en',true);
 const fixture=JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url)));
 fixture.ui.selectedHex={q:0,r:1};fixture.ui.crowsEnabled=false;
 await gm.goto(origin);
 await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 await uploadEditorMap(gm, {name:'classic-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await gm.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
 await gm.getByRole('button',{name:GM}).click();
 await chooseVttStart(gm);
 await tab(gm,'settings');
 const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
 invite.searchParams.set('lang','en');
 await Promise.all([guest.goto(invite.href),other.goto(invite.href)]);
 await Promise.all([tab(gm,'characters'),tab(guest,'characters'),tab(other,'characters')]);
 await guest.locator('#hero-player-name').filter({hasText:'You:'}).waitFor({state:'attached'});
 await other.locator('#hero-player-name').filter({hasText:'You:'}).waitFor({state:'attached'});
 assert.equal(await plus(gm).textContent(),'Добавить персонажа');
 assert.equal(await plus(guest).textContent(),'Add character');

 const pane=p=>p.getByRole('dialog',{name:/^(Отряд|Party)$/});
 const show=async p=>{await tab(p,'hexcrawl');if(!await pane(p).isVisible())await p.locator('[data-party-widget]').click();await pane(p).waitFor();const overview=pane(p).getByRole('button',{name:/^(Состав|Members) · /});if(await overview.count())await overview.click()};
 const shut=async p=>{if(await pane(p).isVisible())await pane(p).getByRole('button',{name:/^(Закрыть|Close)$/}).click()};
 const snap=async()=>{await shut(gm);await tab(gm,'settings');const [d]=await Promise.all([gm.waitForEvent('download'),gm.locator('[data-vtt-game-files]').getByRole('button',{name:'JSON игры мастера'}).click()]);return JSON.parse(await readFile(await d.path(),'utf8')).vttMaster.snapshot};
 const mk=async(p,name)=>{await plus(p).click();await p.getByRole('button',{name:add,exact:true}).click();await p.locator('#assigned-hero-name').fill(name);await p.locator('#save-assigned-hero').click();await see(p,name).waitFor();await see(gm,name).waitFor();return see(p,name).getAttribute('data-crow-hero-tab')};
 const a=await mk(guest,'Ada'),b=await mk(other,'Boris');assert.notEqual(a,b);assert.ok(a&&b);
 await see(other,'Boris').click();
 await other.getByRole('button',{name:'About',exact:true}).click();
 await other.getByRole('button',{name:'+ Parameter',exact:true}).tap();
 await other.getByRole('textbox',{name:'Parameter name',exact:true}).fill('Hits');
 await other.getByLabel('Parameter type',{exact:true}).selectOption('maximum');
 await other.getByRole('textbox',{name:'Maximum',exact:true}).fill('12');
 await other.locator('.classic-parameter-editor').getByRole('button',{name:'Done',exact:true}).tap();
 await other.getByRole('button',{name:'Play',exact:true}).tap();
 await other.getByRole('button',{name:'Current value: Hits',exact:true}).tap();
 await other.getByRole('textbox',{name:'Current value: Hits',exact:true}).fill('9');
 await other.locator('.classic-parameter-editor').getByRole('button',{name:'Done',exact:true}).tap();
 const pack=other.locator('[data-classic-holder="'+b+'"]');
 await pack.getByRole('button',{name:'+ Item',exact:true}).first().tap();
 const picker=other.locator('.classic-slot-picker:visible');await picker.getByRole('searchbox').fill('Sword');await picker.getByRole('button',{name:'Sword',exact:true}).tap();await picker.locator('[data-compendium-item-id="crow-pt3-item-sword"]').getByRole('button',{name:'Add',exact:true}).tap();
 await pack.locator('[data-entry]').getByText('Sword',{exact:true}).waitFor();const item=await pack.locator('[data-entry]').getAttribute('data-entry');assert.ok(item);

 const before=await snap();assert.ok(before.calendar||before.position);
 const battle=gm.locator('#vtt-panel-battle .battle-scene-panel');
 await tab(gm,'battle');await battle.locator('[data-battle-new-scene]').click();
 await battle.getByLabel('Название боя',{exact:true}).fill('Дозор на дороге');
 await battle.locator('[data-battle-board-source=blank]').click();
 await battle.getByLabel('Клеток по горизонтали',{exact:true}).fill('9');
 await battle.getByLabel('Клеток по вертикали',{exact:true}).fill('6');
 await battle.getByRole('button',{name:'Создать поле',exact:true}).click();
 const stage=gm.locator('.battle-scene-stage');await stage.waitFor();
 const heroSource=gm.locator('[data-battle-hero-source]').getByRole('button',{name:'Boris',exact:true});await heroSource.waitFor();const bounds=await stage.boundingBox();
 await heroSource.dragTo(stage,{targetPosition:{x:Math.round(bounds.width*.4),y:Math.round(bounds.height*.4)}});
 const gt=stage.locator('[data-battle-token][aria-label="Boris"]');await gt.waitFor();const tokenId=await gt.getAttribute('data-battle-token');assert.ok(tokenId);
 await Promise.all([tab(guest,'battle'),tab(other,'battle')]);assert.equal(await other.locator('.battle-scene-stage').isVisible(),false);
 const prepared=await snap();assert.deepEqual(prepared.position,before.position);assert.equal(prepared.recovery.battleScene.status,'paused');assert.deepEqual(prepared.recovery.battleScene.hex,before.position);const sceneId=prepared.recovery.battleScene.id;
 await tab(gm,'battle');await gm.locator('[data-battle-share]').click();const token=p=>p.locator('[data-battle-token="'+tokenId+'"]');await Promise.all([token(guest).waitFor(),token(other).waitFor()]);
 await token(other).tap();await token(guest).tap();
 const attack=p=>p.locator('.battle-field-quick .battle-selected-actions').getByRole('button',{name:'Boris attacks with «Sword»',exact:true});
 assert.equal(await attack(guest).count(),0);await attack(other).waitFor();await attack(other).tap();
 for(const p of [gm,guest,other]){await tab(p,'chat');const row=p.locator('ol > li').filter({hasText:'Boris attacks with «Sword»'});await row.waitFor();assert.equal(await row.count(),1);assert.doesNotMatch(await row.innerText(),/2d10|Damage|Урон/);}
 // Neutral Classic intentionally keeps the adjudication manual. One accepted result is
 // recorded on the original sheet while the same field stays active.
 await tab(gm,'characters');await see(gm,'Boris').click();await gm.getByRole('button',{name:'Игра',exact:true}).click();
 await gm.getByRole('button',{name:'Текущее значение: Hits',exact:true}).click();await gm.getByRole('textbox',{name:'Текущее значение: Hits',exact:true}).fill('6');
 await gm.locator('.classic-parameter-editor').getByRole('button',{name:'Готово',exact:true}).click();
 await tab(other,'characters');await see(other,'Boris').click();await other.getByRole('button',{name:'Play',exact:true}).tap();await other.locator('.classic-parameter-pair').filter({hasText:/6\s*\/\s*12/}).waitFor();
 await tab(gm,'battle');await gm.locator('[data-battle-share]').click();await tab(other,'battle');await other.locator('.battle-scene-stage').waitFor({state:'hidden'});
 const paused=await snap();assert.equal(paused.recovery.battleScene.id,sceneId);assert.equal(paused.recovery.battleScene.status,'paused');assert.deepEqual(paused.position,before.position);assert.deepEqual(paused.calendar,before.calendar);
 assert.equal(paused.recovery.heroes.cards.find(c=>c.id===b).classicFields.find(f=>f.name==='Hits').current,6);
 assert.deepEqual(paused.recovery.inventory.entries,before.recovery.inventory.entries);assert.deepEqual(paused.recovery.inventory.slots,before.recovery.inventory.slots);assert.deepEqual(paused.recovery.inventory.receipts.slice(0,-1),before.recovery.inventory.receipts);const receipt=paused.recovery.inventory.receipts.at(-1);assert.equal(receipt.announcement.text,'Boris attacks with «Sword»');assert.equal(JSON.parse(receipt.change)[3].battleSceneId,sceneId);assert.equal(receipt.source,b);
 await gm.reload();await waitVttResume(gm);const reloaded=await snap();assert.deepEqual(reloaded.recovery.battleScene,paused.recovery.battleScene);assert.equal(reloaded.recovery.heroes.cards.find(c=>c.id===b).classicFields.find(f=>f.name==='Hits').current,6);await tab(gm,'battle');if(!await stage.isVisible()){const saved=battle.locator('[data-saved-battle-id="'+sceneId+'"] [data-battle-open-scene]');await saved.waitFor();await saved.click();}await stage.waitFor();await gt.waitFor();
 await tab(gm,'hexcrawl');await tab(other,'hexcrawl');
 await clickVttNeighbor(other,2);
 await gm.locator('[data-vtt-confirm]').waitFor();await gm.locator('[data-vtt-confirm]').click();
 await gm.locator('[data-vtt-party="0,0"]').waitFor({state:'attached'});
 const traveled=await snap();assert.deepEqual(traveled.position,{q:0,r:0});assert.equal(traveled.recovery.battleScene.id,sceneId);assert.equal(traveled.recovery.heroes.cards.find(c=>c.id===b).classicFields.find(f=>f.name==='Hits').current,6);
 console.log('Classic explicitly resumed original travel via neighbor 0,1→0,0, same scene and hero.');
 console.log('PASS Classic local battle: one manual no-dice action, correct owner, GM adjudicates 9→6/12, scene exact ID/place/time/stock survives pause and F5; no mechanical turn or reset.');
}finally{await browser.close();await new Promise(r=>site.httpServer.close(r))}
