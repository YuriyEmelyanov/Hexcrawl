import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

// H09/I07: independent ordinary companion from the public hero sheet, not
// an injected transport animal. Exercise guest source, board, chat and F5.
const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true,args:['--disable-gpu','--renderer-process-limit=3']});
const loopback=createVttLoopbackFixture();
const contexts=await Promise.all([1363,390,390].map(width=>browser.newContext({viewport:{width,height:844},hasTouch:width===390})));
await Promise.all(contexts.map(context=>loopback.attach(context)));
const [gm,guest,other]=await Promise.all(contexts.map(context=>context.newPage()));
const errors=[];for(const p of [gm,guest,other]){p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));}
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`).click();
const button=(p,name)=>p.getByRole('button',{name,exact:true});
const board=p=>p.locator('.battle-scene-board .battle-scene-stage');
const battle=p=>p.locator('#vtt-panel-battle .battle-scene-panel');
const token=(p,name)=>board(p).locator(`[data-battle-token][aria-label="${name}"]`);
const pane=()=>guest.locator('.crow-pet-pane');
const quick=p=>p.locator('.battle-field-quick [data-battle-selected]');
const dropAt=async(p,x,y)=>{const box=await board(p).boundingBox();return {x:Math.round(box.width*x),y:Math.round(box.height*y)};};
async function touchDrag(p,source,x,y){
 const cdp=await p.context().newCDPSession(p);
 await source.waitFor();
 // The room may redraw tokens between separate boundingBox() RPCs. Read
 // both live rectangles in one browser operation, not a stale detached node.
 // A locator can still resolve a node that is replaced by a remote redraw
 // before its evaluation runs. Wait for the real, connected source and board
 // to have non-zero geometry together; a permanently missing target still fails.
 const deadline=Date.now()+15000;let rects;
 do{
   rects=await source.evaluateAll(nodes=>{
     const el=nodes.length===1?nodes[0]:null,stage=document.querySelector('.battle-scene-board .battle-scene-stage');
     if(!el?.isConnected||!stage?.isConnected)return null;
     const a=el.getBoundingClientRect().toJSON(),b=stage.getBoundingClientRect().toJSON();
     return a.width>0&&a.height>0&&b.width>0&&b.height>0?{a,b}:null;
   });
   if(!rects)await p.waitForTimeout(25);
 }while(!rects&&Date.now()<deadline);
 assert.ok(rects,'live pet drag source and battle board must have non-zero geometry');
 const {a,b}=rects;
 const start={x:Math.round(a.x+a.width/2),y:Math.round(a.y+a.height/2)},end={x:Math.round(b.x+b.width*x),y:Math.round(b.y+b.height*y)};
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
 for(let i=1;i<=12;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:Math.round(start.x+(end.x-start.x)*i/12),y:Math.round(start.y+(end.y-start.y)*i/12)}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
}
try{
 const fixture=regionFixture();fixture.ui.crowsEnabled=true;
 await gm.goto(new URL('/?lang=ru',server.resolvedUrls.local[0]).href);
 await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 await gm.locator('input[type=file]').first().setInputFiles({name:'ordinary-pet-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
 await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm);await tab(gm,'settings');
 const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));invite.searchParams.set('lang','ru');
 await Promise.all([guest.goto(invite.href),other.goto(invite.href)]);await Promise.all([tab(guest,'characters'),tab(other,'characters')]);
 for(const p of [guest,other])await p.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
 await guest.locator('.crow-create-toggle').click();
 const [picker]=await Promise.all([guest.waitForEvent('filechooser'),button(guest,'Загрузить').click()]);
 const bundle={schema:'hexcrawl-crows-hero',version:1,edition:'PT3',hero:{name:'Мира',description:'Ordinary pet fixture',crow:{edition:'PT3',version:1,stamina:7,maxStamina:7,mind:1,strength:1,agility:2,speed:5}},items:[],pets:[],cargo:[]};
 await picker.setFiles({name:'hero.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bundle))});
 await button(guest,'Мира').waitFor();await guest.locator('[data-section=pets]').click();

 // Separate stable party setup before the pet actions. The original
 // immediate join after a remote pet relocation was observed to fail on
 // baseline transport; that path is retained as a separate audit finding.
 await tab(gm,'hexcrawl');await gm.locator('[data-party-open]').click();const party=gm.getByRole('dialog',{name:'Отряд'});
 if(await party.locator('[data-members]').isVisible())await party.locator('[data-members]').click();
 const join=party.getByRole('button',{name:'Мира в отряд',exact:true});const leave=party.getByRole('button',{name:'Мира на базу',exact:true});
 await join.or(leave).waitFor();if(await join.isVisible())await join.click();await leave.waitFor();
 await party.getByRole('button',{name:'Закрыть',exact:true}).click();

 // H09: ordinary dog is the default choice, no name or mount input.
 await button(guest,'＋ Питомец').tap();
 const type=pane().getByLabel('Вид питомца');assert.equal(await type.inputValue(),'dog');
 assert.ok(await type.locator('optgroup[label="Обычные питомцы"] option[value="dog"]').count());
 assert.ok(await type.locator('optgroup[label="Верховые и вьючные животные"] option[value="riding-horse"]').count());
 await pane().getByRole('button',{name:'Добавить',exact:true}).tap();
 const dog=pane().locator('[data-crow-pet]').filter({hasText:'Собака'});await dog.waitFor();
 assert.equal(await dog.locator('h5 img').getAttribute('src'),'/crows/opponents/dog.webp');
 await dog.locator('h5 img').evaluate(img=>img.decode());
 await dog.getByRole('button',{name:'Текущая выносливость · 9'}).waitFor();
 // I07: independent named ordinary pet uses a different valid profile and
 // its actual portrait. Two clicks, one selection, one optional name.
 await button(guest,'＋ Питомец').tap();await pane().getByLabel('Вид питомца').selectOption('cat');
 await pane().getByLabel('Имя питомца').fill('Пушок');await pane().getByRole('button',{name:'Добавить',exact:true}).tap();
 const cat=pane().locator('[data-crow-pet]').filter({hasText:'Пушок'});await cat.waitFor();
 assert.equal(await cat.locator('h5 img').getAttribute('src'),'/crows/opponents/cat.webp');await cat.locator('h5 img').evaluate(img=>img.decode());
 await cat.getByRole('button',{name:'Текущая выносливость · 4'}).waitFor();
 assert.equal(await other.getByText('Пушок',{exact:true}).count(),0);
 const catId=await cat.getAttribute('data-crow-pet'),dogId=await dog.getAttribute('data-crow-pet');
 await guest.reload();await tab(guest,'characters');await button(guest,'Мира').click();await guest.locator('[data-section=pets]').click();
 await pane().locator(`[data-crow-pet="${catId}"]`).filter({hasText:'Пушок'}).waitFor();
 await pane().locator(`[data-crow-pet="${dogId}"]`).filter({hasText:'Собака'}).waitFor();
 const catLocation=pane().locator(`[data-crow-pet="${catId}"]`).getByLabel('Место питомца · Пушок');
 await catLocation.selectOption({label:'Дом Мира'});await catLocation.locator('option:checked').filter({hasText:'Дом Мира'}).waitFor({state:'attached'});
 await catLocation.selectOption({label:'Мира'});await catLocation.locator('option:checked').filter({hasText:/^Мира$/}).waitFor({state:'attached'});
 await gm.locator('.jr-crows-widget [title*="Собака"]').first().waitFor();
 await gm.locator('.jr-crows-widget [title*="Пушок"]').first().waitFor();

 // The ordinary pet is also independent in battle; the owner may place it.
 await tab(gm,'battle');await battle(gm).locator('[data-battle-new-scene]').click();await battle(gm).locator('[data-battle-board-source=blank]').click();
 await battle(gm).getByLabel('Клеток по горизонтали',{exact:true}).fill('12');await battle(gm).getByLabel('Клеток по вертикали',{exact:true}).fill('12');
 await battle(gm).getByRole('button',{name:/^(Создать поле|Создать)$/}).click();await board(gm).waitFor();
 await gm.locator('[data-battle-hero-source]').getByRole('button',{name:'Мира',exact:true}).dragTo(board(gm),{targetPosition:await dropAt(gm,.35,.35)});await token(gm,'Мира').waitFor();
 await gm.locator('[data-battle-share]').click();await Promise.all([tab(guest,'battle'),tab(other,'battle')]);
 const source=guest.locator(`[data-battle-pet-source="${dogId}"]`).getByRole('button',{name:'Собака',exact:true});await source.waitFor();
 assert.equal(await other.locator('[data-battle-pet-source]').count(),0);
 await touchDrag(guest,source,.55,.35);await token(gm,'Собака').waitFor();await token(guest,'Собака').waitFor();await token(other,'Собака').waitFor();
 await token(guest,'Мира').tap();assert.equal(await quick(guest).locator('[data-battle-mount]').count(),0);
 const original=await token(gm,'Собака').evaluate(el=>[el.style.left,el.style.top]);
 await touchDrag(guest,token(guest,'Собака'),.7,.65);
 await gm.waitForFunction(old=>{const el=document.querySelector('[data-battle-token][aria-label="Собака"]');return el&&JSON.stringify([el.style.left,el.style.top])!==JSON.stringify(old)},original);
 await token(guest,'Собака').tap();const command=quick(guest).getByRole('button',{name:'Команда',exact:true});await command.waitFor();
 assert.equal(await token(guest,'Собака').getAttribute('aria-pressed'),'true');
 await token(guest,'Собака').tap();await command.waitFor({state:'hidden'});
 assert.equal(await token(guest,'Собака').getAttribute('aria-pressed'),'false');
 await token(guest,'Собака').tap();await command.waitFor();await command.tap();
 await tab(gm,'chat');await gm.locator('.vtt-chat li').filter({hasText:/Собака.*Команда/}).waitFor();
 await token(other,'Собака').tap();assert.equal(await quick(other).getByRole('button',{name:'Команда',exact:true}).count(),0);
 await guest.reload();await tab(guest,'battle');await token(guest,'Собака').waitFor();
 assert.equal(errors.length,0,errors.join('\n'));
 console.log('H09/I07: ordinary dog default add 2 taps, named cat add 2 taps + selection + input; both portraits decode, F5 persisted, cat moved Home and back, both in active party, owner independently places/drags dog, command in GM chat, no mounting or bystander control. Battle navigation/placement/play counted separately.');
} finally {await browser.close();await new Promise(r=>server.httpServer.close(r));}
