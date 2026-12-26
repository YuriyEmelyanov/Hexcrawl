import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback=createVttLoopbackFixture();
const gmContext=await browser.newContext({viewport:{width:1363,height:936}});
const guestContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
const otherContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
await Promise.all([gmContext,guestContext,otherContext].map(context=>loopback.attach(context)));
const [gm,guest,other]=await Promise.all([gmContext,guestContext,otherContext].map(context=>context.newPage()));
for(const page of [gm,guest,other])page.setDefaultTimeout(20000);
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`).click();
const battle=p=>p.locator('#vtt-panel-battle .battle-scene-panel');
const field=p=>p.locator('.battle-scene-board .battle-scene-stage');
const allAttackRows=p=>p.locator('#vtt-panel-chat .vtt-chat li').filter({hasText:/Мира атакует ножом/i});
const privateRows=p=>allAttackRows(p).filter({hasText:'Только мне'});
const token=(p,id)=>field(p).locator(`[data-battle-token="${id}"]`);
const key=async(p,x,y)=>{
 const stage=field(p);
 await stage.waitFor();
 const box=await stage.boundingBox();
 return {x:Math.round(box.width*x),y:Math.round(box.height*y)};
};
async function dropCell(p,source,x,y){
 await source.dragTo(field(p),{targetPosition:await key(p,x,y)});
}
try {
 const origin=server.resolvedUrls.local[0],file=regionFixture();
 file.ui.crowsEnabled=true;
 await gm.goto(new URL('/?lang=ru',origin).href);
 await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 await gm.locator('input[type=file]').first().setInputFiles({name:'battle.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
 await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
 await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();
 await chooseVttStart(gm);
 await tab(gm,'settings');
 const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
 invite.searchParams.set('lang','ru');
 await Promise.all([guest.goto(invite.href),other.goto(invite.href)]);
 await Promise.all([tab(guest,'characters'),tab(other,'characters')]);
 for(const p of [guest,other])await p.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
 const menu=guest.locator('.crow-create-menu');
 await menu.locator('.crow-create-toggle').click();
 const [picker]=await Promise.all([guest.waitForEvent('filechooser'),guest.getByRole('button',{name:'Загрузить',exact:true}).click()]);
 const knife=crypto.randomUUID();
 const bundle={schema:'hexcrawl-crows-hero',version:1,edition:'PT3',
  hero:{name:'Мира',description:'Private card fixture',crow:{edition:'PT3',version:1,stamina:2,maxStamina:7,mind:1,strength:1,agility:2,
    speed:5,handEntry1:knife}},
  items:[{id:knife,name:'Knife',quantity:1,gear:{width:1,stack:1,catalogue:'Knife'}}],pets:[],cargo:[]};
 await picker.setFiles({name:'quick-actions.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bundle))});
 await guest.getByRole('button',{name:'Мира',exact:true}).waitFor();
 await guest.locator('[data-section=sheet]').click();
 await guest.locator('[data-crow-place="hand:1"]').locator('..').getByRole('button',{name:/^Бросок атаки в чат/}).first().waitFor();
 await tab(gm,'battle');

 await battle(gm).locator('[data-battle-new-scene]').click();
 const name=battle(gm).getByLabel('Название боя',{exact:true});if(await name.isVisible())await name.fill('Брод');
 await battle(gm).locator('[data-battle-board-source=blank]').click();
 await battle(gm).getByLabel('Клеток по горизонтали',{exact:true}).fill('8');
 await battle(gm).getByLabel('Клеток по вертикали',{exact:true}).fill('24');
 await battle(gm).getByRole('button',{name:/^(Создать поле|Создать)$/}).click();
 await field(gm).waitFor();
 const heroSource=gm.locator('[data-battle-hero-source]').getByRole('button',{name:'Мира',exact:true});
 await dropCell(gm,heroSource,0.4,0.3);
 const heroToken=field(gm).locator('[data-battle-token][aria-label=Мира]');await heroToken.waitFor();
 const heroID=await heroToken.getAttribute('data-battle-token');
 await Promise.all([tab(guest,'battle'),tab(other,'battle')]);
 assert.equal(await gm.locator('.battle-field-toolbar [data-battle-share]').getAttribute('aria-pressed'),'false');
 assert.equal(await field(guest).isVisible(),false,'private board not shown on creation');
 assert.equal(await field(other).isVisible(),false);

 const toolbar=p=>p.locator('[data-battle-condition-picker]');
 const box=p=>p.locator('.battle-condition-dialog');
 const toggle=(p,id)=>box(p).locator('[data-battle-toggle-condition="'+id+'"]');
 const badge=(p,id)=>field(p).locator('[data-battle-conditions="'+heroID+'"] [data-battle-condition="'+id+'"]');
 const before=await field(gm).boundingBox();
 await heroToken.click();
 await toolbar(gm).click();
 await toggle(gm,'Blessed').click();
 await badge(gm,'Blessed').waitFor();
 assert.equal(await toggle(gm,'Blessed').getAttribute('aria-pressed'),'true');
 await box(gm).getByRole('button',{name:'Закрыть'}).click();
 assert.deepEqual(await field(gm).boundingBox(),before);
 await gm.locator('[data-battle-share]').click();
 await token(guest,heroID).waitFor();
 await badge(guest,'Blessed').waitFor();
 await badge(other,'Blessed').waitFor();
 const guestBefore=await field(guest).boundingBox(),{tokenBox,badgeBox}=await guest.waitForFunction(([id,condition])=>{
  const t=document.querySelector('[data-battle-token="'+CSS.escape(id)+'"]'), b=document.querySelector('[data-battle-conditions="'+CSS.escape(id)+'"] [data-battle-condition="'+CSS.escape(condition)+'"]');
  if(!t?.getClientRects().length||!b?.getClientRects().length||getComputedStyle(t).visibility!=='visible'||getComputedStyle(b).visibility!=='visible')return false;
  return {tokenBox:t.getBoundingClientRect().toJSON(),badgeBox:b.getBoundingClientRect().toJSON()};
 },[heroID,'Blessed']).then(h=>h.jsonValue());
 assert.ok(badgeBox.y>=tokenBox.y+tokenBox.height-1,'below token');
 assert.ok(badgeBox.width<tokenBox.width,'token badge compact');
 await token(guest,heroID).tap();await toolbar(guest).tap();
 await toggle(guest,'Grabbed').tap();
 await badge(gm,'Grabbed').waitFor();
 await badge(other,'Grabbed').waitFor();
 await box(guest).getByRole('button',{name:'Закрыть'}).tap();
 assert.deepEqual(await field(guest).boundingBox(),guestBefore);
 await token(other,heroID).tap();
 assert.equal(await toolbar(other).isEnabled(),false);
 await tab(guest,'characters');
 await guest.locator('[data-section=sheet]').click().catch(()=>{});
 assert.equal(await guest.locator('[data-crow-field="crow.Blessed"]').isChecked(),true);
 await guest.waitForFunction(()=>document.querySelector('[data-crow-field="crow.Grabbed"]')?.checked===true);
 await guest.locator('[data-crow-field="crow.Grabbed"]').uncheck();
 await badge(gm,'Grabbed').waitFor({state:'detached'});
 await badge(other,'Grabbed').waitFor({state:'detached'});
 await tab(guest,'battle');
 // The actual browser drag clears all overlays only while pointer is moving.
 const tokenPos=async(p)=>token(p,heroID).evaluate(n=>[n.style.left,n.style.top]);
 const startPos=await tokenPos(gm);
 await token(guest,heroID).tap();
 await field(guest).tap({position:await key(guest,.7,.5)});
 assert.deepEqual(await tokenPos(gm),startPos,'empty-cell tap does not teleport');
 const bounds=await field(gm).boundingBox(),tb=await token(gm,heroID).boundingBox();
 const vitals=gm.locator('.battle-field-quick .battle-selected-resources');
 if(!await vitals.isVisible())await token(gm,heroID).click();
 const hud=await vitals.boundingBox();assert.ok(hud);
 const start={x:Math.round(tb.x+tb.width/2),y:Math.round(tb.y+tb.height/2)};
 const end={x:Math.round(tb.x+tb.width/2),y:Math.round(hud.y+hud.height/2)};
 assert.ok(end.y>bounds.y&&end.y<bounds.y+bounds.height);
 assert.ok(end.x>=hud.x&&end.x<hud.x+hud.width,'drop starts in the HUD-covered column');
 await gm.mouse.move(start.x,start.y);await gm.mouse.down();
 assert.equal(await badge(gm,'Blessed').isVisible(),true,'pointerdown alone does not hide badges');
 await gm.mouse.move(end.x,end.y,{steps:10});await gm.mouse.move(end.x,end.y);
 await gm.locator('[data-battle-dragging]').waitFor();await badge(gm,'Blessed').waitFor({state:'hidden'});
 await vitals.waitFor({state:'hidden'});await gm.mouse.up();
 await gm.locator('[data-battle-dragging]').waitFor({state:'detached'});await badge(gm,'Blessed').waitFor();
 const snapped=(point,rect)=>[Math.floor((point.x-rect.x)*8/rect.width)*100/8,Math.floor((point.y-rect.y)*24/rect.height)*100/24];
 const expected=snapped(end,bounds);
 assert.ok(expected.some((value,axis)=>Math.abs(parseFloat(startPos[axis])-value)>.001),'HUD-covered cell differs from original token cell');
 const waitCell=(p,pos)=>p.waitForFunction(([id,pos])=>{
  const t=document.querySelector('[data-battle-token="'+id+'"]');
  return t&&[t.style.left,t.style.top].every((v,axis)=>Math.abs(parseFloat(v)-pos[axis])<.001);
 },[heroID,pos]);
 for (const p of [gm,guest]) await waitCell(p,expected);
 const mobile=await guestContext.newCDPSession(guest);
 const {mt,mb}=await guest.waitForFunction(id=>{
  const t=document.querySelector('[data-battle-token="'+CSS.escape(id)+'"]'),b=t?.closest('.battle-scene-stage');
  if(!t?.getClientRects().length||!b?.getClientRects().length)return false;
  const mt=t.getBoundingClientRect(),mb=b.getBoundingClientRect();
  if(!mt.width||!mt.height||!mb.width||!mb.height)return false;
  if(!t.contains(document.elementFromPoint(mt.x+mt.width/2,mt.y+mt.height/2)))return false;
  return {mt:mt.toJSON(),mb:mb.toJSON()};
 },heroID).then(h=>h.jsonValue());
 const mStart={x:Math.round(mt.x+mt.width/2),y:Math.round(mt.y+mt.height/2)},mEnd={x:Math.round(mb.x+mb.width*.7),y:Math.round(mb.y+mb.height*.6)};
 const mobileBefore=await tokenPos(gm),mobileExpected=snapped(mEnd,mb);
 assert.ok(mobileExpected.some((value,axis)=>Math.abs(parseFloat(mobileBefore[axis])-value)>.001),'mobile target differs from token cell');
 await mobile.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[mStart]});
 assert.equal(await badge(guest,'Blessed').isVisible(),true);
 for(let i=1;i<=10;i++)await mobile.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:Math.round(mStart.x+(mEnd.x-mStart.x)*i/10),y:Math.round(mStart.y+(mEnd.y-mStart.y)*i/10)}]});
 await guest.locator('[data-battle-dragging]').waitFor();await badge(guest,'Blessed').waitFor({state:'hidden'});
 await mobile.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await guest.locator('[data-battle-dragging]').waitFor({state:'detached'});await badge(guest,'Blessed').waitFor();
 for (const p of [gm,guest]) await waitCell(p,mobileExpected);
 console.log('Crows condition picker: desktop GM, mobile owner, mobile bystander; sync, sheet authority, private preparation, position and camera passed.');
} finally {
 await browser.close();await new Promise(r=>server.httpServer.close(r));
}
