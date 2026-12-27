import {uploadEditorMap} from './editor-tabs.mjs';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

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
 const before=await snap();await Promise.all([show(gm),show(guest),show(other)]);
 const base=p=>pane(p).locator('.jr-base');const active=p=>pane(p).locator('.jr-group:not(.jr-base)');
 const guestButton=(p,name)=>pane(p).getByRole('button',{name,exact:true});
 // Classic defaults to active, with explicit membership administration.
 console.log('GM PARTY',await pane(gm).innerText());console.log('OTHER PARTY',await pane(other).innerText());console.log('OTHER BUTTONS',await pane(other).getByRole('button').evaluateAll(s=>s.map(x=>[x.innerText,x.getAttribute('aria-label'),x.disabled])));
 assert.equal(await guestButton(guest,'Boris leave').count(),0);
 if(await guestButton(other,'Boris leave').count()===0){await guestButton(other,'Boris take').click();await guestButton(other,'Boris leave').waitFor()}
 await guestButton(other,'Boris leave').click();await guestButton(other,'Boris take').waitFor();
 await base(gm).getByRole('button',{name:'Boris',exact:true}).waitFor();
 const left=await snap();
 assert.deepEqual(left.position,before.position);
 assert.ok(left.recovery.expedition.profiles.find(p=>p.id===b).away);
 assert.deepEqual(left.recovery.heroes,before.recovery.heroes);assert.deepEqual(left.recovery.inventory,before.recovery.inventory);
 await show(gm);await pane(gm).getByRole('button',{name:/^Boris (в путь|в отряд)$/i}).click();
 await active(gm).getByRole('button',{name:'Boris',exact:true}).waitFor();
 await other.reload();await tab(other,'characters');await see(other,'Boris').waitFor();assert.equal(await see(other,'Boris').getAttribute('data-crow-hero-tab'),b);
 await see(other,'Boris').click();await other.getByRole('button',{name:'Play',exact:true}).tap();
 await other.locator('.classic-parameter-pair').filter({hasText:/9\s*\/\s*12/}).waitFor();
 await pack.locator('[data-entry="'+item+'"]').getByText('Sword',{exact:true}).waitFor();
 const after=await snap();assert.deepEqual(after.position,before.position);
 assert.equal(after.recovery.expedition.profiles.find(p=>p.id===b).away,false);
 assert.deepEqual(after.recovery.heroes,before.recovery.heroes);assert.deepEqual(after.recovery.inventory,before.recovery.inventory);
 console.log('PASS Classic membership: two distinct heroes and owners, excluded and restored same ID, no foreign action, 9/12 manual Hits, exact item ID, location and state unchanged, F5.');
}finally{await browser.close();await new Promise(r=>site.httpServer.close(r))}
