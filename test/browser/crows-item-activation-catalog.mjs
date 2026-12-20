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
 const menu=guest.locator('.crow-create-menu');
 await menu.locator('.crow-create-toggle').click();
 const [picker]=await Promise.all([guest.waitForEvent('filechooser'),guest.getByRole('button',{name:'Загрузить',exact:true}).click()]);
 const book=crypto.randomUUID(),knife=crypto.randomUUID(),ammo=crypto.randomUUID();
 const bundle={schema:'hexcrawl-crows-hero',version:1,edition:'PT3',
  hero:{name:'Мира',description:'',crow:{edition:'PT3',version:1,stamina:2,maxStamina:7,mind:1,strength:1,agility:2,
    handEntry1:knife,beltEntry1:ammo,slotEntry2:book}},
  items:[{id:knife,name:'Shortbow',quantity:1,gear:{width:1,stack:1,itemId:'crow-pt3-item-shortbow',catalogue:'Shortbow'}},
    {id:ammo,name:'Quiver of arrows',quantity:1,gear:{width:1,stack:1,itemId:'crow-pt3-item-quiver-of-arrows',catalogue:'Quiver of arrows'}},
    {id:book,name:'Fire Hands Book',quantity:1,gear:{width:1,stack:1,itemId:'crow-pt3-item-spellbook-fire-hands',catalogue:'Spellbook · fire hands'}}],
  pets:[],cargo:[]};
 await picker.setFiles({name:'item-actions.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bundle))});
 await guest.getByRole('button',{name:'Мира',exact:true}).waitFor();
 await guest.locator('[data-section=sheet]').click();
 const firstHand=guest.locator('[data-crow-place="hand:1"]');
 const secondHand=guest.locator('[data-crow-place="hand:2"]');
 assert.equal(await firstHand.getAttribute('data-inventory-entry'),await secondHand.getAttribute('data-inventory-entry'));
 const quickBow=firstHand.locator('..').getByRole('button',{name:'Бросок атаки в чат',exact:true});
 await quickBow.waitFor();
 assert.equal(await guest.locator('[data-crow-place="pack:2"]').locator('..').locator('.crow-slot-action').count(),0);
 for(const select of await firstHand.locator('..').locator('.crow-slot-action select').all()){
   assert.equal(await select.inputValue(),'');
   assert.equal(await quickBow.isEnabled(),false);
   await select.selectOption({index:1});
 }
 const lost=loopback.dropNextResponse(({view,body})=>view==='heroes'&&Boolean(body)&&JSON.parse(body).kind==='crow-activate-item');
 await quickBow.click();
 await guest.getByText('Результат в чате игры.',{exact:true}).waitFor({timeout:30000});
 assert.deepEqual(lost.statuses,[200],'the accepted action lost one response; the original request was retried');
 await guest.locator('[data-crow-place="belt:1"]').click();
 await guest.getByText('Боеприпасы 19 / 20',{exact:true}).waitFor();
 await firstHand.click();
 await guest.getByRole('button',{name:'Переложить',exact:true}).click();
 await guest.locator('button.crow-position-destination[data-crow-pack-focus="pack:1"]').click();
 await secondHand.locator('..').waitFor();
 await guest.locator('[data-crow-place="pack:2"]').click();
 await guest.getByRole('button',{name:'Переложить',exact:true}).click();
 await guest.locator('button.crow-position-destination[data-crow-pack-focus="hand:1"]').click();
 await firstHand.locator('..').getByRole('button',{name:'Бросок заклинания в чат',exact:true}).click();
 await guest.getByText('Результат в чате игры.',{exact:true}).waitFor();
 await tab(guest,'chat');
 await tab(gm,'chat');
 const knifeRow=page=>page.locator('ol > li').filter({hasText:/Мира атакует на расстоянии: Короткий лук|Мира makes a ranged attack: Shortbow/});
 const bookRow=page=>page.locator('ol > li').filter({hasText:/Мира бросает заклинание: Книга: Огненные руки|Мира rolls spell: Fire Hands Book/});
 for(const page of [guest,gm]){
   await knifeRow(page).first().waitFor();
   await bookRow(page).first().waitFor();
   assert.equal(await knifeRow(page).count(),1);
   assert.equal(await bookRow(page).count(),1);
 }
 const before=[await knifeRow(guest).textContent(),await bookRow(guest).textContent()];
 await shot(guest,'catalog-item-actions-guest.png');
 await guest.reload();
 await tab(guest,'chat');
 await knifeRow(guest).first().waitFor();
 await bookRow(guest).first().waitFor();
 assert.equal(await knifeRow(guest).count(),1);
 assert.equal(await bookRow(guest).count(),1);
 assert.deepEqual([await knifeRow(guest).textContent(),await bookRow(guest).textContent()],before);
 console.log('Crows actions: two-hand Shortbow, exact belt-ammo debit despite lost response, and canonical Fire Hands roll; both typed results delivered once to guest and GM and unchanged after reload.');
}finally{
 await browser.close();
 await new Promise(resolve=>server.httpServer.close(resolve));
}
