import assert from 'node:assert/strict';
import {freshR4,recordFrame,tab} from './crows-r4-fixture.mjs';
const mode=process.env.COMPACT_DICE_MODE??'after';
const {gm,guests:[guest],errors,close}=await freshR4({guestCount:1});
const tray=p=>p.locator('.vtt-dice-tray');
const waitLayout=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const measure=p=>tray(p).evaluate(e=>{
 const box=e.getBoundingClientRect();
 return {width:Math.round(box.width),height:Math.round(box.height),scrollWidth:e.scrollWidth,clientWidth:e.clientWidth,
   buttons:[...e.querySelectorAll('[data-die]')].map(b=>{const r=b.getBoundingClientRect(),s=getComputedStyle(b,'::before');return {sides:b.dataset.die,w:Math.round(r.width),h:Math.round(r.height),shapeW:parseFloat(s.width),shapeH:parseFloat(s.height)}})};
});
const rows=[];
async function check(p,role,name){
 await waitLayout(p);
 const before=await measure(p);
 const dice=tray(p);
 const d20=dice.locator('[data-die="20"]');
 await d20.click();await d20.click();
 await dice.locator('[data-dice-keep="kh"]').click();
 await dice.getByRole('button',{name:'Увеличить модификатор'}).click();
 assert.equal(await dice.locator('.vtt-dice-tray__actions output').textContent(),'2d20kh1+1');
 const selected=await measure(p);
 const panelWidth=await p.locator('.side-panel').evaluate(e=>e.clientWidth);
 rows.push({role,name,panelWidth,idleHeight:before.height,selectedHeight:selected.height,width:before.width});
 if(mode==='after'){
  for(const size of [before,selected]){
   assert.ok(size.scrollWidth<=size.clientWidth+1,role+' '+name+' horizontal fit '+JSON.stringify(size));
   assert.ok(size.buttons.every(b=>b.w>=32&&b.h>=32&&Math.abs(b.w-b.h)<=2&&Math.abs(b.shapeW-b.shapeH)<.1),role+' '+name+' shapes');
  }
  assert.equal(await dice.locator('[data-die]:visible').count(),7);
  assert.equal(await dice.locator('[data-crows-check]:visible').count(),5);
  assert.equal(await dice.locator('[data-dice-keep]:visible').count(),3);
  assert.equal(await p.locator('.vtt-chat [data-message] select[name=visibility]:visible').count(),1);
  assert.ok(await dice.locator('[data-vtt-dice-submit]').isEnabled());
  await dice.locator('[data-dice-keep="kl"]').click();
  assert.equal(await dice.locator('.vtt-dice-tray__actions output').textContent(),'2d20kl1+1');
  await dice.getByRole('button',{name:'Убрать d20'}).click();
  assert.equal(await dice.locator('.vtt-dice-tray__actions output').textContent(),'1d20+1');
 }
 await dice.getByRole('button',{name:'Сбросить'}).click();
 if(name==='320'||name==='390'||name==='deskmin'||name==='568x320'){
  await tray(p).locator('[data-die="4"]').scrollIntoViewIfNeeded();
  await recordFrame(p,`compact-dice-${mode}-${role}-${name}`);
 }
}
try{
 for(const [role,p] of [['gm',gm],['guest',guest]]){
  await tab(p,'chat');await tray(p).locator('[data-crows-check="0"]:enabled').waitFor();
  await p.setViewportSize({width:1363,height:936});
  for(const [key,name] of [['Home','deskmin'],['End','deskmax']]){
   await p.locator('.workspace-panel-grip').press(key);await check(p,role,name);
  }
  for(const [width,height,name] of [[320,640,'320'],[390,844,'390'],[568,844,'568'],[568,320,'568x320']]){
   await p.setViewportSize({width,height});await check(p,role,name);
  }
  if(mode==='after'){
   await p.setViewportSize({width:390,height:844});
   const dice=tray(p);
   await dice.locator('[data-die="6"]').click();await dice.locator('[data-vtt-dice-submit]').click();
   await p.locator('[data-vtt-dice-result]').filter({hasText:/1d6:/}).waitFor();
   await dice.locator('[data-crows-check="0"]').click();
   await p.locator('[data-vtt-dice-result]').filter({hasText:/2d10:/}).waitFor();
  }
 }
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({mode,rows},null,2));
}finally{await close();}
