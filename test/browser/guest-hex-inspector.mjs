import assert from 'node:assert/strict';
import {freshR4,tab} from './crows-r4-fixture.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {openVisibilityDock} from './hexcrawl-tabs.mjs';

const center=async locator=>{const b=await locator.boundingBox();return {x:b.x+b.width/2,y:b.y+b.height/2};};
for(const [lang,guestViewport] of [['ru',{width:390,height:844}],['ru',{width:320,height:640}],['en',{width:1363,height:936}]]){
  const map=regionFixture();
  map.map.toponyms.names['settlement:1:2,0']={ru:lang==='ru'?'Речная Заводь':'Riverhaven',en:'Riverhaven',kind:'settlement',model:'germanic',revision:1};
  const {gm,guests:[guest],relay,errors,close}=await freshR4({clearWeather:true,map,guestCount:1,lang:'ru',guestViewport,heroSpecs:[{name:'Rook'}]});
  const mobile=guestViewport.width<900, pointName=lang==='ru'?'Речная Заводь':'Riverhaven';
  try {
    if(lang==='en'){await tab(guest,'settings');await guest.locator('[data-workspace-language=en]').click();}
    await tab(guest,'characters');
    const hero=guest.getByRole('button',{name:'Rook',exact:true});
    if(await hero.isVisible())await hero.click();
    const pin=guest.locator('#map [data-poi] circle').first();
    await pin.waitFor({state:'attached'});
    const recenter=guest.locator('.vtt-map-recenter');
    const sheet=guest.locator('.crow-play-sheet:not([hidden])'); await sheet.waitFor();
    if(mobile){
      await recenter.waitFor({state:'hidden'});
      await guest.locator('.vtt-panel-header .side-panel-toggle').click();
      await guest.locator('.vtt-room-card.is-panel-collapsed').waitFor({state:'attached'});
    }
    await recenter.click();
    const inspector=guest.locator('.vtt-map-inspector');
    const cdp=mobile?await guest.context().newCDPSession(guest):null;
    async function hold({x,y}){
      if(!mobile){await guest.mouse.move(x,y);return;}
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
      await guest.waitForTimeout(650);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }
    let target=await center(pin);
    const commandStart=relay.commands.length;
    await hold(target);await inspector.waitFor();
    const text=await inspector.innerText();
    assert.match(text,lang==='ru'?/деревн|поселен/i:/village|settlement/i);
    assert.match(text,lang==='ru'?/гор/i:/mountain/i);
    assert.doesNotMatch(text,/Заметка мастера|Exact note|\d+,\d+/);
    assert.equal(await guest.locator('[role=tab][data-vtt-tab="characters"]').getAttribute('aria-selected'),'true');
    assert.equal(relay.commands.length,commandStart,'inspect sends no room commands');
    console.log(lang,'initial',JSON.stringify(text));
    // Reveal the name only through existing GM disclosure, if not already shared at home.
    if(!text.includes(pointName)){
      await tab(gm,'world');await openVisibilityDock(gm);
      const marker=gm.locator('[data-engraved-poi="2,0"] circle').first();const at=await center(marker);await gm.mouse.click(at.x,at.y);
      const field=gm.locator('[data-vtt-point-field="name"]');await field.waitFor();
      await field.click();
      await field.filter({visible:true}).waitFor();
      await guest.waitForTimeout(400);
      target=await center(pin);await hold(target);
    }
    await inspector.getByText(pointName,{exact:false}).waitFor();
    const fog=await guest.locator('#map').evaluate(el=>{
      const r=el.getBoundingClientRect();const layer=el.querySelector('[data-room-layer]');const cells=[...layer.querySelectorAll('[data-cell],[data-landmark-hex]')].map(n=>n.getBoundingClientRect());
      for(let x=r.left+25;x<r.right-25;x+=35)for(let y=r.top+100;y<r.bottom-120;y+=30)if(!cells.some(b=>x>=b.left-5&&x<=b.right+5&&y>=b.top-5&&y<=b.bottom+5)&&document.elementFromPoint(x,y)===el)return {x,y};
      throw Error('no visible fog point');
    });
    await hold(fog);await inspector.waitFor({state:'hidden'});
    assert.equal(await inspector.innerText(),'');
    assert.equal(await guest.locator('[role=tab][data-vtt-tab="characters"]').getAttribute('aria-selected'),'true');
    if(mobile){
      // A long press over a legal adjacent target in travel mode must never
      // send a movement proposal, while a normal tap still sends one.
      await tab(guest,'hexcrawl');
      await recenter.click();
      const target=guest.locator('#map [data-vtt-next-hex]').first();
      await target.waitFor({state:'attached'});
      const at=await center(target),before=relay.commands.filter(c=>c.kind==='propose-route').length;
      await hold(at);
      assert.equal(relay.commands.filter(c=>c.kind==='propose-route').length,before);
      await guest.touchscreen.tap(at.x,at.y);
      await tab(gm,'hexcrawl');
      await gm.locator('[data-vtt-confirm]').waitFor();
      assert.equal(relay.commands.filter(c=>c.kind==='propose-route').length,before+1);
    }
    assert.deepEqual(errors,[]);
    console.log(`PASS ${lang} ${guestViewport.width}: known terrain+type, disclosed name, no hidden info/coordinate, empty fog, stable character tab and no commands`);
  }finally{await close();}
}
