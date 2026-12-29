import {selectSettingsPage} from './settings-tabs.mjs';
import assert from 'node:assert/strict';
import {freshR4,recordFrame,tab} from './crows-r4-fixture.mjs';
import {waitVttResume} from './vtt-start.mjs';
const {gm,guests:[guest,other],errors,close}=await freshR4({guestCount:2});
const tray=p=>p.locator('[data-vtt-dice-host]');
const card=p=>p.locator('.vtt-crows-check-card');
try{
 for(const p of [gm,guest,other]){
  await tab(p,'chat');await tray(p).waitFor();
  assert.equal(await p.locator('.vtt-panel-header [data-vtt-dice-toggle]').count(),0);
  assert.equal(await p.locator('.vtt-panel-header [data-vtt-dice-widget]').count(),0);
  await tray(p).locator('[data-crows-check="0"]').waitFor();
 }
 for(const p of [gm,guest]){
  for(const [width,height] of [[1363,936],[320,640],[390,844],[568,320]]){
   await p.setViewportSize({width,height});await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   await tray(p).locator('[data-die="6"]').scrollIntoViewIfNeeded();
   const dimensions=await tray(p).locator('[data-die]').evaluateAll(els=>els.map(e=>{
    const pseudo=getComputedStyle(e,'::before');return [parseFloat(pseudo.width),parseFloat(pseudo.height)];
   }));
   assert.ok(dimensions.every(([w,h])=>Math.abs(w-h)<.1),'dice symbol aspect ratio at '+width);
   assert.ok(await tray(p).locator('[data-die]').evaluateAll(els=>els.every(e=>{const b=e.getBoundingClientRect();return b.width>=32&&b.height>=32&&Math.abs(b.width-b.height)<=2;})),'buttons remain square at '+width);
   assert.ok(await tray(p).evaluate(e=>e.scrollWidth<=e.clientWidth+1),'tray horizontal fit '+width);
  }
  await p.setViewportSize({width:1363,height:936});
  const grip=p.locator('.workspace-panel-grip');
  const widths=[];
  for(const key of ['Home','End']){
   await grip.press(key);
   widths.push(await p.locator('.side-panel').evaluate(e=>e.clientWidth));
   assert.ok(await tray(p).locator('[data-die]').evaluateAll(els=>els.every(e=>{const x=getComputedStyle(e,'::before');return x.width===x.height;})));
   assert.ok(await tray(p).evaluate(e=>e.scrollWidth<=e.clientWidth+1),'drawer resized without overflow');
   assert.equal(await tray(p).locator('[data-die="100"]').evaluate(e=>getComputedStyle(e).whiteSpace),'nowrap');
  }
  assert.notEqual(widths[0],widths[1],'actual drawer width changed');
  await p.setViewportSize({width:390,height:844});await tray(p).locator('[data-crows-check="0"]').scrollIntoViewIfNeeded();
  await recordFrame(p,p===gm?'chat-dice-gm-mobile':'chat-dice-guest-mobile');
 }
 await gm.setViewportSize({width:1363,height:936});await recordFrame(gm,'chat-dice-gm-desktop');
 const dice=tray(guest);const d20=dice.locator('[data-die="20"]');
 await d20.click();await d20.click();
 for(const [mode,formula] of [['kh','2d20kh1'],['kl','2d20kl1'],['sum','2d20']]){
  await dice.locator('[data-dice-keep="'+mode+'"]').click();
  assert.equal(await dice.locator('.vtt-dice-tray__actions output').textContent(),formula);
 }
 await dice.getByRole('button',{name:'Сбросить'}).click();
 const formulas=['2d10','2d10-2','2d10','2d10+2','2d10'];
 for(const [index,level] of [-2,-1,0,1,2].entries()){
  const button=dice.locator('[data-crows-check="'+level+'"]');
  assert.equal(await button.getAttribute('data-formula'),formulas[index]);
  await button.click();await card(gm).nth(index).waitFor();
  const text=await card(gm).nth(index).innerText();assert.match(text,/Ступень (I|II|III)/);
  const marker=['Двойная помеха','Помеха','','Преимущество','Двойное преимущество'][index];if(marker)assert.ok(text.includes(marker));
 }
 await card(other).nth(4).waitFor();assert.equal(await card(other).count(),5);
 // Private author/GM only; then self result never leaves browser.
 await guest.locator('.vtt-chat [data-message] select[name=visibility]').selectOption('gm');
 await dice.locator('[data-crows-check="1"]').click();await card(gm).nth(5).waitFor();await other.waitForTimeout(1000);assert.equal(await card(other).count(),5);
 await guest.locator('.vtt-chat [data-message] select[name=visibility]').selectOption('self');
 await dice.locator('[data-crows-check="0"]').click();await card(guest).nth(6).waitFor();assert.equal(await card(gm).count(),6);
 // The map widget opens the same tray, never changes the tab or rolls on open.
 await recordFrame(guest,'chat-dice-result-mobile');
 await dice.locator('[data-die="6"]').click();
 await tab(guest,'hexcrawl');const widget=guest.locator('[data-vtt-dice-widget]');
 const pop=guest.locator('[data-vtt-dice-popover]');
 await widget.click();await pop.waitFor();
 assert.equal(await guest.locator('.vtt-dice-tray').count(),1);
 assert.equal(await widget.getAttribute('aria-expanded'),'true');
 assert.equal(await guest.locator('[data-vtt-tab=hexcrawl]').getAttribute('aria-selected'),'true');
 assert.equal(await guest.locator('.vtt-dice-popup:not(:empty)').count(),0,'opening is not rolling');
 assert.equal(await pop.locator('[data-vtt-dice-audience]').inputValue(),'self');
 assert.equal(await pop.locator('.vtt-dice-tray__actions output').textContent(),'1d6');
 const geometry=[];
 for(const [width,height] of [[1363,936],[320,640],[390,844],[568,320]]){
   await guest.setViewportSize({width,height});await guest.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const controls=pop.locator('[data-die],[data-crows-check],[data-dice-keep],[data-vtt-dice-submit],[data-vtt-dice-audience],[data-vtt-dice-close]');
   for(const c of await controls.all()){
     await c.scrollIntoViewIfNeeded();
     assert.ok(await c.evaluate(e=>{const b=e.getBoundingClientRect();return e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));}),'popover control physically hittable at '+width);
   }
   const size=await pop.evaluate(e=>{const b=e.getBoundingClientRect(),rail=document.querySelector('.vtt-panel-header').getBoundingClientRect();return {w:b.width,h:b.height,left:b.left,right:b.right,top:b.top,bottom:b.bottom,railTop:rail.top}});
   geometry.push({width,height,...size});
   assert.ok(size.left>=-1&&size.right<=width+1&&size.top>=-1&&size.bottom<=height+1,'popover inside screen');
   if(width<=900)assert.ok(size.bottom<=size.railTop+1,'popover does not obscure mobile tab rail');
   await pop.locator('[data-die="4"]').scrollIntoViewIfNeeded();
   await recordFrame(guest,'compact-dice-popup-'+width+'x'+height);
 }
 console.log('popover geometry',JSON.stringify(geometry));
 await guest.setViewportSize({width:390,height:844});
 await pop.locator('[data-vtt-dice-submit]').click();
 await guest.locator('.vtt-dice-popup').filter({hasText:/1d6:/}).waitFor();
 assert.equal(await card(gm).count(),6);
 await pop.locator('[data-crows-check="0"]').click();
 await guest.locator('.vtt-dice-popup').filter({hasText:/2d10:/}).waitFor();
 await recordFrame(guest,'chat-dice-quick-result');
 await guest.keyboard.press('Escape');await pop.waitFor({state:'hidden'});
 assert.equal(await widget.getAttribute('aria-expanded'),'false');
 assert.equal(await guest.locator('[data-vtt-dice-widget]:focus').count(),1);
 await tab(guest,'chat');await card(guest).nth(7).waitFor();assert.equal(await card(gm).count(),6);
 assert.equal(await dice.locator('.vtt-dice-tray__actions output').textContent(),'1d6');
 assert.equal(await guest.locator('.vtt-chat [data-message] select[name=visibility]').inputValue(),'self');
 // A public popover check reaches both guests and the GM exactly once.
 await tab(guest,'hexcrawl');await widget.click();await pop.waitFor();
 await pop.locator('[data-vtt-dice-audience]').selectOption('public');
 await pop.locator('[data-crows-check="2"]').click();
 await card(gm).nth(6).waitFor();await card(other).nth(5).waitFor();
 assert.equal(await card(gm).count(),7);assert.equal(await card(other).count(),6);
 await pop.locator('[data-vtt-dice-close]').click();await pop.waitFor({state:'hidden'});
 await tab(guest,'chat');
 assert.equal(await guest.locator('.vtt-chat [data-message] select[name=visibility]').inputValue(),'public');
 await gm.reload();await waitVttResume(gm);await tab(gm,'chat');await card(gm).nth(5).waitFor();
 await recordFrame(gm,'chat-dice-result-desktop');
 await tab(gm,'settings');await selectSettingsPage(gm,'widgets');await gm.locator('[data-vtt-dice-widget-setting]').uncheck();assert.equal(await gm.locator('[data-vtt-dice-widget]:visible').count(),0);
 await tab(gm,'chat');await tray(gm).waitFor();
 assert.deepEqual(errors,[]);
 console.log('PASS permanent chat tray, five canonical Crows rolls, keep modes, privacy self/GM/public, quick widget + toast, F5, responsive desktop/mobile');
}finally{await close();}
