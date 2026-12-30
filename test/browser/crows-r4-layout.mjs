import {chromium} from 'playwright';
import {preview} from 'vite';
import assert from 'node:assert/strict';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart,waitVttResume} from './vtt-start.mjs';
const server=await preview({build:{outDir:process.env.VTT_DIST_DIR??'dist'},preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const contexts=await Promise.all([{viewport:{width:1363,height:936}},{viewport:{width:390,height:844},hasTouch:true,isMobile:true}].map(v=>browser.newContext(v)));
const relay=createVttLoopbackFixture();await Promise.all(contexts.map(c=>relay.attach(c)));
const [gm,guest]=await Promise.all(contexts.map(c=>c.newPage()));
const errors=[];for(const p of [gm,guest]){p.setDefaultTimeout(20000);p.on('pageerror',e=>errors.push(e.message));}
const tab=(p,k)=>p.locator('[role=tab][data-vtt-tab="'+k+'"]').click();
const dialog=p=>p.getByRole('dialog',{name:'Отряд'});
const btn=(p,name)=>dialog(p).getByRole('button',{name,exact:true});
const waitText=(p,s)=>dialog(p).getByText(s,{exact:false}).first().waitFor();
let stage='';
const panel=p=>p.locator('[data-crows-day-workspace]');
const audit=async(p,name)=>{
 const data=await p.evaluate(()=>{
 const pane=document.querySelector('[data-crows-day-workspace]'); const d=document.querySelector('dialog.jr-dialog[open]'); const map=document.querySelector('.map-viewport')??document.querySelector('#map');
 const rect=(el)=>{const r=el?.getBoundingClientRect();return r&&{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}};
 const inside=el=>{const r=el.getBoundingClientRect();return r.height>0&&r.width>0&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth};
 const ctrls=pane?[...pane.querySelectorAll('button,select,input,textarea,summary')].map(e=>({label:e.getAttribute('aria-label')||e.innerText?.trim()||e.labels?.[0]?.innerText?.trim()||e.type,tag:e.tagName,disabled:e.disabled??false,rect:rect(e),visible:inside(e)})):[];
 const plan=pane.querySelector('[data-crow-rest-plan-summary]');const status=pane.querySelector('[data-party-status-host]:not(:empty)'),tabs=pane.querySelector('.hexcrawl-local-tabs');const statusAboveTabs=!status||!tabs||status.getBoundingClientRect().bottom<=tabs.getBoundingClientRect().top+1;
 const full=e=>{const r=e.getBoundingClientRect();return {...rect(e),full:r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth+.1&&r.top>=0&&r.bottom<=innerHeight+.1&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};};
 const draftPriority=plan&&{summary:full(plan),facts:[...plan.children].map(full),warnings:[...pane.querySelectorAll('[data-crow-draft-warning]')].map(full),confirm:full(pane.querySelector('.cp-confirm .cp-primary')),cancel:full(pane.querySelector('.cp-confirm .secondary')),position:getComputedStyle(pane.querySelector('.cp-confirm')).position};
 return {statusAboveTabs,viewport:[innerWidth,innerHeight],dialog:rect(d),panel:rect(pane),map:rect(map),horizontalOverflow:pane.scrollWidth>pane.clientWidth,controls:ctrls,total:ctrls.length,visible:ctrls.filter(c=>c.visible).length,disabled:ctrls.filter(c=>c.disabled).length,text:pane.innerText,draftPriority};
 });
 console.log('AUDIT '+name+' '+JSON.stringify(data));
 await p.screenshot({path:'/tmp/v21-standard-'+name+'.png'});
 assert.equal(data.dialog,undefined,'procedure does not acquire a modal');
 assert.equal(data.horizontalOverflow,false,'procedure does not overflow horizontally');assert.equal(data.statusAboveTabs,true,'shared progression remains above local tabs even in short rest layout');
 assert.ok(data.map?.w>0&&data.map?.h>0,'map remains present');
 if(data.draftPriority){const p=data.draftPriority;assert(p.summary.full&&p.facts.every(x=>x.full),'all current rest plan facts fully visible');assert(p.warnings.every(x=>x.full),'all draft warnings fully visible');assert(p.warnings.every(x=>x.y+x.h<=p.confirm.y+1),'warnings precede confirm');assert(p.confirm.full&&p.cancel.full,'confirm and cancel fully in view, no scroll/overlay');assert(p.position!=='sticky','confirm cannot cover current plan');}
 return data;
};
try{
 const origin=server.resolvedUrls.local[0]+'?lang=ru';
 const fixture=regionFixture();fixture.ui.crowsEnabled=true;
 await gm.goto(origin);await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 await gm.locator('input[type=file]').first().setInputFiles({name:'day-test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm);
 await tab(gm,'settings');const invitation=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));invitation.searchParams.set('lang','ru');
 await guest.goto(invitation.href);await tab(guest,'characters');
 await guest.locator('#hero-player-name').filter({hasText:/Вы:/}).waitFor({state:'attached'});
 const names=Array.from({length:11},(_,i)=>'Герой '+String(i+1).padStart(2,'0'));
 for(let i=0;i<names.length;i++){
  const ration=crypto.randomUUID(),hero=names[i];
  const bundle={schema:'hexcrawl-crows-hero',version:1,edition:'PT3',hero:{name:hero,description:'Acceptance fixture',crow:{edition:'PT3',version:1,stamina:3,maxStamina:7,mind:0,strength:1,agility:2,speed:5,effort:1,maxEffort:2,cruelty:0,slotEntry1:ration,xp:0,level:1,restedXP:0}},items:[{id:ration,name:'Ration',quantity:i===3?0:4,gear:{width:1,stack:6,itemId:'crow-pt3-item-ration',catalogue:'Ration'}}].filter(x=>x.quantity),pets:[],cargo:[]};if(i===3)delete bundle.hero.crow.slotEntry1;
  stage='import '+hero;
  await guest.locator('.crow-create-toggle').click();
  const [picker]=await Promise.all([guest.waitForEvent('filechooser'),guest.getByRole('button',{name:'Загрузить',exact:true}).click()]);
  await picker.setFiles({name:'hero.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bundle))});
  await guest.getByRole('button',{name:hero,exact:true}).waitFor();
  console.log('IMPORTED',hero);
  if(i===3||i===10){
   await tab(gm,'characters');await gm.locator('[data-crow-hero-tab]').filter({hasText:hero}).waitFor();
   await tab(gm,'hexcrawl');await gm.locator('[data-hexcrawl-local-tab=movement]').click();await gm.locator('[data-party-open]').click();
   for(let j=i===3?0:4;j<=i;j++){let b=dialog(gm).getByRole('button',{name:new RegExp(names[j]+' (взять|в отряд|take)','i')});if(await b.count()){await b.click();await b.waitFor({state:'detached'});}}
   await dialog(gm).getByRole('button',{name:hero+' на базу',exact:true}).waitFor();await btn(gm,'Закрыть').click();
   await panel(gm).getByRole('button',{name:'Лагерь',exact:true}).click();
   await audit(gm,'group-'+(i+1)+'-pc-idle');
   await gm.setViewportSize({width:320,height:780});await audit(gm,'group-'+(i+1)+'-320-idle');
   assert.equal(await panel(gm).getByRole('button',{name:'Разбить лагерь',exact:true}).count(),1);
   await gm.setViewportSize({width:1363,height:936});
   await tab(guest,'hexcrawl');await panel(guest).waitFor();
   // The GM just changed roster membership. Verify the guest's complete
   // current roster before opening a draft; a request against old membership
   // is deliberately not replayed by the authority (not a layout failure).
   await guest.waitForFunction(names=>[...document.querySelectorAll('[data-party-widget]')].some(e=>e.getAttribute('aria-label')?.includes(names)),names.slice(0,i+1).join(', '));
   await panel(guest).getByRole('button',{name:'Лагерь',exact:true}).click();
   assert.equal(await panel(guest).getByRole('button',{name:'Разбить лагерь',exact:true}).count(),1,'guest can initiate rest');
   await audit(guest,'guest-'+(i+1)+'-390-idle');
   if(process.env.R4_LAYOUT_ONLY!=='1'){
     await panel(guest).getByRole('button',{name:'Разбить лагерь',exact:true}).click();
     await gm.locator('[data-crow-rest-plan-summary]').waitFor();
     await audit(gm,'group-'+(i+1)+'-pc-plan');
     await gm.setViewportSize({width:320,height:780});
     await audit(gm,'group-'+(i+1)+'-320-plan');
     await gm.setViewportSize({width:320,height:568});await audit(gm,'group-'+(i+1)+'-320-short-plan');
     await gm.setViewportSize({width:568,height:320});await audit(gm,'group-'+(i+1)+'-short-landscape-plan');
     await gm.setViewportSize({width:844,height:390});await audit(gm,'group-'+(i+1)+'-landscape-plan');
     assert.equal(await panel(gm).locator('[data-camp-detail=recovery]').getAttribute('aria-pressed'),'true','food/recovery readily available, optional sections in tabs');
     assert.equal(await panel(gm).getByRole('button',{name:'Подтвердить отдых',exact:true}).count(),1);
     await panel(gm).getByRole('button',{name:'Отменить',exact:true}).click();
     await panel(gm).getByRole('button',{name:'Разбить лагерь',exact:true}).waitFor();
     await gm.setViewportSize({width:1363,height:936});
   }
   await tab(guest,'characters');
  }
 }
 console.log('PASS group layout observations',errors);
}catch(e){console.error('BLOCKED',stage,e.message);console.error((await gm.locator('body').innerText()).slice(0,2000));console.error((await guest.locator('body').innerText()).slice(0,2000));await gm.screenshot({path:'/tmp/crows-day-error.png'}).catch(()=>{});process.exitCode=1;}
finally{await browser.close();await new Promise(r=>server.httpServer.close(r));}
