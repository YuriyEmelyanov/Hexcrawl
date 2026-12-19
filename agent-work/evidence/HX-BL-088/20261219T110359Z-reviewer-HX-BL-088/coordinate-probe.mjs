import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';
const server=await preview({preview:{host:'127.0.0.1',port:0}}), browser=await chromium.launch({executablePath:'/tmp/hx088-review.WlZRZx/launch-local-browser',headless:true,args:['--no-sandbox']});
const origin=server.resolvedUrls.local[0], fixture=regionFixture();
fixture.ui.crowsEnabled=true;
const connect=createVttLoopbackFixture();
const out=(kind,obj)=>console.log(JSON.stringify({kind,...obj}));
try {
const master=await browser.newContext({viewport:{width:1363,height:936}});
await connect.attach(master);const gm=await master.newPage();gm.setDefaultTimeout(11000);gm.on('pageerror',e=>out('pageerror',{message:e.message}));gm.on('console',m=>{if(m.type()==='error')out('consoleError',{message:m.text()});});
await gm.goto(origin);await gm.locator('.controls--transfer > button:not([disabled])').waitFor();
await gm.locator('input[type=file]').first().setInputFiles({name:'review-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
await gm.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm).catch(async e=>{out('startError',{message:e.message, url:gm.url(), body:(await gm.locator('body').innerText()).slice(-4000)});throw e;});
await gm.locator('[data-vtt-tab=settings]').click();
const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
for (const lang of ['ru','en']) {
  const guest=await browser.newContext({viewport:{width:320,height:760},hasTouch:true,isMobile:true});
  await connect.attach(guest);const p=await guest.newPage();p.setDefaultTimeout(13000);
  invite.searchParams.set('lang',lang);await p.goto(invite.href);
  await p.locator('[data-vtt-tab=characters]').tap();
  const gen=p.getByRole('button',{name:/^(Сгенерировать героя|Generate hero)$/});
  await gen.tap();
  const pack=p.locator('.crow-position-pack');await pack.waitFor();out('generated',{lang,positions:await pack.locator('[data-crow-slot]').count()});
  const editor=p.locator('.vtt-crow-sheet');if(!await editor.evaluate(e=>e.open)) await editor.locator('summary').tap();
  const note=p.getByLabel(lang==='ru'?'Заметки':'Notes',{exact:true}); 
  await note.tap();await p.keyboard.type('Independent mobile draft remains intact');
  const save=p.locator('#save-assigned-hero');
  const measure=env=>p.evaluate(({env,label})=>{
    if(env){const v=window.visualViewport;for(const [k,val] of Object.entries(env))Object.defineProperty(v,k,{configurable:true,value:val});v.dispatchEvent(new Event('resize'));v.dispatchEvent(new Event('scroll'));}
    const v=window.visualViewport;const note=[...document.querySelectorAll('label')].find(l=>l.firstChild?.textContent===label)?.querySelector('input');
    const check=el=>{const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;const target=document.elementFromPoint(x,y);return {x,y,inside:y>=v.offsetTop&&y<=v.offsetTop+v.height&&x>=0&&x<=v.width,hit:el===target||el.contains(target)};};
    return {layout:[innerWidth,innerHeight],visual:[v.width,v.height,v.offsetTop],field:check(note),save:check(document.getElementById('save-assigned-hero')),focus:document.activeElement===note,value:note.value};
  },{env,label:lang==='ru'?'Заметки':'Notes'});
  out('before',{lang,...await measure()});
  await p.screenshot({path:'mobile-'+lang+'-before.png'});
  out('visualViewport',{lang,...await measure({height:486,offsetTop:54})});
  await p.screenshot({path:'mobile-'+lang+'-imitation.png'});
  await p.evaluate(()=>{delete visualViewport.height;delete visualViewport.offsetTop;visualViewport.dispatchEvent(new Event('resize'));visualViewport.dispatchEvent(new Event('scroll'));});
  await p.setViewportSize({width:320,height:486});
  out('resize',{lang,...await measure()});
  const cdp=await guest.newCDPSession(p);
  const position=async()=>await save.evaluate(el=>{const r=el.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,hit:y>52&&y<innerHeight&&(document.elementFromPoint(x,y)===el||el.contains(document.elementFromPoint(x,y)))};});
  let coordinates=await position(),swipes=0;
  while (!coordinates.hit&&swipes<14) {
    const direction=coordinates.y>=243?-1:1;
    const distance=Math.min(250,Math.max(28,Math.abs(coordinates.y-243)));
    const from=direction<0?398:98;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:285,y:from}]});
    for(let i=1;i<=16;i++) {
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:285,y:from+direction*distance*i/16}]});
      await p.waitForTimeout(30);
    }
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await p.waitForTimeout(650);
    ++swipes;coordinates=await position();
  }
  out('manualSwipes',{lang,swipes,...coordinates});
  if (!coordinates.hit) throw Error('Save not accessible by manual swipe');
  await p.waitForTimeout(700);
  coordinates=await position();
  out('settledTarget',{lang,...coordinates});
  if (!coordinates.hit) throw Error('Save moved during swipe inertia');
  await p.evaluate(()=>{window.__reviewEvents=[];document.addEventListener('click',e=>window.__reviewEvents.push(['click',e.target.id,e.target.textContent?.slice(0,40)]),true);document.addEventListener('submit',e=>window.__reviewEvents.push(['submit',e.target.id]),true);});
  await p.touchscreen.tap(coordinates.x,coordinates.y);
  await p.waitForTimeout(900);
  out('submitEvents',{lang,data:await p.evaluate(()=>window.__reviewEvents), button:await save.evaluate(e=>({disabled:e.disabled,text:e.textContent})),status:await p.locator('#hero-player-status').textContent()});
  await p.screenshot({path:'mobile-'+lang+'-manual-save.png'});
  await p.waitForTimeout(550);
  await p.reload();await p.locator('[data-vtt-tab=characters]').tap();
  await p.locator('#assigned-heroes button').first().tap();
  if(!await editor.evaluate(e=>e.open)) await editor.locator('summary').tap();
  out('persisted',{lang,value:await note.inputValue()});
  await guest.close();
}
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r));}
