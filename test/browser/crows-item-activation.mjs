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
 await gm.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
 await gm.locator('input[type=file]').first().setInputFiles({name:'folio.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
 await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
 await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();
 await chooseVttStart(gm);
 await tab(gm,'settings');
 const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
 invite.searchParams.set('lang','ru');
 await guest.goto(invite.href);
 await tab(guest,'characters');
 const menu=guest.locator('.crow-create-menu');
 await menu.locator('.crow-create-toggle').click();
 const [picker]=await Promise.all([guest.waitForEvent('filechooser'),guest.getByRole('button',{name:'Загрузить',exact:true}).click()]);
 const book=crypto.randomUUID(),knife=crypto.randomUUID(),sword=crypto.randomUUID();
 const bundle={schema:'hexcrawl-crows-hero',version:1,edition:'PT3',
  hero:{name:'Мира',description:'',crow:{edition:'PT3',version:1,stamina:2,maxStamina:7,mind:1,strength:1,agility:2,
    speed:5,handEntry1:knife,handEntry2:book,slotEntry2:sword}},
  items:[{id:knife,name:'Knife',quantity:1,gear:{width:1,stack:1,catalogue:'Knife'}},
    {id:sword,name:'Sword',quantity:1,gear:{width:1,stack:1,itemId:'crow-pt3-item-sword',catalogue:'Sword'}},
    {id:book,name:'Spellbook · minor healing',quantity:1,gear:{width:1,stack:1,catalogue:'Spellbook · minor healing'}}],
  pets:[],cargo:[]};
 await picker.setFiles({name:'item-actions.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bundle))});
 await guest.getByRole('button',{name:'Мира',exact:true}).waitFor();
 await guest.locator('[data-section=sheet]').click();
 const hand1=guest.locator('[data-crow-place="hand:1"]'),hand2=guest.locator('[data-crow-place="hand:2"]');
 const attack=hand1.locator('..').getByRole('button',{name:/^Бросок атаки в чат(?: · Вблизи)?$/});
 const result=guest.locator('.crow-hand-result');
 await attack.waitFor();
 const top=guestForm.locator('.crow-play-header');
 await top.getByText('Скорость 5',{exact:true}).waitFor();
 assert.equal(await top.locator('[data-crow-play-stat]:visible').count(),3);
 const placeEquipment=async(place,query,id)=>{
   await guest.locator('[data-crow-place="'+place+'"]').click();
   const editor=guestForm.locator('[data-inventory-action="inventory-add"]');
   await editor.getByRole('textbox').fill(query);
   await editor.locator('[data-crow-catalogue-choice="'+id+'"]').click();
   await editor.getByRole('button',{name:'Добавить вещь'}).click();
   await guest.locator('[data-crow-place="'+place+'"][data-crow-empty=false][data-crow-anchor=true]').waitFor();
 };
 await placeEquipment('pack:4','Light Armor','crow-pt3-item-light-armor');
 await placeEquipment('pack:6','Shield','crow-pt3-item-shield');
 const suit=guestForm.locator('[data-crow-place="pack:4"]');
 const protection=top.locator('[data-crow-armor-summary]');
 const wear=suit.locator('..').getByRole('button',{name:/Надеть броню|Снять броню/});
 await suit.locator('.crow-worn-marker').waitFor();
 await protection.getByText('5 / 5',{exact:true}).waitFor();
 const caps=await top.locator('.crow-play-primary .crow-play-maximum:visible').evaluateAll(elements=>elements.map(element=>{
   const style=getComputedStyle(element);return [style.color,style.opacity,style.fontWeight];
 }));
 assert.equal(caps.length,4,'defense, stamina, wound capacity and speed share the muted maximum style');
 assert.ok(caps.every(cap=>JSON.stringify(cap)===JSON.stringify(caps[0])),'one muted capacity style for all three stats');
 assert.doesNotMatch(await protection.getAttribute('title'),/Щит/,'packed shield contributes nothing');
 await wear.click();
 await protection.getByText('0 / 0',{exact:true}).waitFor();
 assert.equal(await suit.locator('.crow-worn-marker').count(),0);
 await wear.click();
 await protection.getByText('5 / 5',{exact:true}).waitFor();
 await suit.click();
 const ad=guestForm.getByRole('spinbutton',{name:/Текущая защита/});
 await ad.fill('0');await ad.press('Enter');
 await protection.getByText('0 / 5',{exact:true}).waitFor();
 await shot(guest,'play-stat-band-390.png');
 assert.equal(await guest.locator('[data-crow-place="pack:2"]').locator('..').locator('.crow-slot-action').count(),0);
 assert.equal(await hand1.locator('..').locator('.crow-slot-action select').count(),0,'hand has direct actions');
 const lost=loopback.dropNextResponse(({view,body})=>view==='heroes'&&Boolean(body)&&JSON.parse(body).kind==='crow-activate-item');
 await attack.click();
 await result.filter({hasText: /Мира атакует ножом/}).waitFor({timeout:30000});
 assert.deepEqual(lost.statuses,[200],'the accepted action lost one response; the original request was retried');
 await hand2.locator('..').getByRole('button',{name:'Исцелить себя · в чат',exact:true}).click();
 await result.filter({hasText: /Мира применяет «Малое исцеление»/}).waitFor();
 await tab(gm,'characters');
 await gm.getByRole('button',{name:'Мира',exact:true}).click();
 await gm.locator('[data-section=sheet]').click();
 // A guest's cast advances the host room revision. Wait for the authoritative
 // master-sheet result instead of dragging from the previous projection.
 await gmForm.locator('.crow-hand-result').filter({hasText:/Малое исцеление|Minor Healing/}).waitFor();
 const source=await gm.locator('[data-crow-place="pack:2"]').boundingBox();
 const target=await gm.locator('[data-crow-place="hand:1"]').locator('..').locator('.crow-slot-action').boundingBox();
 assert.ok(source&&target);
 const a={x:source.x+source.width/2,y:source.y+source.height/2},b={x:target.x+target.width/2,y:target.y+target.height/2};
 await gm.mouse.move(a.x,a.y);await gm.mouse.down();
 await gm.mouse.move(a.x+12,a.y,{steps:5});await gm.mouse.move(b.x,b.y,{steps:16});
 await gm.mouse.move(b.x+1,b.y,{steps:2});await gm.mouse.up();
 await hand1.getByText(/^(Меч|Sword)$/).waitFor().catch(async error=>{
   console.error('Hand after the swap:',await hand1.textContent());
   throw error;
 });
 assert.equal(await hand1.locator('..').locator('.crow-slot-action select').count(),0,'hand has direct actions');
 await attack.click();
 await result.filter({hasText: /Мира атакует вблизи: Меч/}).waitFor();
 await result.getByRole('button',{name:'Чат',exact:true}).click();
 assert.equal(await guest.locator('[data-vtt-tab=chat]').getAttribute('aria-selected'),'true');
 await tab(gm,'chat');
 const knifeRow=page=>page.locator('ol > li').filter({hasText:/Мира атакует ножом|Мира attacks with a knife/});
 const bookRow=page=>page.locator('ol > li').filter({hasText:/Мира применяет «Малое исцеление»|Мира casts Minor Healing/});
 for(const page of [guest,gm]){
   await knifeRow(page).first().waitFor();
   await bookRow(page).first().waitFor();
   assert.equal(await knifeRow(page).count(),1);
   assert.equal(await bookRow(page).count(),1);
 }
 const swordRow=page=>page.locator('ol > li').filter({hasText:/Мира атакует вблизи: Меч|Мира makes a melee attack: Sword/});
 for(const page of [guest,gm]){
   await swordRow(page).first().waitFor();
   assert.equal(await swordRow(page).count(),1);
 }
 const before=[await knifeRow(guest).textContent(),await bookRow(guest).textContent()];
 await shot(guest,'item-actions-guest.png');
 await guest.reload();
 await tab(guest,'chat');
 await knifeRow(guest).first().waitFor();
 await bookRow(guest).first().waitFor();
 assert.equal(await knifeRow(guest).count(),1);
 assert.equal(await bookRow(guest).count(),1);
 assert.deepEqual([await knifeRow(guest).textContent(),await bookRow(guest).textContent()],before);
 await tab(guest,'characters');
 await guest.getByRole('button',{name:'Мира',exact:true}).click();
 await guestForm.locator('[data-section=sheet]').click();
 await protection.getByText('0 / 5',{exact:true}).waitFor();
 await hand2.click();
 await guest.getByRole('button',{name:'Переложить',exact:true}).click();
 await guest.locator('.crow-position-destination[data-crow-pack-focus="pack:7"]').click();
 await guest.locator('[data-crow-place="pack:6"]').click();
 await guest.getByRole('button',{name:'Переложить',exact:true}).click();
 await guest.locator('.crow-position-destination[data-crow-pack-focus="hand:2"]').click();
 await protection.getByText('5 / 10',{exact:true}).waitFor();
 assert.match(await protection.getAttribute('title'),/Щит 5 \/ 5/);
 console.log('Crows actions: wielded Knife and Minor Healing authorized as guest; lost Knife receipt retried once, both typed results delivered to GM and guest, unchanged and unduplicated after reload.');
}finally{
 await browser.close();
 await new Promise(resolve=>server.httpServer.close(resolve));
}
