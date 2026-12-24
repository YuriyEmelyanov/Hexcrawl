import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {crowPT3Opponents,getCrowOpponent} from '../scripts/vtt-preview/crow-opponents-catalog.mjs';
import {heroAvatarIds,heroAvatarSource} from '../scripts/vtt-preview/hero-identity.mjs';
import {battleTokenUrl} from '../src/battleSceneUi.mjs';
import {resolveBattleOpponentAction} from '../scripts/vtt-preview/battle-opponent-actions.mjs';
import {parseChatDice,rollChatDice} from '../src/vttDice.ts';

test('October PT3 bestiary has 117 source profiles and 40 distinct shared hero portraits',()=>{
 const counts=Object.fromEntries(['animal','human','monster'].map(kind=>[kind,crowPT3Opponents.filter(p=>p.category===kind).length]));
 assert.deepEqual(counts,{animal:33,human:39,monster:45});
 const hashes=new Set(),ids=new Set();
 const image=path=>{
  const data=readFileSync(new URL('../public'+path,import.meta.url));
  assert.equal(data.toString('ascii',0,4),'RIFF');assert.equal(data.toString('ascii',8,12),'WEBP');
  const hash=createHash('sha256').update(data).digest('hex');assert.ok(!hashes.has(hash),path);hashes.add(hash);
 };
 for(const p of crowPT3Opponents){
  assert.ok(!ids.has(p.id));ids.add(p.id);assert.equal(getCrowOpponent(p.id),p);
  assert.ok(p.source.page>0&&p.name.en&&p.name.ru&&p.actions.length>0&&p.stamina>0);
  assert.equal(battleTokenUrl(p.token,p.id),p.token);image(p.token);
 }
 for(const avatarId of heroAvatarIds){
  const token=heroAvatarSource({avatarId});assert.equal(battleTokenUrl(undefined,undefined,avatarId),token);image(token);
 }
 assert.equal(hashes.size,157);
 assert.equal(battleTokenUrl('https://outside.invalid/x.png'),undefined);
});
test('all source actions resolve a bilingual chat effect for low/middle/high rolls and criticals',()=>{
 let count=0;
 for(const p of crowPT3Opponents)for(const a of p.actions){
  count++;
  for(const n of [0,1,4,7,9]){
   const result=resolveBattleOpponentAction(a,{...p.stats,stamina:p.stamina},e=>rollChatDice(parseChatDice(e),sides=>Math.min(n,sides-1)));
   assert.ok(result?.effect?.ru&&result.effect.en,p.id+' '+a.id+' '+n);
  }
 }
 assert.equal(count,284);
});
