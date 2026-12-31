import {selectSettingsPage} from './settings-tabs.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {freshR4,tab} from './crows-r4-fixture.mjs';
import {chooseVttStart,clickVttNewGame,vttMapRestored} from './vtt-start.mjs';

const section=p=>p.locator('[data-vtt-section=game-management]');
const rows=p=>p.locator('[data-saved-game]');
const rowNamed=(p,title)=>rows(p).filter({has:p.getByRole('button',{name:'Переименовать '+title,exact:true})});
const party=p=>p.locator('[data-vtt-party]');
const invite=p=>p.getByRole('link',{name:'Ссылка игроков'});
async function openList(p){
 await tab(p,'settings');await selectSettingsPage(p,'games');
 const details=section(p);await details.waitFor();
 assert.equal(await details.locator('summary').count(),0,'game list is not collapsible');
 await p.locator('[data-saved-games]').waitFor();
}
async function verifySettingsLayout(p,viewport){
 const assertWidth=async()=>{
  const geometry=await p.locator('[data-saved-games]').evaluate(el=>{
   const page=el.closest('.settings-page'),r=el.getBoundingClientRect(),host=page.getBoundingClientRect();
   const rows=[...el.querySelectorAll(':scope>li')].map(row=>{
    const rr=row.getBoundingClientRect(),buttons=[...row.querySelectorAll('.saved-game-actions :is(button,a)')].map(b=>b.getBoundingClientRect());
    return {width:rr.width,contains:buttons.every(x=>x.x>=rr.x-.5&&x.right<=rr.right+.5&&x.width>=29)};
   });
   return {width:r.width,available:host.width,rows,overflow:page.scrollWidth-page.clientWidth};
  });
  assert.ok(Math.abs(geometry.width-geometry.available)<3,JSON.stringify(geometry));
  assert.ok(geometry.rows.every(r=>Math.abs(r.width-geometry.width)<3&&r.contains),JSON.stringify(geometry));assert.ok(geometry.overflow<=1,JSON.stringify(geometry));
  return geometry.width;
 };
 assert.equal(await p.locator('[data-settings-tab][aria-selected=true]').getAttribute('data-settings-tab'),'games');
 assert.equal(await p.locator('[data-vtt-section=game-management] summary').count(),0);
 if(viewport.width>900){
   const grip=p.locator('.workspace-panel-grip');await grip.press('Home');const narrow=await assertWidth();await grip.press('End');const wide=await assertWidth();assert.ok(wide>narrow+100,{narrow,wide});
   if(process.env.SAVED_GAMES_EVIDENCE)await p.screenshot({path:process.env.SAVED_GAMES_EVIDENCE+'-wide.png'});
 }else await assertWidth();
 assert.equal(await p.locator('[data-settings-tab=general]').count(),0);
 assert.equal(await p.locator('[data-settings-tab=files]').count(),0,'no empty legacy hero card tab in this game');
 assert.equal(await p.locator('[data-vtt-section=access]').count(),0,'no duplicate global invitation');
 assert.equal(await p.getByRole('link',{name:'Ссылка игроков'}).count(),1);
 assert.equal(await p.getByRole('button',{name:'Закрыть доступ'}).count(),0);
 assert.equal(await p.locator('[data-saved-game-restore]').count(),0);
 assert.equal(await p.locator('[data-saved-games-import]:visible').count(),1);
 assert.equal(await p.locator('[data-saved-game][data-active]').count(),1);
 const appearance=await p.locator('[data-saved-games]').evaluate(el=>({active:getComputedStyle(el.querySelector('[data-active]')).backgroundColor,inactive:getComputedStyle(el.querySelector('li:not([data-active])')).backgroundColor,labels:[...el.querySelectorAll('.saved-game-actions :is(a,button)')].map(b=>getComputedStyle(b,'::after').content)}));
 assert.notEqual(appearance.active,appearance.inactive);assert.ok(appearance.labels.every(label=>label!=='none'&&label!=='normal'&&label!=='""'));

 for(const key of ['widgets','games']){
   await selectSettingsPage(p,key);
   assert.equal(await p.locator('[data-settings-panel]:visible').count(),1);
   assert.ok(await p.locator('.workspace-settings-families').isVisible());
   assert.ok(await p.locator('.rotate-map-button').isVisible());
   assert.ok(await p.locator('.hex-coordinate-toggle').isVisible());
   if(key==='widgets'){
     assert.equal(await p.locator('[data-vtt-section=widgets] summary').count(),0);
     assert.equal(await p.locator('.settings-dungeon-widget [data-vtt-dungeon-duration]').isVisible(),true);
     assert.equal(await p.locator('.settings-dungeon-widget [data-vtt-dungeon-widget]').isVisible(),true);
     assert.equal(await p.getByRole('checkbox',{name:'Автоучёт пути и времени'}).isChecked(),true);
   }
   if(process.env.SAVED_GAMES_EVIDENCE)await p.screenshot({path:process.env.SAVED_GAMES_EVIDENCE+'-'+viewport.width+'-'+key+'.png'});
 }
 // Local tabs remain keyboard-navigable.
 await p.locator('[data-settings-tab=games]').press('ArrowRight');
 assert.equal(await p.locator('[data-settings-tab=widgets]').getAttribute('aria-selected'),'true');
 await selectSettingsPage(p,'games');
 if(viewport.width>900)await p.locator('.workspace-panel-grip').press('Home');
 console.log('PASS settings tabs, full-width rows and fitting controls',viewport.width);
}
async function nameGame(p,row,title){
 await row.locator('.saved-game-name').click();
 const input=row.getByRole('textbox',{name:'Название игры'});
 await input.fill(title);await input.press('Enter');
 await rowNamed(p,title).waitFor();
}
async function shareGame(p,title){
 const row=rowNamed(p,title);
 await row.locator('[data-saved-game-share]').click();
 const copied=row.locator('[data-saved-game-copied]'),fallback=row.getByRole('textbox',{name:'Ссылка для игроков'});
 await copied.or(fallback).waitFor();
 return await fallback.count()?await fallback.inputValue():await p.evaluate(()=>navigator.clipboard.readText());
}
async function removeGame(p,title,accept){
 p.once('dialog',d=>accept?d.accept():d.dismiss());
 await rowNamed(p,title).locator('[data-saved-game-delete]').click();
}
const waitGuest=(p,position)=>p.waitForFunction(k=>document.querySelector('#position')?.value===k,position,{timeout:35000});
const offline=p=>p.waitForFunction(()=>document.querySelector('#position')?.value==='—'&&document.querySelector('#movement')?.disabled&&document.querySelector('#map [data-cell]')===null,undefined,{timeout:35000});

for(const viewport of [{width:1363,height:936},{width:390,height:844}]){
 const {gm,guests:[guestA,guestB],errors,close}=await freshR4({gmViewport:viewport,guestCount:2,heroSpecs:[{name:'Only In A',owner:0}]});
 try{
  await gm.context().grantPermissions(['clipboard-read','clipboard-write']);
  const posA=await party(gm).getAttribute('data-vtt-party');
  await openList(gm);await rows(gm).first().waitFor();
  assert.equal(await rows(gm).count(),1);
  const a=await invite(gm).getAttribute('href');
  await nameGame(gm,rows(gm).first(),'Первая кампания');
  assert.equal(await shareGame(gm,'Первая кампания'),a);
  const coords=gm.locator('.hex-coordinate-toggle');await coords.click();await gm.locator('.hex-coordinate-layer text').first().waitFor({state:'attached'});await coords.click();
  const layer=guestA.locator('[data-room-layer]');await layer.waitFor();const beforeTransform=await layer.getAttribute('transform');
  const rotate=gm.locator('.rotate-map-button');
  const initialRotation=await rotate.getAttribute('aria-pressed');
  await rotate.click();await guestA.waitForFunction(before=>document.querySelector('[data-room-layer]')?.getAttribute('transform')!==before,beforeTransform,{timeout:20000});
  assert.equal(await party(gm).getAttribute('data-vtt-party'),posA);
  await rotate.and(gm.locator('button:enabled')).waitFor();await rotate.click();
  await gm.waitForFunction(initial=>document.querySelector('.rotate-map-button')?.getAttribute('aria-pressed')===initial,initialRotation);
  await guestA.waitForFunction(before=>document.querySelector('[data-room-layer]')?.getAttribute('transform')===before,beforeTransform,{timeout:20000});
  assert.equal(await invite(gm).getAttribute('href'),a);

  await clickVttNewGame(gm);
  await gm.locator('[data-vtt-start]').waitFor();
  const posB=posA==='0,0'?'1,0':'0,0';
  await gm.locator(`polygon.hex[data-hex-key="${posB}"]`).click();
  await chooseVttStart(gm);
  await openList(gm);
  await gm.waitForFunction(()=>document.querySelectorAll('[data-saved-game]').length===2);
  const b=await invite(gm).getAttribute('href');assert.notEqual(a,b);
  await nameGame(gm,rows(gm).filter({has:gm.locator('[data-saved-game-share]')}).filter({hasNot:gm.getByRole('button',{name:'Переименовать Первая кампания',exact:true})}),'Вторая кампания');
  assert.equal(await shareGame(gm,'Вторая кампания'),b);
  await verifySettingsLayout(gm,viewport);
  if(process.env.SAVED_GAMES_EVIDENCE)await gm.screenshot({path:process.env.SAVED_GAMES_EVIDENCE+'-two-'+viewport.width+'.png'});
  const [backupDownload]=await Promise.all([gm.waitForEvent('download'),gm.locator('[data-vtt-game-files]').getByRole('button',{name:'JSON игры мастера'}).click()]);
  const backup=await readFile(await backupDownload.path());
  assert.equal(JSON.parse(backup.toString()).vttMaster.gameName,'Вторая кампания');
  const [aDownload]=await Promise.all([gm.waitForEvent('download'),rowNamed(gm,'Первая кампания').locator('[data-saved-game-export]').click()]);
  const aFile=JSON.parse(await readFile(await aDownload.path(),'utf8'));
  assert.equal(aFile.vttMaster.gameName,'Первая кампания');assert.notEqual(aFile.vttMaster.masterKey,JSON.parse(backup.toString()).vttMaster.masterKey);
  assert.equal(aFile.vttMaster.snapshot.position.q+','+aFile.vttMaster.snapshot.position.r,posA);
  assert.ok(aFile.vttMaster.snapshot.recovery.heroes.cards.some(c=>c.name==='Only In A'));
  // The only import is global. A backup identifies its own room, never a selected row.
  assert.equal(await gm.locator('[data-saved-game-restore]').count(),0);
  assert.equal(await gm.locator('[data-saved-games-import]:visible').count(),1);
  const [matching]=await Promise.all([gm.waitForEvent('filechooser'),gm.locator('[data-saved-games-import]').click()]);
  await matching.setFiles({name:'matching-game.json',mimeType:'application/json',buffer:backup});
  await gm.waitForFunction(()=>!document.querySelector('[data-author-workspace][aria-busy=true]'));
  await party(gm).and(gm.locator('[data-vtt-party="'+posB+'"]')).waitFor();
  await openList(gm);assert.equal(await invite(gm).getAttribute('href'),b);
  assert.equal(await rows(gm).count(),2);
  assert.equal(await gm.locator('[data-saved-games-error]').count(),0);
  assert.notEqual(await party(gm).getAttribute('data-vtt-party'),posA);
  await offline(guestA);
  await guestB.goto(b);
  await waitGuest(guestB,posB);await tab(guestB,'characters');
  assert.equal(await guestB.getByRole('button',{name:'Only In A',exact:true}).count(),0);
  await tab(guestB,'settings');assert.equal(await section(guestB).count(),0);
  await tab(guestB,'hexcrawl');
  await gm.reload();await party(gm).waitFor();
  assert.equal(await party(gm).getAttribute('data-vtt-party'),posB);
  await openList(gm);await rowNamed(gm,'Первая кампания').waitFor();await rowNamed(gm,'Вторая кампания').waitFor();
  // A separate GM tab has recovered B's map but has not opened it.
  const stale=await gm.context().newPage();
  stale.on('pageerror',e=>errors.push(e.message));
  await stale.goto(gm.url());await vttMapRestored(stale).waitFor({state:'attached'});
  // Leaving the world with a committed but unsaved map edit must provide
  // a direct save-and-switch action instead of sending the GM to another tab.
  await tab(gm,'world');
  await gm.locator('[data-vtt-map-detail=world]').click();
  const world=gm.locator('[data-world-info]:visible');
  await world.getByRole('button',{name:'Название мира'}).click();
  const worldName=world.getByRole('textbox',{name:'Название мира'});
  await worldName.fill('Сохранённые изменения B');await worldName.press('Enter');
  await gm.locator('[data-world-save]:visible').waitFor();
  await openList(gm);
  const target=rowNamed(gm,'Первая кампания');
  await target.getByRole('button',{name:'Сохранить и открыть игру Первая кампания',exact:true}).click();
  await party(gm).and(gm.locator(`[data-vtt-party="${posA}"]`)).waitFor();
  await openList(gm);
  const [savedB]=await Promise.all([gm.waitForEvent('download'),rowNamed(gm,'Вторая кампания').locator('[data-saved-game-export]').click()]);
  assert.equal(JSON.parse(await readFile(await savedB.path(),'utf8')).map.world.name,'Сохранённые изменения B');
  const [savedA]=await Promise.all([gm.waitForEvent('download'),target.locator('[data-saved-game-export]').click()]);
  assert.deepEqual(JSON.parse(await readFile(await savedA.path(),'utf8')).map.world,aFile.map.world);
  await waitGuest(guestA,posA);await offline(guestB);
  await tab(gm,'characters');await gm.locator('[data-crow-hero-tab]').filter({hasText:'Only In A'}).waitFor();
  await openList(gm);assert.equal(await invite(gm).getAttribute('href'),a);
  assert.equal(await shareGame(gm,'Вторая кампания'),b,'sharing inactive B never switches A');
  const rowB=rowNamed(gm,'Вторая кампания');
  gm.once('dialog',d=>d.dismiss());await rowB.locator('[data-saved-game-renew]').click();assert.equal(await shareGame(gm,'Вторая кампания'),b);
  gm.once('dialog',d=>d.accept());await rowB.locator('[data-saved-game-renew]').click();await rowB.locator('[data-saved-game-renew]:enabled').waitFor();
  const renewedB=await shareGame(gm,'Вторая кампания');assert.notEqual(renewedB,b);
  assert.equal(await invite(gm).getAttribute('href'),a);assert.equal(await party(gm).getAttribute('data-vtt-party'),posA);

  assert.equal(await party(gm).getAttribute('data-vtt-party'),posA);
  await removeGame(gm,'Вторая кампания',false);assert.equal(await rowNamed(gm,'Вторая кампания').count(),1);
  await removeGame(gm,'Вторая кампания',true);await rowNamed(gm,'Вторая кампания').waitFor({state:'detached'});
  assert.equal(await rows(gm).count(),1);assert.equal(await invite(gm).getAttribute('href'),a);
  assert.equal(await party(gm).getAttribute('data-vtt-party'),posA);await waitGuest(guestA,posA);
  // An old map tab cannot silently restore a deleted room into a new one.
  await tab(stale,'hexcrawl');
  const stalePlay=stale.locator('[data-vtt-enter-game]');await stalePlay.waitFor();await stalePlay.click();
  await stale.locator('.vtt-preview-entry [role=alert]').first().waitFor();
  assert.equal(await stale.locator('[data-vtt-party]').count(),0);
  await openList(stale);await rowNamed(stale,'Вторая кампания').waitFor({state:'detached'});await rowNamed(stale,'Первая кампания').waitFor();assert.equal(await rows(stale).count(),1);
  await stale.close();
  await gm.reload();await party(gm).and(gm.locator(`[data-vtt-party="${posA}"]`)).waitFor();
  await openList(gm);await rowNamed(gm,'Первая кампания').waitFor();
  assert.equal(await rows(gm).count(),1);
  assert.equal(await invite(gm).getAttribute('href'),a);
  const row=await rows(gm).first().boundingBox();assert.ok(row.width>0&&row.x>=0&&row.x+row.width<=viewport.width);
  if(process.env.SAVED_GAMES_EVIDENCE)await gm.screenshot({path:process.env.SAVED_GAMES_EVIDENCE+'-'+viewport.width+'.png'});
  if(viewport.width>900){
    const files=gm.locator('[data-vtt-game-files]');
    const [chooser]=await Promise.all([gm.waitForEvent('filechooser'),gm.locator('[data-saved-games-import]').click()]);
    await chooser.setFiles({name:'second-game.json',mimeType:'application/json',buffer:backup});
    await party(gm).and(gm.locator(`[data-vtt-party="${posB}"]`)).waitFor();
    await openList(gm);await rowNamed(gm,'Вторая кампания').waitFor();
    assert.equal(await rows(gm).count(),2);
    assert.notEqual(await invite(gm).getAttribute('href'),b,'explicit recovery creates a fresh invitation');
    assert.equal(await rowNamed(gm,'Первая кампания').count(),1);
    console.log('PASS intentional backup recovery: name and position restored, new access, other game retained');
  }
  assert.deepEqual(errors,[]);
  console.log(`PASS ${viewport.width}px: same-map independent rooms, persistent names, resume original guest link/hero, share inactive game without switching, cancel and confirm deletion, no stale revival`);
 }finally{await close();}
}

// A previously created Classic authority can survive loss of the separate
// editor binding. The library indexes it without creating a replacement.
{
 const {gm,errors,close}=await freshR4({guestCount:0,mapMode:'classic'});
 try{
  await openList(gm);await rows(gm).first().waitFor();
  assert.match(await rows(gm).first().innerText(),/Classic/);
  const oldLink=await invite(gm).getAttribute('href');
  const oldPos=await party(gm).getAttribute('data-vtt-party');
  const result=await gm.evaluate(()=>new Promise((resolve,reject)=>{
    const request=indexedDB.open('hexcrawl-vtt',2);
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result,tx=db.transaction('master-maps','readwrite');let removed=0;
      const cursor=tx.objectStore('master-maps').openCursor();
      cursor.onsuccess=()=>{
        const row=cursor.result;if(!row)return;
        if(Array.isArray(row.key)&&row.key[1]==='room'){row.delete();removed++;}
        row.continue();
      };
      tx.oncomplete=()=>{db.close();resolve(removed);};
      tx.onabort=()=>{db.close();reject(tx.error);};
    };
  }));
  assert.equal(result,1,'remove only the test map binding, not authority or snapshot');
  const recovered=await gm.context().newPage();
  recovered.on('pageerror',e=>errors.push(e.message));
  await recovered.goto(gm.url());
  await openList(recovered);
  await rows(recovered).first().waitFor();
  assert.equal(await rows(recovered).count(),1);
  await nameGame(recovered,rows(recovered).first(),'Classic кампания');
  await rowNamed(recovered,'Classic кампания').locator('[data-saved-game-launch]').click();
  await party(recovered).and(recovered.locator(`[data-vtt-party="${oldPos}"]`)).waitFor();
  await openList(recovered);
  assert.equal(await invite(recovered).getAttribute('href'),oldLink);
  // Current-game removal also detaches the host and leaves no game in the list.
  await gm.close();
  await removeGame(recovered,'Classic кампания',true);
  await recovered.locator('[data-vtt-party]').waitFor({state:'detached'});
  await rowNamed(recovered,'Classic кампания').waitFor({state:'detached'});
  assert.equal(await rows(recovered).count(),0);
  await recovered.reload();await recovered.locator('[data-author-workspace][aria-busy=false]').waitFor();await tab(recovered,'settings');
  assert.equal(await rows(recovered).count(),0);assert.equal(await recovered.locator('[data-vtt-party]').count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS Classic: authority-only legacy room discovered, original state/invitation, active deletion');
 }finally{await close();}
}
