import assert from 'node:assert/strict';
import {freshR4,tab} from './crows-r4-fixture.mjs';
import {rolePane,selectRole,roleClose,dayBtn,day,roleResults,rollRole} from './crows-day-ui.mjs';
const {gm,guests:[guest],errors,close,relay}=await freshR4({heroSpecs:[{name:'Мира'}],guestCount:1});
const note='двойная помеха: погода';
let held;
try {
 const widget=gm.locator('[data-vtt-weather]:visible');await widget.click();
 await gm.locator('[data-vtt-weather-value]').selectOption('clear');
 await guest.locator('[data-vtt-weather][aria-label=Ясно]').waitFor();
 await guest.locator('[data-party-widget] .jr-daily').getByText('2 гекса/день',{exact:true}).waitFor();
 // Freeze the private hero poll while the independent map receives the new
 // weather. The player's actual click must recover from the stale revision.
 await rolePane(guest,['Мира']);await roleClose(guest);
 held=relay.holdNextResponse(({view,body})=>view==='heroes'&&!body);await held.arrived;
 await gm.locator('[data-vtt-weather-value]').selectOption('blizzard');
 await guest.locator('[data-vtt-weather]').getByText('−2 гекс/день').waitFor();await widget.click();
 await rolePane(guest,['Мира']);await selectRole(guest,'Мира','shortcut');await roleClose(guest);held.release();
 const writes=relay.commands.filter(c=>c.kind==='expedition'&&c.op==='crow-role'&&c.task==='shortcut');
 assert.deepEqual(writes.map(c=>c.status),[409,200],'stale role request is rejected then rebased exactly once');
 assert.ok(writes[1].revision>writes[0].revision);
 await guest.getByRole('button',{name:'Мира · Проводник',exact:true}).waitFor();
 await gm.getByRole('button',{name:'Мира · Проводник',exact:true}).waitFor();
 await rolePane(gm,['Мира']);await roleClose(gm);
 await dayBtn(gm,'Роли').click();await rollRole(gm,'Мира');
 await roleResults(gm,['Мира']);await day(gm).getByText(note,{exact:false}).waitFor();
 await tab(gm,'chat');const log=gm.locator('.vtt-chat li').filter({hasText:note});await log.waitFor();assert.equal(await log.count(),1);
 await tab(guest,'chat');assert.equal(await guest.locator('.vtt-chat li').filter({hasText:note}).count(),0,'guide result stays private');
 await tab(gm,'hexcrawl');await widget.click();await gm.locator('[data-vtt-weather-value]').selectOption('clear');await widget.click();
 await roleResults(gm,['Мира']);await day(gm).getByText(note,{exact:false}).waitFor();
 await tab(gm,'chat');assert.equal(await log.count(),1,'weather changed after the existing roll; no repeat');
 assert.deepEqual(errors,[]);console.log('PASS active blizzard role check recorded once with weather bane; guest no private roll, later weather leaves result unchanged.');
} finally {held?.release();await close()}
