import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

// Release-only gate for Crows PR #555, or opt in explicitly outside CI.
// Only disposable, synthetic data is sent through the app's normal relays.
const branchGate=process.env.GITHUB_ACTIONS==='true'&&process.env.GITHUB_HEAD_REF==='feature/hx-bl-088-crows-hero';
if(!branchGate&&process.env.CROWS_PUBLIC_SMOKE!=='1')process.exit(0);
const root=resolve(process.cwd());
// CI supplies the exact static Pages artifact; the preceding HTTPS test uses a
// different test-only build. Keep the local opt-in behavior for manual runs.
const scratch=await mkdtemp(join(tmpdir(),'crows-public-smoke-'));
const ciArtifact=process.env.RELEASE_DIST_DIR;
const outDir=ciArtifact ? resolve(ciArtifact) : join(scratch,'pages');
try {
 if (!ciArtifact) {
  const env={...process.env};
  delete env.HEXCRAWL_VTT_PREVIEW_URL;
  delete env.HEXCRAWL_VTT_PREVIEW_KEY;
  execFileSync('npm',['run','build','--','--outDir',outDir],{cwd:root,env,stdio:'inherit',timeout:90_000});
 }
} catch(error) {
 await rm(scratch,{recursive:true,force:true});
 throw error;
}
const deadline=setTimeout(()=>{console.error('Crows public-relay smoke exceeded 120 seconds.');process.exit(1);},120_000);
deadline.unref();
const server=await preview({root,build:{outDir},preview:{host:'127.0.0.1',port:0}});
const origin=server.resolvedUrls.local[0];
// Loopback is a Chromium secure context. Public WSS TLS validation is not disabled.
assert.ok(origin.startsWith('http://127.0.0.1:'),'isolated Chromium loopback origin');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const opts=[
 {viewport:{width:1363,height:930}},
 {viewport:{width:390,height:844},hasTouch:true,isMobile:true},
 {viewport:{width:390,height:844},hasTouch:true,isMobile:true},
];
const contexts=await Promise.all(opts.map(opt=>browser.newContext(opt)));
await Promise.all(contexts.map(ctx=>ctx.addInitScript(()=>{
 window.__r96NativePeers=[];
 if(!window.RTCPeerConnection)return;
 const Original=window.RTCPeerConnection;
 window.RTCPeerConnection=new Proxy(Original,{construct(target,args,newTarget){
   const peer=Reflect.construct(target,args,newTarget);
   const audit={peer,events:[],channels:[]};window.__r96NativePeers.push(audit);
   for(const event of ['connectionstatechange','iceconnectionstatechange','icegatheringstatechange']){
     peer.addEventListener(event,()=>audit.events.push([event,peer.connectionState,peer.iceConnectionState,peer.iceGatheringState]));
   }
   const note=channel=>{
     const mark={state:channel.readyState,closed:false};audit.channels.push(mark);
     channel.addEventListener('open',()=>mark.state='open');
     channel.addEventListener('close',()=>mark.closed=true);
   };
   peer.addEventListener('datachannel',ev=>note(ev.channel));
   const native=peer.createDataChannel;
   peer.createDataChannel=function(...options){const ch=native.apply(peer,options);note(ch);return ch;};
   return peer;
 }});
})));
const [gm,p1,p2]=await Promise.all(contexts.map(ctx=>ctx.newPage()));
const pages=[gm,p1,p2], audit=[{role:'gm',ws:[]},{role:'guest 1',ws:[]},{role:'guest 2',ws:[]}];
for(const [i,page] of pages.entries()){
 page.setDefaultTimeout(13_000);
 page.on('websocket',socket=>{
  const relay=new URL(socket.url()).hostname;
  if(!['nos.lol','purplerelay.com','relay.primal.net'].includes(relay))return;
  const row={relay,sent:0,received:0,failed:false,closed:false};audit[i].ws.push(row);
  socket.on('framesent',()=>row.sent++);socket.on('framereceived',()=>row.received++);
  socket.on('socketerror',err=>{row.failed=true;row.error=String(err).match(/net::[A-Z_]+/)?.[0]??'WSS signal failed';});
  socket.on('close',()=>row.closed=true);
 });
}
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`).click();
const sheet=page=>page.locator('#assigned-hero-form');
const section=(page,key)=>sheet(page).locator(`[data-section="${key}"]`).click();
const name1='Мира Приглашение',name2='Рен Приглашение',petName='Осёл Приглашение';
const itemName='Узел проверки', cargoName='Груз проверки';
const home='Дом '+name1;
const show=locator=>locator.first().waitFor({state:'visible'});
const row=(page,id)=>sheet(page).locator(`[data-inventory-entry="${id}"][data-crow-anchor=true]`);
async function diagnostics(marker){
 const state=await Promise.all(pages.map(async (page,i)=>({...audit[i],...(await page.evaluate(async ()=>{
   const states=await Promise.all((window.__r96NativePeers??[]).map(async record=>{
     const {peer,channels,events}=record;let selected=[];
     try{const stats=await peer.getStats();stats.forEach(s=>{if(s.type==='candidate-pair'&&s.state==='succeeded'&&(s.nominated||s.selected)){
       const a=stats.get(s.localCandidateId),b=stats.get(s.remoteCandidateId);
       selected.push({local:a?.candidateType,remote:b?.candidateType,protocol:a?.protocol});
     }});}catch{}
     return {connection:peer.connectionState,ice:peer.iceConnectionState,channels,selected,events};
   }));
   return {secure:isSecureContext,states};
 }).catch(()=>({secure:false,states:[]})))})));
 console.log(marker,JSON.stringify(state.map(({role,ws,secure,states})=>({role,secure,ws,states:states.map(s=>({connection:s.connection,selected:s.selected,channels:s.channels}))}))));
 return state;
}
async function start(){
 const fixture=regionFixture();fixture.ui.crowsEnabled=true;
 await gm.addInitScript(()=>{if(!localStorage.getItem('hexcrawl-ui-language'))localStorage.setItem('hexcrawl-ui-language','ru');});
 stage='static Pages editor load';
 await gm.goto(origin);
 await show(gm.locator('.controls--transfer > button:not([disabled])'));
 stage='fixture import';
 await gm.locator('input[type=file]').first().setInputFiles({name:'disposable-smoke.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
 stage='Crows room start';
 await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm);await tab(gm,'settings');
 stage='read public-relay invite';
 const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
 assert.equal(invite.origin,new URL(origin).origin,'invite comes from the same exact static Pages artifact');
 invite.searchParams.set('lang','ru');
 assert.ok(invite.pathname==='/vtt-play.html' && invite.hash.length>20,'the actual editor produced a static Pages invitation');
 console.log('Generated a disposable invitation in the exact static artifact (native signaling and WebRTC).');
 return invite;
}
async function joinGuest(page,invite){
 await page.goto(invite.href);
 await tab(page,'characters');
 return page.locator('#hero-player-name').filter({hasText:/^Вы: .+/}).waitFor({state:'attached',timeout:34_000});
}
async function open(page,name,key='sheet'){
 await tab(page,'characters');await page.locator('#assigned-heroes').getByRole('button',{name,exact:true}).click();
 await section(page,key);
}
async function addHero(page,name){
 await page.locator('.crow-create-menu .crow-create-toggle').click();
 await page.getByRole('button',{name:'Добавить вручную',exact:true}).click();
 await page.locator('#assigned-hero-name').fill(name);await page.locator('#save-assigned-hero').click();
 await show(page.locator('#assigned-heroes').getByRole('button',{name,exact:true}));
 await section(page,'sheet');
}
async function importHeroWithSmokeItems(page){
 const one=crypto.randomUUID(),two=crypto.randomUUID();
 const bundle={schema:'hexcrawl-crows-hero',version:1,edition:'PT3',
  hero:{name:name1,description:'Disposable smoke fixture',crow:{edition:'PT3',version:1,stamina:2,maxStamina:7,speed:5,effort:2,maxEffort:2,mind:3,strength:1,agility:4,slotEntry1:one,slotEntry2:two}},
  items:[{id:one,name:itemName,quantity:1,gear:{width:1,stack:1}},{id:two,name:cargoName,quantity:1,gear:{width:1,stack:1}}],pets:[],cargo:[]};
 const menu=page.locator('.crow-create-menu');
 await menu.locator('.crow-create-toggle').click();
 const [picker]=await Promise.all([page.waitForEvent('filechooser'),menu.getByRole('button',{name:'Загрузить',exact:true}).click()]);
 await picker.setFiles({name:'disposable-hero.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bundle))});
 await show(page.locator('#assigned-heroes').getByRole('button',{name:name1,exact:true}));
 await section(page,'sheet');
 const pack=sheet(page).locator('.crow-position-pack');
 return Promise.all([1,2].map(n=>pack.locator(`[data-crow-place="pack:${n}"]`).getAttribute('data-inventory-entry')));
}

let stage='startup';
try{
 const invite=await start();
 stage='actual guest invitation joins';
 await Promise.all([joinGuest(p1,invite),joinGuest(p2,invite)]);
 const connected=await diagnostics('joined');
 assert.ok(connected.every(row=>row.secure),'actual browser classified loopback as a secure context');
 assert.ok(connected.slice(1).every(row=>row.states.some(peer=>peer.connection==='connected'&&peer.selected.length&&peer.channels.some(channel=>channel.state==='open'&&!channel.closed))),
   'both invited guests have connected native WebRTC data channels and selected ICE pairs');
 assert.ok(connected.slice(1).every(row=>row.ws.some(socket=>socket.sent&&socket.received)),
   'both invited guests exchanged actual signaling frames via configured relays');
 stage='manual heroes and player-to-player transfer';
 const [itemId,cargoId]=await importHeroWithSmokeItems(p1);
 assert.ok(itemId&&cargoId);
 await addHero(p2,name2);
 await p1.reload();await open(p1,name1);
 await row(p1,itemId).click();
 await sheet(p1).getByRole('button',{name:'Передать игроку',exact:true}).click();
 const trade=sheet(p1).locator('[data-crow-trade]');
 const recipient=trade.locator('select');await show(recipient);
 assert.equal(await recipient.locator('option:not([value=""])').count(),1);
 assert.equal(await trade.locator('input').count(),0);
 await recipient.selectOption({index:1});await trade.getByRole('button',{name:'Передать',exact:true}).click();
 await show(row(p2,itemId).filter({hasText:itemName}));
 assert.equal(await row(p2,itemId).count(),1);
 await row(p1,itemId).waitFor({state:'detached'});
 stage='load and move donkey to named Home';
 await section(p1,'pets');
 const pane=sheet(p1).locator('.crow-pet-pane');
 await pane.getByRole('button',{name:/Питомец/}).first().click();
 await pane.getByRole('combobox',{name:'Вид питомца'}).selectOption('donkey');
 await pane.getByRole('textbox',{name:'Имя питомца'}).fill(petName);
 await pane.getByRole('button',{name:'Добавить',exact:true}).click();
 const pet=sheet(p1).locator('.crow-pet-cargo-card').filter({has:p1.locator('[data-crow-cargo-pet]').filter({hasText:petName})});
 await show(pane.getByRole('combobox',{name:'Место питомца · '+petName}));
 await section(p1,'sheet');await pet.getByRole('button',{name:'Загрузить предмет',exact:true}).tap();
 const form=pet.locator('[data-crow-cargo-load-form]');
 await form.getByRole('combobox').selectOption(cargoId);await form.getByRole('button',{name:'Загрузить',exact:true}).tap();
 const cargo=pet.locator('[data-crow-cargo-entry]').filter({hasText:cargoName});
 await show(cargo);assert.ok((await cargo.getAttribute('data-crow-cargo-entry')).endsWith('|'+cargoId));
 await section(p1,'pets');
 const location=pane.getByRole('combobox',{name:'Место питомца · '+petName});
 await location.selectOption({label:home});
 await location.locator('option:checked').filter({hasText:home}).waitFor({state:'attached'});
 stage='reconnect both guests and authoritative readback';
 await p1.reload();await open(p1,name1,'home');
 const homeCard=sheet(p1).locator('.crow-stash-card').filter({has:p1.locator('[data-crow-collapse-id]').filter({hasText:home})});
 const persisted=homeCard.locator('[data-crow-cargo-entry]').filter({hasText:cargoName});
 await show(persisted);assert.ok((await persisted.getAttribute('data-crow-cargo-entry')).endsWith('|'+cargoId));
 assert.equal(await homeCard.locator(`[data-inventory-entry="${cargoId}"]`).count(),0);
 await p2.reload();await open(p2,name2);
 await show(row(p2,itemId).filter({hasText:itemName}));assert.equal(await row(p2,itemId).count(),1);
 assert.equal(await p2.getByText(cargoName,{exact:true}).count(),0,'other player cannot see the stash cargo');
 const reconnected=await diagnostics('reconnected');
 assert.ok(reconnected.slice(1).every(row=>row.secure&&row.states.some(peer=>peer.connection==='connected'&&peer.selected.length&&peer.channels.some(channel=>channel.state==='open'&&!channel.closed))),
   'both refreshed guest pages have native connections and an open channel');
 console.log('PASS: public relays + native WebRTC; two guests, one exact transfer, loaded pet relocation, reconnect and custody readback.');
}catch(err){
 console.error('Crows public-relay smoke did not complete:',stage,err instanceof assert.AssertionError?'assertion failed':err?.name??'error');
 await diagnostics('blocked').catch(()=>{});
 process.exitCode=1;
} finally {
 clearTimeout(deadline);await browser.close();await new Promise(r=>server.httpServer.close(r));
 await rm(scratch,{recursive:true,force:true});
}
