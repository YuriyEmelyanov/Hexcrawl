import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';
const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true,args:['--disable-gpu','--renderer-process-limit=3']});
const loop=createVttLoopbackFixture({traceCommands:true});
const contexts=await Promise.all([browser.newContext({viewport:{width:1363,height:936}}),browser.newContext({viewport:{width:320,height:844},hasTouch:true}),browser.newContext({viewport:{width:390,height:844},hasTouch:true})]);
await Promise.all(contexts.map(c=>loop.attach(c)));const [gm,a,b]=await Promise.all(contexts.map(c=>c.newPage()));const errors=[];
for(const p of [gm,a,b]){p.setDefaultTimeout(18000);p.on('pageerror',e=>errors.push(e.message));}
const tab=(p,key)=>p.locator(`[role=tab][data-vtt-tab="${key}"]`).click();
const party=k=>gm.locator(`[data-vtt-party="${k}"]`).waitFor({state:'attached'});
const guestPos=(g,k)=>g.waitForFunction(k=>document.querySelector('#position')?.value===k,k);
const evidence=process.env.CLASSIC_STASH_EVIDENCE??'/tmp/classic-stash-parity-evidence';await mkdir(evidence,{recursive:true});
const frame=(p,name)=>p.screenshot({path:`${evidence}/${name}.png`});
async function addCustom(page,holder,name){
 await holder.getByRole('button',{name:'+ Предмет',exact:true}).first().click();
 const picker=page.locator('.classic-slot-picker:visible');await picker.locator('.classic-custom-item summary').click();
 await picker.locator('[data-inventory-action=classic-add-custom]').getByLabel('Название',{exact:true}).fill(name);
 await picker.locator('[data-inventory-action=classic-add-custom]').getByRole('button',{name:'Сохранить',exact:true}).click();
 await holder.getByText(name,{exact:true}).waitFor();
}
async function move(guest,direction,to){await tab(guest,'hexcrawl');assert.equal(await guest.locator('#movement').isVisible(),false);assert.equal(await guest.locator('#movement').getAttribute('aria-pressed'),'true');await clickVttNeighbor(guest,direction);await gm.locator('[data-vtt-confirm]:enabled').waitFor();await gm.locator('[data-vtt-confirm]').click();await Promise.all([party(to),guestPos(a,to),guestPos(b,to)]).catch(async e=>{console.error('MOVE',to,await a.locator('#position').inputValue(),await b.locator('#position').inputValue(),await gm.locator('[data-vtt-party]').getAttribute('data-vtt-party'));throw e;});}
try{
 const map=regionFixture();map.ui.crowsEnabled=false;
 map.map.roads=[{id:1,regionId:1,segments:[{from:{q:2,r:0},to:{q:1,r:0},kind:'road'},{from:{q:1,r:0},to:{q:0,r:0},kind:'road'}]}];map.counters.nextRoadId=2;map.map.rivers=[];map.map.crossings=[];
 await gm.goto(new URL('/?lang=ru',server.resolvedUrls.local[0]).href);await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 await gm.locator('input[type=file]').first().setInputFiles({name:'classic-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(map))});await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
 await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm);await party('2,0');
 await tab(gm,'settings');const invite=new URL(await gm.getByRole('link',{name:'Ссылка игроков',exact:true}).getAttribute('href'));
 for(const [g,lang] of [[a,'ru'],[b,'en']]){const u=new URL(invite);u.searchParams.set('lang',lang);await g.goto(u.href);await tab(g,'characters');await g.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});await guestPos(g,'2,0');}
 const heroNames=['Ива','Ren'];
 for(const [index,g] of [a,b].entries()){
  await tab(g,'characters');await g.locator('.crow-create-toggle:visible').click();await g.getByRole('button',{name:/^(Новый персонаж|New character)$/,exact:true}).click();
  await g.locator('#assigned-hero-name').fill(heroNames[index]);await g.locator('#save-assigned-hero').click();
  const hero=g.locator('#assigned-heroes').getByRole('button',{name:heroNames[index],exact:true});await hero.waitFor();
 }

 const heroId=await a.locator('.crow-hero-tabs').getByRole('button',{name:'Ива',exact:true}).getAttribute('data-crow-hero-tab');
 const renId=await b.locator('.crow-hero-tabs').getByRole('button',{name:'Ren',exact:true}).getAttribute('data-crow-hero-tab');
 await tab(a,'characters');await a.getByRole('button',{name:'Схроны',exact:true}).click();
 await a.getByRole('button',{name:'+ Схрон',exact:true}).click();await a.getByLabel('Название схрона',{exact:true}).fill('Тайник у лагеря');await a.locator('.crow-stash-editor').getByRole('button',{name:'Добавить',exact:true}).click();
 const holder=a.locator('[data-classic-holder]').filter({hasText:'Тайник у лагеря'});await holder.waitFor();
 const stashId=await holder.getAttribute('data-classic-holder');assert.equal(await holder.locator('[data-classic-capacity]').innerText(),'Занято 0/2 · свободно 2');
 await holder.getByRole('button',{name:'+ Предмет',exact:true}).first().click();
 const picker=a.locator('.classic-slot-picker:visible');await picker.getByRole('searchbox').fill('Верёвка');
 const item=picker.getByRole('button',{name:'Верёвка',exact:true});
 await item.click();await picker.locator('[data-compendium-item-id]').filter({hasText:'Верёвка'}).getByRole('button',{name:'Добавить',exact:true}).first().click();
 const stored=holder.locator('[data-entry]');await stored.waitFor();const entryId=await stored.getAttribute('data-entry');assert.equal(await holder.locator('[data-classic-capacity]').innerText(),'Занято 1/2 · свободно 1');
 await b.getByRole('button',{name:'Stashes',exact:true}).click();await b.locator('[data-classic-no-stashes]').waitFor();assert.equal(await b.locator('[data-classic-holder="'+stashId+'"]').count(),0,'private local stash invisible to other guest');
 await stored.click();await holder.getByRole('button',{name:'Перенести',exact:true}).click();
 await a.getByRole('button',{name:'Игра',exact:true}).click();
 const pack=a.locator('[data-classic-holder="'+heroId+'"]');
 assert.ok(await pack.getByRole('button',{name:'Сюда',exact:true}).count()>0,'armed move before party leaves');
 const moveStrip=a.locator('[data-classic-move-selection]');await moveStrip.getByRole('button',{name:'Отмена',exact:true}).click();
 assert.equal(await pack.getByRole('button',{name:'Сюда',exact:true}).count(),0);assert.equal(await pack.getByRole('button',{name:'+ Предмет',exact:true}).count(),2);
 await a.getByRole('button',{name:'Схроны',exact:true}).click();await stored.click();await holder.getByRole('button',{name:'Перенести',exact:true}).click();await a.getByRole('button',{name:'Игра',exact:true}).click();
 await moveStrip.waitFor();
 // A second player proposes, the GM confirms. First client is editing its bag.
 await tab(gm,'hexcrawl');await tab(b,'hexcrawl');await clickVttNeighbor(b,3);await gm.locator('[data-vtt-confirm]:enabled').waitFor();await gm.locator('[data-vtt-confirm]').click();await Promise.all([party('1,0'),guestPos(a,'1,0'),guestPos(b,'1,0')]);
 await a.getByRole('button',{name:'Схроны',exact:true}).click();await holder.waitFor({state:'detached'});
 await a.getByRole('button',{name:'Игра',exact:true}).click();
 const stuckBefore=await pack.getByRole('button',{name:'Сюда',exact:true}).count();
 assert.equal(stuckBefore,0);assert.equal(await pack.getByRole('button',{name:'+ Предмет',exact:true}).count(),2);
 await a.locator('.crow-move-status:visible').getByText(/Перенос отменён/).waitFor();
 await addCustom(a,pack,'Запасной мешок');
 assert.equal(await pack.locator('[data-classic-capacity]').innerText(),'Занято 1/2 · свободно 1');
 await frame(a,'remote-stale-selection');await tab(gm,'characters');await gm.locator('.crow-hero-tabs').getByRole('button',{name:'Ива',exact:true}).click();
 // The guest's successful inventory command advances the authority revision.
 // Wait for that committed pack row on the master's own projection before
 // issuing the next (sequential, unrelated remote stash) command.
 await gm.getByRole('button',{name:'Игра',exact:true}).click();
 await gm.locator('[data-classic-holder="'+heroId+'"]').getByText('Запасной мешок',{exact:true}).waitFor();
 await gm.getByRole('button',{name:'Схроны',exact:true}).click();
 const gmHolder=gm.locator('[data-classic-holder="'+stashId+'"]');await gmHolder.waitFor();assert.equal(await gmHolder.getAttribute('data-stash-remote'),'true');assert.equal(await gmHolder.locator('[data-entry="'+entryId+'"]').count(),1);
 await addCustom(gm,gmHolder,'Опись мастера');assert.equal(await gmHolder.locator('[data-classic-capacity]').innerText(),'Занято 2/2 · свободно 0');assert.equal(await gmHolder.getAttribute('data-stash-remote'),'true');
 await b.reload();await guestPos(b,'1,0');await tab(b,'characters');await b.locator('#hero-player-name').filter({hasText:'You:'}).waitFor({state:'attached'});await b.locator('.crow-hero-tabs').getByRole('button',{name:'Ren',exact:true}).click();await b.getByRole('button',{name:'Stashes',exact:true}).click();assert.equal(await b.locator('[data-classic-holder="'+stashId+'"]').count(),0);
 await a.reload();await guestPos(a,'1,0');await tab(a,'characters');await a.locator('#hero-player-name').filter({hasText:'Вы:'}).waitFor({state:'attached'});await a.locator('.crow-hero-tabs').getByRole('button',{name:'Ива',exact:true}).click();await a.getByRole('button',{name:'Игра',exact:true}).click();await pack.getByRole('button',{name:'+ Предмет',exact:true}).first().waitFor();await pack.getByText('Запасной мешок',{exact:true}).waitFor();
 await tab(gm,'hexcrawl');await move(b,0,'2,0');await tab(a,'characters');await a.getByRole('button',{name:'Схроны',exact:true}).click();await holder.waitFor();assert.equal(await holder.locator('[data-entry="'+entryId+'"]').count(),1);await holder.getByText('Опись мастера',{exact:true}).waitFor();
 assert.equal(await holder.locator('[data-classic-capacity]').innerText(),'Занято 2/2 · свободно 0');
 await tab(b,'characters');await b.getByRole('button',{name:'Stashes',exact:true}).click();assert.equal(await b.locator('[data-classic-holder="'+stashId+'"]').count(),0);
 // The known full local stash cannot be a transfer destination; another
 // player's private inventory is not exposed or inferred from their name.
 await a.getByRole('button',{name:'Игра',exact:true}).click();await pack.getByText('Запасной мешок',{exact:true}).click();
 const transfer=pack.locator('details').filter({has:a.getByText('Передать',{exact:true})});await transfer.locator('summary').click();
 const target=transfer.getByRole('combobox',{name:'Получатель',exact:true}),full=target.locator('option[value="'+stashId+'"]');assert.equal(await full.isDisabled(),true);assert.match(await full.innerText(),/нет свободного слота/);
 const other=target.locator('option[value="'+renId+'"]');assert.match(await other.innerText(),/ · 1$/);assert.doesNotMatch(await other.innerText(),/Ren|слот|свободно/);assert.equal(await other.isDisabled(),false);
 await a.getByRole('button',{name:'Схроны',exact:true}).click();await holder.getByRole('button',{name:'+ Слот',exact:true}).click();await holder.locator('[data-classic-capacity="1"]').waitFor();
 await a.getByRole('button',{name:'Игра',exact:true}).click();const existing=pack.locator('[data-classic-entry-controls]');if(!await existing.count())await pack.getByText('Запасной мешок',{exact:true}).click();
 if(!await transfer.locator('summary').evaluate(e=>e.parentElement.open))await transfer.locator('summary').click();
 assert.equal(await full.isDisabled(),false);await target.selectOption(stashId);await transfer.getByRole('button',{name:'Сохранить',exact:true}).click();await pack.locator('[data-classic-capacity="2"]').waitFor();
 await a.getByRole('button',{name:'Схроны',exact:true}).click();await holder.getByText('Запасной мешок',{exact:true}).waitFor();assert.equal(await holder.locator('[data-classic-capacity]').innerText(),'Занято 3/3 · свободно 0');
 // A destination picker opened at a physical stash is also invalid after
 // the party moves away; it must not submit or trap the player in a modal.
 await holder.getByRole('button',{name:'+ Слот',exact:true}).click();await holder.locator('[data-classic-capacity="1"]').waitFor();
 await holder.getByRole('button',{name:'+ Предмет',exact:true}).click();await picker.waitFor();
 await tab(gm,'hexcrawl');await move(b,3,'1,0');await holder.waitFor({state:'detached'});await picker.waitFor({state:'hidden'});
 await a.getByRole('button',{name:'Игра',exact:true}).click();assert.equal(await pack.getByRole('button',{name:'+ Предмет',exact:true}).count(),2);
 await tab(gm,'hexcrawl');await move(b,0,'2,0');await tab(a,'characters');await a.getByRole('button',{name:'Схроны',exact:true}).click();await holder.waitFor();assert.equal(await holder.locator('[data-entry="'+entryId+'"]').count(),1);assert.equal(await holder.locator('[data-classic-capacity]').innerText(),'Занято 3/4 · свободно 1');
 // Classic has manual time/route and no Crows-specific camp procedure.
 for(const page of [gm,a,b]){await tab(page,'hexcrawl');assert.equal(await page.locator('[data-crows-day-workspace]').count(),0);}
 assert.deepEqual(errors,[]);
 console.log('PASS Classic GM+2 guests: valid cross-tab cancel, automatic invalidation after travel, capacity feedback, full local destination, remote GM edit, foreign denial, return and F5, exact stock and no Crows camp UI.');
 }finally{await browser.close();await new Promise(r=>server.httpServer.close(r));}
