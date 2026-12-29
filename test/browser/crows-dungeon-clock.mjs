import {selectSettingsPage} from './settings-tabs.mjs';
import assert from 'node:assert/strict';
import {freshR4,recordFrame,tab} from './crows-r4-fixture.mjs';
import {waitVttResume} from './vtt-start.mjs';
const {gm,guests:[guest],errors,close,relay}=await freshR4({guestCount:1});
const clock=p=>p.locator('[data-dungeon-clock]:visible');
const remain=p=>clock(p).locator('[data-dungeon-remaining]');
const op=(p,name)=>clock(p).locator('[data-dungeon-op="'+name+'"]');
const seconds=s=>s.split(':').reduce((n,v)=>n*60+Number(v),0);
try{
 assert.equal(await clock(gm).count(),0);assert.equal(await clock(guest).count(),0);
 assert.equal(await guest.locator('[data-dungeon-start]').count(),0);
 await tab(gm,'settings');const invitationURL=await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
 await tab(gm,'settings');await selectSettingsPage(gm,'widgets');const toggle=gm.locator('[data-vtt-dungeon-widget]');assert.equal(await toggle.isChecked(),true);
 const duration=gm.locator('[data-vtt-dungeon-duration]'),saveDuration=gm.locator('[data-vtt-dungeon-duration-save]');
 const setDuration=async minutes=>{await duration.fill(String(minutes));await saveDuration.click();await gm.waitForFunction(()=>document.querySelector('[data-vtt-dungeon-duration-save]')?.disabled&&document.querySelector('[data-vtt-dungeon-duration]')?.disabled===false);};
 assert.equal(await duration.inputValue(),'30');await duration.fill('0');assert.equal(await saveDuration.isEnabled(),false);
 // Regression: a real new guest registers while the GM has already
 // authored the duration draft. Wait for the accepted room write, then save
 // without waiting for the GM's next polling cycle.
 await duration.fill('20');const invitation=new URL(invitationURL);invitation.searchParams.set('lang','ru');
 const extra=await gm.context().browser().newContext({viewport:{width:390,height:844},hasTouch:true});await relay.attach(extra);const late=await extra.newPage();
 const registrations=relay.commands.filter(c=>c.kind==='register-hero-player'&&c.status===200).length;
 const held=relay.holdNextRequest(req=>{try{return JSON.parse(req.body).kind==='register-hero-player'}catch{return false}});
 try{
  await late.goto(invitation.href);await tab(late,'characters');await held.arrived;
  // Hold the first real GM POST body, after the UI has bound its revision.
  // No action or revision is rewritten: only delivery order is controlled.
  await gm.evaluate(()=>{const Native=window.Request;window.__durationRequests=[];let release;const gate=new Promise(r=>{release=r});window.__releaseDuration=()=>release();window.__restoreRequest=()=>{window.Request=Native;};window.Request=class extends Native{constructor(input,init){let a;try{a=JSON.parse(init?.body)}catch{}if(a?.kind==='dungeon-clock'&&a.op==='duration'){window.__durationRequests.push(a.revision);if(window.__durationRequests.length===1){const bytes=new TextEncoder().encode(init.body);init={...init,duplex:'half',body:new ReadableStream({async start(c){await gate;c.enqueue(bytes);c.close();}})};}}super(input,init);}};});
  await saveDuration.click();await gm.waitForFunction(()=>window.__durationRequests?.length===1);held.release();
  const deadline=Date.now()+5000;while(relay.commands.filter(c=>c.kind==='register-hero-player'&&c.status===200).length<=registrations&&Date.now()<deadline)await new Promise(r=>setTimeout(r,5));
  assert.ok(relay.commands.filter(c=>c.kind==='register-hero-player'&&c.status===200).length>registrations);
  await gm.evaluate(()=>window.__releaseDuration());await gm.waitForFunction(()=>document.querySelector('[data-vtt-dungeon-duration-save]')?.disabled&&document.querySelector('[data-vtt-dungeon-duration]')?.disabled===false);assert.equal(await duration.inputValue(),'20');
  const writes=await gm.evaluate(()=>window.__durationRequests);assert.equal(writes.length,2,'exactly one definitive rebase');assert.ok(writes[1]>writes[0]);console.log('Duration stale → one rebase',writes);
 }finally{held.release();await gm.evaluate(()=>{window.__releaseDuration?.();window.__restoreRequest?.();});await extra.close();}

 await toggle.uncheck();assert.equal(await gm.locator('[data-dungeon-start]').isVisible(),false);
 await toggle.check();await gm.locator('[data-dungeon-start]:visible').waitFor();
 await tab(guest,'settings');assert.equal(await guest.locator('[data-vtt-dungeon-widget]').count(),0);assert.equal(await guest.locator('[data-vtt-dungeon-duration]').count(),0);await tab(guest,'hexcrawl');
 await tab(gm,'hexcrawl');
 await gm.locator('[data-dungeon-start]').click();
 await clock(gm).waitFor();await clock(guest).waitFor();
 assert.equal(await clock(gm).getAttribute('data-dungeon-turn'),'1');
 assert.equal(await clock(guest).getAttribute('data-dungeon-turn'),'1');
 assert.equal(await clock(guest).getAttribute('data-dungeon-duration'),'20');
 const t=seconds(await remain(guest).innerText());assert.ok(t>=1195&&t<=1200);
 await guest.waitForTimeout(1400);assert.ok(seconds(await remain(guest).innerText())<t);
 // Settings is a local visibility switch, not the clock's pause or share operation.
 await tab(gm,'settings');await selectSettingsPage(gm,'widgets');await setDuration(60);
 assert.equal(await clock(guest).getAttribute('data-dungeon-duration'),'20');
 assert.equal(await clock(gm).getAttribute('data-dungeon-duration'),'20');
 assert.ok(seconds(await remain(guest).innerText())<t);
 await toggle.uncheck();await clock(gm).waitFor({state:'hidden'});
 const hiddenAt=seconds(await remain(guest).innerText());await guest.waitForTimeout(1400);
 assert.ok(seconds(await remain(guest).innerText())<hiddenAt,'guest continues countdown while master widget hidden');
 await gm.reload();await waitVttResume(gm);await tab(gm,'settings');await selectSettingsPage(gm,'widgets');
 await toggle.waitFor();assert.equal(await duration.inputValue(),'60','game duration survives F5');assert.equal(await toggle.isChecked(),false,'master preference survives F5');assert.equal(await clock(gm).count(),0);
 assert.equal(await clock(guest).getAttribute('data-dungeon-turn'),'1');
 await toggle.check();await clock(gm).waitFor();assert.equal(await clock(gm).getAttribute('data-dungeon-turn'),'1');
 assert.ok(Math.abs(seconds(await remain(gm).innerText())-seconds(await remain(guest).innerText()))<=2,'revealed countdown is not reset');
 await tab(gm,'hexcrawl');
 await op(gm,'pause').click();await guest.locator('[data-dungeon-clock][data-dungeon-running=false]:visible').waitFor();
 const paused=await remain(guest).innerText();await guest.waitForTimeout(1200);assert.equal(await remain(guest).innerText(),paused);
 await op(gm,'hide').click();await clock(guest).waitFor({state:'hidden'});
 await op(gm,'share').click();await clock(guest).waitFor();assert.equal(await remain(guest).innerText(),paused);
 await op(gm,'next').click();await guest.locator('[data-dungeon-clock][data-dungeon-turn="2"]:visible').waitFor();
 assert.equal(await clock(guest).getAttribute('data-dungeon-duration'),'60');assert.ok(seconds(await remain(guest).innerText())>=3595);
 await op(gm,'pause').click();await guest.locator('[data-dungeon-clock][data-dungeon-running=false]:visible').waitFor();
 const secondPaused=await remain(guest).innerText();
 await tab(gm,'settings');await selectSettingsPage(gm,'widgets');await setDuration(37);assert.equal(await clock(guest).getAttribute('data-dungeon-duration'),'60');
 assert.equal(await remain(guest).innerText(),secondPaused);await tab(gm,'hexcrawl');
 await recordFrame(gm,'dungeon-candle-gm');await recordFrame(guest,'dungeon-candle-guest');
 await Promise.all([gm.reload(),guest.reload()]);await waitVttResume(gm);
 await guest.locator('[data-dungeon-clock][data-dungeon-turn="2"]:visible').waitFor();
 assert.equal(await remain(guest).innerText(),secondPaused);
 const cycle=gm.locator('[data-vtt-village-cycle]');
 await cycle.getByText('Цикл деревни',{exact:true}).waitFor();
 const fits=()=>gm.locator('[data-vtt-calendar]').evaluate(w=>w.scrollWidth<=w.clientWidth+1&&Array.from(w.querySelectorAll('[data-vtt-village-cycle], [data-vtt-cycle-progress]')).every(n=>n.getBoundingClientRect().right<=w.getBoundingClientRect().right+1&&n.getBoundingClientRect().left>=w.getBoundingClientRect().left-1));
 assert.ok(await fits(),'calendar fits desktop');await gm.setViewportSize({width:390,height:844});assert.ok(await fits(),'calendar fits mobile');await gm.setViewportSize({width:1363,height:936});
 await cycle.locator('[data-vtt-cycle-progress]').getByText('0/20',{exact:true}).waitFor();
 assert.equal(await gm.locator('[data-calendar-advance-20]').count(),0);
 assert.equal(await gm.locator('[data-vtt-complete-village-cycle]').count(),0);
 assert.equal(await guest.locator('[data-vtt-village-cycle]').count(),0);
 const date=await gm.locator('[data-vtt-calendar] button').first().innerText();
 await gm.locator('[data-vtt-calendar] button').first().click();
 await gm.locator('.vtt-calendar-editor').getByRole('button',{name:'Отмена',exact:true}).click();
 assert.equal(await gm.locator('[data-vtt-calendar] button').first().innerText(),date);
 assert.equal(await remain(guest).innerText(),secondPaused,'calendar tracker cannot advance dungeon turn');
 await op(gm,'resume').click();await guest.locator('[data-dungeon-clock][data-dungeon-running=true]:visible').waitFor();
 // Fast-forward only visual monotonic clocks, not network timers or campaign date.
 // Authoritative 30-minute expiry and persistence are covered in the model tests.
 for(const p of [gm,guest])await p.evaluate(()=>{const original=performance.now.bind(performance);Object.defineProperty(performance,'now',{value:()=>original()+61*60*1000,configurable:true});});
 for(const p of [gm,guest]){
  await p.locator('[data-dungeon-clock][data-dungeon-complete=true]:visible').waitFor();
  assert.equal(await remain(p).innerText(),'00:00');assert.equal(await clock(p).getAttribute('data-dungeon-turn'),'2');
  assert.match(await clock(p).innerText(),/Ход окончен/);
 }
 assert.equal(await op(gm,'resume').count(),0);
 await op(gm,'next').click();await guest.locator('[data-dungeon-clock][data-dungeon-turn="3"]:visible').waitFor();
 assert.equal(await clock(guest).getAttribute('data-dungeon-duration'),'37');assert.ok(seconds(await remain(guest).innerText())>=2215);
 await op(gm,'end').click();await clock(guest).waitFor({state:'hidden'});await gm.locator('[data-dungeon-start]').waitFor();
 assert.deepEqual(errors,[]);console.log('PASS dungeon candle master and guest lifecycle, hide/show, F5, village cycle tracker independent; local widget preference persists and does not change guest clock.');
}finally{await close();}
