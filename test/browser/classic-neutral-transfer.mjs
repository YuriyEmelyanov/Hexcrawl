import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart,waitVttResume} from './vtt-start.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';
const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true,args:['--disable-gpu','--renderer-process-limit=3']});
const loop=createVttLoopbackFixture({traceCommands:true});
const contexts=await Promise.all([browser.newContext({viewport:{width:1363,height:936}}),browser.newContext({viewport:{width:320,height:844},hasTouch:true}),browser.newContext({viewport:{width:390,height:844},hasTouch:true})]);
await Promise.all(contexts.map(c=>loop.attach(c)));const [gm,a,b]=await Promise.all(contexts.map(c=>c.newPage()));const errors=[];
for(const p of [gm,a,b]){p.setDefaultTimeout(18000);p.on('pageerror',e=>errors.push(e.message));}
const tab=(p,key)=>p.locator(`[role=tab][data-vtt-tab="${key}"]`).click();
const journal=gm.locator('[data-vtt-route-journal]');const finish=journal.locator('[data-vtt-end-expedition]');
const party=k=>gm.locator(`[data-vtt-party="${k}"]`).waitFor({state:'attached'});
const guestPos=(g,k)=>g.waitForFunction(k=>document.querySelector('#position')?.value===k,k);
const files=gm.locator('[data-vtt-game-files]');
const evidence=process.env.CLASSIC_TRANSFER_EVIDENCE??'/tmp/classic-transfer-evidence';await mkdir(evidence,{recursive:true});
const frame=(p,name)=>p.screenshot({path:`${evidence}/${name}.png`});
async function snapshot(){await tab(gm,'settings');const [d]=await Promise.all([gm.waitForEvent('download'),files.getByRole('button',{name:'JSON игры мастера',exact:true}).click()]);return await readFile(await d.path());}
async function move(guest,direction,to){await tab(guest,'hexcrawl');assert.equal(await guest.locator('#movement').isVisible(),false);assert.equal(await guest.locator('#movement').getAttribute('aria-pressed'),'true');await clickVttNeighbor(guest,direction);await gm.locator('[data-vtt-confirm]:enabled').waitFor();await gm.locator('[data-vtt-confirm]').click();await Promise.all([party(to),guestPos(a,to),guestPos(b,to)]).catch(async e=>{console.error('MOVE',to,await a.locator('#position').inputValue(),await b.locator('#position').inputValue(),await gm.locator('[data-vtt-party]').getAttribute('data-vtt-party'));throw e;});}
try{
 const map=regionFixture();map.ui.crowsEnabled=false;
 map.map.roads=[{id:1,regionId:1,segments:[{from:{q:2,r:0},to:{q:1,r:0},kind:'road'},{from:{q:1,r:0},to:{q:0,r:0},kind:'road'}]}];map.counters.nextRoadId=2;map.map.rivers=[];map.map.crossings=[];
 await gm.goto(new URL('/?lang=ru',server.resolvedUrls.local[0]).href);await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 await gm.locator('input[type=file]').first().setInputFiles({name:'classic-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(map))});await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
 await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm);await party('2,0');
 await tab(gm,'settings');const invite=new URL(await gm.getByRole('link',{name:'Ссылка игроков',exact:true}).getAttribute('href'));
 for(const [g,lang] of [[a,'ru'],[b,'en']]){const u=new URL(invite);u.searchParams.set('lang',lang);await g.goto(u.href);await tab(g,'characters');await g.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});await guestPos(g,'2,0');}
 const heroNames=['Ива','Ren'];const portraits=[];
 for(const [index,g] of [a,b].entries()){
  await tab(g,'characters');await g.locator('.crow-create-toggle:visible').click();await g.getByRole('button',{name:/^(Новый персонаж|New character)$/,exact:true}).click();
  await g.locator('#assigned-hero-name').fill(heroNames[index]);await g.locator('#save-assigned-hero').click();
  const hero=g.locator('#assigned-heroes').getByRole('button',{name:heroNames[index],exact:true});await hero.waitFor();portraits.push(await hero.locator('img').getAttribute('src'));
 }
 for(const p of [gm,a,b]){
  await tab(p,'hexcrawl');const widget=p.locator('[data-party-widget]');
  for(const [index,name] of heroNames.entries())await widget.locator(`[data-lane=party] [title="${name}"] img[src="${portraits[index]}"]`).waitFor();
  assert.equal(await widget.locator('[data-lane=party] .jr-count-overflow').count(),0,'no duplicate party count');
  assert.equal(await widget.locator('[data-party-role]').count(),0,'no Crows roles');
  assert.ok(await widget.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 }
 await frame(a,'party-portraits-mobile');
 await tab(gm,'hexcrawl');assert.equal(await finish.count(),0);
 const date=gm.locator('[data-vtt-calendar] button').first();await date.click();const editor=gm.locator('.vtt-calendar-editor');await editor.locator('[data-vtt-climate-control]').selectOption('winter');await editor.getByRole('button',{name:'Сохранить',exact:true}).click();await editor.waitFor({state:'hidden'});
 await gm.locator('[data-vtt-current-climate]').filter({hasText:'Зима'}).waitFor();await a.locator('#calendar-summary').filter({hasText:'Зима'}).waitFor();await b.locator('#calendar-summary').filter({hasText:'Winter'}).waitFor();
 const weather=gm.locator('.vtt-weather-control');await weather.locator('summary').click();await weather.locator('[data-vtt-weather-value]').selectOption('clear');await a.locator('#weather-guest-summary').filter({has: a.locator('svg')}).waitFor();
 await a.waitForFunction(()=>document.querySelector('#weather-guest-summary')?.getAttribute('aria-label')==='Ясно, снежно');await b.waitForFunction(()=>document.querySelector('#weather-guest-summary')?.getAttribute('aria-label')==='Clear, snowy');
 await weather.locator('[data-vtt-weather-value]').selectOption('blizzard');await a.waitForFunction(()=>document.querySelector('#weather-guest-summary')?.getAttribute('aria-label')==='Метель');await b.waitForFunction(()=>document.querySelector('#weather-guest-summary')?.getAttribute('aria-label')==='Blizzard');
 for(const p of [gm,a,b])assert.equal(await p.locator('[data-vtt-weather-penalty],[data-vtt-village-cycle]').count(),0,'no Crows mechanics');
 if(await weather.getAttribute('open')!==null)await weather.locator('summary').click();
 // World tab inspects rather than moving; Hexcrawl starts one-tap proposal.
 await tab(a,'world');assert.equal(await a.locator('#movement').getAttribute('aria-pressed'),'false');await tab(b,'hexcrawl');await tab(a,'hexcrawl');
 assert.equal(await a.locator('#movement').getAttribute('aria-pressed'),'true');await clickVttNeighbor(a,3);await gm.locator('[data-vtt-confirm]:enabled').waitFor();
 await a.locator('#cancel').waitFor();assert.equal(await b.locator('#cancel').isVisible(),false);await a.locator('#cancel').click();await gm.locator('[data-vtt-confirm]').waitFor({state:'detached'});
 await move(a,3,'1,0');await move(b,0,'2,0'); // returns, but Classic never auto-closes
 await finish.waitFor();assert.equal(await finish.isEnabled(),true);for(const g of [a,b])assert.equal(await g.locator('[data-vtt-end-expedition],[data-vtt-route-journal]').count(),0);
 await gm.setViewportSize({width:320,height:844});await finish.scrollIntoViewIfNeeded();assert.ok(await finish.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}));await frame(gm,'archive-mobile');await finish.click();await finish.waitFor({state:'detached'});
 await journal.locator('[data-vtt-route-archive]').click();await journal.getByRole('button',{name:/^Вылазка 1/}).click();await journal.getByRole('button',{name:'Ход 1',exact:true}).click();await journal.getByText('2, 0 → 1, 0',{exact:false}).waitFor();await journal.getByRole('button',{name:'Ход 2',exact:true}).click();await journal.getByText('1, 0 → 2, 0',{exact:false}).waitFor();assert.equal(await journal.getByRole('button',{name:/^Текущий маршрут/}).count(),0);
 await frame(gm,'archive-two-turns');await gm.setViewportSize({width:1363,height:936});const archivedBytes=await snapshot();const backup=JSON.parse(archivedBytes).vttMaster.snapshot;
 assert.equal(backup.recovery.routeHistory.journal.active,null);assert.equal(backup.recovery.routeHistory.journal.archive.length,1);assert.equal(backup.recovery.routeHistory.journal.archive[0].turns.length,2);assert.equal(backup.calendar.climate,'winter');assert.equal(backup.weather.current,'blizzard');
 await Promise.all([gm.reload(),a.reload(),b.reload()]);await waitVttResume(gm);await Promise.all([guestPos(a,'2,0'),guestPos(b,'2,0')]);await tab(gm,'hexcrawl');await journal.locator('[data-vtt-route-archive]').click();await journal.getByRole('button',{name:/^Вылазка 1/}).waitFor();
 await journal.locator('[data-vtt-route-last]').click();await move(a,3,'1,0');await finish.waitFor();await journal.locator('[data-vtt-route-archive]').click();await journal.getByRole('button',{name:/^Текущий маршрут/}).waitFor();await journal.getByRole('button',{name:/^Вылазка 1/}).waitFor();
 // Restore exported archived state from the real settings entry point.
 await tab(gm,'settings');const [chooser]=await Promise.all([gm.waitForEvent('filechooser'),files.getByRole('button',{name:'Загрузить JSON',exact:true}).click()]);await chooser.setFiles({name:'classic-archived.json',mimeType:'application/json',buffer:archivedBytes});
 const choice=gm.locator('[data-vtt-backup-choice]');await choice.getByRole('radio',{name:/Восстановить всё из JSON/}).check();await gm.locator('[data-vtt-restore-confirm]').click();await choice.waitFor({state:'detached'});await party('2,0');await Promise.all([guestPos(a,'2,0'),guestPos(b,'2,0')]);
 await tab(gm,'hexcrawl');await journal.locator('[data-vtt-route-last]').click();assert.equal(await finish.count(),0);await journal.locator('[data-vtt-route-archive]').click();await journal.getByRole('button',{name:/^Вылазка 1/}).waitFor();assert.equal(await journal.getByRole('button',{name:/^Текущий маршрут/}).count(),0);
 const final=JSON.parse(await snapshot()).vttMaster.snapshot;assert.deepEqual(final.recovery.routeHistory.journal,backup.recovery.routeHistory.journal);assert.equal(final.calendar.climate,'winter');assert.equal(final.weather.current,'blizzard');assert.deepEqual(errors,[]);
 // A larger company keeps three identifiable portraits and one overflow count.
 for(const name of ['Лин','Оса','Торн']){await tab(a,'characters');await a.locator('.crow-create-toggle:visible').click();await a.getByRole('button',{name:'Новый персонаж',exact:true}).click();await a.locator('#assigned-hero-name').fill(name);await a.locator('#save-assigned-hero').click();await a.locator('#assigned-heroes').getByRole('button',{name,exact:true}).waitFor();}
 for(const p of [gm,a,b]){await tab(p,'hexcrawl');const widget=p.locator('[data-party-widget]');await widget.locator('[data-lane=party] .jr-count-overflow').filter({hasText:'+2'}).waitFor();assert.equal(await widget.locator('[data-lane=party] img').count(),3);assert.ok(await widget.evaluate(el=>el.scrollWidth<=el.clientWidth+1));}
 await frame(a,'party-portraits-overflow-mobile');
 console.log('PASS Classic GM + two actual guests RU/EN, direct map one click, only proposer cancel, manual archive after return, hidden from guests, mobile hit, F5 and exported restore, seasonal climate and manually selected severe weather with no Crows penalty/cycle.');
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r));}
