import assert from 'node:assert/strict';
import {test} from 'node:test';
import {backgrounds,crowExpertise,crowExpertiseGroups,crowExpertiseParts,crowExpertises,crowNpcBenefit,crowNpcBenefits} from '../src/crowsPT3.ts';
import {readCrow,rollCrow} from '../src/crowsHero.ts';
import {localCrowProfile} from '../src/crowsProfileLocale.ts';
test('PT3 catalog has 17 general, 6 spell, 6 weapon expertises and ten NPC benefits',()=>{
 assert.deepEqual(Object.keys(crowExpertiseGroups).map(group=>crowExpertises.filter(item=>item.group===group).length),[17,6,6]);
 assert.equal(new Set(crowExpertises.map(item=>item.id)).size,29);
 assert.equal(new Set(crowNpcBenefits.map(item=>item.id)).size,10);
 for(const item of crowExpertises){
  assert.deepEqual(item.source,{edition:'PT3',book:'rules',page:9});
  for(const key of [item.id,item.label.en,item.label.ru])assert.equal(crowExpertise(key),item);
 }
 for(const item of crowNpcBenefits){
  assert.deepEqual(item.source,{edition:'PT3',book:'characters',page:49});
  for(const key of [item.id,item.label.en,item.label.ru])assert.equal(crowNpcBenefit(key),item);
 }
 assert.equal(crowExpertise(' Magical   Lore '),crowExpertise('Magic Lore'));
 assert.equal(crowExpertise('Magicology'),undefined);
});
test('all 36 starter profiles resolve to canonical IDs without changing legacy raw text',()=>{
 for(const [index,row] of backgrounds.entries()){
  const seq=[(Math.floor(index/6)+.5)/6,(index%6+.5)/6];
  const {crow}=rollCrow(false,()=>seq.shift()??0).card;
  assert.ok(row.expertiseIds.length>0);
  assert.deepEqual(crowExpertiseParts(crow.skills).map(part=>part.entry?.id),row.expertiseIds);
  assert.match(localCrowProfile(crow,'skills',true),/[А-ЯЁ]/iu);
  assert.equal(crowNpcBenefit(crow.benefit),crowNpcBenefits[0]);
 }
 assert.match(backgrounds[27].skills,/Magical Lore/);
 assert.match(backgrounds[27].canonicalSkills,/Magic Lore/);
 const legacy={version:1,edition:'PT3',skills:' Magical Lore,  особая школа,Old trick  ',benefit:' My own benefit '};
 assert.deepEqual(readCrow(legacy),legacy);
 assert.equal(crowExpertiseParts(legacy.skills).map(part=>part.raw).join(','),legacy.skills);
 for(const ru of [true,false]){
  assert.equal(localCrowProfile(legacy,'skills',ru),legacy.skills);
  assert.equal(localCrowProfile(legacy,'benefit',ru),legacy.benefit);
 }
});
