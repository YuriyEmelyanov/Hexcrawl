import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {freshR4,tab,btn,heroBundle} from './crows-r4-fixture.mjs';
import {waitVttResume} from './vtt-start.mjs';

const dir='/tmp/model3-remaining-com-res';
const {gm,guests:[one,two],relay,errors,close}=await freshR4({heroSpecs:[{name:'Мира',owner:0},{name:'Рен',owner:1}]});
const field=p=>p.locator('.battle-scene-board .battle-scene-stage');
const battle=p=>p.locator('#vtt-panel-battle .battle-scene-panel');
const token=(p,n)=>field(p).locator('[data-battle-token][aria-label="'+n+'"]');
const chat=p=>p.locator('#vtt-panel-chat .vtt-chat li');
const quick=p=>p.locator('.battle-field-quick [data-battle-selected]');
const backup=async()=>{await tab(gm,'settings');const [d]=await Promise.all([gm.waitForEvent('download'),gm.locator('[data-vtt-game-files]').getByRole('button',{name:'JSON игры мастера'}).click()]);return JSON.parse(await readFile(await d.path(),'utf8')).vttMaster.snapshot};
const compactScene=s=>({id:s.id,hex:s.hex,status:s.status,phase:s.phase,round:s.round,activeParticipantId:s.activeParticipantId,order:s.order,participants:s.participants.map(({id,name,heroId,position})=>({id,name,heroId,position}))});
const info=s=>({position:s.position,calendar:s.calendar,scene:compactScene(s.recovery.battleScene),heroes:s.recovery.heroes.cards.map(({id,name,crow})=>({id,name,crow})),entries:s.recovery.inventory.entries,slots:s.recovery.inventory.slots});
const outcomes={};
let stage='setup';
try{
 const before=await backup();
 await tab(gm,'battle');await battle(gm).locator('[data-battle-new-scene]').click();
 await battle(gm).getByLabel('Название боя',{exact:true}).fill('Дозор у старого моста');
 await battle(gm).locator('[data-battle-board-source=blank]').click();
 await battle(gm).getByLabel('Клеток по горизонтали',{exact:true}).fill('10');
 await battle(gm).getByLabel('Клеток по вертикали',{exact:true}).fill('10');
 await battle(gm).getByRole('button',{name:'Создать поле',exact:true}).click();
 await field(gm).waitFor();
 const box=await field(gm).boundingBox();
 for(const [name,x,y] of [['Мира',.25,.25],['Рен',.55,.55]]){
   const src=gm.locator('[data-battle-hero-source]').getByRole('button',{name,exact:true});
   await src.dragTo(field(gm),{targetPosition:{x:Math.round(box.width*x),y:Math.round(box.height*y)}});
   await token(gm,name).waitFor();
 }
 const prepared=await backup();
 const original=info(prepared),scene=original.scene;
 assert.equal(scene.phase,'setup');assert.equal(scene.round,0);assert.equal(scene.activeParticipantId,null);
 assert.equal(scene.order.length,2);
 assert.deepEqual(original.position,before.position);assert.deepEqual(original.calendar,before.calendar);
 stage='C04.4 free action reverse order';
 await tab(gm,'battle');await gm.locator('[data-battle-share]').click();
 await gm.locator('[data-battle-share][aria-pressed=true]').waitFor();
 for(const p of [one,two]){await tab(p,'battle');await token(p,'Мира').waitFor();await token(p,'Рен').waitFor();}
 const controlPattern=/^(Порядок хода|Выше|Ниже|Следующий|Фаза|Turn order|Earlier|Later|Next|Phase)$/;
 const orders=await gm.locator('button').evaluateAll(nodes=>nodes.filter(x=>x.offsetWidth&&x.offsetHeight).map(x=>({text:x.textContent?.trim(),label:x.getAttribute('aria-label'),title:x.getAttribute('title')})));
 const found=orders.filter(b=>[b.text,b.label,b.title].some(x=>x&&controlPattern.test(x)));
 assert.deepEqual(found,[],'no exposed order/turn control');
 await gm.screenshot({path:dir+'/c044-gm-field.png'});
 for(const [p,own,other] of [[two,'Рен','Мира'],[one,'Мира','Рен']]){
   await p.locator('.side-panel-toggle').click();
   await token(p,other).tap();assert.equal(await quick(p).getByRole('button',{name:'Рукопашная атака',exact:true}).count(),0);
   await token(p,own).tap();await quick(p).getByRole('button',{name:'Рукопашная атака',exact:true}).tap();
   await p.locator('[data-battle-status]').filter({hasText:'Результат действия в чате.'}).first().waitFor({state:'attached'});
   await p.locator('.side-panel-toggle').click();await tab(p,'chat');
   await chat(p).filter({hasText:own+': Рукопашная атака'}).waitFor();
 }
 await tab(gm,'chat');
 await chat(gm).filter({hasText:'Рукопашная атака'}).nth(1).waitFor();
 const rows=await chat(gm).filter({hasText:'Рукопашная атака'}).allTextContents();
 console.log('actual free actions (Ren before Mira):',rows);
 assert.equal(rows.length,2);assert.ok(rows[0].includes('Рен')&&rows[1].includes('Мира'));
 await tab(gm,'battle');await gm.locator('[data-battle-share]').click();
 await tab(one,'battle');await field(one).waitFor({state:'hidden'});
 const halted=info(await backup());assert.equal(halted.scene.status,'paused');
 assert.deepEqual(halted.scene.order,scene.order);assert.equal(halted.scene.phase,'setup');assert.equal(halted.scene.round,0);assert.equal(halted.scene.activeParticipantId,null);
 assert.deepEqual(halted.entries,original.entries);assert.deepEqual(halted.slots,original.slots);assert.deepEqual(halted.heroes,original.heroes);assert.deepEqual(halted.calendar,original.calendar);assert.deepEqual(halted.position,original.position);
 await gm.reload();await waitVttResume(gm);
 const after=info(await backup());assert.deepEqual(after,halted);
 await tab(gm,'battle');if(!await field(gm).isVisible()){await battle(gm).locator('[data-saved-battle-id="'+scene.id+'"] [data-battle-open-scene]').click();}
 await field(gm).waitFor();
 assert.equal(await token(gm,'Мира').count(),1);assert.equal(await token(gm,'Рен').count(),1);
 outcomes['C04.4']={outcome:'PARTIAL',detail:'Free action by Ren before Mira accepted. Manual mechanical order UI absent. No side-effect resources, phase setup/round 0, same scene, pause and F5 exact state survive.',original:scene,halted:halted.scene,actualActionRows:rows,orderControlsFound:found};
 console.log('PASS C04.4 partial: reverse free actions accepted, no manual order UI exposed, exact scene/order/phase/round/resources/head calendar+position after pause/reload.');
 stage='R04.4 manually marked trophy in local shared stash';
 const stash=(p,id)=>p.locator('[data-crow-stash-card] [data-inventory-entry="'+id+'"]');
 const openStash=async(p,name)=>{await tab(p,'characters');await p.locator('[data-crow-hero-tab]').filter({hasText:name}).click();await p.locator('[data-section=home]').click();};
 await openStash(gm,'Мира');
 await btn(gm,'+ Схрон').click();await gm.getByLabel('Название схрона',{exact:true}).fill('Трофеи · Дозор у старого моста');
 await gm.getByRole('checkbox',{name:'Доступ для всех'}).check();await btn(gm,'Создать схрон').click();
 const holder=gm.locator('[data-crow-stash-card]').filter({hasText:'Трофеи · Дозор у старого моста'});await holder.waitFor();
 await holder.getByRole('button',{name:'Добавить в схрон',exact:true}).click();const form=holder.locator('[data-inventory-action="inventory-add"]');
 await form.getByRole('textbox').fill('Трофей · Костяной ключ');await form.getByRole('button',{name:'Добавить вещь'}).click();
 const row=holder.locator('[data-inventory-entry]').filter({hasText:'Трофей · Костяной ключ'});await row.waitFor();const trophyId=await row.getAttribute('data-inventory-entry');
 const stocked=await backup();const stock=stocked.recovery.inventory.entries.find(x=>x.id===trophyId);assert.ok(stock&&stock.quantity===1);
 await openStash(one,'Мира');await openStash(two,'Рен');
 for(const p of [one,two]){await stash(p,trophyId).waitFor();await stash(p,trophyId).click();}
 await one.screenshot({path:dir+'/r044-before-trophy.png'});
 const held=relay.holdNextRequest(fields=>{try{const a=JSON.parse(fields.body);return a.kind==='inventory-transfer'&&a.entryId===trophyId}catch{return false;}});
 await one.locator('[data-crow-quick-stash-take]').click();await held.arrived;
 await two.locator('[data-crow-quick-stash-take]').click();await stash(two,trophyId).waitFor({state:'detached'});
 held.release();
 const until=Date.now()+10000;while(!relay.commands.some(c=>c.kind==='inventory-transfer'&&c.status===409)&&Date.now()<until)await new Promise(r=>setTimeout(r,50));
 const commands=relay.commands.filter(c=>c.kind==='inventory-transfer');assert.equal(commands.filter(x=>x.status===409).length,1);assert.equal(commands.filter(x=>x.status===200).length,1);
 await stash(one,trophyId).waitFor({state:'detached'});
 for(const p of [one,two])await p.locator('[data-section=sheet]').click();
 assert.equal(await one.locator('[data-inventory-entry="'+trophyId+'"]').count(),0);
 await two.locator('[data-inventory-entry="'+trophyId+'"]').waitFor();await two.screenshot({path:dir+'/r044-received-trophy.png'});
 const result=await backup();
 const received=result.recovery.inventory.entries.filter(x=>x.id===trophyId);
 assert.equal(received.length,1);assert.equal(received[0].quantity,1);assert.notEqual(received[0].holder,stock.holder);
 assert.equal(received[0].holder,result.recovery.heroes.cards.find(c=>c.name==='Рен').id);
 assert.deepEqual(result.position,stocked.position);assert.equal(result.recovery.battleScene.id,scene.id);
 // Check source identity is not structured in present item record; name is only manually entered label.
 const receipt=result.recovery.inventory.receipts.findLast(x=>JSON.stringify(x).includes(trophyId));assert.ok(receipt);
 console.log('trophy original',stock,'transferred',received[0],'receipt',receipt,'scene',scene.id);
 assert.doesNotMatch(JSON.stringify({stock,received,receipt}),new RegExp(scene.id));
 await gm.reload();await waitVttResume(gm);
 const reopened=await backup();assert.deepEqual(reopened.recovery.inventory.entries.filter(x=>x.id===trophyId),received);
 outcomes['R04.4']={outcome:'PARTIAL',detail:'GM creates locally shared stash and manually names loot, one item exact ID received once by Ren; rival Mira rejected 409, no duplicate; F5 retains. No structured originating scene ID in item or receipt, no automatic source-bound award or reward grant/unlock; cannot claim full.',sourceSceneId:scene.id,stock,received:received[0],receipt,commands};
 console.log('PASS R04.4 partial: manually labeled local trophy, competing one-time withdrawal 200/409, exact source item identity and quantity persists after F5. No structural source scene link.');
 assert.deepEqual(errors,[]);
 await writeFile(dir+'/outcomes.json',JSON.stringify({outcomes,errors},null,2));
}catch(e){console.error('BLOCKED',stage,e.stack??e.message);for(const [p,n] of [[gm,'gm'],[one,'one'],[two,'two']]){try{console.error(n,(await p.locator('body').innerText()).slice(0,3500));await p.screenshot({path:dir+'/blocked-'+n+'.png'});}catch{}}await writeFile(dir+'/outcomes.json',JSON.stringify({outcomes,stage,error:String(e),errors},null,2));process.exitCode=1;}
finally{await close();}
