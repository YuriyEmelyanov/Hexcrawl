import assert from 'node:assert/strict';
import {freshR4,tab,heroBundle,btn,recordFrame} from './crows-r4-fixture.mjs';

const itemId=crypto.randomUUID();
const {gm,guests:[giver,recipient],relay,errors,close}=await freshR4({heroSpecs:[
 {name:'Мира',owner:0,rations:3,traits:{slotEntry2:itemId},items:[{id:itemId,name:'Личный предмет',quantity:1,gear:{width:1,stack:1}}]},
 {name:'Рен',owner:1,rations:0}
]});
const pane=p=>p.locator('[data-crow-camp-provisions]');
try{
 await btn(giver,'Разбить лагерь').click();await btn(gm,'Подтвердить отдых').waitFor();
 await pane(giver).waitFor();
 assert.equal(await pane(recipient).count(),0,'no private ration stock disclosed to another owner');
 await recipient.locator('.cp-overview').filter({hasText:'Рен · нет еды'}).waitFor();
 const recipientPicker=pane(giver).getByLabel('Кому дать рацион');
 assert.equal(await recipientPicker.locator('option').count(),2);
 assert.equal(await pane(giver).getByLabel('Количество рационов').innerText(),'1');
 await recipientPicker.selectOption({index:1});
 await pane(giver).getByRole('button',{name:'Передать',exact:true}).click();
 await recipient.locator('.cp-overview').filter({hasText:'Ваши герои: 1/1 с едой'}).waitFor();
 await recordFrame(giver,'r6-camp-ration-giver');await recordFrame(recipient,'r6-camp-ration-receiver');
 assert.equal(await btn(gm,'Подтвердить отдых').count(),1,'original draft stays open');
 const commands=relay.commands.filter(c=>c.kind==='inventory-transfer');
 assert.equal(commands.filter(x=>x.status===200).length,1,'one accepted transfer');
 const before=await heroBundle(giver,'Мира'),after=await heroBundle(recipient,'Рен');
 const giverRation=before.items.find(i=>i.gear?.itemId==='crow-pt3-item-ration'),received=after.items.find(i=>i.gear?.itemId==='crow-pt3-item-ration');
 assert.equal(giverRation.quantity,2);assert.equal(received.quantity,1);assert.notEqual(giverRation.id,received.id);
 // The actual selected item can be deposited and withdrawn without a second
 // Move-item control, choosing the existing stash and automatic legal position.
 await tab(giver,'hexcrawl');await btn(giver,'Отменить заявку').click(); // draft cancel is unrelated to completed transfer
 await tab(giver,'characters');await btn(giver,'Мира').click();await giver.locator('[data-section=sheet]').click().catch(()=>{});
 const stock=giver.locator('[data-inventory-entry]').filter({hasText:'Личный предмет'}).first();await stock.waitFor();
 const originalId=await stock.getAttribute('data-inventory-entry');await stock.click();const quick=giver.locator('[data-crow-quick-stash-put]');await quick.waitFor();await quick.click();await stock.waitFor({state:'detached'});
 await giver.locator('[data-section=home]').click();
 const saved=giver.locator('[data-crow-stash-card] [data-inventory-entry]').filter({hasText:'Личный предмет'});await saved.waitFor();const carriedId=await saved.getAttribute('data-inventory-entry');assert.equal(carriedId,originalId);
 await saved.click();await giver.locator('[data-crow-quick-stash-take]').click();await saved.waitFor({state:'detached'});
 await giver.locator('[data-section=sheet]').click();await giver.locator('[data-inventory-entry="'+originalId+'"]').waitFor();
 const roundTrip=await heroBundle(giver,'Мира');assert.equal(roundTrip.items.find(x=>x.name==='Личный предмет').quantity,1);
 assert.deepEqual(errors,[]);
 console.log('PASS F02: recipient selection + give; exact one ration transfer in open draft, 3→2 and 0→1 with split identity. G03: selected item to existing stash and selected stash item to first legal pack location, identity retained.');
}catch(e){console.error(e);console.log('giver',await giver.locator('body').innerText());console.log('recipient',await recipient.locator('body').innerText());process.exitCode=1;}
finally{await close();}
