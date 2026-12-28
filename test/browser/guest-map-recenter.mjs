import assert from 'node:assert/strict';
import {freshR4,tab} from './crows-r4-fixture.mjs';

const frame = async map => (await map.getAttribute('viewBox')).split(/\s+/).map(Number);
const center = ([x,y,w,h]) => [x+w/2,y+h/2];
const equalNear = (actual,expected) => actual.forEach((v,i)=>assert.ok(Math.abs(v-expected[i])<.1,`${actual} != ${expected}`));
for(const [lang,guestViewport] of [['ru',{width:390,height:844}],['en',{width:1363,height:936}]]){
  const {guests:[guest],errors,close}=await freshR4({guestCount:1,lang,guestViewport});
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
    assert.deepEqual(errors,[]);
    console.log(`PASS ${lang} ${guestViewport.width} — offscreen pan recovered, zoom/active tab preserved`);
  }finally{await close();}
}
