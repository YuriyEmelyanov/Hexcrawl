import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const site=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true,args:['--no-sandbox']});
const loopback=createVttLoopbackFixture({traceCommands:true});
const tab=(page,key)=>page.locator('[role=tab][data-vtt-tab="'+key+'"]').click();
const undo=page=>page.locator('[data-manual-hero-undo]');
const hero=page=>page.locator('#assigned-heroes [data-crow-hero-tab]').first();
const note=page=>page.locator('#assigned-hero-form [data-crow-field="crow.notes"]');
const noteButton=page=>page.locator('#assigned-hero-form [data-crow-edit-field=notes]');
const about=page=>page.locator('#assigned-hero-form [data-section=about]').click();
async function page(viewport){
 const ctx=await browser.newContext({viewport,hasTouch:viewport.width===390});await loopback.attach(ctx);
 await ctx.addInitScript(()=>localStorage.setItem('hexcrawl-ui-language','ru'));
 const p=await ctx.newPage();p.setDefaultTimeout(18000);return p;
}
async function setNote(page,value){
 await noteButton(page).click();await note(page).fill(value);await note(page).press('Tab');
 await page.waitForFunction(value=>document.querySelector('#assigned-hero-form [data-crow-field="crow.notes"]')?.value===value,value);
 await noteButton(page).waitFor({state:'visible'});
}
const waitNote=(page,value)=>page.waitForFunction(value=>document.querySelector('#assigned-hero-form [data-crow-field="crow.notes"]')?.value===value,value);
try{
 const gm=await page({width:1363,height:930}),one=await page({width:390,height:844}),two=await page({width:390,height:844});
 const fixture=JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url)));
 fixture.ui.selectedHex={q:0,r:0};fixture.ui.crowsEnabled=true;
 await gm.goto(site.resolvedUrls.local[0]);await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 await gm.locator('input[type=file]').first().setInputFiles({name:'map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await gm.locator('[data-selected-hex="0,0"]').waitFor({state:'attached'});
 await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm);
 await tab(gm,'settings');const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));invite.searchParams.set('lang','ru');
 await Promise.all([one.goto(invite.href),two.goto(invite.href)]);await Promise.all([tab(one,'characters'),tab(two,'characters'),tab(gm,'characters')]);
 await one.locator('#hero-player-name').filter({hasText:/^Вы: .+/}).waitFor({state:'attached'});await two.locator('#hero-player-name').filter({hasText:/^Вы: .+/}).waitFor({state:'attached'});
 await one.locator('.crow-create-menu .crow-create-toggle').click();await one.getByRole('button',{name:'Сгенерировать',exact:true}).click();
 await hero(one).waitFor();const heroName=await hero(one).textContent();await about(one);await noteButton(one).waitFor();
 assert.equal(await undo(one).isVisible(),false);
 await setNote(one,'Старая заметка для проверки');await undo(one).waitFor();console.log('first manual edit visible');
 // Share first, then test privacy on the same controlled hero.
 const playerName=(await two.locator('#hero-player-name').textContent()).replace(/^Вы: /,'');
 await one.locator('#assigned-hero-form [data-section=sheet]').click();
 await one.locator('#assigned-hero-share-player').selectOption({label:playerName});await one.locator('#share-assigned-hero').click();
 await hero(two).waitFor();await hero(two).click();await about(two);await waitNote(two,'Старая заметка для проверки');console.log('shared hero visible');
 await tab(one,'characters');await hero(one).click();await about(one);await setNote(one,'');await waitNote(two,'');await undo(one).waitFor();
 assert.equal(await undo(two).isVisible(),false);
 await one.reload();await tab(one,'characters');await hero(one).click();await about(one);await undo(one).waitFor();
 await waitNote(one,'');await undo(one).click();await waitNote(one,'Старая заметка для проверки');await waitNote(two,'Старая заметка для проверки');
 await undo(one).waitFor({state:'hidden'});console.log('restored on both clients after F5');
 // Hold the real player click so another player writes first: server must not
 // overwrite that newer edit when the stale undo request finally arrives.
 await setNote(one,'Устаревшая правка');await waitNote(two,'Устаревшая правка');await undo(one).waitFor();
 const held=loopback.holdNextRequest(fields=>fields.method==='POST'&&fields.body&&JSON.parse(fields.body).kind==='undo-manual-hero-edit');
 await undo(one).click();await held.arrived;
 await setNote(two,'Новый текст другого игрока');await undo(two).waitFor();
 held.release();
 await waitNote(one,'Новый текст другого игрока');await undo(one).waitFor({state:'hidden'});
 assert.equal(await note(two).inputValue(),'Новый текст другого игрока');console.log('stale request rejected');
 // Master can see current notes, but not the player's old undo payload.
 await gm.locator('[data-vtt-section=heroes] [data-crow-hero-tab]').filter({hasText:heroName}).first().click();
 await gm.locator('[data-vtt-section=heroes] [data-section=about]').click();
 await gm.waitForFunction(()=>document.querySelector('[data-vtt-section=heroes] [data-crow-field="crow.notes"]')?.value==='Новый текст другого игрока');
 console.log('Crows 2 guest + GM: delete, F5, one-click undo, shared control privacy, stale conflict PASS');
}finally{await browser.close();await new Promise(r=>site.httpServer.close(r));}
