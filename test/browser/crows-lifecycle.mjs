import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {freshR4,btn,tab,heroBundle} from './crows-r4-fixture.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {clickVttNewGame} from './vtt-start.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';

const evidence=process.env.R6_LIFECYCLE_EVIDENCE??'/tmp/r6-lifecycle-evidence';
await mkdir(evidence,{recursive:true});
const viewports=(process.env.R6_LIFECYCLE_VIEWPORTS??'desktop,mobile').split(',');
const position=p=>p.locator('[data-vtt-party]');
const panel=p=>p.locator('[role=tab][data-vtt-tab=settings]');
const files=p=>p.locator('[data-vtt-game-files]');
const invitation=p=>p.getByRole('link',{name:/^(Ссылка игроков|Player link)$/});
const saveButton=p=>files(p).getByRole('button',{name:/^(JSON игры мастера|Master game JSON)$/});
const loadButton=p=>p.locator('[data-saved-games-import]');
const map=()=>{const f=regionFixture();f.map.gmEntityNotes={world:'PRIVATE-J07-world-note'};f.map.roads=[{id:1,regionId:1,segments:[{from:{q:2,r:0},to:{q:1,r:0},kind:'road'},{from:{q:1,r:0},to:{q:0,r:0},kind:'road'}]}];f.map.rivers=[];f.map.crossings=[];f.counters.nextRoadId=2;f.map.crowsSettlements={starterGranted:true,byPoi:{'poi:1:2,0':{home:true,prosperity:0,buildings:[{type:'beacon',level:5}]}}};return f;};
async function downloadGame(p,click=el=>el.click()){
 const [d]=await Promise.all([p.waitForEvent('download'),click(saveButton(p))]);
 const buffer=await readFile(await d.path());return {buffer,game:JSON.parse(buffer.toString())};
}
async function loadGame(p,backup,click=el=>el.click()){
 const [chooser]=await Promise.all([p.waitForEvent('filechooser'),click(loadButton(p))]);
 await chooser.setFiles({name:'R6-saved-A.json',mimeType:'application/json',buffer:backup.buffer});
}
async function waitPosition(p,hex,timeout=15000){await p.waitForFunction(k=>(document.querySelector('[data-vtt-party]')?.getAttribute('data-vtt-party')??document.querySelector('#position')?.value)===k,hex,{timeout});}
// Static peer hosting follows the GM's active room. When the GM switches to
// another game, old invitations must not attach to that new game. An old
// marker before peer closure is not evidence that the old room is intact.
async function waitOldRoomOffline(p,url,otherHero,otherStash){
 await p.waitForFunction(()=>document.querySelector('#position')?.value==='—'&&document.querySelector('#movement')?.disabled===true&&document.querySelector('[data-party]')===null,undefined,{timeout:35000});
 assert.equal(p.url(),url);
 await tab(p,'characters');
 assert.equal(await btn(p,otherHero).count(),0);
 assert.equal(await p.getByText(otherStash,{exact:true}).count(),0);
 await tab(p,'hexcrawl');
}
const rows=[];
for(const screen of viewports){
 const gmViewport=screen==='mobile'?{width:390,height:844}:{width:1363,height:936};
 const r=await freshR4({clearWeather:true,map:map(),gmViewport,heroSpecs:[{name:'Мира',owner:0,rations:6,traits:{notes:'PRIVATE-A-J'}},{name:'Борис',owner:1,rations:6,traits:{notes:'PRIVATE-B-J'}}]});
 const {gm,guests:[a,b]}=r;
 console.log('fixture ready',screen);
 try{
  // J04: normal link/reopening is zero manual permission actions. The task
  // intentionally inspects the Characters tab once per client; this is not
  // required for joining. No changing the map-first design just for a metric.
  if(screen==='desktop'&&process.env.R6_LIFECYCLE_J04J08!=='skip'&&process.env.R6_LIFECYCLE_J04!=='skip'){
   const url=a.url(),other=await a.context().newPage();
   await other.goto(url);
   await tab(other,'characters');
   await btn(other,'Мира').waitFor();
   assert.equal(await btn(other,'Борис').count(),0);
   assert.equal(await other.getByText('PRIVATE-B-J').count(),0);
   assert.equal(await other.locator('[data-vtt-game-files]').count(),0);
   await other.screenshot({path:evidence+'/J04-same-rights.png'});
   await other.close();
   const ctx=await gm.context().browser().newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
   await r.relay.attach(ctx);const stranger=await ctx.newPage();
   try{
    await stranger.goto(url);await stranger.locator('[role=tab][data-vtt-tab=hexcrawl]').waitFor();
    assert.equal(await stranger.locator('[role=tab][data-vtt-tab=hexcrawl]').getAttribute('aria-selected'),'true');
    await tab(stranger,'characters');await stranger.locator('#hero-player-name').filter({hasText:/Вы:/}).waitFor({state:'attached'});
    assert.equal(await btn(stranger,'Мира').count(),0);assert.equal(await btn(stranger,'Борис').count(),0);
    assert.equal(await stranger.locator('[data-vtt-confirm]').count(),0);
    await tab(stranger,'settings');
    assert.equal(await stranger.locator('[data-vtt-game-files]').count(),0);
    await stranger.screenshot({path:evidence+'/J04-unassigned-settings.png'});
   }finally{await ctx.close();}
   const bundle=await heroBundle(a,'Мира');
   assert.ok(!JSON.stringify(bundle).includes('PRIVATE-B-J'));
   assert.equal(bundle.hero.name,'Мира');
   await tab(a,'hexcrawl');
   rows.push({id:'J04',screen,verdict:'private/permission checks passed',requiredRoleRecreation:0,charactersInspectionNavigation:1,settingsInspectionNavigation:1});
   await writeFile(evidence+'/results.json',JSON.stringify(rows,null,2));
  }
  if(screen==='desktop'&&process.env.R6_LIFECYCLE_J04J08!=='skip'&&process.env.R6_LIFECYCLE_J08!=='skip'){
   // J08: retain a single locale setting, not a duplicate map control.
   // Locale selection + deliberate return to the map are two normal tab
   // changes. The Characters inspection below is counted separately.
   await tab(a,'settings');await a.locator('[data-workspace-language=en]').click();
   await a.locator('[data-workspace-language=en][aria-pressed=true]').waitFor();
   await tab(a,'hexcrawl');
   await a.getByRole('button',{name:'Party',exact:true}).first().waitFor();
   await a.locator('.cp-guest-host').getByRole('button',{name:'Make camp',exact:true}).waitFor();
   assert.equal(await a.getByRole('button',{name:'Разбить лагерь',exact:true}).count(),0);
   assert.equal(await gm.locator('html').getAttribute('lang'),'ru');
   await a.screenshot({path:evidence+'/J08-en-travel.png'});
   const start=await position(gm).getAttribute('data-vtt-party');
   const direction=start==='2,0'?3:0,dest=start==='2,0'?'1,0':'2,0';
   await clickVttNeighbor(a,direction);
   await gm.getByRole('button',{name:/^(Подтвердить ход|Confirm move)$/}).click();
   await waitPosition(gm,dest);
   await waitPosition(a,dest).catch(async e=>{await a.screenshot({path:evidence+'/J08-guest-move-delay.png'});console.log('Guest projection after move',await a.evaluate(()=>({position:document.querySelector('#position')?.value,marker:document.querySelector('[data-vtt-party]')?.getAttribute('data-vtt-party'),text:document.querySelector('#progress')?.innerText})));throw e;});
   await a.reload();await waitPosition(a,dest);
   await tab(a,'characters');await btn(a,'Мира').waitFor();
   assert.equal(await btn(a,'Борис').count(),0);
   assert.equal(await a.locator('html').getAttribute('lang'),'en');
   assert.equal(await gm.locator('html').getAttribute('lang'),'ru');
   await a.screenshot({path:evidence+'/J08-en-hero-name.png'});
   await gm.screenshot({path:evidence+'/J08-ru-master.png'});
   rows.push({id:'J08',screen,verdict:'locale isolation, confirmed move, reload and name passed; full day not tested',settingsClicks:1,normalNavigation:2,characterInspectionNavigation:1});
   await tab(a,'settings');await a.locator('[data-workspace-language=ru]').click();await tab(a,'hexcrawl');
  }

  if(process.env.R6_LIFECYCLE_J07==='skip'){await writeFile(evidence+'/results.json',JSON.stringify(rows,null,2));continue;}
  console.log('J07 start',screen);
  // J07: identical save format/action; one Settings navigation, no editor
  // or generation switches, deliberate disclosure/confirmation, no repeated navigation
  // after explicitly starting another game while Settings is active.
  const path=[];
  const measured=async(el,label)=>{await el.waitFor();const bounds=await el.boundingBox();await el.click();path.push({kind:'K',label,bounds});};
  // Prepare an actual private stash through the local guest UI before exporting.
  await tab(a,'characters');await btn(a,'Мира').click();await a.locator('[data-section=home]').click();
  await btn(a,'+ Схрон').click();await a.getByLabel('Название схрона',{exact:true}).fill('PRIVATE-J07 stash');
  const create=btn(a,'Создать схрон');
  const beforeCreate=r.relay.commands.length;
  if(screen==='mobile'){
   // An unrelated guest can save during a real press on the first guest's
   // mobile-sized form. Wait for A's updated projection, then release.
   await tab(b,'characters');await btn(b,'Борис').click();await b.locator('[data-section=home]').click();
   await btn(b,'+ Схрон').click();await b.getByLabel('Название схрона',{exact:true}).fill('Separate guest stash');
   await create.scrollIntoViewIfNeeded();
   const pressed=await create.elementHandle(),box=await create.boundingBox();
   const oldHint=await a.locator('[data-crow-stash-location]').elementHandle();
   assert.ok(pressed&&box&&oldHint);
   await a.mouse.move(box.x+box.width/2,box.y+box.height/2);await a.mouse.down();
   await btn(b,'Создать схрон').click();
   await b.locator('[data-crow-stash-card]').filter({hasText:'Separate guest stash'}).waitFor();
   await a.waitForFunction(hint=>!hint.isConnected,oldHint,{timeout:10000});
   assert.ok(await pressed.evaluate(el=>el.isConnected),'new private projection must retain the pressed control');
   await a.mouse.up();
   // Second input during the in-flight Save must not duplicate the stash.
   await a.mouse.click(box.x+box.width/2,box.y+box.height/2);
   assert.equal(await a.getByText('Separate guest stash',{exact:true}).count(),0);
   assert.equal(await b.getByText('PRIVATE-J07 stash',{exact:true}).count(),0);
  }else await create.click();
  const stash=a.locator('[data-crow-stash-card]').filter({hasText:'PRIVATE-J07 stash'});await stash.waitFor();
  const stashId=await stash.getAttribute('data-crow-stash-card');
  if(screen==='mobile'){
   assert.equal(await stash.count(),1);
   const creates=r.relay.commands.slice(beforeCreate).filter(command=>command.kind==='expedition'&&command.op==='store'&&command.status===200);
   assert.equal(creates.length,2,'A and B each committed exactly one stash despite projection and repeated press');
   assert.notEqual(creates[0].hero,creates[1].hero);
  }
  await stash.getByRole('button',{name:'Добавить в схрон',exact:true}).click();
  const form=stash.locator('[data-inventory-action="inventory-add"]');await form.getByRole('textbox').fill('J07 reserve torch');
  await form.getByRole('spinbutton').fill('3');await form.getByRole('button',{name:'Добавить вещь'}).click();
  const item=stash.locator('[data-inventory-entry]').filter({hasText:'J07 reserve torch'});await item.waitFor();
  const itemId=await item.getAttribute('data-inventory-entry');
  await tab(b,'characters');await btn(b,'Борис').click();await b.locator('[data-section=home]').click();
  assert.equal(await b.locator(`[data-crow-stash-card="${stashId}"]`).count(),0,'other guest has no private stash access');
  assert.equal(await b.getByText('PRIVATE-J07-world-note',{exact:true}).count(),0);
  await tab(a,'hexcrawl');await tab(b,'hexcrawl');
  await tab(gm,'hexcrawl');const originalPos=await position(gm).getAttribute('data-vtt-party');
  await tab(gm,'settings');path.push({kind:'N',label:'Settings'});
  const originalInvite=await invitation(gm).getAttribute('href');
  const oldGuestUrls=[a.url(),b.url()];
  await Promise.all([waitPosition(a,originalPos),waitPosition(b,originalPos)]);
  assert.equal(await saveButton(gm).count(),1);
  assert.equal(await loadButton(gm).count(),1);
  const aBackup=await downloadGame(gm,el=>measured(el,'Save A direct'));
  assert.ok(aBackup.game.vttMaster.masterKey);
  assert.equal(aBackup.game.map.gmEntityNotes.world,'PRIVATE-J07-world-note');
  const recovery=aBackup.game.vttMaster.snapshot.recovery;
  const savedStash=recovery.expedition.stores.find(s=>s.id===stashId),savedItem=recovery.inventory.entries.find(e=>e.id===itemId);
  assert.ok(savedStash);assert.ok(savedItem);assert.equal(savedItem.holder,stashId);assert.equal(savedItem.quantity,3);
  const key=aBackup.game.vttMaster.masterKey;
  await gm.screenshot({path:evidence+'/J07-'+screen+'-master-files.png'});

  await clickVttNewGame(gm);path.push({kind:'K',label:'Open game management'},{kind:'K',label:'New game B'},{kind:'K',label:'Confirm separate game'});
  await gm.locator('[data-vtt-start]').waitFor();
  assert.equal(await panel(gm).getAttribute('aria-selected'),'true');
  await Promise.all([waitOldRoomOffline(a,oldGuestUrls[0],'Борис','Separate guest stash'),waitOldRoomOffline(b,oldGuestUrls[1],'Мира','PRIVATE-J07 stash')]);
  await gm.waitForFunction(old=>[...document.querySelectorAll('a.vtt-game-controls__invite')].some(l=>l.getAttribute('href')!==old),originalInvite);
  const bInvite=await invitation(gm).getAttribute('href');assert.notEqual(bInvite,originalInvite);
  await gm.screenshot({path:evidence+'/J07-'+screen+'-B-unplaced.png'});
  const startConfirm=gm.locator('[data-vtt-start-confirm]');
  if(!await startConfirm.isEnabled())await measured(gm.locator('polygon.hex[data-hex-key]:not(.candidate)').first(),'Choose start B');
  await measured(startConfirm,'Confirm start B');await position(gm).waitFor();
  assert.equal(await panel(gm).getAttribute('aria-selected'),'true');
  const bBackup=await downloadGame(gm); // verification, not a prerequisite
  assert.notEqual(bBackup.game.vttMaster.masterKey,key);
  assert.equal(bBackup.game.vttMaster.snapshot.heroCards?.length??0,0);
  await loadGame(gm,aBackup,el=>measured(el,'Load A direct'));
  await waitPosition(gm,originalPos);
  await gm.locator('[data-vtt-start]').waitFor({state:'hidden'});
  await Promise.all([waitPosition(a,originalPos,35000),waitPosition(b,originalPos,35000)]);
  assert.deepEqual([a.url(),b.url()],oldGuestUrls);

  // The download after restore is an independent verification readback,
  // not required user work. Confirm original master key and exact state.
  await tab(gm,'settings');
  assert.equal(await invitation(gm).getAttribute('href'),originalInvite);
  const after=(await downloadGame(gm)).game;
  assert.equal(after.vttMaster.masterKey,key);
  assert.deepEqual(after.vttMaster.snapshot.position,aBackup.game.vttMaster.snapshot.position);
  assert.deepEqual(after.vttMaster.snapshot.heroCards,aBackup.game.vttMaster.snapshot.heroCards);
  assert.equal(after.map.gmEntityNotes.world,'PRIVATE-J07-world-note');
  assert.deepEqual(after.vttMaster.snapshot.recovery.expedition.stores.find(s=>s.id===stashId),savedStash);
  assert.deepEqual(after.vttMaster.snapshot.recovery.inventory.entries.find(e=>e.id===itemId),savedItem);
  await tab(a,'characters');await btn(a,'Мира').click();await a.locator('[data-section=home]').click();
  await stash.locator(`[data-inventory-entry="${itemId}"]`).waitFor();
  await a.reload();await waitPosition(a,originalPos);
  await tab(a,'characters');await btn(a,'Мира').click();await a.locator('[data-section=home]').click();
  await stash.locator(`[data-inventory-entry="${itemId}"]`).waitFor();
  await tab(b,'characters');await btn(b,'Борис').click();await b.locator('[data-section=home]').click();
  assert.equal(await b.locator(`[data-crow-stash-card="${stashId}"]`).count(),0);
  assert.equal(await b.getByText('PRIVATE-J07-world-note',{exact:true}).count(),0);
  await tab(b,'hexcrawl');await tab(a,'hexcrawl');
  await gm.screenshot({path:evidence+'/J07-'+screen+'-restored-A.png'});
  assert.ok(path.filter(x=>x.kind==='K').length<=8);
  assert.equal(path.filter(x=>x.kind==='N').length,1);

  // Negative: abandon an unplaced room via existing Load (not a new
  // irreversible delete or confirmation). A guests and state survive.
  await clickVttNewGame(gm);await gm.locator('[data-vtt-start]').waitFor();
  assert.equal(await panel(gm).getAttribute('aria-selected'),'true');
  await Promise.all([waitOldRoomOffline(a,oldGuestUrls[0],'Борис','Separate guest stash'),waitOldRoomOffline(b,oldGuestUrls[1],'Мира','PRIVATE-J07 stash')]);
  await loadGame(gm,aBackup);
  await waitPosition(gm,originalPos);await gm.locator('[data-vtt-start]').waitFor({state:'hidden'});
  await Promise.all([waitPosition(a,originalPos,35000),waitPosition(b,originalPos,35000)]);
  assert.deepEqual([a.url(),b.url()],oldGuestUrls);
  await tab(gm,'settings');
  const abandoned=(await downloadGame(gm)).game;
  assert.equal(abandoned.vttMaster.masterKey,key);
  assert.deepEqual(abandoned.vttMaster.snapshot.heroCards,aBackup.game.vttMaster.snapshot.heroCards);

  if(screen==='mobile'){
   await tab(a,'characters');await btn(a,'Мира').click();await a.locator('[data-section=home]').click();
   await stash.waitFor();
   await btn(a,'+ Схрон').click();await a.getByLabel('Название схрона',{exact:true}).fill('Revoked draft must be cleared');
   const beforeRenew=await invitation(gm).getAttribute('href');
   gm.once('dialog',d=>d.accept());await btn(gm,'Обновить ссылку').click();
   await gm.waitForFunction(old=>document.querySelector('a.vtt-game-controls__invite')?.getAttribute('href')!==old,beforeRenew);
   await a.reload();
   await a.locator('#position').waitFor({state:'attached'});
   await tab(a,'characters');
   assert.equal(await a.locator('#movement').isDisabled(),true);
   assert.equal(await btn(a,'Мира').count(),0);
   assert.equal(await a.locator(`[data-crow-stash-card="${stashId}"]`).count(),0);
   assert.equal(await a.locator('[data-crow-stash-name]').count(),0);
  }
  assert.deepEqual(r.errors,[]);
  rows.push({id:'J07',screen,verdict:'passed direct save/create/place/load and unplaced-room abandonment through saved A',K:path.filter(x=>x.kind==='K').length,N:1,fileSelection:1,path,negative:'abandon unplaced new room by loading A; native file chooser Cancel not tested',privateGuestUnchanged:true,oldGuestHostLifecycle:'Disconnected while B active; both guests reconnected to A without changing invitations; no other guest data'});
  await writeFile(evidence+'/results.json',JSON.stringify(rows,null,2));
  console.log(screen,JSON.stringify(rows.at(-1)));
 }finally{await r.close();}
}
