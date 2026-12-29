import assert from 'node:assert/strict';
import {freshR4,tab} from './crows-r4-fixture.mjs';
import {vttMapRestored} from './vtt-start.mjs';

const frame = async map => (await map.getAttribute('viewBox')).split(/\s+/).map(Number);
const center = ([x,y,w,h]) => [x+w/2,y+h/2];
const equalNear = (actual,expected) => actual.forEach((v,i)=>assert.ok(Math.abs(v-expected[i])<.1,`${actual} != ${expected}`));
for(const [lang,guestViewport] of [['ru',{width:390,height:844}],['en',{width:1363,height:936}]]){
  const {gm,guests:[guest],errors,close}=await freshR4({guestCount:1,lang,guestViewport});
  try {
    await tab(guest,'characters');
    const map=guest.locator('#map');
    await map.waitFor();
    const recenter=guest.getByRole('button',{name:lang==='ru'?'К отряду':'Center on party',exact:true});
    await recenter.click();
    await guest.waitForTimeout(500); // allow existing panel size transition to settle
    const origin=await frame(map);
    await map.focus();
    for(let i=0;i<8;i++)await map.press('Shift+ArrowLeft');
    const panned=await frame(map);
    assert.ok(Math.abs(center(origin)[0]-center(panned)[0])>origin[2]/2,'party must move offscreen before recovery');
    const zoomed=await map.evaluate(el=>{el.dispatchEvent(new WheelEvent('wheel',{deltaY:-150,bubbles:true,cancelable:true,clientX:el.getBoundingClientRect().x+20,clientY:el.getBoundingClientRect().y+20}));return el.getAttribute('viewBox').split(/\s+/).map(Number)});
    assert.ok(zoomed[2]<panned[2]);
    await recenter.click();
    const recovered=await frame(map);
    equalNear(center(recovered),center(origin));
    equalNear(recovered.slice(2),zoomed.slice(2));
    assert.equal(await guest.locator('[role=tab][data-vtt-tab="characters"]').getAttribute('aria-selected'),'true');
    console.log(`PASS ${lang} ${guestViewport.width} — offscreen pan recovered, zoom/active tab preserved`);

    // No master = no disclosed live map. The explanation must be visible
    // even if the player hides the panel (the real reported blank-map path).
    await tab(guest,'hexcrawl');
    const collapse=guest.locator('.side-panel-toggle');
    const position=await guest.locator('#position').evaluate(el=>el.value);
    const gmCtx=gm.context(),gmUrl=gm.url();
    await collapse.click();
    await guest.waitForFunction(()=>document.querySelector('.side-panel-toggle')?.getAttribute('aria-expanded')==='false');
    await gm.close();
    await guest.waitForFunction(()=>document.querySelector('#position')?.value==='—'&&
      document.querySelector('#map [data-cell]')===null&&document.querySelector('#movement')?.disabled,undefined,{timeout:60000});
    const status=guest.locator('#vtt-connection-status');
    await status.waitFor({state:'visible'});
    assert.equal(await status.count(),1);
    const onField=await status.evaluate(el=>{
      const r=el.getBoundingClientRect(),m=el.closest('.map-viewport')?.getBoundingClientRect();
      return !!m && !!el.textContent?.trim() && el.getAttribute('role')==='status' &&
        !el.closest('[inert]') && r.width>0 && r.height>0 &&
        r.left>=m.left && r.right<=m.right && r.top>=m.top && r.bottom<=m.bottom;
    });
    assert.ok(onField,'explain privacy blank on the map with the panel collapsed');
    assert.equal(await guest.locator('#map [data-cell]').count(),0,'no private or stale map exposed while offline');
    await collapse.click();await status.waitFor({state:'visible'});
    assert.ok(await status.evaluate(el=>!!el.closest('.side-panel')),'return the same status to the expanded panel');
    await collapse.click();await status.waitFor({state:'visible'});

    const restored=await gmCtx.newPage();restored.on('pageerror',e=>errors.push(e.message));
    await restored.goto(gmUrl);await restored.locator('[data-vtt-tab=hexcrawl]').waitFor();await tab(restored,'hexcrawl');await vttMapRestored(restored).waitFor({state:'attached',timeout:30000});
    await restored.locator('[data-vtt-enter-game]').click();
    await restored.locator('[data-vtt-party="'+position+'"]').waitFor({state:'attached',timeout:30000});
    await guest.waitForFunction(k=>document.querySelector('#position')?.value===k && document.querySelector('#map [data-cell]'),position,{timeout:60000});
    await status.waitFor({state:'hidden'});
    assert.equal(await status.textContent(),'');
    assert.ok(await map.locator('[data-cell]').count()>0);
    assert.deepEqual(errors,[]);
    console.log(`PASS ${lang} ${guestViewport.width} — collapsed offline status visible; same session reconnect restored map without refresh`);
  }finally{await close();}
}
