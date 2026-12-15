import {mountGrip} from './grip-concept.mjs';
import assert from 'node:assert/strict';
import {chromium} from '/tmp/hxm070008/node_modules/playwright/index.mjs';
import {chooseVttStart} from '/tmp/hxm0800-controls/test/browser/vtt-start.mjs';
import {createVttLoopbackFixture} from '/tmp/hxm0800-controls/test/browser/vtt-loopback-fixture.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
const port='8244';
const server=spawn('python3',['-m','http.server',port,'--bind','127.0.0.1','--directory','/tmp/pages556'],{stdio:'ignore'});
const fixture=JSON.parse(await readFile('/tmp/hxm0800-controls/test/fixtures/classic-six-regions-seed42.json','utf8'));
fixture.ui.selectedHex={q:0,r:1};
const b=await chromium.launch({executablePath:'/tmp/chromium'});
const out=[];
const shared = p => p.locator('[data-inventory-holder="shared"]');
const personal = p => p.locator('[data-inventory-holder]:not([data-inventory-holder="shared"])');
const item = h => h.locator('[data-inventory-entry]').filter({hasText:'Ration'});
const amount = (h,n) => item(h).locator('.vtt-inventory__quantity').getByText(String(n),{exact:true}).waitFor();
const tab=(p,n)=>p.locator('[data-vtt-tab="'+n+'"]').click();
const send=h=>h.getByRole('button',{name:/^(Сохранить|Save)$/}).click();
const activate = (l,mobile) => mobile ? l.tap() : l.click();
try{
 for(const [name,width,height] of [['desktop',1363,936],['phone',390,844]]){
  for(const lang of ['ru']){
   const loop=createVttLoopbackFixture();
   const fresh=async()=>{const ctx=await b.newContext({viewport:{width,height},hasTouch:name==='phone'});await loop.attach(ctx,{simulateRtc:true});await ctx.route(/mc\.yandex\.ru/,r=>r.abort());const p=await ctx.newPage();p.setDefaultTimeout(11000);return p;};
   const [master,guest1]=await Promise.all([fresh(),fresh()]);
   const act=l=>activate(l,name==='phone');
   await master.goto('http://127.0.0.1:'+port+'/?lang='+lang);
   await master.locator('.controls--transfer > button:not([disabled])').first().waitFor();
   await master.locator('input[type=file]').first().setInputFiles({name:'test-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
   await master.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
   await act(master.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}));
   await chooseVttStart(master);
   await tab(master,'settings');
   const invite=await master.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
   await guest1.goto(invite);
   await tab(guest1,'characters');
   await guest1.locator('#hero-player-name').waitFor();
   await act(guest1.locator('#create-assigned-hero'));
   await guest1.locator('#assigned-hero-name').fill('Mira');
   await act(guest1.locator('#save-assigned-hero'));
   await guest1.locator('#assigned-heroes').getByRole('button',{name:'Mira',exact:true}).waitFor();
   await personal(guest1).getByText('Mira',{exact:false}).first().waitFor();
   await act(personal(guest1).getByRole('button',{name:/^(Добавить|Add)$/}));
   const add=personal(guest1).locator('[data-inventory-action="inventory-add"]');
   await add.getByRole('textbox').fill('Ration');
   await add.getByRole('spinbutton').fill('1');
   await send(add);
   await amount(personal(guest1),1);
   await tab(master,'characters');
   await act(master.locator('[data-vtt-section="heroes"]').getByRole('button',{name:'Mira',exact:true}));
   await amount(personal(master),1);
   const src=item(personal(master));
   const dst=shared(master);
   const center=el=>el.evaluate(n=>{const r=n.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,inside:n.contains(document.elementFromPoint(x,y))};});
   if(name==='phone')await dst.evaluate(e=>e.scrollIntoView({block:'center'}));
   await master.screenshot({path:'/tmp/hx0204/grip-'+name+'-before.jpg',quality:68,animations:'disabled'});
   await master.evaluate(mountGrip);
   const grip=master.locator('#ration-grip');
   const snap=master.locator('#ration-transfer-demo-status');
   const point=await center(grip);
   const target=await center(dst);
   assert.ok(point.inside&&target.inside);
   const box=await grip.boundingBox();
   assert.ok(box.width>=44&&box.height>=44);
   await master.screenshot({path:'/tmp/hx0204/grip-'+name+'.jpg',quality:68,animations:'disabled'});
   const gesture=async (to,photo=false)=>{
    if(name==='phone'){
     const c=await master.context().newCDPSession(master);
     try{
      await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:point.x,y:point.y}]});
      for(let i=1;i<=8;i++)await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:point.x+(to.x-point.x)*i/8,y:point.y+(to.y-point.y)*i/8}]});
      if(photo)await master.screenshot({path:'/tmp/hx0204/grip-'+name+'-hover.jpg',quality:68,animations:'disabled'});
      await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
     }finally{await c.detach();}
    }else{
     await master.mouse.move(point.x,point.y);
     await master.mouse.down();
     await master.mouse.move(to.x,to.y,{steps:10});
     if(photo)await master.screenshot({path:'/tmp/hx0204/grip-'+name+'-hover.jpg',quality:68,animations:'disabled'});
     await master.mouse.up();
    }
   };
   await gesture(target,true);
   assert.match(await snap.innerText(),/передан/);
   await gesture({x:width-12,y:height-16});
   assert.match(await snap.innerText(),/отменён/);
   const oldForm=src.getByRole('button',{name:'Передать',exact:true});
   await oldForm.click();
   assert.ok(await personal(master).locator('[data-inventory-action="inventory-transfer"]').isVisible());
   await amount(personal(guest1),1);
   out.push({name,lang,grip:{width:box.width,height:box.height},pointerPreviewAccepted:true,offTargetCancelled:true,formAccessible:true,realBalanceUntouched:true});
   await Promise.all([master.context().close(),guest1.context().close()]);
  }
 }
 console.log(JSON.stringify(out));await writeFile('/tmp/hx0204/grip-geometry.json',JSON.stringify(out,null,2));
}finally{await b.close();server.kill();}
