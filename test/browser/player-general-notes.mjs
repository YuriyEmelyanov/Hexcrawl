import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {freshR4,tab} from './crows-r4-fixture.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const {gm,guests,errors,relay,close}=await freshR4({guestCount:2});
const [p,q]=guests;
const note=p=>p.locator('#general-personal-note');
const openNotes=async p=>{await tab(p,'world');await p.locator('[data-guest-map-detail=notes]').click();await note(p).waitFor();};
const credential=async p=>{
  await tab(p,'settings');
  const label=p.locator('#vtt-panel-settings').getByText('Доступ игрока',{exact:true});
  if(!(await p.locator('#hero-access-export').isVisible()))await label.click();
  const [d]=await Promise.all([p.waitForEvent('download'),p.locator('#hero-access-export').click()]);
  return await readFile(await d.path());
};
const switchCredential=async(p,buffer)=>{
  await tab(p,'settings'); const label=p.locator('#vtt-panel-settings').getByText('Доступ игрока',{exact:true});
  if(!(await p.locator('#hero-access-export').isVisible()))await label.click();
  await p.locator('#hero-access-file').setInputFiles({name:'access.json',mimeType:'application/json',buffer});
  await p.waitForFunction(token=>Object.keys(localStorage).some(k=>localStorage.getItem(k)===token),JSON.parse(buffer).token);
};
const one='Секрет Алины: купец просил найти ключ.\n\nНикому не сообщать.';
const two='Частный слух Бориса. Не связан с гексом.';
const otherRoom='Отдельная кампания: черновые слухи';
try{
 const invite=p.url();
 const a=await credential(p),b=await credential(q);
 assert.notEqual(JSON.parse(a).token,JSON.parse(b).token);
 await openNotes(p);assert.equal(await note(p).inputValue(),'');
 await note(p).fill(one);await tab(p,'hexcrawl');assert.equal(await note(p).isVisible(),false);
 await openNotes(q);assert.equal(await note(q).inputValue(),'');
 await note(q).fill(two);
 await p.reload();await tab(p,'characters');await p.locator('.crow-create-toggle').waitFor();
 await openNotes(p);assert.equal(await note(p).inputValue(),one);
 const keys=await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('hex-vtt-general-note:v1:')));
 assert.equal(keys.length,1);
 await switchCredential(p,b);await openNotes(p);
 // This identity shares the browser, but its storage scope must be blank until
 // it saves locally here. It cannot see either the first player's note or the
 // same player's other browser's unsynchronised local note.
 assert.equal(await note(p).inputValue(),'');
 await note(p).fill(two);
 assert.equal(await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('hex-vtt-general-note:v1:')).length),2);
 await switchCredential(p,a);await openNotes(p);assert.equal(await note(p).inputValue(),one);
 await tab(gm,'world');assert.equal(await gm.locator('#general-personal-note:visible').count(),0);
 assert.equal(await gm.getByText(one,{exact:false}).count(),0);
 const desktopContext=await gm.context().browser().newContext({viewport:{width:1363,height:936}});
 await relay.attach(desktopContext);const desktop=await desktopContext.newPage();desktop.setDefaultTimeout(18000);
 await desktop.goto(invite);await tab(desktop,'characters');await desktop.locator('.crow-create-toggle').waitFor();
 await openNotes(desktop);assert.equal(await note(desktop).inputValue(),'');
 await note(desktop).fill('Личный текст на ПК.');
 const geometry=await note(desktop).evaluate(n=>{const box=n.getBoundingClientRect(),panel=n.closest('.side-panel').getBoundingClientRect();return [box.width,box.left>=panel.left,box.right<=panel.right+1]});
 assert.ok(geometry[0]>100);assert.deepEqual(geometry.slice(1),[true,true]);
 await desktop.reload();await tab(desktop,'characters');await desktop.locator('.crow-create-toggle').waitFor();await openNotes(desktop);
 assert.equal(await note(desktop).inputValue(),'Личный текст на ПК.');
 await desktopContext.close();
 // A second master room on the SAME origin, and the same mobile browser.
 const secondContext=await gm.context().browser().newContext({viewport:{width:1363,height:936}});
 await relay.attach(secondContext);const gm2=await secondContext.newPage();
 gm2.setDefaultTimeout(18000);
 const origin=new URL(invite).origin;
 const map=regionFixture();map.ui.crowsEnabled=true;
 await gm2.goto(origin+'?lang=ru');await gm2.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 await gm2.locator('input[type=file]').first().setInputFiles({name:'Another-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(map))});
 const {q:x,r:y}=map.ui.selectedHex;await gm2.locator('[data-selected-hex="'+x+','+y+'"]').waitFor({state:'attached'});
 await gm2.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(gm2);
 await tab(gm2,'settings');const next=new URL(await gm2.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));next.searchParams.set('lang','ru');
 assert.notEqual(new URLSearchParams(next.hash.slice(1)).get('room'),new URLSearchParams(new URL(invite).hash.slice(1)).get('room'));
 await p.goto(next.href);await tab(p,'characters');await p.locator('.crow-create-toggle').waitFor();await openNotes(p);
 assert.equal(await note(p).inputValue(),'');await note(p).fill(otherRoom);
 const paths=await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('hex-vtt-general-note:v1:')).map(k=>k.split(':').at(-2)));
 assert.equal(new Set(paths).size,2,'two stable room scopes in one browser');
 await p.goto(invite);await tab(p,'characters');await p.locator('.crow-create-toggle').waitFor();await openNotes(p);assert.equal(await note(p).inputValue(),one);
 await p.goto(next.href);await tab(p,'characters');await p.locator('.crow-create-toggle').waitFor();await openNotes(p);assert.equal(await note(p).inputValue(),otherRoom);
 await note(p).fill('');await p.reload();await tab(p,'characters');await p.locator('.crow-create-toggle').waitFor();await openNotes(p);assert.equal(await note(p).inputValue(),'');
 await secondContext.close();
 assert.deepEqual(errors,[]);
 console.log('Private general notes: mobile and desktop save/reload/delete, GM isolation, two same-browser players, two same-origin rooms, no notes in other workspace.');
}finally{await close();}
