import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {nextRoom} from '../scripts/vtt-preview/room-model.mjs';
import {masterHeroAccess, readStoredHeroAccess} from '../scripts/vtt-preview/hero-access.mjs';
import {getHeroAvatarId} from '../scripts/vtt-preview/hero-identity.mjs';
import {applyHeroCardAction, heroCardBundle, readHeroCardBundle, readStoredHeroCards} from '../src/vttHeroCards.ts';
import {linkWithVttHeroAccess, readVttHeroInvitation} from '../src/vttHeroAccess.ts';

const first = '33333333-3333-4333-8333-333333333333';
const batch = '22222222-2222-4222-8222-222222222222';
const mira = {name:'Мира', description:'Следопыт\nМост выше по реке'};
const ren = {name:'Рен', description:'Проводник'};

test('a personal hero link preserves browser-only room credentials when created and consumed', () => {
  const hostKey = 'a'.repeat(64);
  const token = 'b'.repeat(64);
  const href = 'https://app.hexcrawl.ru/vtt-play.html#room=AbCdEfGhIjKlMnOpQrStUv&host=' + hostKey;
  const personal = new URL(linkWithVttHeroAccess(href, token));
  const consumed = readVttHeroInvitation(personal.hash.slice(1));
  assert.equal(personal.search, '');
  assert.equal(consumed.token, token);
  personal.hash = consumed.remainingHash;
  assert.equal(personal.href, href);

  const legacy = new URL(linkWithVttHeroAccess('https://app.hexcrawl.ru/play/AbCdEfGhIjKlMnOpQrStUv', token));
  assert.deepEqual(readVttHeroInvitation(legacy.hash.slice(1)), {token, remainingHash:''});
});

test('portable hero cards contain only the selected field values', () => {
  const file = heroCardBundle([{...mira,id:first,revision:3,assignment:'private-account'}, ren]);
  assert.deepEqual(file,{schema:'hexcrawl-hero-cards',version:1,cards:[{...mira,avatarId:getHeroAvatarId({id:first})},ren]});
  assert.deepEqual(readHeroCardBundle(file),file);
  assert.equal(readHeroCardBundle({...file,version:2}),null);
  assert.equal(readHeroCardBundle({...file,cards:[mira,{name:' ',description:''}]}),null);
});

test('valid imports are atomic and retryable, with distinct identities and no assignment data', () => {
  const bundle = heroCardBundle([mira,ren]);
  const original = applyHeroCardAction([], {kind:'create-hero',id:first,card:mira});
  assert.equal(applyHeroCardAction(original,{kind:'import-heroes',id:batch,bundle:{...bundle,cards:[mira,{}]}}),null);
  assert.equal(original.length,1);
  const imported = applyHeroCardAction(original,{kind:'import-heroes',id:batch,bundle});
  assert.deepEqual(imported.map(card => card.id),[first,batch + ':0',batch + ':1']);
  assert.equal(imported[1].name,mira.name);
  assert.equal(applyHeroCardAction(imported,{kind:'import-heroes',id:batch,bundle}),imported);
  assert.deepEqual(readStoredHeroCards(JSON.parse(JSON.stringify(imported))),imported);
  assert.equal(readStoredHeroCards([...imported,imported[0]]),null);
});

test('card edits require the version loaded by the editor', () => {
  const original = applyHeroCardAction([], {kind:'create-hero',id:first,card:mira});
  const action = {kind:'edit-hero',id:first,cardRevision:0,card:{...mira,description:'Разведчица'}};
  const accepted = applyHeroCardAction(original, action);
  assert.equal(accepted[0].revision,1);
  assert.equal(applyHeroCardAction(accepted,action),accepted);
  assert.equal(applyHeroCardAction(accepted,{...action,card:ren}),null);
  assert.deepEqual(original[0],{...mira,id:first,revision:0,avatarId:getHeroAvatarId({id:first})});
});

test('hero access has its own revision and preserves conflicts between master tabs', async () => {
  const alena = '55555555-5555-4555-8555-555555555555';
  const boris = '66666666-6666-4666-8666-666666666666';
  const digestMap = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
  const token = '1'.repeat(64);
  const heroCards = [{...mira,id:first,revision:0}];
  const previous = readStoredHeroAccess({
    players:[{id:alena,name:'Алёна',digest:digestMap(token)},{id:boris,name:'Борис',digest:null}],assignments:{[first]:alena}
  },heroCards);
  assert.equal(previous.revision,0,'existing rooms start with an independent revision');
  const before = {state:{revision:7},heroCards,heroAccess:previous};
  const edited = await nextRoom(before,{kind:'edit-assigned-hero',id:first,cardRevision:0,
    card:{...mira,description:'Дозор'}},false,{digestMap,heroAccessToken:token});
  assert.equal(edited.state.revision,8);
  assert.equal(edited.heroAccess.revision,0);
  const assign = {kind:'assign-hero',id:first,playerId:boris,revision:7,accessRevision:0};
  const assigned = await nextRoom(edited,assign,true,{digestMap});
  assert.equal(assigned.heroAccess.assignments[first],boris);
  assert.equal(masterHeroAccess(assigned.heroAccess).heroAccessRevision,1);
  assert.deepEqual(readStoredHeroAccess(assigned.heroAccess,assigned.heroCards),assigned.heroAccess);
  assert.equal(await nextRoom(assigned,{...assign,playerId:null},true,{digestMap}),null);
  assert.equal(await nextRoom(assigned,{kind:'set-hero-access',id:alena,digest:null,accessRevision:0},true,{digestMap}),null);
  const revoked = await nextRoom(assigned,{kind:'set-hero-access',id:alena,digest:null,accessRevision:1},true,{digestMap});
  assert.equal(revoked.heroAccess.players[0].digest,null);
  assert.equal(revoked.heroAccess.revision,2);
  assert.equal(await nextRoom(edited,assign,false,{digestMap}),null);
});
