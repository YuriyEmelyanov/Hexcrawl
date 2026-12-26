import assert from 'node:assert/strict';
import {freshR4,tab,btn,recordFrame} from './crows-r4-fixture.mjs';

const {gm,guests:[one,two],relay,errors,close}=await freshR4({heroSpecs:[{name:'Мира',owner:0},{name:'Рен',owner:1}]});
const openStash=async(p,name)=>{await tab(p,'characters');await btn(p,name).click();await p.locator('[data-section=home]').click();};
const item=(p,id)=>p.locator('[data-crow-stash-card] [data-inventory-entry="'+id+'"]');
const create=async(p,name,shared=false)=>{await btn(p,'+ Схрон').click();await p.getByLabel('Название схрона',{exact:true}).fill(name);if(shared)await p.getByRole('checkbox',{name:'Доступ для всех'}).check();await btn(p,'Создать схрон').click();const s=p.locator('[data-crow-stash-card]').filter({hasText:name});await s.waitFor();return s;};
const add=async(p,holder,name)=>{await holder.getByRole('button',{name:'Добавить в схрон',exact:true}).click();const f=holder.locator('[data-inventory-action="inventory-add"]');await f.getByRole('textbox').fill(name);await f.getByRole('button',{name:'Добавить вещь'}).click();const row=holder.locator('[data-inventory-entry]').filter({hasText:name});await row.waitFor();return row.getAttribute('data-inventory-entry');};
const hold=id=>relay.holdNextRequest(fields=>{try{const a=JSON.parse(fields.body);return a.kind==='inventory-transfer'&&a.entryId===id;}catch{return false;}});
const waitReject=async(n=1)=>{const count=()=>relay.commands.filter(c=>c.kind==='inventory-transfer'&&c.status===409).length;const until=Date.now()+10000;while(count()<n&&Date.now()<until)await new Promise(r=>setTimeout(r,50));assert.ok(count()>=n);};
try{
 await openStash(gm,'Мира');const shared=await create(gm,'Общий у лагеря',true),sharedId=await add(gm,shared,'Один предмет');
 await openStash(one,'Мира');await openStash(two,'Рен');
 for(const p of [one,two]){await item(p,sharedId).waitFor();await item(p,sharedId).click();}
 const held=hold(sharedId);
 await one.locator('[data-crow-quick-stash-take]').click();await held.arrived;
 await two.locator('[data-crow-quick-stash-take]').click();await item(two,sharedId).waitFor({state:'detached'});
 held.release();await waitReject();
 await item(one,sharedId).waitFor({state:'detached'});
 for(const p of [one,two])await p.locator('[data-section=sheet]').click();
 assert.equal(await one.locator('[data-inventory-entry="'+sharedId+'"]').count(),0);
 assert.equal(await two.locator('[data-inventory-entry="'+sharedId+'"]').count(),1);
 assert.equal(relay.commands.filter(c=>c.kind==='inventory-transfer'&&c.status===200).length,1);
 await recordFrame(two,'r6-stash-race-winner');
 // Held quick withdrawal from an old hex must also fail after actual move.
 await one.locator('[data-section=home]').click();
 const secret=await create(one,'Личный тайник'),secretId=await add(one,secret,'Личный предмет у моста');
 await item(one,secretId).click();const old=hold(secretId);
 await one.locator('[data-crow-quick-stash-take]').click();await old.arrived;
 await tab(gm,'hexcrawl');await gm.locator('[data-vtt-relocate]').click();await gm.locator('polygon.hex[data-hex-key="1,0"]').first().click();await gm.locator('[data-vtt-relocation-target="1,0"]').waitFor({state:'attached'});await gm.locator('[data-vtt-relocate-confirm]').click();await gm.locator('[data-vtt-party="1,0"]').waitFor({state:'attached'});old.release();await waitReject(2);
 await item(one,secretId).waitFor({state:'detached'});await one.locator('[data-section=sheet]').click();assert.equal(await one.locator('[data-inventory-entry="'+secretId+'"]').count(),0);
 assert.equal(relay.commands.filter(c=>c.kind==='inventory-transfer'&&c.status===200).length,1);
 assert.deepEqual(errors,[]);
 console.log('PASS G05: competing quick-take same stock, one exact ID in winner bag and no duplicate. G02: held quick withdrawal after actual GM move rejected, no local access.');
}catch(e){console.error(e);process.exitCode=1;}finally{await close();}
