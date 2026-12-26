import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {freshR4,tab} from './crows-r4-fixture.mjs';

const file=JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
file.ui.selectedHex={q:0,r:1};
const note='ЗАГОЛОВОК РУИН\n\nПервый абзац с тайной ведущего.\n\nВторой абзац: '+('длинное описание '.repeat(20));
const world='Описание мира.\n\nВторой абзац: '+('длинное описание '.repeat(20));
file.map.gmEntityNotes={'hex:0,1':note};
file.map.world={name:'Мир заметок',description:world};
const {gm,guests:[guest],close,errors}=await freshR4({map:file,guestCount:1});
async function readable(locator,value){
 await locator.waitFor();
 assert.equal(await locator.textContent(),value);
 const style=await locator.evaluate(el=>{
  const s=getComputedStyle(el),root=getComputedStyle(document.documentElement);
  return {decoration:s.textDecorationLine,style:s.fontStyle,weight:s.fontWeight,whiteSpace:s.whiteSpace,color:s.color,normal:root.color,lineHeight:parseFloat(s.lineHeight),fontSize:parseFloat(s.fontSize),width:el.getBoundingClientRect().width,scrollWidth:el.scrollWidth};
 });
 assert.equal(style.decoration,'none');assert.equal(style.style,'normal');assert.equal(style.weight,'400');
 assert.equal(style.whiteSpace,'pre-wrap');assert.equal(style.color,style.normal);
 assert.ok(style.lineHeight>=style.fontSize*1.45);assert.ok(style.scrollWidth<=style.width+1,JSON.stringify(style));
}
try {
 await tab(gm,'world');await gm.locator('[data-vtt-map-detail=hex]').click();
 const gmNote=gm.locator('.gm-notes__text:visible');
 await readable(gmNote,note);
 await gmNote.click();
 const editor=gm.locator('#gm-notes-text');assert.equal(await editor.inputValue(),note);await editor.press('Escape');
 await gm.locator('[data-vtt-map-detail=world]').click();
 const gmWorld=gm.locator('.world-direct-field--description button:visible');await readable(gmWorld,world);
 await gmWorld.click();assert.equal(await gm.locator('.world-direct-field--description textarea:visible').inputValue(),world);
 await gm.locator('.world-direct-field--description textarea:visible').press('Escape');
 await tab(guest,'world');await guest.locator('[data-guest-map-detail=world]').click();
 assert.equal(await guest.locator('[data-guest-world-name]').textContent(),'Мир заметок');
 await readable(guest.locator('[data-guest-world-description]'),world);
 assert.equal(await guest.getByText('Первый абзац с тайной ведущего.',{exact:false}).count(),0);
 await gm.setViewportSize({width:390,height:844});await gm.locator('[data-vtt-map-detail=hex]').click();await readable(gmNote,note);
 assert.deepEqual(errors,[]);
 console.log('World prose, mobile notes, click edits, guest world data and privacy passed');
}finally{await close();}
