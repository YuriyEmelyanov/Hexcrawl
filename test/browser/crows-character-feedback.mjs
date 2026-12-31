import assert from 'node:assert/strict';
import {freshR4,tab,heroBundle} from './crows-r4-fixture.mjs';
import {waitVttResume} from './vtt-start.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
const map=regionFixture();map.map.regions[0].pointOfInterestKinds={'2,0':'ruins'};
const hero='Orin',other='Mira',text='+2 к атаке до конца боя',baseNote='Обычная заметка';
const largeDescription='d'.repeat(4000),largeNote='n'.repeat(10000),largeEffect='e'.repeat(500);
const largeLegacy=[largeDescription,largeNote,largeEffect].join('\n\n'),largeEdited='X'+largeLegacy.slice(1);
const {gm,guests:[player],errors,close,relay}=await freshR4({map,guestCount:1,heroSpecs:[{name:hero,owner:0,rations:5,traits:{cruelty:1,miasmaMask:1,notes:baseNote,temporaryEffects:text}},{name:other,owner:0,rations:2,description:largeDescription,traits:{notes:largeNote,temporaryEffects:largeEffect}}]});
const open=async(p,name)=>{await tab(p,'characters');await p.locator('[data-crow-hero-tab]').filter({hasText:name}).click();await p.locator('[data-section=sheet]:visible').click();await p.locator('.crow-position-pack:visible').waitFor();};
const notes=p=>p.locator('[data-crow-field="crow.notes"]');
const editNote=p=>p.locator('[data-crow-edit-field=notes]');
const about=p=>p.locator('[data-section=about]:visible').click();
const normal=p=>p.locator('[data-section=sheet]:visible').click();
const legacy='R4 controlled acceptance fixture\n\n'+baseNote+'\n\n'+text;
const edited=legacy+'\n\nДополнение к заметке';
const noEffect=async p=>{assert.equal(await p.locator('[data-crow-field="crow.temporaryEffects"],[data-crow-edit-field=temporaryEffects],.crow-temporary-effects').count(),0);};
const add=p=>p.locator('[data-crow-ration-add]:visible');
const ration=p=>p.locator('[data-crow-anchor=true][data-inventory-entry]').filter({hasText:/Рацион/});
const clicked=p=>add(p).first().click();
let stage='open';
try{
 await open(player,hero);await open(gm,hero);
 await noEffect(player);await noEffect(gm);
 // The old JSON text is visible inside the ordinary note before any edit,
 // with no extra field and no change to real status/character mechanics.
 stage='legacy note';await about(player);await about(gm);
 assert.equal(await notes(player).inputValue(),legacy);assert.equal(await notes(gm).inputValue(),legacy);
 const original=await heroBundle(player,hero);assert.equal(original.hero.crow.temporaryEffects,text);
 await open(player,hero);await about(player);await editNote(player).click();await notes(player).fill(edited);await notes(player).press('Tab');
 await gm.waitForFunction(value=>document.querySelector('[data-crow-field="crow.notes"]')?.value===value,edited);
 await open(player,other);await about(player);assert.doesNotMatch(await notes(player).inputValue(),/\+2 к атаке|Обычная заметка/);
 // The complete maximum valid v52 record fits without deleting even one
 // character. Verify the actual editor limit and the authority save, then F5
 // + one-click undo reconstitutes the original three fields.
 stage='maximum legacy note';assert.equal(await notes(player).inputValue(),largeLegacy);
 assert.equal(Number(await notes(player).getAttribute('maxlength')),largeLegacy.length);
 await editNote(player).click();await notes(player).fill(largeEdited);await notes(player).press('Tab');
 await open(gm,other);await about(gm);await gm.waitForFunction(value=>document.querySelector('[data-crow-field="crow.notes"]')?.value===value,largeEdited);
 const full=await heroBundle(player,other);assert.equal(full.hero.crow.notes,largeEdited);assert.equal(full.hero.crow.temporaryEffects,undefined);
 await player.reload();await open(player,other);await about(player);assert.equal(await notes(player).inputValue(),largeEdited);
 await player.locator('[data-manual-hero-undo]').waitFor();await player.locator('[data-manual-hero-undo]').click();
 await player.waitForFunction(value=>document.querySelector('[data-crow-field="crow.notes"]')?.value===value,largeLegacy);
 await gm.waitForFunction(value=>document.querySelector('[data-crow-field="crow.notes"]')?.value===value,largeLegacy);
 const undone=await heroBundle(player,other);assert.equal(undone.hero.crow.temporaryEffects,largeEffect);assert.equal(undone.hero.crow.notes,largeNote);
 await open(gm,hero);await about(gm);
 await open(player,hero);const initial=await heroBundle(player,hero);assert.equal(initial.hero.crow.temporaryEffects,undefined);
 assert.equal(initial.hero.crow.notes,edited);assert.equal(initial.hero.crow.strength,1);
 await open(player,hero);await normal(gm);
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
 await gm.reload();await waitVttResume(gm);await open(gm,hero);await noEffect(gm);await about(gm);await editNote(gm).waitFor();assert.equal(await notes(gm).inputValue(),edited);
 await player.reload();await open(player,hero);await noEffect(player);assert.equal(await add(player).count(),3);await about(player);assert.equal(await notes(player).inputValue(),edited);
 await editNote(gm).click();await notes(gm).fill('');await notes(gm).press('Tab');await player.waitForFunction(()=>document.querySelector('[data-crow-field="crow.notes"]')?.value==='');
 const clean=await heroBundle(player,hero);assert.equal(clean.hero.crow.temporaryEffects,undefined);assert.equal(clean.hero.crow.notes,undefined);
 assert.deepEqual(errors,[]);
 console.log('PASS desktop/mobile: legacy effect text in ordinary notes only, maximum old note editable without loss, F5 and undo, no extra field; quick ration refill, cap rollover, in-dungeon separate lot and provenance, hit targets and sync');
}catch(e){console.error(stage,e.message,JSON.stringify(relay.commands.slice(-10)));console.error((await gm.locator('body').innerText().catch(()=>'' )).slice(0,2000));console.error((await player.locator('body').innerText().catch(()=>'' )).slice(0,2000));process.exitCode=1;}
finally{await close();}
