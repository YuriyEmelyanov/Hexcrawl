import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {getCrowOpponent,listCrowOpponents} from '../scripts/vtt-preview/crow-opponents-catalog.mjs';
import {activateBattleOpponentAction,resolveBattleOpponentAction as resolve} from '../scripts/vtt-preview/battle-opponent-actions.mjs';
import {battleOpponentActionText,crowOpponentRange} from '../scripts/vtt-preview/battle-opponent-action-text.mjs';
import {readRollHistory,rollHistoryPage} from '../scripts/vtt-preview/roll-history.mjs';
import {createChatRelay} from '../scripts/vtt-static/chat-relay.mjs';
import {parseChatDice,rollChatDice} from '../src/vttDice.ts';

const digestMap=async v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const noRoll=()=>assert.fail('This action must not roll dice');
const dice=(...rolls)=>expr=>{
  const [expected,...faces]=rolls.shift()??[];
  assert.equal(expr,expected);
  return rollChatDice(parseChatDice(expr),()=>faces.shift()-1);
};
const pike=getCrowOpponent('warrior-pike-power-10').actions.find(a=>a.id==='pike');
const alchemist=getCrowOpponent('alchemist');
const elementalist=getCrowOpponent('elementalist-power-10');
const room=(profile,extra={})=>{
  const id=crypto.randomUUID();
  const participant={id:crypto.randomUUID(),kind:'opponent',profileId:profile.id,name:profile.name.ru,nameI18n:profile.name,
    position:{col:1,row:2},stats:{...profile.stats,stamina:10},actions:profile.actions,...extra};
  return {masterKey:'test',state:{mapMode:'crows',revision:4},
    battleScene:{id,revision:7,status:'active',participants:[participant]},
    heroCards:[{id:'unchanged'}],inventory:{entries:[]}};
};
const click=(s,actionId,extra={})=>({kind:'battle-opponent-action',sceneId:s.battleScene.id,revision:s.battleScene.revision,
  participantId:s.battleScene.participants[0].id,actionId,requestId:crypto.randomUUID(),...extra});

test('printed modifier determines normal tiers; raw Doom and Pike crit override them',()=>{
  let result=resolve(pike,{},dice(['2d10+3',2,1]));
  assert.deepEqual([result.doom,result.tier],[true,1]);
  assert.match(result.effect.en,/counter/);
  result=resolve(pike,{},dice(['2d10+3',6,2]));
  assert.deepEqual([result.doom,result.tier],[false,1]); // total 11
  result=resolve(pike,{},dice(['2d10+3',7,2]));
  assert.equal(result.tier,2); // total 12
  assert.equal(result.effect.en,'Damage: 6');
  result=resolve(pike,{},dice(['2d10+3',7,6]));
  assert.equal(result.tier,2); // total 16
  result=resolve(pike,{},dice(['2d10+3',9,5]));
  assert.equal(result.tier,3); // total 17
  assert.match(result.effect.en,/Damage: 10/);
  result=resolve(pike,{},dice(['2d10+3',9,9]));
  assert.deepEqual([result.critical,result.tier],[true,3]);
  assert.match(result.effect.en,/Damage: 20/);
  assert.match(result.effect.en,/second target/);
});
test('target resistance, fixed effect, spell backlash and per-target secondary do not fake a hit',()=>{
  const bomb=alchemist.actions.find(a=>a.id==='fire-bomb');
  const result=resolve(bomb,{},noRoll);
  assert.equal(result.rolls.length,0);
  assert.match(result.effect.en,/Agility resistance: I 10 damage; II 5; III 0/);
  const fixed=resolve({kind:'fixed',effect:{ru:'Отступает',en:'Withdraws'}},{},noRoll);
  assert.equal(fixed.effect.en,'Withdraws');
  const comet=elementalist.actions.find(a=>a.id==='comet');
  const backlash=resolve(comet,{},dice(['2d10+3',1,2],['1d100+5',10],['1d6',2]));
  assert.equal(backlash.doom,true);
  assert.match(backlash.effect.en,/Magical backlash/);
  assert.match(backlash.effect.en,/Book depleted/);
  const hit=resolve(comet,{},dice(['2d10+3',9,10]));
  assert.match(hit.effect.en,/Damage: 26/);
  assert.match(hit.effect.en,/each take 1d6/);
  assert.equal(hit.rolls.length,1); // no unscoped one-for-many roll
});
test('master only, matches active scene, placed opponent, uses canonical action and no auto-application',async()=>{
  const profile=getCrowOpponent('warrior-pike-power-10');
  const s=room(profile,{actions:[{id:'pike',modifier:50}],stats:{strength:50,secret:900}});
  const action=click(s,'pike');
  const options={digestMap,now:()=>1000,roll:noRoll};
  assert.equal(await activateBattleOpponentAction(s,action,false,options),null);
  assert.equal(await activateBattleOpponentAction(s,{...action,formula:'1d100'},true,options),null);
  assert.equal(await activateBattleOpponentAction(s,{...action,revision:6},true,options),null);
  assert.equal(await activateBattleOpponentAction(s,{...action,actionId:'unknown'},true,options),null);
  const token=s.battleScene.participants[0];
  const replaceToken=patch=>({...s,battleScene:{...s.battleScene,participants:[{...token,...patch}]}});
  assert.equal(await activateBattleOpponentAction(replaceToken({position:null}),action,true,options),null);
  assert.equal(await activateBattleOpponentAction(replaceToken({kind:'hero'}),action,true,options),null);
  const next=await activateBattleOpponentAction(s,action,true,{...options,roll:dice(['2d10+3',9,9])});
  assert.equal(next.state.revision,5);
  assert.equal(next.battleScene,s.battleScene);
  assert.equal(next.heroCards,s.heroCards);
  assert.equal(next.inventory,s.inventory);
  const rows=readRollHistory(structuredClone(next.rollHistory));
  assert.equal(rows.length,1);
  assert.match(rows[0].opponentAction.effect.en,/Damage: 20/);
  const restored={...next,rollHistory:rows,battleScene:{...next.battleScene,revision:20,status:'paused'}};
  assert.equal(await activateBattleOpponentAction(restored,action,true,options),restored);
  assert.equal(await activateBattleOpponentAction(restored,{...action,actionId:'other'},true,options),null);
  const publicRow=rollHistoryPage(rows,null,false).rows[0];
  assert.deepEqual(publicRow.opponentAction.range,crowOpponentRange(pike.range));
  assert.match(battleOpponentActionText(publicRow.opponentAction,publicRow.rolls,'en',r=>r.formula),/Range:.*2/i);
  assert.match(battleOpponentActionText(publicRow.opponentAction,publicRow.rolls,'ru',r=>r.formula),/Дальность:.*2 кл\./i);
  for(const key of ['opponentRequest','activationHeroId','profileId','stats'])assert.equal(publicRow[key],undefined);
  assert.match(battleOpponentActionText(publicRow.opponentAction,publicRow.rolls,'en',r=>r.formula),/Pike: Pike|Power 10\): Pike/);
});
test('a roll-free result persists and is delivered once to each chat feed, including handover',async()=>{
  const s=room(alchemist);
  const opts={digestMap,roll:noRoll,now:()=>1000};
  const action=click(s,'fire-bomb');
  const next=await activateBattleOpponentAction(s,action,true,opts);
  const [receipt]=readRollHistory(structuredClone(next.rollHistory));
  assert.deepEqual(receipt.rolls,[]);
  assert.equal(await activateBattleOpponentAction(next,action,true,opts),next);
  const relay=createChatRelay({now:()=>1000,periodic:false});
  const guest=crypto.randomUUID();
  relay.profile(s.masterKey,'player',guest);
  relay.battleOpponentAction(s.masterKey,receipt);
  relay.battleOpponentAction(s.masterKey,receipt);
  assert.equal(relay.view(s.masterKey,undefined,'master').events.length,1);
  assert.equal(relay.view(s.masterKey,undefined,'player',guest).events.length,1);
  const handover=createChatRelay({now:()=>1000,periodic:false});
  handover.restore(s.masterKey,relay.snapshot(s.masterKey));
  handover.battleOpponentAction(s.masterKey,receipt);
  const [published]=handover.view(s.masterKey,undefined,'player',guest).events;
  assert.equal(published.opponentAction.action.en,'Fire bomb');
  assert.equal(handover.view(s.masterKey,undefined,'player',guest).events.length,1);
});


test('a prepared canonical opponent action stays GM-only across retries, relay handover, and opening the scene',async()=>{
  const profile=getCrowOpponent('warrior-pike-power-10');
  const prepared=room(profile);
  prepared.battleScene.status='paused';
  const action=click(prepared,'pike');
  const opts={digestMap,now:()=>1000,roll:dice(['2d10+3',9,9])};
  assert.equal(await activateBattleOpponentAction(prepared,action,false,{...opts,roll:noRoll}),null);
  const updated=await activateBattleOpponentAction(prepared,action,true,opts);
  assert.equal(updated.battleScene,prepared.battleScene);
  const rows=readRollHistory(JSON.parse(JSON.stringify(updated.rollHistory)));
  const [receipt]=rows;
  assert.equal(receipt.visibility,'gm');
  assert.equal(receipt.author,undefined);
  assert.equal(receipt.verifiedAuthor,undefined);
  assert.match(receipt.opponentAction.effect.en,/Damage: 20/);
  assert.equal(receipt.rolls.length,1);
  assert.equal(readRollHistory([{...receipt,author:'a'.repeat(64)}]),null);
  const reopened={...updated,rollHistory:rows,battleScene:{...updated.battleScene,status:'active',revision:20}};
  assert.equal(await activateBattleOpponentAction(reopened,action,true,{...opts,roll:noRoll}),reopened);
  assert.equal(rollHistoryPage(rows,null,true).rows.length,1);
  assert.deepEqual(rollHistoryPage(rows,null,false,{author:'a'.repeat(64),verifiedAuthor:'b'.repeat(64)}).rows,[]);
  const relay=createChatRelay({now:()=>1000,periodic:false});
  const guest=crypto.randomUUID();
  relay.profile(prepared.masterKey,'player',guest);
  relay.battleOpponentAction(prepared.masterKey,receipt);
  assert.equal(relay.view(prepared.masterKey,undefined,'master').events[0].visibility,'gm');
  assert.equal(relay.view(prepared.masterKey,undefined,'player',guest).events.length,0);
  const restarted=createChatRelay({now:()=>1000,periodic:false});
  restarted.restore(prepared.masterKey,relay.snapshot(prepared.masterKey));
  restarted.battleOpponentAction(prepared.masterKey,receipt);
  assert.equal(restarted.view(prepared.masterKey,undefined,'master').events.length,1);
  assert.equal(restarted.view(prepared.masterKey,undefined,'player',guest).events.length,0);
  const afterOpen=await activateBattleOpponentAction(reopened,click(reopened,'pike'),true,{...opts,roll:dice(['2d10+3',9,9])});
  restarted.battleOpponentAction(prepared.masterKey,afterOpen.rollHistory.at(-1));
  assert.equal(restarted.view(prepared.masterKey,undefined,'master').events.length,2);
  assert.equal(restarted.view(prepared.masterKey,undefined,'player',guest).events.length,1);
  const custom=room(profile,{profileId:undefined,actions:[{id:'pike',kind:'fixed',name:'Custom'}]});
  custom.battleScene.status='paused';
  const narrated=await activateBattleOpponentAction(custom,click(custom,'pike'),true,{...opts,roll:noRoll});
  assert.equal(narrated.rollHistory[0].visibility,'gm');
  assert.deepEqual(narrated.rollHistory[0].rolls,[]);
});

test('all canonical printed ranges localize without silently dropping geometry, multiple targets or unlimited',()=>{
  const ranges=listCrowOpponents().flatMap(p=>p.actions.map(a=>a.range)).filter(Boolean);
  for(const source of ranges){
    const range=crowOpponentRange(source);
    assert.equal(range.en,source.trim());
    assert.ok(!/melee|ranged|tar\b|targets|unlimited|cube|square/i.test(range.ru),range.ru);
    assert.deepEqual(range.ru.match(/\d+/g),source.match(/\d+/g));
  }
  assert.equal(crowOpponentRange('ranged unlimited').ru,'дальняя без ограничения');
  assert.equal(crowOpponentRange(undefined),undefined);
});

test('owned pet command uses owner Mind, not animal stats, with guest authority',async()=>{
 const profile=getCrowOpponent('horse-riding'),petId=crypto.randomUUID(),heroId=crypto.randomUUID(),playerId=crypto.randomUUID(),token='a'.repeat(64);
 const scene=room(profile,{petId});
 scene.heroCards=[{id:heroId,name:'Rider',crow:{edition:'PT3',version:1,mind:2}}];
 scene.roster={pets:[{id:petId,type:'riding-horse',heroId,label:'Moss',stamina:13}]};
 scene.heroAccess={players:[{id:playerId,digest:await digestMap(token)}],assignments:{[heroId]:[playerId]}};
 const normal=await activateBattleOpponentAction(scene,click(scene,'pet-command'),false,{digestMap,heroAccessToken:token,roll:noRoll});
 assert.match(normal.rollHistory[0].opponentAction.effect.en,/one maneuver and one action/);
 assert.equal(normal.rollHistory[0].opponentAction.role,'player');
 const dangerous=await activateBattleOpponentAction(scene,click(scene,'pet-command-test'),false,{digestMap,heroAccessToken:token,roll:dice(['2d10+2',5,5])});
 assert.equal(dangerous.rollHistory[0].opponentAction.tier,2);
 assert.match(dangerous.rollHistory[0].opponentAction.effect.en,/then becomes weakened/);
 assert.equal(await activateBattleOpponentAction(scene,click(scene,'kick'),false,{digestMap,heroAccessToken:'b'.repeat(64),roll:noRoll}),null);
 scene.heroCards[0].crow.Unconscious=1;
 assert.equal(await activateBattleOpponentAction(scene,click(scene,'pet-command'),false,{digestMap,heroAccessToken:token,roll:noRoll}),null);
});
