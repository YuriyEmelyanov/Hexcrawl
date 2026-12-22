import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart,waitVttResume} from './vtt-start.mjs';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback=createVttLoopbackFixture();
const gmContext=await browser.newContext({viewport:{width:1363,height:936}});
const guestContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
await Promise.all([gmContext,guestContext].map(context=>loopback.attach(context)));
const [gm,guest]=await Promise.all([gmContext,guestContext].map(context=>context.newPage()));
for(const page of [gm,guest])page.setDefaultTimeout(20000);
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`).click();
const battle=p=>p.locator('#vtt-panel-hexcrawl .battle-scene-panel');
const field=p=>p.locator('.battle-scene-board .battle-scene-stage');
try{
 const file=regionFixture();file.ui.crowsEnabled=false;
 await gm.goto(new URL('/?lang=ru',server.resolvedUrls.local[0]).href);
 await gm.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
 await gm.locator('input[type=file]').first().setInputFiles({name:'blank.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
 await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
 await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm);
 await tab(gm,'settings');
 const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
 invite.searchParams.set('lang','en');
 await guest.goto(invite.href);await tab(guest,'characters');
 await guest.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
 await tab(gm,'hexcrawl');
 await gm.locator('[data-vtt-map-detail=battle]').click();
 await battle(gm).locator('[data-battle-new-scene]').click();
 await battle(gm).getByLabel('Название боя',{exact:true}).fill('Дозор');
 await battle(gm).locator('[data-battle-board-source=blank]').click();
 assert.equal(await battle(gm).locator('input[type=file]').count(),0);
 await battle(gm).getByLabel('Клеток по горизонтали',{exact:true}).fill('9');
 await battle(gm).getByLabel('Клеток по вертикали',{exact:true}).fill('6');
 await battle(gm).getByRole('button',{name:'Создать поле',exact:true}).click();
 await field(gm).waitFor();await tab(guest,'hexcrawl');await field(guest).waitFor({state:'hidden'});
 assert.equal(await battle(gm).getByRole('button',{name:'Бестиарий Crows',exact:true}).count(),0);
 for(const p of [gm]){
  assert.equal(await field(p).getAttribute('data-battle-blank'),'');
  assert.equal(await field(p).evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(153, 144, 123)');
  assert.equal(await field(p).locator('.battle-scene-image').isVisible(),false);
  const a=await field(p).boundingBox();assert.ok(Math.abs(a.width/a.height-1.5)<.01);
 }
 await battle(gm).getByRole('button',{name:'Свой противник',exact:true}).click();
 await battle(gm).getByLabel('Имя противника',{exact:true}).fill('Страж');
 await battle(gm).getByRole('button',{name:'Добавить в список',exact:true}).click();
 const guard=gm.locator('[data-battle-participant]').filter({has:gm.getByRole('button',{name:'Страж',exact:true})});await guard.waitFor();
 assert.equal(await guest.locator('[data-battle-participant]').count(),0);
 await guard.getByRole('button',{name:'Страж',exact:true}).click();
 const guardCard=battle(gm).locator('[data-battle-selected]');
 const stage=field(gm),bounds=await stage.boundingBox();
 await stage.click({position:{x:Math.round(bounds.width*.4),y:Math.round(bounds.height*.4)}});
 await field(guest).waitFor({state:'hidden'});

 const id=await guard.getAttribute('data-battle-participant');
 const token=field(gm).locator('[data-battle-token="'+id+'"]');
 const gmMobile=await gmContext.newCDPSession(gm);
 async function size(n){
   const advanced=battle(gm).locator('[data-battle-advanced-participant]');
   if(!await advanced.count())await token.click();
   if(await advanced.getAttribute('open')===null)await advanced.locator('summary').click();
   const edit=advanced.locator('button[data-battle-edit-value=size]');
   await edit.click();
   await battle(gm).locator('input[data-battle-edit-value=size]').fill(String(n));
   await battle(gm).locator('input[data-battle-edit-value=size]').press('Enter');
   await gm.waitForFunction(([id,n])=>document.querySelector('[data-battle-token="'+id+'"]').style.width.includes('* '+n+' '),[id,n]);
 }
 async function pos(p=gm){return await field(p).locator('[data-battle-token="'+id+'"]').evaluate(e=>[parseFloat(e.style.left),parseFloat(e.style.top)]);}
 async function waitPos(p,expected){await p.waitForFunction(([id,x,y])=>{const e=document.querySelector('[data-battle-token="'+id+'"]');return e&&Math.abs(parseFloat(e.style.left)-x)<.02&&Math.abs(parseFloat(e.style.top)-y)<.02;},[id,...expected]);}
 async function drag(fromRight,touch,dx,dy,n){
   const t=await token.boundingBox(),b=await field(gm).boundingBox(),cell=b.width/9;
   const start={x:Math.round(t.x+t.width*(fromRight?.85:.15)),y:Math.round(t.y+t.height*.83)};
   const end={x:Math.round(start.x+dx*cell),y:Math.round(start.y+dy*cell)};
   const expected=(await pos()).map((v,i)=>v+(i===0?dx/9:dy/6)*100);
   if(touch){
    await gmMobile.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
    for(let i=1;i<=12;i++)await gmMobile.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:Math.round(start.x+(end.x-start.x)*i/12),y:Math.round(start.y+(end.y-start.y)*i/12)}]});
   }else{
    await gm.mouse.move(start.x,start.y);await gm.mouse.down();
    await gm.mouse.move(end.x,end.y,{steps:12});
    await gm.mouse.move(end.x,end.y);
   }
   const ghost=field(gm).locator('.battle-scene-cursor[data-battle-ghost]');
   await ghost.waitFor();
   const g=await ghost.boundingBox();assert.ok(Math.abs(g.width-cell*n)<2&&Math.abs(g.height-cell*n)<2);
   assert.equal(await token.getAttribute('data-battle-drag-source'),'');
   if(touch)await gmMobile.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await gm.mouse.up();
   await waitPos(gm,expected);
   await ghost.waitFor({state:'hidden'});
   assert.equal(await token.getAttribute('data-battle-drag-source'),null);
   await field(gm).locator('.battle-move-trail').last().waitFor();
   assert.equal(await field(gm).locator('.battle-move-trails').evaluate(n=>getComputedStyle(n).backgroundColor),'rgba(0, 0, 0, 0)');
   console.log('size',n,touch?'touch':'desktop',expected);
 }
 await size(2);
 await drag(true,false,1,1,2);
 await gm.locator('.battle-field-toolbar [data-battle-share]').click();
 await field(guest).waitFor();
 await waitPos(guest,await pos());
 assert.equal(await field(guest).locator('.battle-move-trail').count(),0,'initial share no trail');
 await size(3);
 await gm.setViewportSize({width:390,height:844});await gm.locator('.side-panel-toggle').click();
 await gmMobile.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 await drag(false,true,-1,-1,3);
 await waitPos(guest,await pos());
 await field(guest).locator('.battle-move-trail').last().waitFor();
 const guestToken=field(guest).locator('[data-battle-token="'+id+'"]'),guestCDP=await guestContext.newCDPSession(guest);
 await guest.locator('.side-panel-toggle').tap();
 let gb=await guestToken.boundingBox(),gbefore=await pos();
 await guestCDP.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:Math.round(gb.x+gb.width*.5),y:Math.round(gb.y+gb.height*.8)}]});
 await guestCDP.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:Math.round(gb.x+gb.width*.5+22),y:Math.round(gb.y+gb.height*.8+22)}]});
 await guestCDP.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert.deepEqual(await pos(),gbefore,'guest opponent remains untouched');
 await gm.waitForTimeout(1700);assert.equal(await field(gm).locator('.battle-move-trail').count(),0);
 console.log('Large drag, ghost, footprint, trail, guest projection and unauthorized drag PASS');
} catch(error){await gm.screenshot({path:'/tmp/battle-large-drag-fail.png'}).catch(()=>{});throw error;}
finally {await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));}
