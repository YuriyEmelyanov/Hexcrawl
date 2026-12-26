import assert from 'node:assert/strict';
import {freshR4,btn,heroBundle,heroState,recordFrame} from './crows-r4-fixture.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
const map=regionFixture();
map.map.crowsSettlements={starterGranted:true,byPoi:{'poi:1:2,0':{home:true,prosperity:0,buildings:[{type:'beacon',level:1}]}}};
const {gm,guests:[guest],errors,close}=await freshR4({map,heroSpecs:[{name:'Ada',rations:2}],guestCount:1});
try {
 await gm.evaluate(()=>{Math.random=()=>.999});
 await btn(gm,'Встречи').click();
 for(let i=0;i<2;i++){let b=btn(gm,'Пропустить (решение мастера)');if(await b.count()){await b.click();await gm.waitForTimeout(300);}}
 await btn(guest,'Разбить лагерь').click();
 const plan=gm.locator('[data-crow-rest-plan-summary]');await plan.waitFor();
 const text=await plan.innerText();console.log('Plan:',text);
 assert.match(text,/Вне Миазмы/);
 const confirm=btn(gm,'Подтвердить отдых');assert(await confirm.isEnabled());
 await recordFrame(gm,'ordinary-night-confirm');
 await confirm.click();
 const receipt=guest.locator('[data-crow-guest-rest-receipt]');await receipt.waitFor({timeout:18000});
 console.log('Receipt:',await receipt.innerText());assert.match(await receipt.innerText(),/Ada · восстановился/);
 const state=heroState(await heroBundle(guest,'Ada'));assert.equal(state.stamina,7);assert.equal(state.effort,2);assert.equal(state.rations,1);
 console.log('Ordinary R4 night: exactly two commands, personal state',state,'JS errors',errors);assert.deepEqual(errors,[]);
}finally{await close();}
