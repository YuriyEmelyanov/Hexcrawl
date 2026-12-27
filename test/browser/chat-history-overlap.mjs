import assert from 'node:assert/strict';
import {freshR4,tab} from './crows-r4-fixture.mjs';
const {gm,guests:[guest],errors,close}=await freshR4({guestCount:1});
try{
 await tab(gm,'chat');await tab(guest,'chat');
 const chat=guest.locator('.vtt-chat');
 const send=async text=>{
  await chat.locator('[name=message]').fill(text);
  await chat.locator('[data-message] button').click();
  await gm.locator('.vtt-chat li').filter({hasText:text.split(' 2d6')[0]}).waitFor();
 };
 await send('Delayed shared 2d6+23');await send('Other shared 2d6+23');
 await guest.waitForFunction(()=>Object.keys(localStorage).some(k=>k.startsWith('hexcrawl-chat:')&&!k.endsWith(':draft')&&localStorage.getItem(k)?.includes('Other shared')));
 await chat.locator('[name=visibility]').selectOption('self');
 await chat.locator('[data-message]').evaluate(form=>{
  for(let i=0;i<35;i++){
   form.elements.message.value='1d6';
   form.elements.message.dispatchEvent(new Event('input',{bubbles:true}));
   form.requestSubmit();
  }
 });
 // Re-create the specific late-receipt order using only genuine previously
 // received/cache events: the first shared event arrives after the local
 // rolls; the second is only in the authoritative history.
 const overlap=await guest.evaluate(()=>{
  const key=Object.keys(localStorage).find(k=>k.startsWith('hexcrawl-chat:')&&!k.endsWith(':draft')&&localStorage.getItem(k)?.includes('Other shared'));
  const cache=JSON.parse(localStorage.getItem(key));
  const delayed=cache.events.find(e=>e.text?.startsWith('Delayed shared')&&!e.localId);
  const other=cache.events.find(e=>e.text?.startsWith('Other shared')&&!e.localId);
  const local=cache.events.filter(e=>e.localId&&e.formula==='1d6');
  if(!delayed?.eventId||!other?.eventId||local.length!==35||local[0].at<=delayed.at)throw Error('fixture not ready');
  localStorage.setItem(key,JSON.stringify({...cache,events:[...local,{...delayed,receivedAt:local.at(-1).at+100}]}));
  return {delayed:delayed.eventId,other:other.eventId,local:local.length};
 });
 await guest.reload();await tab(guest,'chat');
 const live=chat.locator('li[data-chat-scroll-key="'+overlap.delayed+'"]');await live.waitFor();
 assert.equal(await chat.locator('li').filter({hasText:'2d6+23'}).count(),1);
 await chat.getByRole('searchbox').waitFor();
 const list=chat.locator(':scope > ol');
 await guest.waitForFunction(()=>{const log=document.querySelector('.vtt-chat > ol');const opt=document.querySelector('.vtt-chat select option[value=all]');return log&&log.scrollHeight>log.clientHeight&&opt&&!opt.disabled});
 await list.evaluate(el=>{el.scrollTop=el.scrollHeight;});
 await guest.waitForFunction(()=>{const log=document.querySelector('.vtt-chat > ol');return log.scrollTop>0});
 await list.evaluate(el=>{el.scrollTop=0;});
 await list.evaluate(el=>el.dispatchEvent(new WheelEvent('wheel',{deltaY:-100})));

 const history=chat.locator('li').filter({hasText:'2d6+23'});
 await history.nth(1).waitFor({state:'attached'});
 await list.locator(':scope[aria-busy]').waitFor({state:'detached'});
 assert.equal(await history.count(),2,'late receipt appears only once; second roll with same formula stays');
 assert.equal(await live.count(),1);
 assert.ok(await chat.locator('li[data-chat-history-id="'+overlap.other+'"]').count());
 assert.equal(await chat.locator('li[data-chat-history-id="'+overlap.delayed+'"]').count(),0);
 assert.deepEqual(errors,[]);
 console.log('PASS actual late shared receipt and separate identical-formula roll, stable IDs, older live history without duplicate.');
}catch(error){console.error('overlap',error.message,await guest.locator('.vtt-chat').innerText());throw error}finally{await close()}
