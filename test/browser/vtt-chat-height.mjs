import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback=createVttLoopbackFixture();
const contexts=await Promise.all([
  browser.newContext({viewport:{width:1363,height:936}}),
  browser.newContext({viewport:{width:390,height:844},hasTouch:true})
]);
await Promise.all(contexts.map(context=>loopback.attach(context)));
const [gm,guest]=await Promise.all(contexts.map(context=>context.newPage()));
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`).click();
async function capture(page,name){
  if(process.env.CHAT_HEIGHT_EVIDENCE){
    await mkdir(process.env.CHAT_HEIGHT_EVIDENCE,{recursive:true});
    await page.screenshot({path:process.env.CHAT_HEIGHT_EVIDENCE+'/'+name+'.png'});
  }
}
async function measures(page){
  return page.evaluate(()=>{
    const panel=document.querySelector('#vtt-panel-chat .vtt-chat');
    const log=panel.querySelector(':scope > ol');
    const side=panel.closest('.side-panel');
    const toolbar=panel.closest('.map-toolbar');
    const bounds=log.getBoundingClientRect();
    const sidebar=side.getBoundingClientRect();
    const expected=Math.max(36,Math.floor(sidebar.top+side.clientHeight-bounds.top-side.scrollTop
      -(toolbar.getBoundingClientRect().bottom-bounds.bottom)));
    const form=panel.querySelector('[data-message]').getBoundingClientRect();
    const send=panel.querySelector('[data-message] button').getBoundingClientRect();
    return {height:bounds.height,expected,side:side.clientHeight,scrollHeight:log.scrollHeight,outerScroll:side.scrollTop,
      toolbarBottom:toolbar.getBoundingClientRect().bottom,sideTop:sidebar.top,sideBottom:sidebar.bottom,
      formTop:form.top,formBottom:form.bottom,sendBottom:send.bottom,maxHeight:getComputedStyle(log).maxHeight,
      formHit:panel.querySelector('[data-message] button').contains(document.elementFromPoint(send.x+send.width/2,send.y+send.height/2))};
  });
}
async function fit(page){
  await page.waitForFunction(()=>{
    const log=document.querySelector('#vtt-panel-chat .vtt-chat > ol');
    const side=log.closest('.side-panel');
    const toolbar=log.closest('.map-toolbar');
    const r=log.getBoundingClientRect();
    const expected=Math.max(36,Math.floor(side.getBoundingClientRect().top+side.clientHeight-r.top-side.scrollTop
      -(toolbar.getBoundingClientRect().bottom-r.bottom)));
    return Math.abs(r.height-expected)<=2&&getComputedStyle(log).maxHeight==='none';
  });
  return measures(page);
}
try {
  const fixture=JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url)));
  fixture.ui.selectedHex={q:0,r:1};
  await gm.goto(server.resolvedUrls.local[0]);
  await gm.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
  await gm.locator('input[type=file]').first().setInputFiles({name:'map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(gm);
  await tab(gm,'settings');
  const invite=await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
  await guest.goto(invite);await tab(guest,'characters');
  await guest.locator('#hero-player-name').filter({hasText:/^(Вы: |You: ).+/}).waitFor({state:'attached'});
  await Promise.all([tab(gm,'chat'),tab(guest,'chat')]);
  const gmChat=gm.locator('#vtt-panel-chat .vtt-chat');
  const chat=guest.locator('#vtt-panel-chat .vtt-chat');
  await gmChat.locator('[data-message] button:enabled').waitFor();
  await chat.locator('[data-message] button:enabled').waitFor();
  const desktop=await fit(gm);
  assert.ok(desktop.height>desktop.side*.53,JSON.stringify(desktop));
  assert.ok(desktop.formBottom<=desktop.sideBottom+.5&&desktop.formHit,JSON.stringify(desktop));
  for(let i=1;i<=27;i++){
    await gmChat.locator('[name=message]').fill('Проверка длинной истории #'+i);
    await gmChat.locator('[data-message] button').click();
  }
  await chat.getByText('Проверка длинной истории #27',{exact:false}).waitFor();
  await capture(gm,'desktop');
  const divider=guest.locator('.workspace-panel-grip');
  const initial=await fit(guest);
  await divider.press('End');
  const expanded=await fit(guest);
  assert.ok(expanded.height>initial.height+50,JSON.stringify({initial,expanded}));
  assert.ok(expanded.formBottom<=expanded.sideBottom+.5&&expanded.formHit,JSON.stringify(expanded));
  assert.ok(expanded.scrollHeight>expanded.height,JSON.stringify(expanded));
  await capture(guest,'mobile-expanded');
  const outerBefore=expanded.outerScroll;
  await chat.locator(':scope > ol').evaluate(log=>log.scrollTop=39);
  assert.equal((await measures(guest)).outerScroll,outerBefore);
  await divider.press('ArrowDown');
  const smaller=await fit(guest);
  assert.ok(Math.abs((expanded.height-smaller.height)-16)<=2,JSON.stringify({expanded,smaller}));
  // A real short viewport, followed by a synthetic keyboard-covered viewport
  // on the same handset, must not cover the focussed Send control.
  await divider.dblclick();
  await chat.locator('[name=message]').fill('Проверка короткого экрана');
  await guest.setViewportSize({width:320,height:334});
  await guest.waitForFunction(()=>{const form=document.querySelector('.vtt-chat [data-message]');const r=form.getBoundingClientRect();return r.top>=form.closest('.side-panel').getBoundingClientRect().top&&r.bottom<=innerHeight});
  await capture(guest,'mobile-short');
  await guest.setViewportSize({width:320,height:640});
  await chat.locator('[name=message]').focus();
  await guest.evaluate(()=>{
    Object.defineProperties(visualViewport,{height:{configurable:true,value:320},offsetTop:{configurable:true,value:210}});
    visualViewport.dispatchEvent(new Event('resize'));visualViewport.dispatchEvent(new Event('scroll'));
  });
  await capture(guest,'keyboard-covered');
  // The synthetic keyboard queues visualViewport and ResizeObserver layout.
  // Wait for the same physically reachable composer across five animation
  // frames, without scrolling, retrying a tap, or bypassing the hit target.
  const point=await guest.waitForFunction(()=>{
    const view=visualViewport;
    let point;
    for(const el of document.querySelectorAll('.vtt-chat [data-message] :is(input,button)')){
      const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
      if(el.disabled||r.top<view.offsetTop||r.bottom>view.offsetTop+view.height||!el.contains(document.elementFromPoint(x,y))){
        delete window.__chatHeightTapSample;return false;
      }
      if(el.tagName==='BUTTON')point={x,y};
    }
    if(!point){delete window.__chatHeightTapSample;return false;}
    const prior=window.__chatHeightTapSample,frames=prior?.x===point.x&&prior?.y===point.y?prior.frames+1:1;
    window.__chatHeightTapSample={...point,frames};
    if(frames<5)return false;
    delete window.__chatHeightTapSample;return point;
  });
  const {x,y}=await point.jsonValue();
  assert.ok(await chat.locator('[data-message] button').evaluate((el,{x,y})=>!el.disabled&&el.contains(document.elementFromPoint(x,y)),{x,y}),'physical send target remains reachable');
  await guest.touchscreen.tap(x,y);
  await gmChat.getByText('Проверка короткого экрана',{exact:false}).waitFor();
  await guest.evaluate(()=>{delete visualViewport.height;delete visualViewport.offsetTop;visualViewport.dispatchEvent(new Event('resize'));});
  await guest.setViewportSize({width:390,height:844});
  await tab(guest,'characters');await tab(guest,'chat');
  const restored=await fit(guest);
  assert.ok(restored.formHit);
  console.log('PASS desktop/mobile chat fills available panel; resize, independent history scroll, hidden/reopened tab, short/keyboard viewport composer; measurements',JSON.stringify({desktop,initial,expanded,smaller,restored}));
} finally {
  await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));
}
