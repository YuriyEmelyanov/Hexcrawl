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
const GM=/^(Гекскроул|Hexcrawl)$/;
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
 await gm.locator('.controls--transfer > button:not([disabled])').waitFor();
 await gm.locator('input[type=file]').first().setInputFiles({name:'classic-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await gm.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
 await gm.getByRole('button',{name:GM}).click();
 await chooseVttStart(gm);
 await tab(gm,'settings');
 const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
 invite.searchParams.set('lang','en');
 await Promise.all([guest.goto(invite.href),other.goto(invite.href)]);
 await Promise.all([tab(gm,'characters'),tab(guest,'characters'),tab(other,'characters')]);
 await guest.locator('#hero-player-name').filter({hasText:'You:'}).waitFor();
 await other.locator('#hero-player-name').filter({hasText:'You:'}).waitFor();
 assert.equal(await plus(gm).textContent(),'Добавить персонажа');
 assert.equal(await plus(guest).textContent(),'Add character');
 const nameBy=(page,hero)=>see(page,hero);
 async function assertVisibleTab(page,hero){
   const bounds=await tabs(page).boundingBox(),button=await see(page,hero).boundingBox();
   assert.ok(bounds&&button&&button.x>=bounds.x-1&&button.x+button.width<=bounds.x+bounds.width+1,JSON.stringify({bounds,button,hero}));
 }
 async function makeGuest(hero){
   await plus(guest).click();
   await guest.getByRole('button',{name:add,exact:true}).click();
   await guest.locator('#assigned-hero-name').fill(hero);
   await guest.locator('#save-assigned-hero').click();
   await nameBy(guest,hero).waitFor();
   await nameBy(gm,hero).waitFor();
 }
 await makeGuest('Scout Iris');
 await makeGuest('Wayfinder Linden');
 await makeGuest('Nomad Blackthorn');
 await makeGuest('Cartographer Alder');
 await assertVisibleTab(guest,'Cartographer Alder');
 assert.equal(await plus(guest).textContent(),'+');
 // Plus is outside the scrolling tabs and stays reachable with a long roster.
 const bounds=()=>plus(guest).boundingBox();
 const before=await bounds();
 assert.ok(before&&before.x+before.width<=390,'add control remains inside the mobile viewport');
 const tabMetrics=await tabs(guest).evaluate(el=>{el.scrollLeft=el.scrollWidth;return [el.clientWidth,el.scrollWidth,el.scrollLeft];});
 assert.ok(tabMetrics[1]>tabMetrics[0]&&tabMetrics[2]>0,JSON.stringify(tabMetrics));
 assert.equal((await bounds())?.x,before?.x);
 assert.equal(await guest.locator('.crow-play-sheet:visible, [data-crow-level]:visible').count(),0);
 await plus(gm).click();
 await gm.getByRole('button',{name:add,exact:true}).click();
 const newForm=gm.locator('[data-vtt-section=heroes] form.vtt-hero-card');
 await newForm.getByRole('textbox',{name:'Имя',exact:true}).fill('Герой мастера');
 await newForm.getByRole('button',{name:'Сохранить героя',exact:true}).click();
 await see(gm,'Герой мастера').waitFor();
 assert.equal(await see(guest,'Герой мастера').count(),0);
 await see(gm,'Scout Iris').click();
 await openEdit(gm,editName).click();
 await field(gm,editName).fill('Iris North');
 await field(gm,editName).press('Enter');
 await see(guest,'Iris North').waitFor();
 const heroId=await see(guest,'Iris North').getAttribute('data-crow-hero-tab');
 await see(guest,'Iris North').click();
 await openEdit(guest,editName).click();
 await field(guest,editName).fill('Cancelled name');
 await field(guest,editName).press('Escape');
 await openEdit(guest,editName).getByText('Iris North',{exact:true}).waitFor();
 assert.equal(await see(gm,'Cancelled name').count(),0);
 await openEdit(guest,editDesc).click();
 await field(guest,editDesc).pressSequentially('Map');
 await field(guest,editDesc).press('Enter');
 await field(guest,editDesc).pressSequentially('and rope');
 assert.equal(await field(guest,editDesc).inputValue(),'Map\nand rope');
 await guest.locator('.classic-hero-identity').getByRole('button',{name:'Done',exact:true}).tap();
 await openEdit(gm,editDesc).getByText(/Map\s+and rope/).waitFor();
 assert.equal(await other.locator('#assigned-heroes button:visible').count(),0);
 const proof=process.env.CLASSIC_HERO_EVIDENCE;
 if(proof){await mkdir(proof,{recursive:true});await guest.screenshot({path:join(proof,'classic-guest-mobile.png')});await gm.screenshot({path:join(proof,'classic-master-desktop.png')});}
 await guest.getByRole('button',{name:archive,exact:true}).click();
 assert.equal(await guest.getByRole('button',{name:/delete permanently/i}).count(),0);
 await guest.getByRole('button',{name:confirm,exact:true}).click();
 await see(gm,'Iris North').waitFor({state:'detached'});
 await see(guest,'Iris North').waitFor({state:'detached'});
 await plus(other).click();await other.getByRole('button',{name:restore,exact:true}).click();
 await other.getByText('The archive is empty.',{exact:true}).waitFor();
 await guest.reload();await tab(guest,'characters');await plus(guest).waitFor();
 await plus(guest).click();await guest.getByRole('button',{name:restore,exact:true}).click();
 await guest.locator('.crow-create-menu').getByRole('button',{name:'Iris North',exact:true}).click();
 await see(guest,'Iris North').waitFor();
 assert.equal(await see(guest,'Iris North').getAttribute('data-crow-hero-tab'),heroId);
 await assertVisibleTab(guest,'Iris North');
 await openEdit(guest,editDesc).getByText(/Map\s+and rope/).waitFor();
 await see(gm,'Iris North').click();
 await gm.getByRole('button',{name:archive,exact:true}).click();
 assert.equal(await gm.getByRole('button',{name:/Удалить навсегда/}).count(),0);
 await gm.getByRole('button',{name:confirm,exact:true}).click();
 await see(guest,'Iris North').waitFor({state:'detached'});
 await plus(gm).click();await gm.getByRole('button',{name:restore,exact:true}).click();
 await gm.locator('.crow-create-menu').getByRole('button',{name:'Iris North',exact:true}).click();
 await see(guest,'Iris North').waitFor();
 assert.equal(await see(guest,'Iris North').getAttribute('data-crow-hero-tab'),heroId);
 console.log('PASS Classic shared shell: RU desktop master and EN mobile guest, creation, inline name and multiline description, Escape, pinned plus, reversible private archive.');
}finally{await browser.close();await new Promise(r=>site.httpServer.close(r));}
