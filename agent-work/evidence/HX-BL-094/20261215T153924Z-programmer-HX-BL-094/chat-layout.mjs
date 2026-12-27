import assert from 'node:assert/strict';
import {begin} from '../hx1257-runtime/history-blind-fixture.mjs';
const out=new URL('.',import.meta.url).pathname;
const before=process.argv.includes('--before');
const language=process.argv.includes('--en')?'en':'ru';
const labels=language==='ru'?{search:'Поиск в истории',clear:'Сбросить',empty:'Совпадений нет',back:'В чат',chat:'Чат'}:{search:'Search history',clear:'Clear',empty:'No matches',back:'Back to chat',chat:'Chat'};
const f=await begin({width:320,height:680,touch:true,language,dist:before?'reset-dist':'../hx1500-runtime/history-dist'});
const {guest,master}=f;
const chat=guest.locator('.vtt-chat');
const tab=guest.locator('[data-vtt-tab=chat]');
const draft=chat.locator('[name=message]');
const audience=chat.locator('[name=visibility]');
const send=chat.locator('[data-message] button');
const history=chat.locator('[data-game-history]');
const search=chat.getByLabel(labels.search);
const rows=chat.locator(':scope > ol > li');
const shot=name=>guest.screenshot({path:out+(before?'archive-before-':'archive-after-')+language+'-'+name+'.jpg'});
async function settle(){await guest.waitForFunction(()=>{const e=document.querySelector('.vtt-chat > ol');return e?.children.length===2&&e.getAttribute('aria-busy')!=='true';});}
async function measure(name,width,height){
  await guest.waitForTimeout(300);
  const positions=await guest.evaluate(()=>Object.fromEntries(['[name=message]','[data-message] button','[data-history-filters] select',':scope > ol > li','.vtt-history-header span'].map(s=>{
    const e=document.querySelector('.vtt-chat').querySelector(s),r=e?.getBoundingClientRect();return [s,r&&{x:r.x,y:r.y,w:r.width,h:r.height,text:e.textContent,visible:!e.hidden}];
  })));
  console.log(name,JSON.stringify(positions));
  await shot(name);
  if(!before){
    const field=positions['[name=message]'];const button=positions['[data-message] button'];
    for(const element of [field,button]) assert(element.x>=0&&element.y>=0&&element.x+element.w<=width&&element.y+element.h<=height,JSON.stringify(element));
    if(width<=420) assert(field.w>=width-55,JSON.stringify(field));
    const date=positions['.vtt-history-header span'];assert.ok(date?.visible&&date.text?.trim());
    const first=await guest.evaluate(()=>{const p=document.querySelector('.vtt-chat > ol');const row=p.firstElementChild;return {scroll:p.scrollTop,first:row.getBoundingClientRect().top,top:p.getBoundingClientRect().top}});
    assert(first.first+1>=first.top,JSON.stringify(first));
  }
}
try {
  await tab.tap();
  if(!before) assert.equal((await tab.textContent()).trim(),labels.chat);
  const text=await draft.inputValue(); assert.equal(text,'Возьмём припасы перед выходом.');
  await audience.selectOption('gm');
  await history.tap(); await settle();await measure('320',320,680);
  await search.fill('Melnx');await search.press('Enter');await chat.getByText(labels.empty,{exact:true}).waitFor();
  if(!before){
    const boxes=await Promise.all([draft.boundingBox(),send.boundingBox()]);
    assert(boxes.every(box=>box.y+box.height<=680), JSON.stringify(boxes));
  }
  await chat.getByRole('button',{name:labels.clear,exact:true}).tap();await settle();
  assert.equal(await draft.inputValue(),text);assert.equal(await audience.inputValue(),'gm');
  await guest.setViewportSize({width:390,height:844});await measure('390',390,844);
  await guest.setViewportSize({width:844,height:390});await measure('844',844,390);
  if(!before){
    await history.tap();assert.equal(await draft.inputValue(),text);
    await history.tap();await settle();
    await draft.fill('Ответ с мельницы мастеру после поворота.');await send.tap();
    await guest.waitForFunction(text=>[...document.querySelectorAll('.vtt-chat>ol>li')].filter(e=>e.textContent.includes(text)).length===1,'Ответ с мельницы мастеру');
    await master.locator('[data-vtt-tab=chat]').click();
    await master.waitForFunction(text=>[...document.querySelectorAll('.vtt-chat>ol>li')].filter(e=>e.textContent.includes(text)).length===1,'Ответ с мельницы мастеру');
    assert.equal(await draft.inputValue(),'');assert.equal(await audience.inputValue(),'gm');
    await audience.selectOption('public');await draft.fill('Обычный чат после истории.');await draft.press('Enter');
    await master.locator('.vtt-chat li').filter({hasText:'Обычный чат после истории.'}).first().waitFor();
    assert.equal(await history.textContent(),language==='ru'?'История':'History');
    console.log('PASS draft and audience preserved, guest/GM delivery once, public Enter, active chat and archive recover');
  }
} finally {await f.close();}
