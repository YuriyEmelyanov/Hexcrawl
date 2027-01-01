import {joinPartyHero} from './party-membership.mjs';
import {selectSettingsPage} from './settings-tabs.mjs';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {readFile,mkdir} from 'node:fs/promises';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart,chooseClearCrowsWeather} from './vtt-start.mjs';

export const tab=(p,k)=>p.locator('[role=tab][data-vtt-tab="'+k+'"]').click();
export const party=p=>p.getByRole('dialog',{name:'Отряд'});
export const waitText=(p,s)=>p.getByText(s,{exact:false}).first().waitFor();
export const btn=(p,name)=>p.getByRole('button',{name,exact:true});
export const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');

export async function freshR4({heroSpecs=[],map=regionFixture(),gmViewport={width:1363,height:936},guestViewport={width:390,height:844},guestCount=2,dist=process.env.VTT_DIST_DIR??'dist',lang='ru',mapMode='crows',clearWeather=false}={}){
 const server=await preview({build:{outDir:dist},preview:{host:'127.0.0.1',port:0}});
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true,args:['--disable-gpu','--renderer-process-limit=3']});
 const contexts=await Promise.all([browser.newContext({viewport:gmViewport}),...Array.from({length:guestCount},()=>browser.newContext({viewport:guestViewport,hasTouch:true,isMobile:true}))]);
 const relay=createVttLoopbackFixture({traceCommands:true});await Promise.all(contexts.map(c=>relay.attach(c)));
 const [gm,...guests]=await Promise.all(contexts.map(c=>c.newPage()));const errors=[];
 for(const p of [gm,...guests]){p.setDefaultTimeout(18000);p.on('pageerror',e=>errors.push(e.message));}
 const close=async()=>{await browser.close();await new Promise(r=>server.httpServer.close(r));};
 try{
  const origin=server.resolvedUrls.local[0]+'?lang='+lang;map.ui.crowsEnabled=mapMode==='crows';
  await gm.goto(origin);await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
  await gm.locator('input[type=file]').first().setInputFiles({name:'R4-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(map))});
  const {q,r}=map.ui.selectedHex;await gm.locator('[data-selected-hex="'+q+','+r+'"]').waitFor({state:'attached'});
  await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm);
  await tab(gm,'settings');const invitation=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));invitation.searchParams.set('lang',lang);
  if(clearWeather)await chooseClearCrowsWeather(gm);
  for(const p of guests){await p.goto(invitation.href);await tab(p,'characters');await p.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});}
  for(const spec of heroSpecs){
   const {name,owner=0,rations=3,traits={},items=[],pets=[],cargo=[],vehicles=[],description='R4 controlled acceptance fixture'}=spec;
   const page=guests[owner],ration=crypto.randomUUID();
   const pack=[...items,...(rations?[{id:ration,name:'Ration',quantity:rations,gear:{width:1,stack:6,itemId:'crow-pt3-item-ration',catalogue:'Ration'}}]:[])];
   const bundle={schema:'hexcrawl-crows-hero',version:1,edition:'PT3',hero:{name,description,crow:{edition:'PT3',version:1,stamina:3,maxStamina:7,mind:0,strength:1,agility:2,speed:5,effort:1,maxEffort:2,cruelty:0,xp:0,level:1,restedXP:0,...(rations?{slotEntry1:ration}:{}),...traits}},items:pack,pets,cargo,...(vehicles.length&&{vehicles})};
   await tab(page,'characters');await page.locator('.crow-create-toggle').click();
   const [picker]=await Promise.all([page.waitForEvent('filechooser'),page.getByRole('button',{name:/^(Загрузить|Upload|Import)$/}).click()]);
   await picker.setFiles({name:name+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bundle))});
   await page.getByRole('button',{name,exact:true}).waitFor();
  }
  if(heroSpecs.length){
   await tab(gm,'characters');for(const spec of heroSpecs)await gm.locator('[data-crow-hero-tab]').filter({hasText:spec.name}).waitFor();
   await tab(gm,'hexcrawl');await gm.locator('[data-party-open]').click();
   for(const spec of heroSpecs){
    if(mapMode==='crows')await joinPartyHero(party(gm),spec.name,lang==='ru');
    else{const c=party(gm).getByRole('button',{name:new RegExp(escape(spec.name)+' (взять|в отряд|take)','i')});
    if(await c.count()){await c.click();await c.waitFor({state:'detached'});}}
   }
   await party(gm).getByRole('button',{name:/^(Закрыть|Close)$/}).click();
  }
  await tab(gm,'hexcrawl');for(const p of guests)await tab(p,'hexcrawl');
  return {gm,guests,relay,errors,close,heroSpecs};
 }catch(e){await close();throw e;}
}
export async function heroBundle(page,name){
 await tab(page,'characters');await page.getByRole('button',{name,exact:true}).and(page.locator('[data-crow-hero-tab]')).click();
 const [d]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:/^(Выгрузить героя|Export character)$/}).click()]);
 return JSON.parse(await readFile(await d.path(),'utf8'));
}
export const heroState=b=>({name:b.hero.name,stamina:b.hero.crow.stamina,effort:b.hero.crow.effort,cruelty:b.hero.crow.cruelty,rations:b.items.filter(t=>t.name==='Ration').reduce((n,t)=>n+t.quantity,0),wounds:Object.fromEntries(Object.entries(b.hero.crow).filter(([k,v])=>/^wound\d+$/.test(k)&&v))});

export async function clock21(gm){
 await tab(gm,'settings');await selectSettingsPage(gm,'widgets');
 const enabled=gm.getByRole('checkbox',{name:'Автоучёт пути и времени',exact:true});
 if(await enabled.count()&&!await enabled.isChecked()){await enabled.click();await gm.waitForFunction(()=>[...document.querySelectorAll('label')].some(l=>l.textContent.trim()==='Автоучёт пути и времени'&&l.querySelector('input').checked));}
 const control=gm.locator('.vtt-calendar-control'),hour=control.locator('.vtt-calendar-hour');
 if(!await hour.count()){const show=gm.locator('.vtt-calendar-settings').getByRole('checkbox',{name:/^(Время|Time)$/});await show.click();await hour.waitFor();}
 await hour.click();const editor=control.locator('.vtt-calendar-editor');await editor.getByRole('textbox',{name:/^(Часы|Hours)$/}).fill('21');
 await editor.getByRole('textbox',{name:/^(Минуты|Minutes)$/}).fill('00');await editor.getByRole('button',{name:/^(Сохранить|Save)$/}).click();
 await hour.filter({hasText:/21:00|9 pm/}).waitFor();
 await tab(gm,'hexcrawl');
}
export async function recordFrame(page,name){
 const directory=process.env.R4_EVIDENCE??'/tmp/crows-r4-evidence';await mkdir(directory,{recursive:true});
 await page.screenshot({path:directory+'/'+name+'.png'});
 return await page.evaluate(()=>{
  const rect=el=>{const r=el?.getBoundingClientRect();return r&&{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}};
  const panel=document.querySelector('[data-crows-day-workspace]');
  const map=document.querySelector('.map-viewport')??document.querySelector('#map')??document.querySelector('.hex-map');
  return {viewport:[innerWidth,innerHeight],map:rect(map),panel:rect(panel),scrollHeight:panel?.scrollHeight,clientHeight:panel?.clientHeight,dialog:!!document.querySelector('dialog[open]'),text:panel?.innerText};
 });
}
