import {selectSettingsPage} from './settings-tabs.mjs';
import assert from 'node:assert/strict';
import {freshR4,tab} from './crows-r4-fixture.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
const map=regionFixture();map.map.regions[0].pointOfInterestKinds={'2,0':'ruins'};
const {gm,guests,errors,close,relay}=await freshR4({map,guestCount:1,heroSpecs:[{name:'Мира',owner:0,rations:2} ]});
try{
 await tab(gm,'settings');await selectSettingsPage(gm,'widgets');await gm.locator('[data-vtt-dungeon-duration]').fill('1');await gm.locator('[data-vtt-dungeon-duration-save]').click();
 await gm.waitForFunction(()=>document.querySelector('[data-vtt-dungeon-duration-save]')?.disabled&&document.querySelector('[data-vtt-dungeon-duration]')?.disabled===false);
 await tab(gm,'hexcrawl');await gm.locator('[data-dungeon-start]:visible').click();await gm.locator('.vtt-dungeon-dialog[open] [data-dungeon-enter]').click();
 await gm.locator('[data-dungeon-clock][data-dungeon-turn="1"]:visible').waitFor();
 await gm.evaluate(()=>{window.__restoreRandom=Math.random;Math.random=()=>.99;});
 await tab(gm,'characters');
 await gm.locator('[data-dungeon-clock][data-dungeon-turn="2"]:visible').waitFor({timeout:75000});
 await gm.waitForTimeout(1200);assert.equal(await gm.locator('[data-dungeon-clock]:visible').getAttribute('data-dungeon-turn'),'2','one authoritative advance, no second turn');
 await gm.evaluate(()=>{Math.random=window.__restoreRandom;delete window.__restoreRandom;});
 await tab(gm,'hexcrawl');await gm.locator('[data-hexcrawl-local-tab=dungeon]').click();await gm.locator('[data-dungeon-last-check]').filter({hasText:'Нет встречи'}).waitFor();
 assert.deepEqual(errors,[]);
 console.log('PASS linked dungeon automatically ends DT while GM is on another tab, 1 exact EN check and next turn, no extra click.');
}finally{await close();}
