import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {freshR4,tab,btn,party,recordFrame} from './crows-r4-fixture.mjs';
import {waitVttResume} from './vtt-start.mjs';

const {gm,guests:[one],relay,errors,close}=await freshR4({heroSpecs:[{name:'Мира',owner:0,rations:6}],guestCount:1});
const panel=p=>p.locator('[data-vtt-roster]');
const carrier=(p,name)=>panel(p).locator('[data-carrier]').filter({has:p.locator('.jr-carrier-heading b').filter({hasText:new RegExp('^'+name+'$')})});
const expand=async(p,name)=>{const a=carrier(p,name).locator('.jr-carrier-heading');await a.waitFor();if(await a.getAttribute('aria-expanded')!=='true')await a.click();return carrier(p,name);};
const open=async p=>{await tab(p,'hexcrawl');await p.locator('[data-party-widget]').click();await party(p).waitFor();};
const addVehicle=async(p,type,name)=>{await panel(p).locator('[data-vtt-roster-add]').click();await panel(p).getByRole('combobox',{name:'Транспорт',exact:true}).selectOption(type);await panel(p).getByRole('button',{name:'Добавить транспорт',exact:true}).click();await carrier(p,name).waitFor();};
const exportGame=async p=>{if(await party(p).isVisible())await party(p).getByRole('button',{name:'Закрыть',exact:true}).click();await tab(p,'settings');const f=p.locator('[data-vtt-section=files]');if(!await f.evaluate(n=>n.open))await f.locator('summary').click();const [d]=await Promise.all([p.waitForEvent('download'),f.getByRole('button',{name:'JSON игры мастера',exact:true}).click()]);return JSON.parse(await readFile(await d.path()));};
try{
 await open(gm);await addVehicle(gm,'canoe','Каноэ');await addVehicle(gm,'wagon','Фургон');
 const token=party(gm).locator('.jr-group:not(.jr-base) .jr-token').filter({has:gm.getByText('Мира',{exact:true})});
 await token.locator('.jr-member-travel').click();await panel(gm).getByRole('combobox',{name:'Мира',exact:true}).selectOption({label:'Каноэ · Пассажир'});
 await carrier(gm,'Каноэ').getByText('Мира',{exact:true}).waitFor();
 const a=await expand(gm,'Каноэ');await a.getByRole('button',{name:'+ Груз'}).click();const f=a.locator('[data-vtt-roster-cargo]');if(!await f.locator('details').evaluate(n=>n.open))await f.locator('summary').click();await f.getByRole('spinbutton',{name:'Количество'}).fill('6');await f.getByRole('spinbutton',{name:'В стопке'}).fill('2');await f.getByRole('spinbutton',{name:'Слотов на стопку'}).fill('3');await f.getByRole('button',{name:'Положить сюда'}).click();await a.getByText(/Рацион ×6 · Мира/).first().waitFor();
 const game=await exportGame(gm),{masterKey,snapshot}=game.vttMaster;
 const original=snapshot.recovery.roster.cargo[0];assert.equal(original.quantity,6);assert.equal(original.stackSize,2);
 // Restore a historical overloaded load: 12 cargo slots + 10 passenger slots > 20.
 snapshot.recovery.roster.cargo[0].slotsPerStack=4;
 const {backupSeal,...confirmed}=snapshot;snapshot.backupSeal=createHash('sha256').update(JSON.stringify(['vtt-master-backup-v1',masterKey,confirmed])).digest('hex');
 const ctx=await gm.context().browser().newContext({viewport:{width:1363,height:936}});await relay.attach(ctx);const restored=await ctx.newPage();restored.setDefaultTimeout(18000);restored.on('pageerror',e=>errors.push(e.message));
 await restored.goto(new URL(gm.url()).origin+'/?lang=ru');await restored.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});await restored.locator('input[type=file]').first().setInputFiles({name:'legacy-overload.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(game))});await waitVttResume(restored);await open(restored);
 const from=carrier(restored,'Каноэ');await from.getByText('Перегруз · 2',{exact:true}).waitFor();
 const selected=await expand(restored,'Каноэ');await recordFrame(restored,'r6-overload-before');
 await selected.getByRole('combobox',{name:/Переложить груз:/}).selectOption({label:'Фургон'});await from.getByText(/Перегруз/).waitFor({state:'detached'});
 await carrier(restored,'Фургон').getByText(/Рацион ×6 · Мира/).first().waitFor();await recordFrame(restored,'r6-overload-after');
 const final=(await exportGame(restored)).vttMaster.snapshot.recovery.roster;
 assert.equal(final.cargo.length,1);assert.equal(final.cargo[0].entryId,original.entryId);assert.equal(final.cargo[0].quantity,6);assert.equal(final.cargo[0].stackSize,2);assert.equal(final.cargo[0].slotsPerStack,4);assert.notEqual(final.cargo[0].vehicleId,original.vehicleId);
 assert.equal(final.members.filter(m=>m.mode==='passenger').length,1);assert.deepEqual(errors,[]);
 console.log('PASS F09: 2 actions (open source carrier and select destination); overloaded 2→0, preserved exact item ID, quantity, packing and passenger.');
}catch(e){console.error(e);process.exitCode=1;}finally{await close();}
