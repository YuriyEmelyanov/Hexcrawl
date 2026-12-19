import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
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
await Promise.all([gmContext,guestContext].map(context=>loopback.attach(context)));
const [gm,guest]=await Promise.all([gmContext,guestContext].map(context=>context.newPage()));
for(const page of [gm,guest])page.setDefaultTimeout(15000);
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`).click();
const guestForm=guest.locator('#assigned-hero-form');
const gmForm=gm.locator('form.vtt-hero-card');
const waitValue=(page,selector,value)=>page.waitForFunction(([selector,value])=>document.querySelector(selector)?.value===value,[selector,value]);
async function shot(page,file){
 const dir=process.env.CROWS_HERO_EVIDENCE;if(!dir)return;
 await mkdir(dir,{recursive:true});await page.screenshot({path:join(dir,file)});
}
try{
 const origin=server.resolvedUrls.local[0],file=regionFixture();
 file.ui.crowsEnabled=true;
 await gm.goto(origin);
 await gm.locator('.controls--transfer > button:not([disabled])').waitFor();
 await gm.locator('input[type=file]').first().setInputFiles({name:'folio.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
 await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
 await gm.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
 await chooseVttStart(gm);
 await tab(gm,'settings');
 const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
 invite.searchParams.set('lang','ru');
 await guest.goto(invite.href);
 await tab(guest,'characters');
 const menu=guest.locator('details.crow-create-menu');
 await menu.locator('summary').waitFor();
 assert.equal(await guest.locator('#hero-player-name').isVisible(),false);
 await menu.locator('summary').click();
 await menu.getByRole('button',{name:'Сгенерировать героя',exact:true}).waitFor().catch(async error=>{
  console.error('Create menu',await menu.evaluate(n=>n.outerHTML));throw error;
 });
 assert.equal(await menu.locator('button:visible').count(),2);
 await menu.getByRole('button',{name:'Сгенерировать героя',exact:true}).click();
 await guestForm.locator('[data-section=sheet]').click();
 await guestForm.locator('[data-crow-place="pack:08"],[data-crow-place="pack:8"]').first().waitFor();

 const asFile=value=>({name:'crows-hero.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))});
 const choose=async(page,value)=>{
   const [picker]=await Promise.all([page.waitForEvent('filechooser'),page.getByRole('button',{name:/^(Загрузить|Load character)$/}).click()]);
   await picker.setFiles(asFile(value));
 };
 const exportHero=async(page)=>{
   const [file]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:/^(Выгрузить героя|Export character)$/}).click()]);
   assert.equal(file.suggestedFilename(),'crows-hero.json');
   return JSON.parse(await readFile(await file.path(),'utf8'));
 };
 const original=await exportHero(guest);
 assert.equal(original.schema,'hexcrawl-crows-hero');
 assert.equal(original.edition,'PT3');
 assert.ok(original.items.length);
 assert.equal('playerId' in original,false);
 assert.equal('token' in original,false);
 const guestTabs=guest.locator('#assigned-heroes [data-crow-hero-tab]');
 await choose(guest,{schema:'hexcrawl-hero-access',version:1,room:'not-a-game',token:'not-a-token'});
 await guest.getByText('Выберите файл персонажа Crows PT3, не JSON доступа.').waitFor();
 assert.equal(await guestTabs.count(),1);
 const drop=loopback.dropNextResponse(({view,body})=>view==='heroes'&&Boolean(body)&&JSON.parse(body).kind==='import-crow-hero',2);
 await choose(guest,original);
 await guest.getByRole('button',{name:'Повторить загрузку',exact:true}).waitFor({timeout:30000});
 assert.deepEqual(drop.statuses,[200,200]);
 await guest.getByRole('button',{name:'Повторить загрузку',exact:true}).click();
 await guest.getByText('Персонаж загружен.',{exact:true}).waitFor();
 assert.equal(await guestTabs.count(),2,'retries return the same imported hero');
 const imported=await exportHero(guest);
 assert.notEqual(imported.hero.name,original.hero.name,'the new copy is clearly named');
 assert.equal(imported.items.length,original.items.length);
 await choose(guest,original);
 await guest.waitForFunction(()=>document.querySelectorAll('#assigned-heroes [data-crow-hero-tab]').length===3);
 await guest.getByText('Персонаж загружен.',{exact:true}).waitFor();
 await guest.reload();await tab(guest,'characters');
 await guest.waitForFunction(()=>document.querySelectorAll('#assigned-heroes [data-crow-hero-tab]').length===3);
 await tab(gm,'characters');
 await choose(gm,original);
 await gm.getByText(/^(Персонаж загружен[.]|Character imported[.])$/).waitFor();
 assert.equal(await gm.locator('[data-crow-hero-tab]').count(),4,'GM imports another intentional copy');
 assert.equal((await exportHero(gm)).items.length,original.items.length);
 assert.equal(await guestTabs.count(),3,'guest cannot see the GM copy');
 assert.equal(await guest.getByRole('button',{name:'Убрать из игры',exact:true}).count(),0);
 const masterActive=gm.locator('[data-crow-hero-tab][aria-pressed="true"]');
 const archivedId=await masterActive.getAttribute('data-crow-hero-tab');
 const activeName=await masterActive.textContent();
 const expectedNeighbor=await gm.locator('[data-crow-hero-tab]').evaluateAll((buttons,id)=>{
   const at=buttons.findIndex(button=>button.dataset.crowHeroTab===id);
   return (buttons[at+1]??buttons[at-1])?.dataset.crowHeroTab;
 },archivedId);
 await gm.getByRole('button',{name:/^(Убрать из игры|Remove from play)$/}).click();
 await gm.getByText(/^(Герой исчезнет из активных|The hero leaves active play)/).waitFor();
 await gm.getByRole('button',{name:/^(Убрать в архив|Move to archive)$/}).click();
 await gm.locator('[data-crow-hero-tab="'+archivedId+'"]').waitFor({state:'detached'});
 assert.equal(await masterActive.getAttribute('data-crow-hero-tab'),expectedNeighbor);
 await tab(gm,'settings');
 const archive=gm.locator('[data-vtt-section=crow-archive]');
 await archive.locator('summary').click();
 await archive.getByText(activeName,{exact:false}).waitFor();
 await archive.getByRole('button',{name:/^(Восстановить на базе|Restore at base)$/}).click();
 await archive.getByText(/^(Персонаж восстановлен на базе[.]|Character restored at base[.])$/).waitFor();
 await tab(gm,'characters');
 await gm.locator('[data-crow-hero-tab="'+archivedId+'"]').waitFor();
 assert.equal(await guestTabs.count(),3,'guest never gains access to the master copy from archive/restore');
 console.log('Crows portable: separate credential picker, actual guest and GM export/import, retry/reload, deliberate copy and authorized same-ID archive/restore.');
}finally{
 await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));
}
