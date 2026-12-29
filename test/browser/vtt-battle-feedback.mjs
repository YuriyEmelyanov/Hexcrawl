import assert from 'node:assert/strict';
import {freshR4,tab} from './crows-r4-fixture.mjs';
const a=crypto.randomUUID(),b=crypto.randomUUID();
const {gm,guests:[guest],errors,close}=await freshR4({heroSpecs:[{name:'Мира',traits:{handEntry1:a,handEntry2:b},
  items:[a,b].map(id=>({id,name:'Knife',quantity:1,gear:{width:1,stack:2,itemId:'crow-pt3-item-knife',catalogue:'Knife'}}))}],guestCount:1});
const board=p=>p.locator('.battle-scene-board .battle-scene-stage');
const panel=p=>p.locator('#vtt-panel-battle');
const pop=p=>p.locator('[data-vtt-dice-popover]');
const widget=p=>p.locator('[data-battle-dice-widget]:visible');
const toast=p=>p.locator('[data-battle-chat-toast]');
const token=p=>board(p).locator('[data-battle-token][aria-label=Мира]');
const selected=p=>p.locator('.battle-field-quick [data-battle-selected]');
const chat=p=>p.locator('#vtt-panel-chat .vtt-chat li');
const stay=async(p)=>{
 const status=()=>p.evaluate(()=>{const stage=document.querySelector('.battle-scene-stage'),b=stage?.getBoundingClientRect();return {w:b?.width,h:b?.height,stageHidden:stage?.hidden,boardHidden:document.querySelector('.battle-scene-board')?.hidden,battleOpen:!!document.querySelector('[data-battle-open]'),tab:document.querySelector('[data-vtt-tab][aria-selected=true]')?.getAttribute('data-vtt-tab')};});
 const observed=await status();assert.ok(observed.battleOpen&&!observed.boardHidden,JSON.stringify(observed));
 await board(p).waitFor();assert.equal(await p.locator('[data-battle-open]').count(),1);
};
try {
 await tab(gm,'battle');
 await panel(gm).locator('[data-battle-new-scene]').click();
 await panel(gm).locator('[data-battle-board-source=blank]').click();
 await panel(gm).getByLabel('Клеток по горизонтали',{exact:true}).fill('8');
 await panel(gm).getByLabel('Клеток по вертикали',{exact:true}).fill('12');
 await panel(gm).getByRole('button',{name:/^(Создать поле|Создать)$/}).click();
 await board(gm).waitFor();
 const box=await board(gm).boundingBox();await gm.locator('[data-battle-hero-source]').getByRole('button',{name:'Мира',exact:true}).dragTo(board(gm),{targetPosition:{x:box.width*.5,y:box.height*.55}});
 await token(gm).waitFor();
 // In the baseline build the only dice widget is inside the world overlay,
 // which is wholly hidden in a tactical fight.
 if(process.env.BATTLE_FEEDBACK_BASELINE==='dice'){
  assert.equal(await gm.locator('[data-vtt-dice-widget]').count(),1);
  assert.equal(await gm.locator('[data-vtt-dice-widget]').isVisible(),false);
  assert.equal(await widget(gm).count(),0);
  console.log('Reproduced v49: map dice inaccessible while battle is visible.');process.exitCode=0;
 }else{
  if(process.env.BATTLE_FEEDBACK_BASELINE!=='throw'){
   await widget(gm).click();await pop(gm).waitFor();await stay(gm);
   await pop(gm).locator('[data-vtt-dice-audience]').selectOption('gm');
   await pop(gm).locator('[data-crows-check="0"]').click();await toast(gm).filter({hasText:/2d10/}).waitFor();await stay(gm);
   await pop(gm).locator('[data-vtt-dice-close]').click();await pop(gm).waitFor({state:'hidden'});
   await tab(gm,'chat');await stay(gm);await gm.locator('[data-vtt-dice-host] [data-crows-check="0"]').click();
   await chat(gm).filter({hasText:'Только мне'}).last().waitFor();await stay(gm);
   await tab(gm,'battle');
  }
  await gm.locator('.battle-field-toolbar [data-battle-share]').click();
  await gm.locator('[data-battle-share][aria-pressed=true]').waitFor();
  await tab(guest,'battle');await token(guest).waitFor();await stay(guest);
  if(process.env.BATTLE_FEEDBACK_BASELINE!=='throw'){
   for(const [w,h] of [[320,640],[390,844],[568,320]]){
    await guest.setViewportSize({width:w,height:h});await widget(guest).waitFor();
    assert.ok(await widget(guest).evaluate(e=>{const b=e.getBoundingClientRect();return e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));}),'field dice physically reachable '+w);
    await widget(guest).click();await pop(guest).waitFor();await stay(guest);
    const c=pop(guest).locator('[data-crows-check="0"]');await c.scrollIntoViewIfNeeded();
    assert.ok(await c.evaluate(e=>{const b=e.getBoundingClientRect();return e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));}),'popover check reachable '+w);
    await pop(guest).locator('[data-vtt-dice-close]').click();await pop(guest).waitFor({state:'hidden'});
   }
   await guest.setViewportSize({width:390,height:844});await widget(guest).click();
   await pop(guest).locator('[data-vtt-dice-audience]').selectOption('self');
   await pop(guest).locator('[data-crows-check="0"]').click();await guest.locator('.vtt-dice-popup').filter({hasText:/2d10/}).waitFor();await stay(guest);
   await pop(guest).locator('[data-vtt-dice-audience]').selectOption('public');
   await pop(guest).locator('[data-crows-check="1"]').click();await toast(guest).filter({hasText:/2d10/}).waitFor();await stay(guest);
   await toast(gm).filter({hasText:/2d10/}).waitFor();
   await pop(guest).locator('[data-vtt-dice-close]').click();await pop(guest).waitFor({state:'hidden'});
   await tab(guest,'chat');await stay(guest);await guest.locator('[data-vtt-dice-host] [data-crows-check="-1"]').click();
   await chat(guest).filter({hasText:'Помеха'}).last().waitFor();await stay(guest);
   await tab(guest,'battle');
   await guest.locator('.side-panel-toggle').click();
   assert.ok(await widget(guest).isVisible(),'field dice remain with panel collapsed');
   await widget(guest).click();await pop(guest).waitFor();await pop(guest).locator('[data-vtt-dice-close]').click();
   await guest.locator('.side-panel-toggle').click();
  }
  await token(guest).click();
  const attacks=selected(guest).getByRole('button',{name:/^Атака:.*нож.*(?:5 кл\.|дальн|на расстоянии)/i});
  await attacks.first().waitFor();
  assert.equal(await attacks.count(),2);
  await attacks.first().click();
  await toast(guest).filter({hasText:/Мира метает нож/}).waitFor();
  if(process.env.BATTLE_FEEDBACK_BASELINE==='throw'){
   assert.equal(await attacks.count(),2);console.log('Reproduced v49: confirmed thrown knife remains equipped.');
  }else{
   await attacks.first().waitFor();await guest.waitForFunction(()=>Array.from(document.querySelectorAll('.battle-field-quick [data-battle-selected] button')).filter(el=>/Атака:.*нож.*(?:5 кл\.|дальн|на расстоянии)/i.test(el.getAttribute('aria-label')||el.textContent)).length===1);
   await tab(guest,'characters');await guest.locator('#vtt-panel-characters').getByRole('button',{name:'Мира',exact:true}).click();
   if(!await guest.locator('[data-crow-place="hand:1"]').isVisible())await guest.locator('[data-section=sheet]').click();
   assert.equal(await guest.locator('[data-crow-place^="hand:"][data-crow-empty=true]').count(),1);
   await guest.locator('[data-section=home]').click();
   const stash=guest.locator('[data-crow-stash-card]').filter({hasText:'Брошенное оружие'});await stash.waitFor();
   const thrown=stash.locator('[data-inventory-entry]').filter({hasText:/Нож|Knife/});await thrown.waitFor();
   assert.equal(await thrown.count(),1);
   await thrown.click();await stash.locator('[data-crow-quick-stash-take]').click();
   await thrown.waitFor({state:'detached'});
   await stay(guest); // Characters and local storage do not discard the battle workspace.
   await tab(guest,'battle');
   await tab(guest,'settings');
   const toggle=guest.locator('[data-vtt-dice-widget-setting]');await toggle.uncheck();
   assert.equal(await widget(guest).count(),0);
   await toggle.check();await tab(guest,'battle');await widget(guest).waitFor();
   console.log('PASS battle quick dice GM + player, public/private/self in chat and battle, desktop/phone/landscape/collapsed; thrown knife exits hand, recoverable stash and pickup in same session.');
  }
 }
 assert.deepEqual(errors,[]);
}catch(error){
 for(const [name,p] of [['gm',gm],['guest',guest]]){
   console.log(name,await p.locator('[data-vtt-tab][aria-selected=true]').getAttribute('data-vtt-tab').catch(()=>undefined),
    await p.locator('.battle-scene-panel').allTextContents().catch(()=>[]));
   await p.screenshot({path:'/tmp/v49-battle-feedback-'+name+'.png'}).catch(()=>{});
 }
 throw error;
}finally {await close();}
