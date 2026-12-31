import assert from 'node:assert/strict';
import {freshR4,tab,btn,recordFrame} from './crows-r4-fixture.mjs';
import {rolePane,selectRole} from './crows-day-ui.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';

const {gm,guests:[one,two],relay,errors,close}=await freshR4({clearWeather:true,heroSpecs:[{name:'Мира',owner:0},{name:'Рен',owner:1}]});
const openStash=async(p,name)=>{await tab(p,'characters');await btn(p,name).click();await p.locator('[data-section=home]').click();};
const item=(p,id)=>p.locator('[data-crow-stash-card] [data-inventory-entry="'+id+'"]');
const create=async(p,name)=>{await btn(p,'+ Схрон').click();await p.getByLabel('Название схрона',{exact:true}).fill(name);await btn(p,'Создать схрон').click();const s=p.locator('[data-crow-stash-card]').filter({hasText:name});await s.waitFor();return s;};
const add=async(p,holder,name)=>{await holder.getByRole('button',{name:'Добавить в схрон',exact:true}).click();const f=holder.locator('[data-inventory-action="inventory-add"]');await f.getByRole('textbox').fill(name);await f.getByRole('button',{name:'Добавить вещь'}).click();const row=holder.locator('[data-inventory-entry]').filter({hasText:name});await row.waitFor();return row.getAttribute('data-inventory-entry');};
const hold=id=>relay.holdNextRequest(fields=>{try{const a=JSON.parse(fields.body);return a.kind==='inventory-transfer'&&a.entryId===id;}catch{return false;}});
const observed=async(predicate)=>{const end=Date.now()+10000;while(!predicate()&&Date.now()<end)await new Promise(r=>setTimeout(r,50));assert.ok(predicate());};
const choose=async(hex)=>{await tab(gm,'hexcrawl');await gm.locator('[data-vtt-relocate]').click();await gm.locator('polygon.hex[data-hex-key="'+hex+'"]').first().click();await gm.locator('[data-vtt-relocation-target="'+hex+'"]').waitFor({state:'attached'});};
try{
 // Fixture import of the second hero is complete when the first guest's
 // roster displays both members; stabilize setup, not the tested relocation.
 await one.locator('.jr-crows-widget').getByRole('button',{name:/^Рен · /}).waitFor();
 await openStash(one,'Мира');const secret=await create(one,'Старый тайник'),secretId=await add(one,secret,'Предмет старого гекса');
 await item(one,secretId).click();const held=hold(secretId);
 await one.locator('[data-crow-quick-stash-take]').click();await held.arrived;
 await openStash(two,'Рен');const other=await create(two,'Тайник второго игрока');
 // Select exact target before the other guest advances the global revision.
 await choose('1,0');
 await add(two,other,'Новая запись в схроне');
 await tab(two,'hexcrawl');await rolePane(two,['Рен']);await selectRole(two,'Рен','normalRoute');
 // Actual GM visible role proves its projection has processed the newer
 // revision, including the preceding stash write. No artificial settling wait.
 await gm.locator('.jr-crows-widget').getByRole('button',{name:/^Рен · Проводник/}).waitFor();
 assert.equal(await gm.locator('[data-vtt-relocate-confirm]').isVisible(),true,'unchanged semantic target survives unrelated revision');
 assert.equal(await gm.locator('[data-vtt-relocate-confirm]').isEnabled(),true);
 assert.equal(await gm.locator('[data-vtt-relocation-target="1,0"]').count(),1);
 await recordFrame(gm,'r6-relocate-valid-target-after-remote-write');
 const oldGuestPosition=await two.evaluate(()=>document.querySelector('[data-vtt-party]')?.getAttribute('data-vtt-party')??document.querySelector('#position')?.value);
 await gm.locator('[data-vtt-relocate-confirm]').click();
 await gm.locator('[data-vtt-party="1,0"]').waitFor({state:'attached'});
 held.release();await observed(()=>relay.commands.some(c=>c.kind==='inventory-transfer'&&c.status===409));
 await item(one,secretId).waitFor({state:'detached'});
 assert.equal(relay.commands.filter(c=>c.kind==='inventory-transfer'&&c.status===200).length,0,'held old-hex withdrawal never commits');
 // A genuine competing route changes the semantic basis; it must invalidate
 // the old target even if the global map/version and original position match.
 await choose('0,0');await tab(two,'hexcrawl');
 await two.waitForFunction(old=>(document.querySelector('[data-vtt-party]')?.getAttribute('data-vtt-party')??document.querySelector('#position')?.value)!==old,oldGuestPosition);
 await clickVttNeighbor(two,0);
 await gm.locator('[data-vtt-relocation]').getByRole('status').filter({hasText:'Комната изменилась. Выберите гекс заново.'}).waitFor();
 assert.equal(await gm.locator('[data-vtt-relocate-confirm]').isVisible(),false);
 assert.equal(await gm.locator('[data-vtt-relocation-target="0,0"]').count(),0);
 assert.equal(await gm.locator('[data-vtt-party="1,0"]').count(),1);
 await recordFrame(gm,'r6-relocate-reject-changed-route');
 assert.deepEqual(errors,[]);
 console.log('PASS: selected absolute destination retained across actual remote stash and role revisions; single confirm reaches intended hex. Held old-hex withdrawal rejected. Competing proposal invalidates selected relocation with visible feedback.');
}catch(e){console.error(e);await recordFrame(gm,'r6-relocate-error').catch(()=>{});await recordFrame(one,'r6-relocate-player-error').catch(()=>{});process.exitCode=1;}finally{await close();}
