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
const guestContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
await Promise.all([gmContext,guestContext].map(context=>loopback.attach(context)));
const [gm,guest]=await Promise.all([gmContext,guestContext].map(context=>context.newPage()));
for(const page of [gm,guest])page.setDefaultTimeout(15000);
const pageErrors=[];
for(const page of [gm,guest])page.on('pageerror',error=>pageErrors.push(error.message));
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`).click();
const guestForm=guest.locator('#assigned-hero-form');
const gmForm=gm.locator('form.vtt-hero-card');
const waitValue=(page,selector,value)=>page.waitForFunction(([selector,value])=>document.querySelector(selector)?.value===value,[selector,value]);
const openField=async(field)=>{
 const key=(await field.getAttribute('data-crow-field')).slice(5);
 const trigger=field.page().locator('[data-crow-edit-field="'+key+'"]:visible');
 if(!await field.isVisible())await trigger.click();
 return field;
};
const fillField=async(field,value)=>{await openField(field);await field.fill(value);};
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
 const held=loopback.holdNextResponse(({view,body})=>view==='heroes'&&Boolean(body)&&JSON.parse(body).kind==='register-hero-player');
 await guest.goto(invite.href);
 await tab(guest,'characters');
 const menu=guest.locator('.crow-create-menu');
 const heroPage=guest.locator('#player-heroes');
 const assertCreationBounds=async(activeMenu=menu)=>{
   await activeMenu.locator('.crow-add-options:not([hidden])').first().evaluate(node=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const geometry=await activeMenu.locator('.crow-add-options:not([hidden])').first().evaluate(node=>{
     const strip=node.closest('.crow-hero-strip').getBoundingClientRect();
     const rect=node.getBoundingClientRect();
     return {left:rect.left, right:rect.right, stripLeft:strip.left, stripRight:strip.right,
       viewport:document.documentElement.clientWidth, width:rect.width};
   });
   assert.ok(geometry.width>0&&geometry.left>=Math.max(0,geometry.stripLeft)-1&&
     geometry.right<=Math.min(geometry.viewport,geometry.stripRight)+1,'creation menu fits its strip and window: '+JSON.stringify(geometry));
   const options=activeMenu.locator('.crow-add-options:not([hidden]) button:not([hidden])');
   for(const option of await options.all()){
     const hit=await option.evaluate(node=>{
       const menu=node.closest('.crow-add-options');
       menu.scrollTop+=node.getBoundingClientRect().top-menu.getBoundingClientRect().top-6;
       const r=node.getBoundingClientRect(),v=window.visualViewport;
       const x=r.left+r.width/2,y=r.top+r.height/2;
       return {x,y,hit:node.contains(document.elementFromPoint(x,y)),
         inView:x>=(v?.offsetLeft??0)&&x<(v?.offsetLeft??0)+(v?.width??innerWidth)&&
           y>=(v?.offsetTop??0)&&y<(v?.offsetTop??0)+(v?.height??innerHeight),label:node.textContent};
     });
     assert.ok(hit.inView&&hit.hit,'actual touch target is not clipped by the VTT pane: '+JSON.stringify(hit));
   }

 };

 try {
   assert.equal(await held.arrived,200,'the host accepted registration but the guest has not received authorization');
   await heroPage.getByText('Загружаем персонажей…',{exact:true}).waitFor();
   assert.deepEqual(await heroPage.locator('button:visible, summary:visible').evaluateAll(nodes=>nodes.map(node=>node.outerHTML)),[]);
   assert.equal(await menu.locator('.crow-create-toggle').isVisible(),false);
   assert.equal(await menu.evaluate(element=>!!element.closest('[inert]')),true);
   await tab(guest,'settings');
   const pendingAccess=guest.locator('#vtt-panel-settings').getByText('Доступ игрока',{exact:true});
   await pendingAccess.click();
   const openAccess=guest.locator('#open-hero-access-file');
   assert.equal(await openAccess.isEnabled(),true,'access recovery is not gated by unreceived hero authorization');
   assert.equal(await openAccess.isVisible(),true);
   assert.equal(await guest.locator('#hero-access-file').isVisible(),false,'the native input is not a second visible control');
   assert.equal(await guest.locator('#hero-access-export').isVisible(),false,'the held authorization still gates access export');
   const [pendingChooser]=await Promise.all([guest.waitForEvent('filechooser'),openAccess.click()]);
   assert.equal(await pendingChooser.element().getAttribute('id'),'hero-access-file');
   await pendingChooser.setFiles([]);
   await pendingAccess.click();
   await tab(guest,'characters');
 } finally {held.release();}
 assert.equal(await guest.locator('#hero-player-name').isVisible(),false);
 await menu.locator('.crow-create-toggle').filter({hasText:'Добавить персонажа'}).waitFor();
 assert.equal(await heroPage.getByRole('button',{name:'Загрузить',exact:true}).isVisible(),false);
 assert.deepEqual(await heroPage.locator('button:visible, summary:visible').allTextContents(),['Добавить персонажа']);
 await tab(guest,'settings');
 const access=guest.locator('#vtt-panel-settings').getByText('Доступ игрока',{exact:true});
 await access.click();
 const openAccess=guest.getByRole('button',{name:'Открыть JSON доступа',exact:true});
 await openAccess.waitFor();
 const [accessDownload]=await Promise.all([guest.waitForEvent('download'),guest.locator('#hero-access-export').click()]);
 const accessBytes=await readFile(await accessDownload.path());
 const accessToken=JSON.parse(accessBytes).token;
 const removedCachedAccess=await guest.evaluate(token=>{
   const keys=Object.keys(localStorage).filter(key=>localStorage.getItem(key)===token);
   for(const key of keys)localStorage.removeItem(key);
   return keys;
 },accessToken);
 assert.ok(removedCachedAccess.length>0,'registration had saved its access for reuse');
 const [accessChooser]=await Promise.all([guest.waitForEvent('filechooser'),openAccess.click()]);
 const imported=loopback.holdNextResponse(({view,body})=>view==='heroes'&&!body);
 try {
   await accessChooser.setFiles({name:'hexcrawl-hero-access.json',mimeType:'application/json',buffer:accessBytes});
   assert.equal(await imported.arrived,200,'the native chooser sends the access check to the room');
 } finally {imported.release();}
 await guest.waitForFunction(({keys,token})=>keys.some(key=>localStorage.getItem(key)===token),
   {keys:removedCachedAccess,token:accessToken});
 await access.click();
 await tab(guest,'characters');
 await menu.locator('.crow-create-toggle').click();
 await menu.getByRole('button',{name:'Сгенерировать',exact:true}).waitFor().catch(async error=>{
  console.error('Create menu',await menu.evaluate(n=>n.outerHTML));throw error;
 });
 assert.equal(await menu.locator('.crow-add-options button:visible').count(),4);
 await assertCreationBounds();
 await guest.keyboard.press('Escape');
 for(const [page,width,height] of [[guest,320,486],[guest,700,350],[gm,390,568],[gm,700,350]]){
   await page.setViewportSize({width,height});
   await tab(page,'characters');
   await page.locator('.workspace-panel-grip:visible').press('Home');
   const activeMenu=page.locator('.crow-create-menu');
   const plus=activeMenu.locator('.crow-create-toggle');
   const touch=page===guest?'tap':'click';
   await plus[touch]();
   await assertCreationBounds(activeMenu);
   await activeMenu.getByRole('button',{name:/^(Вернуть из архива|Restore from archive)$/})[touch]();
   await assertCreationBounds(activeMenu);
   await activeMenu.getByRole('button',{name:/^(Назад|Back)$/})[touch]();
   if(page===guest&&width===320){
     const mobileSession=await guestContext.newCDPSession(guest);
     try{
       await mobileSession.send('Emulation.setPageScaleFactor',{pageScaleFactor:1.2});
       await guest.waitForFunction(()=>window.visualViewport?.scale>1.1);
       await assertCreationBounds(activeMenu);
     }finally{
       await mobileSession.send('Emulation.setPageScaleFactor',{pageScaleFactor:1});
       await mobileSession.detach();
     }
   }
   await plus[touch]();
   assert.equal(await plus.getAttribute('aria-expanded'),'false');
 }
 await gm.setViewportSize({width:1363,height:936});
 await guest.setViewportSize({width:390,height:844});
 await menu.locator('.crow-create-toggle').press('Enter');
 await guest.waitForFunction(()=>document.activeElement?.textContent?.trim()==='Сгенерировать');
 await guest.keyboard.press('Escape');
 assert.equal(await menu.locator('.crow-create-toggle').evaluate(node=>node===document.activeElement),true);
 await menu.locator('.crow-create-toggle').tap();
 await menu.getByRole('button',{name:'Сгенерировать',exact:true}).tap();
 await guestForm.getByRole('button',{name:'Игра',exact:true}).waitFor();
 assert.deepEqual(await guestForm.locator('.crow-local-tabs button').allTextContents(),['Игра','О персонаже','Схроны','Питомцы']);
 assert.equal(await guestForm.locator('[data-section=sheet]').getAttribute('aria-pressed'),'true');
 assert.equal(await guestForm.locator('.crow-position-pack').isVisible(),true);
 const knife=guestForm.locator('[data-crow-item-kind=weapon][data-inventory-entry]').filter({hasText:'Нож'}).first();
 await knife.locator('svg[data-crow-item-icon]').waitFor();
 assert.equal(await knife.locator('svg[data-crow-item-icon]').getAttribute('data-crow-item-icon'),'bowie-knife');
 assert.match(await knife.locator('.crow-item-meaning').textContent(),/Атака/);
 assert.doesNotMatch(await knife.locator('.crow-item-meaning').textContent(),/Оружие/);
 assert.match(await knife.getAttribute('aria-label'),/Оружие/);

 assert.equal(await guestForm.locator('[data-crow-play-stat]:visible').count(),3);
 assert.equal(await guestForm.locator('[data-crow-edit-field=xp]').isVisible(),true);
 assert.equal(await guestForm.locator('.crow-condition-choices').isVisible(),true);
 await guestForm.getByText('Эффекты',{exact:true}).waitFor();
 const pips=guestForm.locator('[data-crow-effort-pips]');
 assert.equal(await pips.locator('button[data-available=true]').count(),2);
 assert.equal(await pips.locator('button').allTextContents().then(values=>values.join('')),'');
 assert.equal(await guestForm.locator('[data-crow-field="crow.effort"]').isVisible(),false);
 await pips.getByRole('button',{name:'Потратить одно Усилие',exact:true}).first().click();
 await pips.getByRole('button',{name:'Вернуть одно Усилие',exact:true}).waitFor();
 assert.equal(await pips.locator('button[data-available=true]').count(),1);
 await pips.getByRole('button',{name:'Вернуть одно Усилие',exact:true}).click();
 await pips.locator('button[data-available=true]').nth(1).waitFor();
 await pips.getByRole('button',{name:'Потратить одно Усилие',exact:true}).first().click();
 await pips.getByRole('button',{name:'Вернуть одно Усилие',exact:true}).waitFor();
 const expertise=guestForm.locator('.crow-play-expertise');
 await expertise.waitFor();
 assert.ok((await expertise.textContent()).trim(),'the Effort row still displays expertise text');
 const effortGeometry=await pips.evaluate(node=>{
   const list=node.closest('.crow-effort-group')?.querySelector('.crow-play-expertise');
   return list&&[node.getBoundingClientRect().right,list.getBoundingClientRect().left];
 });
 assert.ok(effortGeometry&&effortGeometry[1]>=effortGeometry[0],'expertises sit beside, not below, the effort pips');
 assert.equal(await guestForm.locator('[data-crow-edit-field=feature]').isVisible(),false);


 const rename=guestForm.getByRole('button',{name:'Переименовать',exact:true});
 const name=guest.locator('#assigned-hero-name');
 assert.equal(await rename.isVisible(),false);
 await guestForm.getByRole('button',{name:'О персонаже',exact:true}).click();
 assert.equal(await guestForm.locator('[data-crow-edit-field=xp]').isVisible(),false);
 assert.equal(await guestForm.locator('[data-crow-field=description]').isVisible(),false);
 assert.equal(await guestForm.locator('[data-crow-edit-field=notes]').isVisible(),true);
 assert.equal(await guestForm.getByRole('button',{name:'Изменить: Описание',exact:true}).isVisible(),true);
 assert.equal(await guestForm.getByText('Заметки',{exact:true}).isVisible(),false);
 assert.equal(await guestForm.locator('.crow-about-identity .crow-compact-caption').textContent(),'Имя');
 assert.equal(await guestForm.locator('[data-crow-edit-field=feature]').isVisible(),true);
 assert.equal(await guestForm.locator('.crow-condition-choices').isVisible(),false);
 const traitRule=guestForm.locator('[data-crow-profile-rule=trait]');
 await traitRule.waitFor();
 assert.ok((await traitRule.textContent()).length>25);
 assert.equal(await guestForm.locator('[data-crow-rule-source=trait],[data-crow-rule-source=expertise],[data-crow-rule-source=benefit]').count(),0);
 const firstExpertise=guestForm.locator('[data-crow-expertise] .crow-expertise-reference').first();
 await firstExpertise.click();
 assert.equal(await firstExpertise.getAttribute('aria-pressed'),'true');
 const expertiseRule=guestForm.locator('[data-crow-profile-rule=expertise]');
 await expertiseRule.getByText(/1 Усилие.*максимум до III/).waitFor();


 assert.equal(await name.isVisible(),false);
 await rename.click();
 assert.equal(await name.evaluate(input=>!!input.closest('.crow-about-identity')),true);
 await name.dispatchEvent('compositionstart',{data:'Т'});
 await name.fill('Трисс Р1');
 await name.press('Enter');
 assert.equal(await guest.locator('#assigned-heroes').getByRole('button',{name:'Трисс Р1',exact:true}).count(),0);
 await name.dispatchEvent('compositionend',{data:'Трисс Р1'});
 await name.press('Enter');
 await guest.locator('#assigned-heroes').getByRole('button',{name:'Трисс Р1',exact:true}).waitFor();
 await rename.click();
 await name.fill('Неподтверждённое имя');
 await name.press('Escape');
 assert.equal(await name.inputValue(),'Трисс Р1');
 await tab(gm,'characters');
 await gm.getByRole('button',{name:'Трисс Р1',exact:true}).click();
 await waitValue(gm,'form.vtt-hero-card [data-crow-field="crow.effort"]','1');
 await guestForm.locator('[data-section=sheet]').click();
 await pips.getByRole('button',{name:'Потратить одно Усилие',exact:true}).press('Enter');
 await waitValue(gm,'form.vtt-hero-card [data-crow-field="crow.effort"]','0');
 assert.equal(await pips.locator('button[data-available=true]').count(),0);
 assert.equal(await pips.evaluate(node=>document.activeElement===node.querySelector('button[data-available=false]')),true);
 await guestForm.locator('[data-section=about]').click();

 assert.equal(await guestForm.locator('button[type=submit]').isVisible(),false);
 for(const field of ['strength','agility','mind'])assert.equal(await guestForm.locator(`[data-crow-edit-field="${field}"]`).isVisible(),true);
 await shot(guest,'first-screen-390.png');await shot(gm,'first-screen-desktop.png');
 const mind=guestForm.locator('[data-crow-field="crow.mind"]');
 const max=guestForm.locator('[data-crow-field="crow.maxStamina"]');
 const health=guestForm.locator('[data-crow-field="crow.stamina"]');
 assert.equal(await mind.evaluate(field=>field.readOnly),false);
 assert.equal(await max.evaluate(field=>field.readOnly),false);
 assert.equal(await health.isVisible(),false);
 const changeNumber=async(field,value)=>{await fillField(field,value);await field.press('Enter');};
 await changeNumber(max,'9');
 await waitValue(gm,'form.vtt-hero-card [data-crow-field="crow.maxStamina"]','9');
 await guestForm.locator('[data-section=sheet]').click();
 assert.equal(await max.isVisible(),false,'the editable maximum remains in About');
 const projection=guestForm.locator('.crow-play-maximum').first();
 assert.equal(await projection.textContent(),'9','Play shows the committed maximum as text');
 assert.equal(await projection.evaluate(el=>el.tagName),'SPAN');
 await changeNumber(health,'5');
 await waitValue(gm,'form.vtt-hero-card [data-crow-field="crow.stamina"]','5');
 await changeNumber(health,'4');
 await waitValue(gm,'form.vtt-hero-card [data-crow-field="crow.stamina"]','4');
 assert.equal(await max.inputValue(),'9','normal current spending does not alter maximum');
 await gmForm.locator('[data-section=about]').click();
 await guestForm.locator('[data-section=about]').click();
 const dropped=loopback.dropNextResponse(({view,body})=>view==='heroes'&&Boolean(body)&&
   JSON.parse(body).crowChange?.values?.['crow.mind']===3);
 await fillField(mind,'3');await mind.press('Enter');
 await waitValue(gm,'form.vtt-hero-card [data-crow-field="crow.mind"]','3');
 await guestForm.locator('[data-section=sheet]').click();
 assert.equal(await mind.isVisible(),false);
 const wound=guestForm.getByRole('combobox',{name:'Рана, слот 08',exact:true});
 await guest.setViewportSize({width:320,height:844});
 const woundBounds=await wound.boundingBox();
 const slot08=guestForm.locator('[data-crow-slot="08"],[data-crow-slot="8"]');
 await slot08.scrollIntoViewIfNeeded();
 const pack08=await slot08.boundingBox();
 assert.equal(await guestForm.locator('fieldset legend').getByText(/Раны по слотам/).count(),0);
 assert.equal(await guestForm.locator('.crow-slot-wound select').count(),10);
 assert.ok(woundBounds?.width>=44 && woundBounds.height>=44,'320px has a separate 44px wound hit target');
 assert.ok(pack08 && woundBounds.x>=pack08.x+pack08.width-45,'the wound hit target is contained in the reserved right edge');
 assert.ok(await slot08.evaluate(button=>{
   const rect=button.getBoundingClientRect();
   return button.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
 }),'the actual pointer hit at the item center is not intercepted by the wound control');
 await guest.setViewportSize({width:390,height:844});
 await wound.selectOption('2');
 await waitValue(gm,'form.vtt-hero-card [data-crow-field="crow.wound8"]','2');
 assert.equal(dropped.status,200,'first receipt was committed before its response was lost');
 await guestForm.locator('[data-section=about]').click();
 const replayBodies=[];
 const lost=loopback.dropNextResponse(({view,body})=>{
  if(view!=='heroes'||!body)return false;
  const command=JSON.parse(body);
  if(command.crowChange?.values?.['crow.mind']!==6)return false;
  replayBodies.push(command);
  return true;
 },2);
 await fillField(mind,'6');await mind.press('Enter');
 const retry=guestForm.getByRole('button',{name:'Повторить',exact:true});
 await retry.waitFor({timeout:30000});
 assert.deepEqual(lost.statuses,[200,200],'both accepted responses were lost');
 await waitValue(gm,'form.vtt-hero-card [data-crow-field="crow.mind"]','6');
 const gmMind=gmForm.locator('[data-crow-field="crow.mind"]');
 await fillField(gmMind,'2');await gmMind.press('Enter');
 // The retry must run after the GM's newer change is committed, not just
 // typed in the editor. Race injection controls reply delivery, not IDB order.
 await gm.waitForFunction(()=>new Promise((resolve,reject)=>{
  const opening=indexedDB.open('hexcrawl-vtt-rooms',1);
  opening.onerror=()=>reject(opening.error);
  opening.onsuccess=()=>{
   const db=opening.result;
   const rooms=db.transaction('roomSnapshots').objectStore('roomSnapshots').getAll();
   rooms.onerror=()=>{db.close();reject(rooms.error);};
   rooms.onsuccess=()=>{db.close();resolve(rooms.result.some(room=>(room.heroCards??[]).some(card=>card.crow?.mind===2)));};
  };
 }));
 const manualReplay=loopback.holdNextResponse(({view,body})=>{
  if(view!=='heroes'||!body)return false;
  const command=JSON.parse(body);
  if(command.crowChange?.values?.['crow.mind']!==6)return false;
  replayBodies.push(command);
  return true;
 });
 await retry.click();
 try {
  assert.equal(await manualReplay.arrived,200);
  assert.deepEqual(replayBodies,[replayBodies[0],replayBodies[0],replayBodies[0]]);
 } finally {manualReplay.release();}
 await retry.waitFor({state:'hidden',timeout:30000});
 await waitValue(guest,'#assigned-hero-form [data-crow-field="crow.mind"]','2');
 assert.equal(await gmMind.inputValue(),'2');
 await guestForm.locator('[data-section=about]').click();
 const notes=guestForm.locator('[data-crow-field="crow.notes"]');
 await fillField(notes,'Самостоятельная заметка');
 await notes.press('Enter');
 assert.ok((await notes.inputValue()).endsWith('\n'),'Enter remains a newline in notes');
 await notes.press('Tab');
 await tab(guest,'hexcrawl');
 await guest.locator('#map [data-party]').waitFor({state:'attached'});
 await guest.reload();
 await tab(guest,'characters');
 await guest.locator('#assigned-heroes').getByRole('button',{name:'Трисс Р1',exact:true}).click();
 assert.equal(await pips.locator('button[data-available=true]').count(),0,'spent Effort stays empty after reconnect');
 await guestForm.locator('[data-section=about]').click();
 assert.equal(await notes.inputValue(),'Самостоятельная заметка');
 await guestForm.locator('[data-section=sheet]').click();
 await waitValue(guest,'[data-crow-field="crow.wound8"]','2');
 const ration=guestForm.locator('[data-inventory-entry]').filter({hasText:'Рацион ×6'});
 const rationId=await ration.getAttribute('data-inventory-entry');
 assert.ok(rationId,'generated stock has one visible canonical row');
 await guestForm.locator('[data-section=home]').click();
 await guestForm.locator('[data-crow-stash-card]').filter({hasText:'Дом Трисс Р1'}).getByRole('button',{name:'Добавить в схрон',exact:true}).click();
 const issue=guestForm.locator('[data-inventory-action="inventory-add"]');
 await issue.getByRole('textbox').fill('Ration');
 await issue.getByRole('button',{name:'Добавить вещь'}).click();
 const manual=guestForm.locator('[data-inventory-entry]').getByText('Ration',{exact:true});
 await manual.waitFor();
 await guestForm.locator('[data-section=about]').click();
 const profileField=key=>guestForm.locator('[data-crow-field="crow.'+key+'"]');
 const ruBackground=await profileField('background').inputValue(),ruTrait=await profileField('trait').inputValue();
 assert.match(ruBackground,/[А-ЯЁ]/i);
 assert.match(ruTrait,/[А-ЯЁ]/i);
 const stamina=guestForm.locator('[data-crow-field="crow.stamina"]');
 await guestForm.locator('[data-section=sheet]').click();
 await fillField(stamina,'999');await stamina.press('Enter');
 await guestForm.getByText('Предел выносливости:',{exact:false}).waitFor();
 assert.equal(await stamina.inputValue(),'999');
 const sameUrl=guest.url();
 await tab(guest,'settings');
 await guest.getByRole('combobox',{name:'Язык интерфейса'}).selectOption('en');
 assert.equal(guest.url(),sameUrl,'locale is an in-place preference, not navigation');
 await tab(guest,'characters');
 assert.equal(await notes.inputValue(),'Самостоятельная заметка');
 assert.equal(await stamina.inputValue(),'999','failed draft survives locale switch');
 await guestForm.getByText('Stamina maximum:',{exact:false}).waitFor();
 await fillField(stamina,'2');await stamina.press('Enter');
 await guestForm.getByText('Not saved.',{exact:false}).waitFor({state:'detached'});
 await guestForm.locator('[data-section=about]').click();
 const enBackground=await profileField('background').inputValue();
 assert.match(enBackground,/[A-Z]/i);
 assert.match(await profileField('trait').inputValue(),/[A-Z]/i);
 assert.notEqual(enBackground,ruBackground);
 assert.equal(await profileField('background').isVisible(),false,'canonical background is not a second text editor');
 await guestForm.locator('[data-section=sheet]').click();
 await guestForm.locator('[data-inventory-entry="'+rationId+'"]').getByText('Ration ×6',{exact:true}).waitFor();
 await guestForm.locator('[data-section=home]').click();
 await manual.waitFor();
 await tab(guest,'settings');
 await guest.getByRole('combobox',{name:'Interface language'}).selectOption('ru');
 await tab(guest,'characters');
 await manual.waitFor(); // arbitrary user wording is not translated by a text match
 await guestForm.locator('[data-section=about]').click();
 assert.equal(await profileField('background').inputValue(),ruBackground);
 assert.equal(await profileField('trait').inputValue(),ruTrait);
 assert.equal(await notes.inputValue(),'Самостоятельная заметка');
 await menu.locator('.crow-create-toggle').click();
 await menu.getByRole('button',{name:'Добавить вручную',exact:true}).click();
 await guest.locator('#assigned-hero-name').fill('Лист с каталогом');
 const manualDetails=guestForm.locator('.vtt-crow-sheet');
 if(!await manualDetails.evaluate(node=>node.open))await manualDetails.locator(':scope > summary').click();
 const chips=guestForm.locator('[data-crow-expertise]');
 const skillText=guestForm.locator('[data-crow-field="crow.skills"]');
 assert.equal(await skillText.isVisible(),false,'the rules picker replaces editable CSV');
 const skillPicker=guestForm.locator('[data-crow-rule-picker=skills]');
 await skillPicker.click();
 assert.equal(await skillPicker.locator('option').count(),30);
 assert.equal(await skillPicker.locator('optgroup').count(),3);
 await skillPicker.selectOption('magic-lore');
 await chips.filter({hasText:'Знание магии'}).waitFor();
 const benefitPicker=guestForm.locator('[data-crow-rule-picker=benefit]');
 assert.equal(await benefitPicker.locator('option').count(),11);
 await benefitPicker.selectOption('caretaker');
 await guest.locator('#save-assigned-hero').click();
 await guest.locator('#assigned-heroes').getByRole('button',{name:'Лист с каталогом',exact:true}).click();
 await guestForm.locator('[data-section=sheet]').click();
 const effects=guestForm.locator('.crow-trait-effects');
 await effects.getByText('Опекун', {exact:true}).waitFor();
 await effects.getByText(/ещё 2 раны.*3 при процветании 6\+/).waitFor();
 assert.equal(await effects.locator('a,button').count(),0);
 await guestForm.locator('[data-section=about]').click();
 await guestForm.locator('[data-crow-profile-rule=benefit]').getByText(/отдых у него дома.*процветании 6\+/).waitFor();
 await chips.filter({hasText:'Знание магии'}).waitFor();
 await tab(guest,'settings');
 await guest.getByRole('combobox',{name:'Язык интерфейса'}).selectOption('en');
 await tab(guest,'characters');
 await chips.filter({hasText:'Magic Lore'}).waitFor();
 assert.equal(await guestForm.locator('[data-crow-field="crow.benefit"]').inputValue(),'Caretaker');
 await tab(guest,'settings');
 await guest.getByRole('combobox',{name:'Interface language'}).selectOption('ru');
 await tab(guest,'characters');
 await chips.filter({hasText:'Знание магии'}).waitFor();
 await tab(gm,'characters');
 await gm.getByRole('button',{name:'Лист с каталогом',exact:true}).click();
 await gmForm.locator('[data-section=about]').click();
 await gmForm.locator('[data-crow-expertise="magic-lore"]').waitFor();
 await chips.getByRole('button',{name:'Удалить: Знание магии'}).press('Enter');
 await gmForm.locator('[data-crow-expertise="magic-lore"]').waitFor({state:'detached'});
 assert.equal(await skillText.inputValue(),'');
 await guest.reload();await tab(guest,'characters');
 await guest.locator('#assigned-heroes').getByRole('button',{name:'Лист с каталогом',exact:true}).click();
 await guestForm.locator('[data-section=about]').click();
 assert.equal(await chips.count(),0,'removing the sole rule choice persists after reload');
 for(let i=3;i<=11;i++){
   await menu.locator('.crow-create-toggle').click();
   await menu.getByRole('button',{name:'Сгенерировать',exact:true}).click();
   await guest.waitForFunction(count=>document.querySelectorAll('#assigned-heroes [data-crow-hero-tab]').length===count,i);
 }
 const tabs=guest.locator('#assigned-heroes');
 assert.equal(await tabs.locator('[data-crow-hero-tab]').count(),11);
 for(const width of [320,390]){
   await guest.setViewportSize({width,height:844});
   const before=await menu.locator('.crow-create-toggle').boundingBox();
   const rail=await tabs.boundingBox();
   const actions=await guest.locator('.crow-roster-actions').boundingBox();
   assert.ok(before&&rail&&actions&&before.x>rail.x&&Math.abs(before.x-(rail.x+rail.width))<12&&before.x+before.width<=actions.x+1,
     'plus follows the last available tab slot and export/trash stay to its right');
   const geometry=await tabs.evaluate(node=>{node.scrollLeft=node.scrollWidth;return {scroll:node.scrollLeft,width:node.scrollWidth,client:node.clientWidth,wrap:getComputedStyle(node).flexWrap};});
   assert.ok(geometry.width>geometry.client&&geometry.scroll>0&&geometry.wrap==='nowrap','real horizontal scrolling in one row');
   const after=await menu.locator('.crow-create-toggle').boundingBox();
   assert.equal(after?.x,before.x,'the pinned plus does not scroll with character labels');
   assert.equal(after?.y,before.y,'the pinned plus stays on the same row');
   await menu.locator('.crow-create-toggle').click();
   await assertCreationBounds();
   await menu.locator('.crow-add-options button:visible').first().press('Escape');
   assert.equal(await menu.locator('.crow-create-toggle').getAttribute('aria-expanded'),'false');

 }
 assert.deepEqual(pageErrors,[]);
 console.log('Crows: one native create menu; inline name/stat/wound; one multiline description survives guest reload and the master reads each commit.');
}finally{
 await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));
}
