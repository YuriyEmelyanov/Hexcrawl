import assert from 'node:assert/strict';
import {chromium} from '../hx-dec17-main/node_modules/playwright/index.mjs';
import {preview} from '../hx-dec17-main/node_modules/vite/dist/node/index.js';
import {regionFixture} from '../hx-dec17-main/test/helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from '../hx-dec17-main/test/browser/vtt-loopback-fixture.mjs';

const server = await preview({preview:{host:'127.0.0.1',port:0}});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const origin = server.resolvedUrls.local[0];
const out = '../concept098/';
const tab = (page, name) => page.locator('[role=tab][data-vtt-tab="'+name+'"]').click();
const actions = [];
const run = async (label, action) => {await action(); actions.push(label);};

async function capture(page, label) {
  await page.screenshot({path:out+label+'.jpg',quality:76});
}
async function installMock(page, role) {
  await page.evaluate(role => {
    const controller = document.createElement('div');
    controller.id = 'scene-concept';
    document.body.append(controller);
    const style = document.createElement('style');
    style.textContent = `
      #scene-concept {position:fixed; z-index:9999; inset:96px auto auto calc(34vw + 16px); width:min(620px,calc(66vw - 150px)); color:#ece6d0; font:15px system-ui}
      #scene-concept button {font:inherit; border:1px solid #6b6253; border-radius:6px; padding:9px 13px; min-height:44px; cursor:pointer; background:#28251f; color:inherit}
      #scene-concept button:focus-visible {outline:2px solid #ede2aa;outline-offset:3px}
      #scene-concept .accent {background:#d7c58c;color:#292318}
      #scene-concept .strip {display:flex; flex-wrap:wrap; gap:8px; align-items:center; background:#25221e; border:1px solid #5d5547; border-radius:8px; padding:10px}
      #scene-concept small {display:block; padding:4px 0; color:#d5cbb4}
      #scene-concept .floor {margin-top:8px; height:min(48vh,400px); position:relative; border:1px solid #8a7b62; background:#34312a; border-radius:8px; overflow:hidden}
      #scene-concept .room {position:absolute; left:8%;top:10%;width:82%;height:72%;border:5px solid #897b60;box-sizing:border-box; background:#494233}
      #scene-concept .wall {position:absolute; left:51%;top:10%;height:28%;border-left:6px solid #897b60}
      #scene-concept .wall:last-of-type {top:59%;height:24%}
      #scene-concept .token {position:absolute; border-radius:50%; font-weight:bold; min-width:46px; }
      #scene-concept span.token {display:grid;place-items:center;min-height:44px;background:#28251f;border:1px solid #6b6253;padding:0 6px}
      #scene-concept .pick {background:#d7c58c;color:#211b14}
      #scene-concept .row {display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
      @media(max-width:600px) {
        #scene-concept {inset:100px 8px auto;width:auto;font-size:14px}
        #scene-concept .floor {height:29vh}
        #scene-concept .strip {padding:7px;gap:5px}
        #scene-concept button {padding:6px 9px}
      }`;
    document.head.append(style);
    let mode='closed', selected='', x=21, active='Ива', visible=false;
    if(role==='guest-shown'){mode='scene';visible=true;}
    const button = (text, handler, className='') => {
      const item=document.createElement('button'); item.textContent=text; item.className=className;
      item.addEventListener('click',handler); return item;
    };
    function render() {
      controller.replaceChildren();
      const strip=document.createElement('div'); strip.className='strip'; controller.append(strip);
      const note=document.createElement('small'); note.textContent='Макет локальной сцены';
      if (mode==='closed') {
        if(role==='master') strip.append(button('Старая мельница · 2,0',()=>{mode='place';render();}));
        else strip.append(document.createTextNode('Региональная карта'));
        return;
      }
      if (mode==='place') {
        strip.append(document.createTextNode('Старая мельница'),
          button('Открыть сцену',()=>{mode='scene';render();},'accent'),
          button('Закрыть',()=>{mode='closed';render();}));
        strip.append(note); return;
      }
      if(role==='master')strip.append(button('К региону',()=>{mode='closed';render();}));
      strip.append(document.createTextNode('Старая мельница'));
      if (role==='master') strip.append(button(visible?'Показ игроку включён':'Показать игроку',()=>{visible=!visible;render();},'accent'));
      const floor=document.createElement('div'); floor.className='floor'; controller.append(floor);
      const room=document.createElement('div'); room.className='room'; floor.append(room);
      for(let i=0;i<2;i++){const wall=document.createElement('i');wall.className='wall';floor.append(wall);}
      const token=(name,left,top)=>{
        const t=role==='master'?button(name,()=>{selected=name;render();},'token'+(selected===name?' pick':'')):document.createElement('span');
        if(role!=='master'){t.textContent=name;t.className='token';}
        t.style.left=left+'%';t.style.top=top+'%';floor.append(t);
      };
      token('Ива',x,48);token('Седой',65,55);
      if(role==='master')token('Засада',65,20);
      const row=document.createElement('div'); row.className='row'; controller.append(row);
      if(role==='master') {
        if(selected==='Ива')row.append(button('К другой стороне двери',()=>{x=39;selected='';render();}),
          button('Отмена',()=>{selected='';render();}));
        if(x!==21)row.append(button('Отменить ход Ивы',()=>{x=21;render();}));
        row.append(button('Ход · '+active,()=>{active=active==='Ива'?'Седой':'Ива';render();}));
      }
      row.append(note);
    }
    render();
  },role);
}

try {
  for(const [w,h] of [[1363,936],[390,844]]){
    const fixture=regionFixture();
    fixture.ui.crowsEnabled=true;
    fixture.map.gmNotesByHexKey={'2,0':'Тайник за западной дверью'};
    const loopback=createVttLoopbackFixture();
    const masterContext=await browser.newContext({viewport:{width:w,height:h},hasTouch:w<600});
    const guestContext=await browser.newContext({viewport:{width:w,height:h},hasTouch:w<600});
    await loopback.attach(masterContext);
    await loopback.attach(guestContext);
    const master=await masterContext.newPage(),guest=await guestContext.newPage();
    for(const page of [master,guest])page.setDefaultTimeout(18000);
    await master.goto(origin+'?lang=ru');
    await master.locator('.controls--transfer > button:not([disabled])').waitFor();
    await master.locator('input[type=file]').first().setInputFiles({name:'mill-fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
    await master.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
    const choose=master.locator('[data-vtt-start-pick]');
    if(await choose.isVisible())await choose.click();
    await master.locator('[data-vtt-start] [role=status]').waitFor();
    await master.locator('polygon.hex[data-hex-key="0,0"]').click();
    await master.locator('[data-vtt-start-confirm]').click();
    await master.locator('[data-vtt-party]').waitFor({state:'attached'});
    await tab(master,'settings');
    const invite=await master.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
    await guest.goto(invite);
    await tab(guest,'characters');
    await guest.locator('#hero-player-name').waitFor();
    await tab(master,'hexcrawl');
    await tab(guest,'hexcrawl');
    await capture(master,w+'-main-idle');
    await run('Открыть отряд',()=>master.locator('[data-party-widget]').click());
    const party=master.locator('.jr-dialog');
    await party.waitFor();
    assert.doesNotMatch(await party.innerText(),/Открыть сцену|Ход ·/);
    await capture(master,w+'-main-party');
    await party.getByRole('button',{name:/^(Закрыть|Close)$/}).click();
    const marker=await master.locator('[data-vtt-party]').getAttribute('data-vtt-party');
    await run('Выделить объекты',()=>master.locator('[data-vtt-visibility-select]').click());
    const place=master.locator('[data-engraved-poi="2,0"] circle').first();
    await place.waitFor();
    await run('Метка 2,0 на карте',async()=>{
      const bounds=await place.boundingBox();
      await master.mouse.click(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
    });
    const details=master.locator('[data-vtt-point-fields]');
    await details.waitFor();
    assert.doesNotMatch(await details.innerText(),/Открыть сцену|Ход ·/);
    assert.equal(await master.locator('[data-vtt-party]').getAttribute('data-vtt-party'),marker);
    await capture(master,w+'-main-place');
    assert.doesNotMatch(await guest.locator('body').innerText(),/Тайник за западной дверью/);
    await installMock(master,'master');
    await installMock(guest,'guest');
    const concept=master.locator('#scene-concept');
    assert.doesNotMatch(await concept.innerText(),/Ива|Седой|Засада/);
    await run('Место',()=>concept.getByRole('button',{name:/Старая мельница/}).click());
    await run('Открыть сцену',()=>concept.getByRole('button',{name:'Открыть сцену'}).click());
    await capture(master,w+'-mock-active');
    const floor=await concept.locator('.floor').boundingBox();
    assert.ok(floor.width< w && floor.height< h);
    console.log(w,h,'scene surface',Math.round(floor.width),Math.round(floor.height));
    await installMock(guest,'guest-shown');
    const guestMock=guest.locator('#scene-concept').last();
    assert.doesNotMatch(await guestMock.innerText(),/Засада|Показать игроку|К региону|Ход ·/);
    assert.equal(await guestMock.getByRole('button').count(),0);
    await capture(guest,w+'-mock-guest');
    await guestMock.evaluate(node=>node.remove());
    await run('Ива',()=>concept.getByRole('button',{name:'Ива',exact:true}).click());
    await run('Переместить к двери',()=>concept.getByRole('button',{name:'К другой стороне двери'}).click());
    await run('Передать ход',()=>concept.getByRole('button',{name:'Ход · Ива'}).click());
    await concept.getByRole('button',{name:'Ход · Седой'}).waitFor();
    await run('К региону',()=>concept.getByRole('button',{name:'К региону'}).click());
    assert.equal(await master.locator('[data-vtt-party]').getAttribute('data-vtt-party'),marker);
    await capture(master,w+'-mock-returned');
    console.log(w,h, JSON.stringify(actions.splice(0)), 'Гекс отряда',marker,'секрет не отображён гостю');
    if(w<600){
      await tab(guest,'chat');
      const draft=guest.locator('.vtt-chat [name=message]');
      await draft.fill('Черновик о встрече');
      await tab(guest,'hexcrawl');
      await tab(guest,'chat');
      assert.equal(await draft.inputValue(),'Черновик о встрече');
      await capture(guest,w+'-main-chat-return');
    }
    await Promise.all([masterContext.close(),guestContext.close()]);
  }
} finally {
  await browser.close();
  await new Promise(resolve=>server.httpServer.close(resolve));
}
