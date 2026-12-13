import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '/tmp/hex087-195942/node_modules/playwright/index.mjs';
import {preview} from '/tmp/hex087-195942/node_modules/vite/dist/node/index.js';
import {createVttLoopbackFixture} from '/tmp/hex158-041843-review/test/browser/vtt-loopback-fixture.mjs';
import {chooseVttStart} from '/tmp/hex158-041843-review/test/browser/vtt-start.mjs';

const root='/tmp/hex158-041843-review';
const evidence='/tmp/hex158-041843-evidence';
const map=JSON.parse(await readFile('/tmp/hex158-023434-evidence/classic-42.json','utf8'));
map.ui.selectedHex={q:3,r:-1};
const server=await preview({root,build:{outDir:process.env.DIST ?? '/tmp/hex158-041843-dist'},preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:'/tmp/chromium'});
const context=await browser.newContext({viewport:{width:1363,height:936},locale:'ru-RU',hasTouch:true});
const loopback=createVttLoopbackFixture();
const near=(actual,expected,message)=>assert.ok(Math.abs(actual-expected)<1, message+' ('+actual+' vs '+expected+')');
const emit=(label,params)=>console.log(JSON.stringify({label,...params}));
const screenshot=(page,name)=>page.screenshot({path:evidence+'/'+name+'.png'});

try {
  await loopback.attach(context);
  const page=await context.newPage();
  page.setDefaultTimeout(7500);
  await page.goto(server.resolvedUrls.local[0]);
  await page.locator('.controls--transfer > button:not([disabled])').waitFor();
  await page.locator('input[type=file]').first().setInputFiles({
    name:'classic-42.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(map))
  });
  await page.locator('[data-selected-hex="3,-1"]').waitFor({state:'attached'});
  await page.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(page);
  await page.locator('[role=tab][data-vtt-tab="settings"]').click();
  await page.getByRole('checkbox',{name:/эффекты|effects/i}).check();
  const settings=page.locator('.workspace-panel-settings:visible').first();
  if (!await settings.evaluate(element=>element.open)) await settings.locator('summary').click();

  const trigger=page.locator('.vtt-effect-trigger');
  const panel=page.locator('.vtt-effect-popover');
  const grip=panel.locator('.vtt-effect-resize');
  const drag=async (dx,dy)=>{
    const box=await grip.boundingBox();
    const x=box.x+box.width/2,y=box.y+box.height/2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+dx,y+dy,{steps:6});
    await page.mouse.up();
    return panel.boundingBox();
  };
  const measureGrip=()=>grip.evaluate(element=>{
    const {x,y,width,height}=element.getBoundingClientRect();
    return {
      x,y,w:width,h:height,cursor:getComputedStyle(element).cursor,
      transform:getComputedStyle(element,'::before').transform,
      hit:element.contains(document.elementFromPoint(x+width/2,y+height/2))
    };
  });

  for (const viewport of [{width:1363,height:936},{width:1024,height:768}]) {
    await page.setViewportSize(viewport);
    for (const side of ['left','right']) {
      const prefix='effects-'+viewport.width+'-'+side;
      const sign=side==='right'?1:-1;
      const grow=side==='right'?'ArrowRight':'ArrowLeft';
      const shrink=side==='right'?'ArrowLeft':'ArrowRight';
      const anchor=box=>side==='right'?box.x:box.x+box.width;
      const setSide=settings.locator('select');
      await setSide.selectOption(side);
      assert.equal(await page.locator('[data-workspace-panel]').getAttribute('data-panel-side'),side);
      await trigger.click();
      await grip.focus();
      await grip.press('ArrowDown');

      const initial=await panel.boundingBox();
      const startGrip=await measureGrip();
      emit('start',{viewport,side,initial,startGrip});
      assert.ok(startGrip.hit);
      assert.equal(startGrip.cursor,side==='right'?'nwse-resize':'nesw-resize');
      assert.equal(startGrip.transform,side==='right'?'matrix(-1, 0, 0, 1, 0, 0)':'none');
      near(side==='right'?initial.x+initial.width-startGrip.x-startGrip.w:startGrip.x-initial.x,1,'grip at growing edge');
      near(initial.y+initial.height-startGrip.y-startGrip.h,1,'grip at bottom edge');

      await grip.press(shrink);
      const keyNarrow=await panel.boundingBox();
      near(keyNarrow.width,initial.width-12,'keyboard shrink');
      await grip.press(grow);
      const keyWide=await panel.boundingBox();
      near(keyWide.width,initial.width,'keyboard grow after shrink');
      await grip.press('ArrowDown');
      const keyTall=await panel.boundingBox();
      near(keyTall.height,initial.height+12,'keyboard height grow');
      await grip.press('ArrowUp');
      const keyShort=await panel.boundingBox();
      near(keyShort.height,initial.height,'keyboard height shrink');

      const pointerNarrow=await drag(-sign*55,0);
      near(pointerNarrow.width,initial.width-55,'pointer shrink');
      await screenshot(page,prefix+'-narrow');
      const pointerWide=await drag(sign*70,40);
      near(pointerWide.width,initial.width+15,'pointer grow after shrink');
      near(pointerWide.height,initial.height+40,'pointer height grow');
      await screenshot(page,prefix+'-wide');
      const pointerShort=await drag(0,-35);
      near(pointerShort.height,initial.height+5,'pointer height shrink');
      emit('resize',{viewport,side,keyNarrow,keyWide,keyTall,keyShort,pointerNarrow,pointerWide,pointerShort});

      for (let count=0;count<40;count++) await grip.press('Shift+'+grow);
      const max=await panel.boundingBox();
      const maxGrip=await measureGrip();
      const inside=box=>box.x>=15 && box.y>=0 && box.x+box.width<=viewport.width-15 && box.y+box.height<=viewport.height;
      assert.ok(inside(max),'popover remains inside viewport at maximum');
      assert.ok(maxGrip.hit,'grip reachable at maximum');
      near(max.width,viewport.width-32,'maximum width has a 16 px margin at both edges');
      await grip.press('Shift+'+grow);
      near((await panel.boundingBox()).width,max.width,'maximum width stable');
      await screenshot(page,prefix+'-max');
      await grip.press('Shift+'+shrink);
      const recover=await panel.boundingBox();
      near(recover.width,max.width-32,'shrinks immediately from maximum');
      await grip.press('Shift+'+grow);
      const maxAgain=await panel.boundingBox();
      near(maxAgain.width,max.width,'recovers maximum width');
      const reduced=await drag(-sign*72,0);
      near(reduced.width,max.width-72,'pointer shrinks from maximum');
      const pointerMaxAgain=await drag(sign*72,0);
      near(pointerMaxAgain.width,max.width,'pointer recovers maximum width');
      for (const box of [keyNarrow,keyWide,keyTall,keyShort,pointerNarrow,pointerWide,pointerShort,max,recover,maxAgain,reduced,pointerMaxAgain]) {
        near(anchor(box),anchor(initial),'horizontal anchor stable');
        near(box.y,initial.y,'vertical anchor stable');
      }
      emit('limits',{viewport,side,max,maxGrip,recover,maxAgain,reduced,pointerMaxAgain});
      for (let count=0;count<40;count++) await grip.press('Shift+'+shrink);
      const min=await panel.boundingBox();
      near(min.width,208,'minimum width');
      await grip.press(grow);
      near((await panel.boundingBox()).width,min.width+12,'regrows from minimum');
      for (let count=0;count<10;count++) await grip.press(grow);
      await grip.press('Escape');
      await panel.waitFor({state:'hidden'});
    }
  }

  assert.equal(await page.locator('[data-workspace-panel]').getAttribute('data-panel-side'),'right');
  const date=page.getByRole('button',{name:/^(Дата|Date):/});
  const editor=page.locator('.vtt-calendar-editor');
  const day=editor.getByRole('group',{name:/^(День|Day)$/});
  const input=day.locator('input');
  for (const viewport of [{width:1363,height:936},{width:901,height:768},{width:390,height:844},{width:320,height:640},{width:844,height:390}]) {
    await page.setViewportSize(viewport);
    const touch=viewport.width<901;
    if (touch) await date.tap(); else await date.click();
    await editor.waitFor();
    const info=await editor.evaluate(element=>{
      const rect=element.getBoundingClientRect();
      return {bounds:[rect.left,rect.top,rect.right,rect.bottom],inside:rect.left>=0 && rect.top>=0 && rect.right<=innerWidth && rect.bottom<=innerHeight,
        docScrollWidth:document.documentElement.scrollWidth,
        controls:[...element.querySelectorAll('input,button')].map(control=>{
          const {x,y,width,height}=control.getBoundingClientRect();
          return [control.getAttribute('aria-label')||control.textContent,control.contains(document.elementFromPoint(x+width/2,y+height/2))];
        })};
    });
    emit('calendar',{viewport,preferredSide:'right',...info});
    assert.ok(info.inside && info.controls.every(([,hit])=>hit),'calendar and controls reachable');
    assert.equal(info.docScrollWidth,viewport.width,'no horizontal page scrolling');
    const before=await input.inputValue();
    const plus=day.getByRole('button').last(),minus=day.getByRole('button').first();
    if (touch) await plus.tap(); else await plus.click();
    assert.notEqual(await input.inputValue(),before);
    if (touch) await minus.tap(); else await minus.click();
    assert.equal(await input.inputValue(),before);
    if (viewport.width===1363 || viewport.width===390) {
      const next=before==='15'?'16':'15';
      await input.fill(next);
      await editor.locator('button[type=submit]').click();
      await editor.waitFor({state:'hidden'});
      await date.click();
      assert.equal(await input.inputValue(),next);
      emit('calendar-persist',{viewport,before,next});
    }
    await screenshot(page,'right-calendar-'+viewport.width);
    await page.keyboard.press('Escape');
    await editor.waitFor({state:'hidden'});
  }
  console.log('Independent desktop effects and right-preference calendar passed.');
} finally {
  await browser.close();
  await new Promise(resolve=>server.httpServer.close(resolve));
}
