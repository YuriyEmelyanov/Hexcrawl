import assert from 'node:assert/strict';
import {freshR4,tab,heroBundle} from './crows-r4-fixture.mjs';
import {waitVttResume} from './vtt-start.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
const map=regionFixture();map.map.regions[0].pointOfInterestKinds={'2,0':'ruins'};
const hero='Orin',other='Mira';
const {gm,guests:[player],errors,close,relay}=await freshR4({map,guestCount:1,heroSpecs:[{name:hero,owner:0,rations:5,traits:{cruelty:1,miasmaMask:1}},{name:other,owner:0,rations:2}]});
const open=async(p,name)=>{await tab(p,'characters');await p.locator('[data-crow-hero-tab]').filter({hasText:name}).click();await p.locator('[data-section=sheet]:visible').click();await p.locator('.crow-position-pack:visible').waitFor();};
const effects=p=>p.locator('[data-crow-field="crow.temporaryEffects"]');
const editEffect=p=>p.locator('[data-crow-edit-field="temporaryEffects"]');
const add=p=>p.locator('[data-crow-ration-add]:visible');
const ration=p=>p.locator('[data-crow-anchor=true][data-inventory-entry]').filter({hasText:/Рацион/});
const clicked=p=>add(p).first().click();
let stage='open';
try{
 await open(player,hero);await open(gm,hero);
 await editEffect(player).waitFor();await editEffect(gm).waitFor();
 // The manual value stays a hero note; it creates no automatic stat modifier.
 stage='effect';const text='+2 к атаке до конца боя';
 await editEffect(player).click();await effects(player).fill(text);await effects(player).press('Enter');
 await gm.waitForFunction(value=>document.querySelector('[data-crow-field="crow.temporaryEffects"]')?.value===value,text);
 await open(player,other);assert.equal(await effects(player).inputValue(),'');await open(player,hero);
 const initial=await heroBundle(player,hero);assert.equal(initial.hero.crow.temporaryEffects,text);
 assert.equal(initial.hero.crow.strength,1);
 await open(player,hero);
 // A real tap/click works without opening an item form, at both viewport sizes.
 stage='ration hit targets';
 for(const p of [player,gm]){
  await add(p).first().waitFor();
  const geometry=await add(p).first().evaluate(el=>{el.scrollIntoView({block:'center'});let b=el.getBoundingClientRect();return {w:b.width,h:b.height,visible:el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),overlap:!!el.parentElement.querySelector('.crow-slot-wound')&&el.getBoundingClientRect().right>el.parentElement.querySelector('.crow-slot-wound').getBoundingClientRect().left+1};});
  assert.ok(geometry.w>=30&&geometry.h>=40&&geometry.visible&&!geometry.overlap,JSON.stringify(geometry));
 }
 stage='replenish';await clicked(player);
 await player.waitForFunction(()=>[...document.querySelectorAll('[data-crow-anchor=true][data-inventory-entry]')].some(e=>e.innerText.includes('Рацион ×6')));
 await gm.waitForFunction(()=>[...document.querySelectorAll('[data-crow-anchor=true][data-inventory-entry]')].some(e=>e.innerText.includes('Рацион ×6')));
 assert.equal(await add(player).count(),1);
 await open(player,other);assert.equal(await add(player).count(),1);await open(player,hero);
 const firstId=await add(player).first().getAttribute('data-crow-ration-add');
 // At capacity, one click creates a separate legal lot; never grows the first to 7.
 await clicked(gm);
 await player.waitForFunction(()=>document.querySelectorAll('[data-crow-ration-add]').length===2);
 let bundle=await heroBundle(player,hero);
 assert.deepEqual(bundle.items.filter(x=>x.gear?.itemId==='crow-pt3-item-ration').map(x=>x.quantity).sort(),[1,6]);
 await open(player,hero);assert.match(await player.locator('[data-inventory-entry="'+firstId+'"][data-crow-anchor=true]').innerText(),/Рацион ×6/);
 stage='miasma dom';
 const miasmaGeometry=await player.locator('[data-crow-miasma]').evaluate(el=>({summary:el.textContent,circles:el.querySelectorAll('svg circle').length,detail:el.querySelector('summary')?.getBoundingClientRect().toJSON()}));
 assert.match(miasmaGeometry.summary,/Жестокость: 1/);
 console.log('Miasma status DOM',JSON.stringify(miasmaGeometry));
 if(process.env.CHAR_FEEDBACK_SHOTS)await player.screenshot({path:'/tmp/character-feedback-mobile.png'});
 stage='dungeon provenance';
 await tab(gm,'hexcrawl');await gm.locator('[data-dungeon-start]:visible').click();await gm.locator('.vtt-dungeon-dialog[open] [data-dungeon-enter]').click();await gm.locator('[data-dungeon-clock]:visible').waitFor();
 await player.waitForTimeout(2000);await open(player,hero);
 // Even a partly filled old lot must stay unmarked when new food is found in a DT.
 await add(player).nth(1).click();
 await player.waitForFunction(()=>document.querySelectorAll('[data-crow-ration-add]').length===3);
 bundle=await heroBundle(player,hero);
 const lots=bundle.items.filter(x=>x.gear?.itemId==='crow-pt3-item-ration');
 assert.deepEqual(lots.map(x=>x.quantity).sort(),[1,1,6]);assert.equal(lots.filter(x=>x.dungeonFind?.turn===1).length,1);
 stage='reload';
 await gm.reload();await waitVttResume(gm);await open(gm,hero);await editEffect(gm).waitFor();assert.equal(await effects(gm).inputValue(),text);
 await player.reload();await open(player,hero);assert.equal(await effects(player).inputValue(),text);assert.equal(await add(player).count(),3);
 await editEffect(gm).click();await effects(gm).fill('');await effects(gm).press('Enter');await player.waitForFunction(()=>document.querySelector('[data-crow-field="crow.temporaryEffects"]')?.value==='');
 assert.deepEqual(errors,[]);
 console.log('PASS desktop/mobile: manual effect isolated to hero, editable/reloaded/cleared; quick ration refill, cap rollover, in-dungeon separate lot and provenance, hit targets and sync');
}catch(e){console.error(stage,e.message,JSON.stringify(relay.commands.slice(-10)));console.error((await gm.locator('body').innerText().catch(()=>'' )).slice(0,2000));console.error((await player.locator('body').innerText().catch(()=>'' )).slice(0,2000));process.exitCode=1;}
finally{await close();}
