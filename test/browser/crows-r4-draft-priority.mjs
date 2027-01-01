import {selectSettingsPage} from './settings-tabs.mjs';
import assert from 'node:assert/strict';
import {freshR4,btn,tab,recordFrame} from './crows-r4-fixture.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';

// A returning GM must see the CURRENT plan and time attestation before the
// confirmation, never a sticky confirmation laid over the previous receipt.
const map=regionFixture();map.map.crowsSettlements={starterGranted:true,byPoi:{'poi:1:2,0':{home:true,prosperity:0,buildings:[{type:'beacon',level:1}]}}};
const {gm,guests:[guest],errors,close}=await freshR4({map,heroSpecs:[{name:'Ada',rations:4}],guestCount:1});
const panel=gm.locator('[data-crows-day-workspace]');
const previous=panel.locator('[data-crow-rest-receipt]');
const visibleDraft=async(w,h,label,expectPrior)=>{
 await gm.setViewportSize({width:w,height:h});
 const plan=panel.locator('[data-crow-rest-plan-summary]');await plan.waitFor();
 const snapshot=await gm.evaluate(()=>{
  const pane=document.querySelector('[data-crows-day-workspace]');const primary=pane.querySelector('.cp-confirm .cp-primary');const cancel=pane.querySelector('.cp-confirm .secondary');
  const r=e=>{const b=e.getBoundingClientRect();const hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);return {x:b.x,y:b.y,w:b.width,h:b.height,visible:b.width>0&&b.height>0&&b.top>=0&&b.left>=0&&b.bottom<=innerHeight+.1&&b.right<=innerWidth+.1&&e.contains(hit)}};
  const summary=pane.querySelector('[data-crow-rest-plan-summary]');const receipt=pane.querySelector('[data-crow-rest-receipt]');
  return {viewport:[innerWidth,innerHeight],map:r(document.querySelector('.map-viewport')),summary:r(summary),facts:[...summary.children].map(r),warnings:[...pane.querySelectorAll('[data-crow-draft-warning]')].map(r),confirm:r(primary),cancel:r(cancel),previous:receipt?r(receipt):null,overflow:pane.scrollWidth>pane.clientWidth,position:getComputedStyle(primary.parentElement).position,dialog:!!document.querySelector('dialog[open]')};
 });
 const covered=await gm.locator('.vtt-panel-header button:visible').evaluateAll(buttons=>buttons.filter(el=>{const b=el.getBoundingClientRect();return ![.1,.5,.9].every(y=>el.contains(document.elementFromPoint(b.x+b.width/2,b.y+y*b.height)))}).map(b=>b.getAttribute('aria-label')));assert.deepEqual(covered,[],'no draft widget covers tab rail');
 await recordFrame(gm,`draft-priority-${label}-${w}x${h}`);
 console.log('DRAFT PRIORITY',label,JSON.stringify(snapshot));
 assert(!snapshot.dialog&&!snapshot.overflow);assert(snapshot.map.h>0);
 assert(snapshot.summary.visible&&snapshot.facts.every(x=>x.visible),'all current summary facts visible');
 assert(snapshot.warnings.every(x=>x.visible),'all current warnings visible');
 assert(snapshot.warnings.every(x=>x.y+x.h<=snapshot.confirm.y+.1),'warning precedes confirm');
 assert(snapshot.confirm.visible&&snapshot.cancel.visible,'confirm and cancel fully in view, no scroll or overlay');
 assert(snapshot.position!=='sticky','confirmation may not cover draft facts');
 assert.equal(snapshot.previous!==null,expectPrior);if(snapshot.previous)assert(snapshot.previous.y>=snapshot.confirm.y+snapshot.confirm.h,'previous receipt below active controls');
};
try {
 await gm.evaluate(()=>{Math.random=()=>.999});
 await tab(gm,'settings');await selectSettingsPage(gm,'widgets');const clock=gm.getByRole('checkbox',{name:'Автоучёт пути и времени',exact:true});assert.equal(await clock.count(),1);
 if(await clock.isChecked()){await clock.click();await gm.waitForFunction(()=>[...document.querySelectorAll('label')].some(l=>l.textContent.trim()==='Автоучёт пути и времени'&&!l.querySelector('input').checked));}
 assert.equal(await clock.isChecked(),false);await tab(gm,'hexcrawl');
 await btn(guest,'Разбить лагерь').click();await btn(gm,'Подтвердить отдых').and(gm.locator('button:enabled')).waitFor();
 for(const detail of ['conditions','checks','recovery']){await panel.locator('[data-camp-detail='+detail+']').click();assert.equal(await panel.locator('[data-camp-panel='+detail+']').isVisible(),true);assert.equal(await panel.locator('[data-camp-panel]:visible').count(),1);assert.equal(await btn(gm,'Подтвердить отдых').isVisible(),true);}
 assert.equal(await panel.locator('details:visible').count(),0,'no collapsed subsection arrows in the active camp draft');
 const sizes=[[320,568],[568,320],[320,780],[844,390]];
 for(const [w,h] of sizes)await visibleDraft(w,h,'first',false);
 await gm.setViewportSize({width:1363,height:936});await btn(gm,'Подтвердить отдых').click();await guest.locator('[data-crow-guest-rest-receipt]').waitFor();await previous.waitFor();
 const idleOrder=await gm.evaluate(()=>{const p=document.querySelector('[data-crow-rest-receipt]');const make=[...document.querySelectorAll('[data-crows-day-workspace] button')].find(x=>x.textContent.trim()==='Разбить лагерь');return !!(p.compareDocumentPosition(make)&Node.DOCUMENT_POSITION_FOLLOWING)});assert(idleOrder,'completed receipt precedes next-day camp action');
 await btn(guest,'Разбить лагерь').click();const confirm=btn(gm,'Подтвердить · 6 ч / 3 DT прошло');await confirm.and(gm.locator('button:enabled')).waitFor();await panel.getByText('Время с прошлого отдыха неизвестно.',{exact:false}).waitFor();
 for(const [w,h] of sizes)await visibleDraft(w,h,'repeat',false);
 await gm.setViewportSize({width:320,height:568});
 const collapse=gm.locator('.vtt-panel-header .side-panel-toggle');await collapse.click();await gm.locator('[data-workspace-panel].is-panel-collapsed').waitFor();await collapse.click();await gm.locator('[data-workspace-panel]:not(.is-panel-collapsed)').waitFor();
 await visibleDraft(320,568,'reopened',false);
 await gm.reload();await tab(gm,'hexcrawl');await panel.locator('[data-crow-rest-plan-summary]').waitFor();await visibleDraft(320,568,'reloaded',false);
 // Deliberate user access to previous history below active plan.
 assert.equal(await previous.count(),0,'previous result is not a stale current draft summary');const summary=panel.getByText('Итоги предыдущего дня',{exact:true});await summary.scrollIntoViewIfNeeded();await summary.click();await panel.locator('[data-crow-previous-history]').getByText(/Предыдущий отдых: 1/).waitFor();await recordFrame(gm,'draft-priority-history-return');
 assert.deepEqual(errors,[]);console.log('PASS first and repeat rest plans, every fact and both controls visible on four sizes; new camp action-first idle, history accessible below active draft.');
} finally {await close();}
