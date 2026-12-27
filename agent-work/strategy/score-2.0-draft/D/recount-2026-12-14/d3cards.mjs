import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {candidateRoom, confirmedMasterBackup, withNotesRoomId} from '../scripts/vtt-preview/room-model.mjs';
import {createChatRelay} from '../scripts/vtt-static/chat-relay.mjs';
import {createLocalVttRoomService} from '../scripts/vtt-static/room-service.mjs';

const save = JSON.parse(readFileSync(new URL('./fixtures/classic-six-regions-seed42.json', import.meta.url), 'utf8'));
const position = {q:0, r:1};
const openInput = {save, position, routes:[], marks:[], pois:[]};
const poiPaths = new Set();
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function memoryRoomStore() {
  const records = new Map();
  let writeId = 0;
  const row = snapshot => ({...snapshot, snapshot, writeId:++writeId});
  return {
    header: key => structuredClone(records.get(key)),
    master: key => structuredClone(records.get(key)),
    guest: playerPath => structuredClone([...records.values()].find(record => record.playerPath === playerPath)),
    revoked: retired => [...records.values()].some(record => record.retiredPlayerKeys.includes(retired)),
    create(snapshot) { records.set(snapshot.masterKey, structuredClone(row(snapshot))); },
    update(previous, next) {
      if (records.get(previous.masterKey)?.writeId !== previous.writeId) return false;
      if (next) records.set(next.masterKey, structuredClone(row(next)));
      else records.delete(previous.masterKey);
      return true;
    }
  };
}

function service(store, chat) {
  const authority = createLocalVttRoomService({store, poiPaths, chat,
    makePlayerUrl: async path => 'https://test.example/vtt-play.html#room=' + path.slice(6)});
  const request = (path, {method = 'GET', key, invite, body, after, heroToken, chatClient} = {}) => authority.request(new Request('https://test.example' + path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: {...(key && {authorization:'Bearer ' + key}), ...(invite && {'x-preview-room':invite}),
      ...(after !== undefined && {'x-vtt-travel-after':String(after)}), ...(heroToken && {'x-vtt-hero-access':heroToken}),
      ...(chatClient && {'x-vtt-chat-client':chatClient})}
  }));
  return Object.assign(request, {clearChat:authority.clearChat});
}

async function openRoom(request, body = openInput) {
  const reply = await request('/open', {method:'POST', body});
  assert.equal(reply.status, 200);
  const result = await reply.json();
  return {...result, key: result.masterPath.slice('/master#'.length)};
}
const examples={
 DND5:'Класс и ячейки заклинаний',PF2:'Уровень и черты',KNAVE2:'Занятые слоты',SD:'Талант и свет',MB:'Рыцарь и обет',
 WWN:'Фокус героя',ROOT:'Амплуа и репутация',OSE:'Класс и спасброски',CAIRN2:'Усталость и инвентарь',PIRATE:'Класс и дурная привычка',
 CROWS:'Предыстория и Effort',SI:'Активы и клятва',AWN:'Происхождение',VAARN:'Происхождение и мутация',BSH:'Происхождение и дары',
 PF1:'Класс и навыки',SWC:'Класс и спасбросок',MAUS:'Состояния и ячейки',SALV:'Пилот и мех',DCC:'Занятие и удача'
}
const result={}
for(const [game,description] of Object.entries(examples)){
 if(!['CROWS','MB','KNAVE2'].includes(game))continue
 const store=memoryRoomStore(),request=service(store)
 const {key}=await openRoom(request)
 const master=()=>request('/state',{key}).then(x=>x.json())
 const access={invite:(await master()).playerPath,heroToken:'1'.repeat(64)}
 const action=body=>request('/state?view=heroes',{...access,method:'POST',body})
 assert.equal((await action({kind:'register-hero-player'})).status,200)
 const id=crypto.randomUUID(),card={name:game+' Mira',description}
 assert.equal((await action({kind:'create-player-hero',id,card})).status,200)
 const name='Запас '+game
 assert.equal((await request('/state',{key,method:'POST',body:{kind:'inventory-add',requestId:crypto.randomUUID(),holder:id,name,quantity:2,revision:(await master()).revision}})).status,200)
 const reopened=await (await service(store)('/state?view=heroes',access)).json()
 assert.equal(reopened.cards[0].name,card.name)
 assert.equal(reopened.cards[0].description,description)
 assert.equal(reopened.inventory[0].name,name)
 assert.equal(reopened.inventory[0].quantity,2)
 result[game]={description,fields:Object.keys(reopened.cards[0]).sort(),quantity:reopened.inventory[0].quantity}
}
console.log(JSON.stringify(result,null,2))
