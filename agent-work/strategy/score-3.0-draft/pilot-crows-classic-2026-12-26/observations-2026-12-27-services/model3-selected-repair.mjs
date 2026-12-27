import assert from 'node:assert/strict';
import {freshR4,btn,tab,heroBundle,recordFrame} from './crows-r4-fixture.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
const map=regionFixture(),armor=crypto.randomUUID(),shield=crypto.randomUUID();
const {gm,guests:[a,b],errors,close,relay}=await freshR4({map,heroSpecs:[
 {name:'Ada',owner:0,rations:2,traits:{effort:0}},
 {name:'Bram',owner:1,rations:2,traits:{wound1:1,wound2:1,slotEntry2:armor,slotEntry4:shield},items:[{id:armor,name:'Light armor',quantity:1,gear:{width:2,stack:1,itemId:'crow-pt3-item-light-armor',catalogue:'Light armor',defenseRemaining:1}},{id:shield,name:'Shield',quantity:1,gear:{width:1,stack:1,itemId:'crow-pt3-item-shield',catalogue:'Shield',defenseRemaining:2}}]},
 {name:'Cleo',owner:0,rations:2}
 ],guestCount:2});
const choice=(p,name)=>p.getByRole('combobox',{name:'Занятие на отдыхе · '+name,exact:true});
const openOwn=p=>p.getByText('Ваш дозор и запасы',{exact:true}).waitFor();
try {
 await gm.evaluate(()=>{Math.random=()=>.999});
 await btn(a,'Разбить лагерь').click();
 await gm.locator('[data-crow-rest-plan-summary]').waitFor();
 await openOwn(a);await openOwn(b);
 await gm.locator('[data-camp-detail=recovery]').click();
 for(const name of ['Ada','Bram','Cleo'])await gm.locator('[data-camp-person="'+name+'"]').waitFor();
 const matches=field=>f=>{try{const command=JSON.parse(f.body);return f.method==='POST'&&f.view==='heroes'&&command.kind==='expedition'&&command.op==='crow-camp-set'&&command.field===field;}catch{return false;}};
 const campPosts=()=>relay.commands.filter(c=>c.op==='crow-camp-set');
 const assertPair=(previous,label)=>{const actual=campPosts().slice(previous).map(c=>c.status);assert.deepEqual(actual.sort(),[200,200,409],label+' must commit exactly two choices and rebase one stale rejection');console.log(label,actual);};
 const activityStart=campPosts().length;const pairedActivities=relay.pairNextRequests(matches('activities'));
 // Both actual guest actions leave independent clients before either can update
 // the room. One loses the revision race and must rebase only its own choice.
 await Promise.all([choice(a,'Ada').selectOption('goodSleep'),choice(b,'Bram').selectOption('repair'),pairedActivities]);
 await gm.waitForFunction(()=>[...document.querySelectorAll('select')].some(s=>s.getAttribute('aria-label')==='Занятие на отдыхе · Ada'&&s.value==='goodSleep'));
 const repair=b.getByRole('combobox',{name:'Починка · Bram',exact:true});await repair.waitFor();await repair.locator('option').filter({hasText:'Light armor'}).waitFor({state:'attached'});
 await gm.waitForFunction(()=>[...document.querySelectorAll('select')].some(s=>s.getAttribute('aria-label')==='Занятие на отдыхе · Bram'&&s.value==='repair'));
 await choice(a,'Cleo').and(a.locator('select:enabled')).waitFor();assertPair(activityStart,'Concurrent activities');
 assert.equal(await a.getByText('Light armor · AD 1/5',{exact:true}).count(),0,'only owner sees armor repair list');
 await choice(a,'Cleo').selectOption('tend');
 const tend=a.getByRole('combobox',{name:'Уход за ранами · Cleo',exact:true});await tend.and(a.locator('select:enabled')).waitFor();
 const targetStart=campPosts().length;const pairedTargets=relay.pairNextRequests(matches('activityTarget'));
 await Promise.all([repair.selectOption({label:'Light armor · AD 1/5'}),tend.selectOption({label:'Bram'}),pairedTargets]);
 await gm.waitForFunction(()=>['Починка · Bram','Уход за ранами · Cleo'].every(label=>[...document.querySelectorAll('select')].some(s=>s.getAttribute('aria-label')===label&&s.value)));
 await tend.and(a.locator('select:enabled')).waitFor();await repair.and(b.locator('select:enabled')).waitFor();assertPair(targetStart,'Concurrent targets');
 await recordFrame(gm,'rest-activities-plan-master');
 const pre=await heroBundle(b,'Bram');assert.equal(pre.items.find(x=>x.gear?.itemId==='crow-pt3-item-light-armor').gear.defenseRemaining,1);assert.equal(pre.items.find(x=>x.gear?.itemId==='crow-pt3-item-shield').gear.defenseRemaining,2);
 await tab(b,'hexcrawl');
 
 await btn(gm,'Подтвердить отдых').click();
 const receipt=a.locator('[data-crow-guest-rest-receipt]');await receipt.waitFor({timeout:18000});
 const aReceipt=await receipt.innerText(),bReceipt=await b.locator('[data-crow-guest-rest-receipt]').innerText();
 console.log('Owner-specific receipts:',aReceipt,bReceipt);assert.match(aReceipt,/Крепкий сон.*выполнено/);assert.match(bReceipt,/Починить броню или щит.*выполнено/);assert.doesNotMatch(aReceipt,/Bram/);assert.doesNotMatch(bReceipt,/Ada|Cleo/);
 const ada=await heroBundle(a,'Ada');assert.equal(ada.hero.crow.effort,0);assert.equal(ada.hero.crow.maxEffort,2);assert.equal(ada.hero.crow.restEffort,1);
 const bram=await heroBundle(b,'Bram');assert.equal(bram.items.find(x=>x.gear?.itemId==='crow-pt3-item-shield').gear.defenseRemaining,2);assert.equal(bram.hero.crow.wound1,0);assert.equal(bram.hero.crow.wound2,0);assert.equal(bram.items.find(x=>x.gear?.itemId==='crow-pt3-item-light-armor').gear.defenseRemaining,5);
 const extra=a.getByRole('button',{name:'Потратить дополнительное Усилие отдыха',exact:true});await extra.waitFor();await recordFrame(a,'rest-activities-extra-effort');await extra.click();await extra.waitFor({state:'detached'});
 const spent=await heroBundle(a,'Ada');assert.equal(spent.hero.crow.restEffort??0,0);assert.equal(spent.hero.crow.effort,0);
 await a.reload();await tab(a,'characters');await a.getByRole('button',{name:'Ada',exact:true}).waitFor();const again=await heroBundle(a,'Ada');assert.equal(again.hero.crow.restEffort??0,0);assert.equal(again.hero.crow.maxEffort,2);
 await b.reload();await tab(b,'characters');await b.getByRole('button',{name:'Bram',exact:true}).waitFor();const bramAgain=await heroBundle(b,'Bram');assert.equal(bramAgain.items.find(x=>x.gear?.itemId==='crow-pt3-item-light-armor').gear.defenseRemaining,5);assert.equal(bramAgain.items.find(x=>x.gear?.itemId==='crow-pt3-item-shield').gear.defenseRemaining,2);console.log('SELECTED ARMOR 1→5, unselected Shield 2→2, F5 exact; receipt: '+bReceipt);
 assert.deepEqual(errors,[]);console.log('PASS actual guest-selected Good Night / repair / ally tending, Miasma completion, private receipts, separate spend, reload.');
} catch(e){console.error('COMMANDS',JSON.stringify(relay.commands.slice(-15)));console.error('GM',(await gm.locator('body').innerText()).slice(-4000));console.error('B',(await b.locator('body').innerText()).slice(-3000));throw e;} finally {await close();}
