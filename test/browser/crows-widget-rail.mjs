import {chromium} from 'playwright'
import {preview} from 'vite'
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs'
const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}})
const origin=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true})
const context=await browser.newContext({hasTouch:true,viewport:{width:1363,height:936}})
await createVttLoopbackFixture().attach(context)
const p=await context.newPage()
p.on('pageerror',error=>console.error('Party page error:',error.message))
const w=p.locator('[data-party-widget]')
p.setDefaultTimeout(10500)
async function verifyPartyTabs(){
 const headerHits=async width=>{
  for(const button of await p.locator('.vtt-panel-header button').all()){
   if(!await button.isVisible())continue
   if(!await button.evaluate(el=>{
    const b=el.getBoundingClientRect()
    return [0.1,0.5,0.9].every(y=>el.contains(document.elementFromPoint(b.x+b.width/2,b.y+y*b.height)))
   })){await p.screenshot({path:'/tmp/v29-journey-covered.png'});throw Error('Covered button '+await button.getAttribute('aria-label')+' at '+width)}
  }
 }
 for(const [width,height] of [[320,568],[568,320],[390,844],[1363,936],[320,568]]){
  await p.setViewportSize({width,height})
  await p.waitForFunction(({width,height})=>innerWidth===width&&innerHeight===height,{width,height});
  await p.locator('[data-vtt-tab="hexcrawl"]').click();await p.locator('[data-hexcrawl-local-tab=movement]').click();
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  const cycle=p.locator('[data-vtt-village-cycle]');await cycle.getByText('Цикл деревни',{exact:true}).waitFor();if((await cycle.locator('[data-vtt-cycle-progress]').textContent())!=='0/20')throw Error('Missing cycle progress');
  await headerHits(width);
  const dice=p.locator('[data-vtt-dice-widget]');await dice.waitFor();
  if(!await dice.evaluate(el=>{const b=el.getBoundingClientRect();return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}))throw Error('Dice widget covered at '+width)
  await dice.tap();const pop=p.locator('.vtt-dice-popover');await pop.waitFor();
  const normal=pop.locator('[data-crows-check="0"]');await normal.waitFor();await normal.scrollIntoViewIfNeeded();
  if(!await normal.evaluate(el=>{const b=el.getBoundingClientRect();return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}))throw Error('Crows check covered at '+width)
  await normal.tap();await p.locator('.vtt-dice-popup:not(:empty)').waitFor();const close=pop.locator('[data-vtt-dice-close]');await close.scrollIntoViewIfNeeded();const hit=await close.evaluate(el=>{const b=el.getBoundingClientRect(),top=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);return {hit:el.contains(top),button:b.toJSON(),top:top?.outerHTML.slice(0,250),pop:el.closest('.vtt-dice-popover').getBoundingClientRect().toJSON()}});if(!hit.hit){await p.screenshot({path:'/tmp/v31-rail-popover-covered.png'});throw Error('Popover close blocked at '+width+' '+JSON.stringify(hit))}await close.tap();await pop.waitFor({state:'hidden'})
  if(await p.locator('[data-vtt-tab=hexcrawl]').getAttribute('aria-selected')!=='true')throw Error('Quick dice changed active tab')
  await p.locator('[data-vtt-tab="chat"]').tap();await p.locator('[data-vtt-tab="chat"][aria-selected="true"]').waitFor();
  if(width<=900&&await dice.isVisible())throw Error('Chat has redundant mobile quick dice');
  await headerHits(width);
  await p.locator('[data-vtt-tab="settings"]').tap();await p.locator('[data-vtt-tab="settings"][aria-selected="true"]').waitFor()
 }
 await p.setViewportSize({width:1363,height:936})
}

try{
 await p.goto(origin+'?lang=ru&trip=crossing')
 const val=async txt=>w.filter({hasText:txt}).waitFor()
 await val('Ива');console.log('started',await w.innerText());
 await val('Замедлены');await val('2 гекса/день')
 if((await w.innerText()).includes('База'))throw Error('Unexplained speed in widget')
 for(const [width,height] of [[320,568],[480,320],[568,320],[599,320],[640,320],[780,431],[844,390],[375,667],[390,844],[1363,936]]){
  await p.setViewportSize({width,height})
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  const widget=p.locator('.jr-crows-widget');await p.waitForFunction(()=>{const a=document.querySelector('.jr-crows-widget')?.getBoundingClientRect(),b=document.querySelector('.vtt-map-widgets .vtt-calendar-widget')?.getBoundingClientRect();return a&&b&&(innerWidth>900?a.width>b.width:Math.abs(a.width-b.width)<=1)&&a.height>=44&&a.height<=125},{},{timeout:2000});const bounds=await widget.boundingBox()
  const date=await p.locator('.vtt-map-widgets .vtt-calendar-widget').first().boundingBox()
  if((width>900?bounds.width<=date.width:Math.abs(bounds.width-date.width)>1)||bounds.height>125||bounds.height<44)throw Error('Party size '+JSON.stringify(bounds))
  if(!await widget.evaluate(n=>n.scrollWidth===n.clientWidth))throw Error('Party overflow '+width+' '+await widget.evaluate(n=>JSON.stringify({scroll:n.scrollWidth,client:n.clientWidth,children:[...n.children].map(c=>({class:c.className,rect:c.getBoundingClientRect().toJSON()}))})))
  if(await widget.locator('[data-lane=party] img').count()!==4||await widget.locator('[data-lane=gear] svg').count()!==3)throw Error('Missing party markers')
  if(width<=900){
   const marker=await p.locator('[data-vtt-party]').first().boundingBox()
   const tabs=await p.locator('.vtt-panel-header').first().boundingBox()
   if(marker.y+marker.height>tabs.y)throw Error('Marker under panel '+JSON.stringify([width,marker,tabs]))
  }
 }
 const grip=p.locator('[data-party-drag-header]');await grip.waitFor();
 const old=await grip.boundingBox();await p.mouse.move(old.x+old.width/2,old.y+old.height/2);await p.mouse.down();await p.mouse.move(old.x-155,old.y+98,{steps:10});await p.mouse.up();
 const moved=await grip.boundingBox();if(Math.abs(moved.x-old.x)<80)throw Error('Drag did not move widget');
 if(await p.locator('dialog[open]').count())throw Error('Drag opened party dialog');
 await p.reload();await grip.waitFor();const again=await grip.boundingBox();if(Math.abs(again.x-moved.x)>2||Math.abs(again.y-moved.y)>2)throw Error('Widget position did not survive reload');
 await w.click();
 const opened=p.locator('dialog.jr-dialog[open]'),title=opened.locator('[data-party-dialog-title]');
 await title.waitFor();const beforeTitle=await title.boundingBox();
 await p.mouse.move(beforeTitle.x+beforeTitle.width/2,beforeTitle.y+beforeTitle.height/2);await p.mouse.down();
 await p.mouse.move(beforeTitle.x+beforeTitle.width/2+85,beforeTitle.y+beforeTitle.height/2+60,{steps:10});await p.mouse.up();
 const shifted=await title.boundingBox();if(Math.abs(shifted.x-beforeTitle.x)<50)throw Error('Expanded dialog title did not drag');
 await opened.getByRole('button',{name:'Закрыть',exact:true}).click();
 await w.click();await title.waitFor();if(Math.abs((await title.boundingBox()).x-shifted.x)>2)throw Error('Expanded position not preserved');
 await title.press('Home');await p.keyboard.press('Escape');
 await p.setViewportSize({width:320,height:568});await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const mounted=await p.locator('.jr-crows-widget').boundingBox();if(mounted.x<0||mounted.y<0||mounted.x+mounted.width>320||mounted.y+mounted.height>568)throw Error('Widget escaped phone viewport');
 await grip.press('Home');await w.tap();await p.locator('dialog.jr-dialog[open]').waitFor();await p.keyboard.press('Escape');
 await verifyPartyTabs()
 console.log('PASS Crows calendar/village-cycle, party and map remain visible; every header control hittable, quick dice toast and settings react on all sizes.');
}catch(e){console.log(e.message.slice(0,600),e.stack.split('\n').at(-1));process.exitCode=1}
finally{await browser.close();await server.close()}
