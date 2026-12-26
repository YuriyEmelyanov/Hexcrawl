import assert from 'node:assert/strict';
import {freshR4,recordFrame,tab} from './crows-r4-fixture.mjs';
import {waitVttResume} from './vtt-start.mjs';
const {gm,guests:[guest],errors,close}=await freshR4({guestCount:1});
const clock=p=>p.locator('[data-dungeon-clock]:visible');
const remain=p=>clock(p).locator('[data-dungeon-remaining]');
const op=(p,name)=>clock(p).locator('[data-dungeon-op="'+name+'"]');
const seconds=s=>s.split(':').reduce((n,v)=>n*60+Number(v),0);
try{
 assert.equal(await clock(gm).count(),0);assert.equal(await clock(guest).count(),0);
 assert.equal(await guest.locator('[data-dungeon-start]').count(),0);
 await tab(gm,'settings');const toggle=gm.locator('[data-vtt-dungeon-widget]');assert.equal(await toggle.isChecked(),true);
 const duration=gm.locator('[data-vtt-dungeon-duration]'),saveDuration=gm.locator('[data-vtt-dungeon-duration-save]');
 const setDuration=async minutes=>{await duration.fill(String(minutes));await saveDuration.click();await gm.waitForFunction(()=>document.querySelector('[data-vtt-dungeon-duration-save]')?.disabled&&document.querySelector('[data-vtt-dungeon-duration]')?.disabled===false);};
 assert.equal(await duration.inputValue(),'30');await duration.fill('0');assert.equal(await saveDuration.isEnabled(),false);

 const inspect=async(tag)=>console.log(tag,JSON.stringify(await gm.evaluate(()=>{let d=document.querySelector('[data-vtt-dungeon-duration]'),b=document.querySelector('[data-vtt-dungeon-duration-save]');return {value:d?.value,inputDisabled:d?.disabled,saveDisabled:b?.disabled,html:b?.outerHTML,alerts:[...document.querySelectorAll('[role=alert]')].map(e=>e.innerText),body:document.body.innerText.slice(0,2000)}})));
 await inspect('invalid');
 await duration.fill('20');await inspect('filled');await saveDuration.click();await gm.waitForTimeout(1000);await inspect('after one second');await gm.waitForTimeout(3000);await inspect('after four seconds');
 await gm.reload();await waitVttResume(gm);await tab(gm,'settings');await duration.waitFor();await inspect('after F5');
 console.log('Duration readback',await duration.inputValue());
}finally{await close()}
