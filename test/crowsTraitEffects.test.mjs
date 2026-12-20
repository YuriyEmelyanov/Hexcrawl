import test from 'node:test';
import assert from 'node:assert/strict';
import {backgrounds} from '../scripts/vtt-preview/crow-pt3.mjs';
import {crowStarterRuleId} from '../scripts/vtt-preview/crow-profile-locale.mjs';
import {crowPT3TraitSource,crowPT3TraitReminder} from '../scripts/vtt-preview/crow-pt3-trait-effects.mjs';
import {crowPT3FileIsExact,crowPT3Originals} from '../scripts/vtt-preview/crow-pt3-reference-view.mjs';
const id=(a,b)=>crowStarterRuleId('starter-trait',a,b);

test('all officially identified PT3 starter traits resolve to rulebook pages, not prose matches',()=>{
 const rows=backgrounds.map((_,i)=>crowPT3TraitSource(id(Math.floor(i/6)+1,i%6+1),true));
 assert.equal(rows.length,36);
 assert.ok(rows.every(row=>row.book==='characters'&&row.page>=8&&row.page<=30&&row.name));
 assert.equal(crowPT3TraitSource(id(2,5),false).page,14);
 assert.equal(crowPT3TraitSource(id(2,3),false).page,28);
 assert.equal(crowPT3TraitSource('Song of Rest',true),undefined);
 assert.match(crowPT3TraitReminder(id(3,5),true),/союзники.*Благословение/);
});
test('local source accepts only the expected book bytes and refuses wrong files',async()=>{
 const sample=new File(['%PDF-fake'],'test.pdf',{type:'application/pdf'});
 assert.equal(await crowPT3FileIsExact('rules',sample),false);
 const mocked={digest:()=>Uint8Array.from(Buffer.from(crowPT3Originals.rules.hash,'hex')).buffer};
 assert.equal(await crowPT3FileIsExact('rules',sample,mocked),true);
 assert.equal(await crowPT3FileIsExact('characters',sample,mocked),false);
});

test('armor traits appear only when their actual trigger is true',async()=>{
 const {crowPT3TraitEffect}=await import('../scripts/vtt-preview/crow-pt3-trait-effects.mjs');
 assert.equal(crowPT3TraitEffect(id(6,2),true,{wearsArmor:false}),null);
 const stalwart=crowPT3TraitEffect(id(6,2),true,{wearsArmor:true});
 assert.equal(stalwart.active,true);
 assert.match(stalwart.text,/Принудительное перемещение/);
 assert.equal(crowPT3TraitEffect(id(3,5),true,{wearsArmor:false}).active,false);
});

test('every generated starter trait has a bilingual in-play reminder when relevant',async()=>{
 const {crowPT3TraitEffect}=await import('../scripts/vtt-preview/crow-pt3-trait-effects.mjs');
 for(const [i,row] of backgrounds.entries()) for(const ru of [false,true]){
   const effect=crowPT3TraitEffect(id(Math.floor(i/6)+1,i%6+1),ru,{wearsArmor:true});
   assert.ok(effect?.text,row.trait);
 }
});

test('About has direct localized rule prose for a selected trait or expertise, without reading a source file',async()=>{
 const {crowPT3TraitRule,crowPT3ExpertiseRule,crowPT3ConnectionReminder}=await import('../scripts/vtt-preview/crow-pt3-trait-effects.mjs');
 assert.match(crowPT3TraitRule(id(1,1),true),/разных материалов.*одного материала/);
 assert.match(crowPT3TraitRule(id(1,1),false),/different materials.*same material/);
 assert.match(crowPT3ExpertiseRule('magic-lore',true),/Магические места.*Рока.*1 Усилие.*до III/);
 assert.match(crowPT3ExpertiseRule('unarmed',false),/natural weapons.*non-doom.*1 Effort/);
 assert.equal(crowPT3ExpertiseRule('old-miscellaneous-label',true),undefined);
 assert.match(crowPT3ConnectionReminder('money-bags',true),/деревне.*100.*процветание/);
});
