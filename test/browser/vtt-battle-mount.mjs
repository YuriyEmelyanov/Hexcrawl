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
 await gm.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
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
 const knife=crypto.randomUUID(),petId=crypto.randomUUID(),elephantId=crypto.randomUUID();
 const bundle={schema:'hexcrawl-crows-hero',version:1,edition:'PT3',
  hero:{name:'Мира',description:'Private card fixture',crow:{edition:'PT3',version:1,stamina:2,maxStamina:7,mind:1,strength:1,agility:2,
    speed:5,handEntry1:knife}},
  items:[{id:knife,name:'Knife',quantity:1,gear:{width:1,stack:1,catalogue:'Knife'}}],pets:[{id:petId,type:'riding-horse',label:'Мосс',stamina:13},{id:elephantId,type:'elephant',label:'Клык',stamina:25}],cargo:[]};
 await picker.setFiles({name:'quick-actions.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bundle))});
 await guest.getByRole('button',{name:'Мира',exact:true}).waitFor();
 await guest.locator('[data-section=sheet]').click();
 await guest.locator('[data-crow-place="hand:1"]').locator('..').getByRole('button',{name:/^Бросок атаки в чат/}).first().waitFor();
 await tab(other,'characters');
 const passengerMenu=other.locator('.crow-create-menu');
 await passengerMenu.locator('.crow-create-toggle').click();
 const [passengerPicker]=await Promise.all([other.waitForEvent('filechooser'),other.getByRole('button',{name:'Загрузить',exact:true}).click()]);
 await passengerPicker.setFiles({name:'passenger.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({schema:'hexcrawl-crows-hero',version:1,edition:'PT3',hero:{name:'Пассажир',description:'',crow:{edition:'PT3',version:1,stamina:4,maxStamina:4,speed:5}},items:[],pets:[],cargo:[]}))});
 await other.getByRole('button',{name:'Пассажир',exact:true}).waitFor();
 for(const extra of ['Пассажир 2','Пассажир 3']){
  await passengerMenu.locator('.crow-create-toggle').click();
  const [extraPicker]=await Promise.all([other.waitForEvent('filechooser'),other.getByRole('button',{name:'Загрузить',exact:true}).click()]);
  await extraPicker.setFiles({name:'passenger.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({schema:'hexcrawl-crows-hero',version:1,edition:'PT3',hero:{name:extra,description:'',crow:{edition:'PT3',version:1,stamina:4,maxStamina:4,speed:5}},items:[],pets:[],cargo:[]}))});
  await other.getByRole('button',{name:extra,exact:true}).waitFor();
 }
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


 const petSource=gm.locator('[data-battle-pet-source]').getByRole('button',{name:'Мосс',exact:true});await petSource.waitFor();
 await dropCell(gm,petSource,.55,.3);
 const petToken=field(gm).locator('[data-battle-token][aria-label=Мосс]');await petToken.waitFor();
 const mountId=await petToken.getAttribute('data-battle-token');
 await heroToken.click();
 const mount=gm.locator('[data-battle-mount="'+mountId+'"]');await mount.waitFor();await mount.click();
 await heroToken.locator('xpath=self::*[@data-battle-mounted]').waitFor();
 const pos=(p,id)=>token(p,id).evaluate(n=>[n.style.left,n.style.top]);
 // The room projection may replace stage nodes between locator resolution
 // and a boundingBox call. Wait for the mounted projection, then capture
 // all visible rectangles together; never retry a geometry assertion.
 const mountedBoxes=async(p,ids)=>{
  const result=await p.waitForFunction(ids=>{
   const stage=document.querySelector('.battle-scene-board .battle-scene-stage');
   if(!stage)return false;
   const nodes=ids.map(id=>stage.querySelector('[data-battle-token="'+id+'"]'));
   if(nodes.some((n,i)=>!n?.isConnected||(i<ids.length-1&&!n.hasAttribute('data-battle-mounted'))))return false;
   const boxes=nodes.map(n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};});
   return boxes.every(r=>r.width>0&&r.height>0)?boxes:false;
  },ids);
  try{return await result.jsonValue();}finally{await result.dispose();}
 };
 const centered=async(p)=>{const [a,b]=await mountedBoxes(p,[heroID,mountId]);
 assert.ok(Math.abs(a.x+a.width/2-b.x-b.width/2)<1.5&&Math.abs(a.y+a.height/2-b.y-b.height/2)<1.5,'rider centered above mount');
 assert.ok(a.width<b.width,'rider distinct smaller avatar');};
 await centered(gm);
 const before=await pos(gm,mountId);
 await petToken.dragTo(field(gm),{sourcePosition:{x:4,y:4},targetPosition:await key(gm,.7,.5)});
 await gm.waitForFunction(([id,pos])=>JSON.stringify([document.querySelector('[data-battle-token="'+id+'"]').style.left,document.querySelector('[data-battle-token="'+id+'"]').style.top])!==JSON.stringify(pos),[mountId,before]);
 await centered(gm);
 await gm.locator('[data-battle-share]').click();
 await token(guest,mountId).waitFor();await token(other,mountId).waitFor();
 const guestMounted=await pos(guest,mountId);
 await centered(guest);
 const guestPet=token(guest,mountId);
 // Touch drag the exposed mount area (not the rider's portrait).
 const mb=await guestPet.boundingBox(),fb=await field(guest).boundingBox(),cdp=await guestContext.newCDPSession(guest);
 const start={x:Math.round(mb.x+mb.width*.85),y:Math.round(mb.y+mb.height*.85)},end={x:Math.round(fb.x+fb.width*.5),y:Math.round(fb.y+fb.height*.7)};
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
 for(let i=1;i<=12;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:Math.round(start.x+(end.x-start.x)*i/12),y:Math.round(start.y+(end.y-start.y)*i/12)}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 await gm.waitForFunction(([id,pos])=>JSON.stringify([document.querySelector('[data-battle-token="'+id+'"]').style.left,document.querySelector('[data-battle-token="'+id+'"]').style.top])!==JSON.stringify(pos),[mountId,guestMounted]);
 await centered(gm);
 await other.locator('[data-battle-participant="'+mountId+'"] .battle-scene-portrait').tap();assert.equal(await other.locator('[data-battle-edit-value=stamina]').count(),0);
 await guest.locator('[data-battle-participant="'+mountId+'"] .battle-scene-portrait').tap();
 const quick=guest.locator('.battle-field-quick');
 const edit=quick.locator('button[data-battle-edit-value=stamina]');
 if(!await edit.isVisible())await quick.locator('[data-battle-vitals-collapsed]').tap();
 await edit.tap();
 const input=quick.locator('input[data-battle-edit-value=stamina]');await input.fill('9');await input.press('Enter');
 await quick.locator('button[data-battle-edit-value=stamina]').filter({hasText:'9'}).waitFor();
 const command=quick.getByRole('button',{name:'Команда',exact:true});await command.click();
 await tab(guest,'chat');
 await guest.locator('#vtt-panel-chat .vtt-chat li').filter({hasText:/Мосс.*Команда/}).waitFor();
 await tab(guest,'battle');
 await token(guest,heroID).tap();
 await guest.locator('[data-battle-dismount]').tap();
 await token(gm,heroID).locator('xpath=self::*[not(@data-battle-mounted)]').waitFor();
 assert.notDeepEqual(await pos(gm,heroID),await pos(gm,mountId));
 await gm.locator('[data-battle-participant="'+mountId+'"] .battle-scene-portrait').click();
 await gm.locator('[data-battle-remove-selected]').click();
 await token(gm,mountId).waitFor({state:'detached'});
 await gm.locator('[data-battle-pet-source]').getByRole('button',{name:'Мосс'}).waitFor();
 await tab(guest,'characters');
 await guest.locator('#assigned-hero-form [data-section=pets]').click();
 await guest.locator('[data-crow-pet]').filter({hasText:'Мосс'}).getByRole('button',{name:'Текущая выносливость · 9'}).waitFor();
 await tab(guest,'battle');await tab(other,'battle');
 // A 3x3 elephant has space for multiple riders, unlike the horse.
 const elephantSource=gm.locator('[data-battle-pet-source]').getByRole('button',{name:'Клык',exact:true});
 await dropCell(gm,elephantSource,.2,.4);
 const elephantToken=field(gm).locator('[data-battle-token][aria-label=Клык]');await elephantToken.waitFor();
 const elephantBattleId=await elephantToken.getAttribute('data-battle-token');
 const passengerSource=gm.locator('[data-battle-hero-source]').getByRole('button',{name:'Пассажир',exact:true});
 await dropCell(gm,passengerSource,.62,.4);
 const passengerToken=field(gm).locator('[data-battle-token][aria-label=Пассажир]');await passengerToken.waitFor();
 const passengerBattleId=await passengerToken.getAttribute('data-battle-token');
 await dropCell(gm,token(gm,heroID),.2,.36);
 await token(gm,heroID).click();
 const ownerMount=gm.locator('[data-battle-mount="'+elephantBattleId+'"]');
 await ownerMount.click();
 await token(gm,heroID).locator('xpath=self::*[@data-battle-mounted]').waitFor();
 await token(other,passengerBattleId).tap();
 await other.locator('[data-battle-mount="'+elephantBattleId+'"]').tap();
 await token(gm,passengerBattleId).locator('xpath=self::*[@data-battle-mounted]').waitFor();
 const [a,b,m]=await mountedBoxes(gm,[heroID,passengerBattleId,elephantBattleId]);
 assert.ok(a.x+a.width/2<m.x+m.width/2&&b.x+b.width/2>m.x+m.width/2,'two riders symmetrically placed around center');
 assert.ok(Math.abs((a.x+a.width/2+b.x+b.width/2)/2-(m.x+m.width/2))<1.5);
 assert.notEqual(await token(other,passengerBattleId).getAttribute('draggable'),'true','passenger cannot steer via token');
 // Complete the four-seat group via the actual GM UI. Left and upper
 // neighbouring cells are empty in this fixture and remain individual seats.
 const [left,top]=(await pos(gm,elephantBattleId)).map(v=>parseFloat(v)/100);
 for(const [extra,x,y] of [['Пассажир 2',left-.5/8,top+.5/24],['Пассажир 3',left+.5/8,top-.5/24]]){
  const source=gm.locator('[data-battle-hero-source]').getByRole('button',{name:extra,exact:true});
  await dropCell(gm,source,x,y);
  const added=field(gm).locator('[data-battle-token][aria-label="'+extra+'"]');
  await added.waitFor();await added.click();
  await gm.locator('[data-battle-mount="'+elephantBattleId+'"]').click();
  await added.locator('xpath=self::*[@data-battle-mounted]').waitFor();
 }
 const seats=field(gm).locator('[data-battle-mounted]');
 assert.equal(await seats.count(),4);
 const boxes=await seats.evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};}));
 for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
  const a=boxes[i],b=boxes[j];assert.ok(a.x+a.w<=b.x+1||b.x+b.w<=a.x+1||a.y+a.h<=b.y+1||b.y+b.h<=a.y+1,'four distinct visible portraits');
 }
 const pBefore=await pos(gm,elephantBattleId);
 await elephantToken.dragTo(field(gm),{sourcePosition:{x:Math.round(m.width*.5),y:Math.round(m.height*.15)},targetPosition:await key(gm,.5,.5)});
 await gm.waitForFunction(([id,pos])=>JSON.stringify([document.querySelector('[data-battle-token="'+id+'"]').style.left,document.querySelector('[data-battle-token="'+id+'"]').style.top])!==JSON.stringify(pos),[elephantBattleId,pBefore]);
 // The preceding move is committed by GM, whose view can arrive before the
 // passenger receives the new scene revision. A stale dismount is correctly
 // rejected by the room service. Wait for the actual four-rider projection
 // and the new location in the other player's view; do not extend timeouts
 // or blindly retry a mutation that might have targeted the wrong actor.
 const after=await pos(gm,elephantBattleId);
 await other.waitForFunction(([id,xy])=>{
  const n=document.querySelector('[data-battle-token="'+id+'"]');
  return n&&n.style.left===xy[0]&&n.style.top===xy[1]&&
    document.querySelectorAll('.battle-scene-stage [data-battle-mounted]').length===4;
 },[elephantBattleId,after]);
 const passengerQuick=other.locator('[data-battle-selected="'+passengerBattleId+'"]');
 const dismount=passengerQuick.locator('[data-battle-dismount]');
 if(!await dismount.isVisible())await other.locator('[data-battle-participant="'+passengerBattleId+'"] .battle-scene-portrait').tap();
 await dismount.waitFor();
 await dismount.tap();
 try{
  await token(gm,passengerBattleId).locator('xpath=self::*[not(@data-battle-mounted)]').waitFor();
 }catch(error){
  console.error('Dismount status:',await other.locator('[data-battle-status]').allTextContents());
  throw error;
 }
 assert.equal(await token(gm,heroID).getAttribute('data-battle-mounted'),'');
 assert.equal(await field(gm).locator('[data-battle-mounted]').count(),3);
 console.log('Mounted combat: desktop and touch drag, four occupied elephant seats, separate portraits, passenger dismount, owner controls, command chat and persistent stamina passed.');
} finally { await browser.close();await new Promise(r=>server.httpServer.close(r)); }
