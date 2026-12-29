import {selectSettingsPage} from './settings-tabs.mjs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {startEditorPreview} from '../../scripts/vtt-preview/editor.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {uploadEditorMap} from './editor-tabs.mjs';
import {chooseVttStart} from './vtt-start.mjs';

// Real local HTTPS/HTTP preview authority, not a forged 409 response. Its
// calendar toggle handler and revision checks are shared with static rooms.
const preview=await startEditorPreview({playerPort:0});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const context=await browser.newContext({viewport:{width:1363,height:936}});
const gm=await context.newPage();gm.setDefaultTimeout(22000);
try{
 const fixture=regionFixture();fixture.ui.crowsEnabled=true;
 await gm.goto(preview.editorUrl+'?lang=ru');
 await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 await uploadEditorMap(gm,{name:'calendar-race.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await gm.getByRole('button',{name:'В игру',exact:true}).click();await chooseVttStart(gm);
 await gm.locator('[data-vtt-tab=settings]').click();await selectSettingsPage(gm,'widgets');
 const year=gm.locator('.vtt-calendar-settings').getByRole('checkbox',{name:'Год',exact:true});await year.waitFor();
 const time=gm.locator('.vtt-calendar-settings').getByRole('checkbox',{name:'Время',exact:true});
 assert.equal(await year.isChecked(),false);assert.equal(await time.isChecked(),false);
 async function race(control,compete,expected){
  let first=true;const observed=[],changes=[];
  const handler=async route=>{
   const request=route.request();const body=request.postDataJSON();
   if(request.method()!=='POST'||body?.kind!=='set-calendar')return route.continue();
   if(first){first=false;
    const headers=request.headers();const get=await context.request.get(request.url(),{headers});assert.equal(get.status(),200);
    const current=await get.json();
    const other=await context.request.post(request.url(),{headers,data:compete(current)});assert.equal(other.status(),200,await other.text());changes.push((await other.json()).view);
   }
   const response=await route.fetch();observed.push({status:response.status(),revision:body.revision});await route.fulfill({response});
  };
  await gm.route('**/state',handler);
  try{await control.click();await control.and(gm.locator('input:enabled')).waitFor();await gm.waitForFunction(()=>!document.querySelector('.vtt-calendar-settings input:disabled'));assert.deepEqual(observed.map(x=>x.status),expected);assert.equal(changes.length,1);if(expected.length===2)assert.equal(observed[1].revision,changes[0].revision);}
  finally{await gm.unroute('**/state',handler);}
  return observed;
 }
 const one=await race(year,current=>({kind:'set-overview-height',revision:current.revision,high:!current.overview?.high}),[409,200]);
 assert.equal(await year.isChecked(),true);await gm.locator('[data-vtt-calendar]').getByRole('button',{name:/^Год:/}).waitFor();
 const two=await race(time,current=>({kind:'set-calendar',revision:current.revision,calendar:{...current.calendar,climate:'spring'}}),[409]);
 assert.equal(await time.isChecked(),false);await gm.locator('[data-vtt-current-climate]').filter({hasText:'Весна'}).waitFor();
 console.log('PASS real calendar checkbox stale revision/rebase once ',one,'; changed calendar/no rebase ',two);
 const date=gm.locator('[data-vtt-calendar]').getByRole('button',{name:/^Дата:/});
 const editor=gm.locator('.vtt-calendar-editor');
 async function manualRace(compete,expected){
  await date.click();await editor.getByRole('button',{name:'День +',exact:true}).click();
  const original=await date.innerText(),observed=[],changes=[];
  let first=true;
  const handler=async route=>{
   const request=route.request(),body=request.postDataJSON();
   if(request.method()!=='POST'||body?.kind!=='set-calendar')return route.continue();
   if(first){
    first=false;const headers=request.headers(),current=await (await context.request.get(request.url(),{headers})).json();
    const other=await context.request.post(request.url(),{headers,data:compete(current)});
    assert.equal(other.status(),200,await other.text());changes.push((await other.json()).view);
   }
   const response=await route.fetch();observed.push({status:response.status(),revision:body.revision});await route.fulfill({response});
  };
  await gm.route('**/state',handler);
  try{
   await editor.getByRole('button',{name:'Сохранить',exact:true}).click();
   if(expected.length===2){
    await editor.waitFor({state:'detached'});
    assert.notEqual(await date.innerText(),original,'explicit date edit persists');
   }else{
    await editor.locator('[data-vtt-calendar-conflict]').waitFor();
    assert.equal(await date.innerText(),original,'competing calendar is not overwritten');
    assert.equal(await editor.getByRole('button',{name:'Сохранить',exact:true}).isEnabled(),false);
    await editor.getByRole('button',{name:'Отмена',exact:true}).click();
   }
   assert.deepEqual(observed.map(x=>x.status),expected);assert.equal(changes.length,1);
   if(expected.length===2)assert.equal(observed[1].revision,changes[0].revision);
  }finally{await gm.unroute('**/state',handler);}
  return observed;
 }
 const safe=await manualRace(current=>({kind:'set-overview-height',revision:current.revision,high:!current.overview?.high}),[409,200]);
 const conflicting=await manualRace(current=>({kind:'set-calendar',revision:current.revision,calendar:{...current.calendar,climate:'autumn'}}),[409]);
 await gm.locator('[data-vtt-current-climate]').filter({hasText:'Осень'}).waitFor();
 console.log('PASS manual date rebase after unrelated revision ',safe,'; changed calendar guarded ',conflicting);
 // Relative +/− must recover only a genuinely stale rejection and must
 // never be automatically replayed after an uncertain/vanished response.
 const cycle=gm.locator('[data-vtt-village-cycle]');
 const counter=cycle.locator('[data-vtt-cycle-progress]');
 const elapsed=async()=>{const text=await counter.innerText(),parts=text.match(/^(\d+)\/20(?: · \+(\d+))?$/);assert.ok(parts,text);return Number(parts[1])+Number(parts[2]??0);};
 const expectedText=n=>Math.min(n,20)+'/20'+(n>20?' · +'+(n-20):'');
 async function cycleRace(delta,{compete,lost=false,expected,advance}){
  let first=true;const observed=[],changes=[];
  const old=await elapsed(),originalDate=await date.innerText(),control=cycle.locator('[data-vtt-cycle-adjust="'+delta+'"]');
  const handler=async route=>{
   const request=route.request(),body=request.postDataJSON();
   if(request.method()!=='POST'||body?.kind!=='adjust-village-cycle')return route.continue();
   if(first){
    first=false;
    if(compete){
     const headers=request.headers(),current=await (await context.request.get(request.url(),{headers})).json();
     const other=await context.request.post(request.url(),{headers,data:compete(current)});
     assert.equal(other.status(),200,await other.text());changes.push((await other.json()).view);
    }
   }
   const response=await route.fetch();observed.push({status:response.status(),revision:body.revision});
   if(lost){await route.abort('failed');return;}
   await route.fulfill({response});
  };
  await gm.route('**/state',handler);
  try{
   await control.click();
   await counter.getByText(expectedText(old+advance),{exact:true}).waitFor();
   await cycle.locator('[data-vtt-cycle-adjust="1"]:enabled').waitFor();
   assert.deepEqual(observed.map(x=>x.status),expected,'only the permitted wire requests');
   assert.equal(await date.innerText(),originalDate);
   assert.equal(changes.length,compete?1:0);
   if(expected.length===2)assert.equal(observed[1].revision,changes[0].revision);
  }finally{await gm.unroute('**/state',handler);}
  return observed;
 }
 const safeCycle=await cycleRace(1,{compete:current=>({kind:'set-overview-height',revision:current.revision,high:!current.overview?.high}),expected:[409,200],advance:1});
 const conflictCycle=await cycleRace(1,{compete:current=>({kind:'adjust-village-cycle',revision:current.revision,delta:1}),expected:[409],advance:1});
 const lostPlus=await cycleRace(1,{lost:true,expected:[200],advance:1});
 const lostMinus=await cycleRace(-1,{lost:true,expected:[200],advance:-1});
 console.log('PASS real cycle race and response loss; safe',safeCycle,'conflict',conflictCycle,'lost +',lostPlus,'lost −',lostMinus);


}finally{await browser.close();await preview.close();}
