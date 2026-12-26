import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';
import {uploadEditorMap} from './editor-tabs.mjs';
import {mkdir} from 'node:fs/promises';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const relay=createVttLoopbackFixture();
const contexts=await Promise.all([
 browser.newContext({viewport:{width:1363,height:936}}),
 browser.newContext({viewport:{width:390,height:844},hasTouch:true}),
 browser.newContext({viewport:{width:1363,height:936}})
]);await Promise.all(contexts.map(c=>relay.attach(c)));
const [gm,guest,other]=await Promise.all(contexts.map(c=>c.newPage()));const pages=[gm,guest,other],errors=[];
for(const p of pages){p.setDefaultTimeout(22000);p.on('pageerror',err=>errors.push(err.message));}
const origin=server.resolvedUrls.local[0];
const tab=async(p,key)=>{const t=p.locator(`[data-vtt-tab=${key}]`);await t.click();await t.and(p.locator('[aria-selected=true]')).waitFor();};
const profile=p=>p.locator('#vtt-panel-settings [data-profile]');
const chat=p=>p.locator('#vtt-panel-chat .vtt-chat');
const message=p=>chat(p).locator('[name=message]');
const send=p=>chat(p).locator('[data-message] button');
const row=(p,text)=>chat(p).locator(':scope > ol > li').filter({hasText:text}).first();
const author=async(p,text)=>{const r=row(p,text);await r.waitFor();return r.locator('strong').first().evaluate(e=>({name:e.textContent,color:getComputedStyle(e).color}));};
const capture=async(p,name)=>{const dir=process.env.CHAT_PROFILE_EVIDENCE??'/tmp/chat-profile-evidence';await mkdir(dir,{recursive:true});await p.screenshot({path:`${dir}/${name}.png`});};
async function profileReady(p){await tab(p,'settings');await profile(p).waitFor();await profile(p).locator('button:enabled').waitFor();}
async function publish(p,text){await tab(p,'chat');await send(p).and(p.locator('button:enabled')).waitFor();await message(p).fill(text);await send(p).click();await row(p,text).waitFor();}
async function fitComposer(p,width,height,lang,minPanel=false){
 await p.setViewportSize({width,height});await p.waitForFunction(({width,height})=>innerWidth===width&&innerHeight===height,{width,height});
 await tab(p,'chat');if(minPanel)await p.locator('.workspace-panel-grip').press('Home');
 const text=`Composer ${lang} ${width}×${height}${minPanel?' minimum':''}`;
 await message(p).fill(text);await message(p).focus();
 const result=await p.waitForFunction(()=>{
  const form=document.querySelector('#vtt-panel-chat [data-message]');if(!form)return false;
  const input=form.querySelector('input'),audience=form.querySelector('select'),button=form.querySelector('button');const rect=el=>el.getBoundingClientRect();const i=rect(input),a=rect(audience),b=rect(button),f=rect(form);
  const hit=el=>{const r=rect(el);return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));};
  if(button.disabled||!hit(input)||!hit(button)||!hit(audience)||i.width<=a.width||i.width<=b.width||b.width>40||f.right>innerWidth+.5||f.left<0||b.bottom>innerHeight+.5)return false;
  return {input:i.width,audience:a.width,button:b.width,form:f.width,x:b.x+b.width/2,y:b.y+b.height/2};
 });
 const m=await result.jsonValue();assert.ok(m.input>m.audience&&m.input>m.button);assert.equal(await send(p).textContent(),'');assert.equal(await send(p).getAttribute('aria-label'),lang==='ru'?'Отправить':'Send');
 await capture(p,`composer-${lang}-${width}-${height}${minPanel?'-min':''}`);
 if(p===guest)await p.touchscreen.tap(m.x,m.y);else await p.mouse.click(m.x,m.y);
 await row(p,text).waitFor();await row(gm,text).waitFor();console.log('COMPOSER',width,height,minPanel,JSON.stringify(m));
}
try{
 const fixture=regionFixture();fixture.ui.crowsEnabled=true;
 await gm.goto(origin+'?lang=ru');await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 await uploadEditorMap(gm,{name:'chat-profile.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await gm.getByRole('button',{name:'В игру',exact:true}).click();await chooseVttStart(gm);await tab(gm,'settings');
 assert.equal(await gm.locator('[data-profile]').count(),0,'no fake GM profile');
 const invitation=new URL(await gm.getByRole('link',{name:'Ссылка игроков'}).getAttribute('href'));
 for(const [p,lang] of [[guest,'ru'],[other,'en']]){
  const link=new URL(invitation);link.searchParams.set('lang',lang);await p.goto(link.href);await tab(p,'characters');await p.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
  await profileReady(p);assert.equal(await p.locator('[data-profile]').count(),1);assert.equal(await chat(p).locator('[data-profile]').count(),0);
 }
 await tab(gm,'chat');await tab(other,'chat');
 await publish(guest,'Old profile message');const old=await author(gm,'Old profile message');assert.match(old.name,/^(Игрок|Player) \d+$/);assert.notEqual(old.color,'rgb(211, 192, 255)');
 await profileReady(guest);const name=profile(guest).getByRole('textbox',{name:'Имя игрока',exact:true});const color=profile(guest).getByRole('combobox',{name:'Цвет игрока',exact:true});
 await name.fill('  Сова  ');await color.selectOption('#d3c0ff');await profile(guest).getByRole('button',{name:'Сохранить имя и цвет',exact:true}).click();await profile(guest).locator('[data-profile-status]').filter({hasText:'Сохранено'}).waitFor();assert.equal(await name.inputValue(),'Сова');
 await capture(guest,'profile-ru');await publish(guest,'New profile message');
 for(const p of pages)assert.deepEqual(await author(p,'New profile message'),{name:'Сова',color:'rgb(211, 192, 255)'});
 assert.deepEqual(await author(gm,'Old profile message'),old,'history retains original name and color');
 await profileReady(other);assert.notEqual(await profile(other).getByRole('textbox',{name:'Player name'}).inputValue(),'Сова');
 await profile(other).getByRole('textbox',{name:'Player name'}).fill('Raven');await profile(other).getByRole('combobox',{name:'Player color'}).selectOption('#9be1bd');await profile(other).getByRole('button',{name:'Save name and color'}).click();await profile(other).locator('[data-profile-status]').filter({hasText:'Saved'}).waitFor();await publish(other,'Another player profile');assert.deepEqual(await author(gm,'Another player profile'),{name:'Raven',color:'rgb(155, 225, 189)'});
 await guest.reload();await profileReady(guest);assert.equal(await name.inputValue(),'Сова');assert.equal(await color.inputValue(),'#d3c0ff');
 await guest.locator('[data-workspace-language=en]').click();await profile(guest).getByRole('button',{name:'Save name and color'}).waitFor();assert.equal(await profile(guest).getByRole('textbox',{name:'Player name'}).inputValue(),'Сова');await capture(guest,'profile-en');
 await tab(guest,'chat');await chat(guest).locator('[name=visibility]').selectOption('self');await message(guest).fill('1d6');await send(guest).click();await row(guest,'1d6:').waitFor();assert.equal(await row(gm,'1d6:').count(),0);await chat(guest).locator('[name=visibility]').selectOption('public');
 for(const [width,height] of [[320,640],[390,844],[844,390],[1363,936]])await fitComposer(guest,width,height,'en',width>900);
 await fitComposer(other,1363,936,'en',true);
 assert.deepEqual(errors,[]);console.log('PASS guest profiles in Settings only, RU/EN, authoritative new sender and unchanged history, two guests isolated, F5/local private dice, physical composer 320/390/844/desktop minimum.');
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r));}
