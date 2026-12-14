// From checkout root run node audit/stock.mjs
import {readFileSync as read} from 'node:fs';
import {appendConfirmedRoute,finishRouteExpedition,routeArchivePage,readConfirmedRouteJournal} from '../scripts/vtt-preview/confirmed-route.mjs';
import assert from 'node:assert/strict';
import {createLocalVttRoomService} from '../scripts/vtt-static/room-service.mjs';
import {performance} from 'node:perf_hooks';
const src=read('test/vttStaticRoomService.test.mjs','utf8');
const env=src.slice(src.indexOf('const save ='),src.indexOf("test('PLACE-AC02")).replace(/const save = .*;/,"const save = JSON.parse(readFileSync('test/fixtures/classic-six-regions-seed42.json'));");
const {service,openRoom,memoryRoomStore}=Function('readFileSync','createLocalVttRoomService','assert',env+src.slice(src.indexOf('async function openRoom'),src.indexOf("test('local VTT stages"))+';return {service,openRoom,memoryRoomStore}')(read,createLocalVttRoomService,assert);
const uuid=()=>crypto.randomUUID();
const store=memoryRoomStore(),req=service(store),{key}=await openRoom(req);
const view=async(r=req)=> (await r('/state',{key})).json();
const invite=(await view()).playerPath;
const sides=['a','b','c'].map(k=>({invite,heroToken:k.repeat(64)}));
const post=(side,body,r=req,url='/state?view=heroes')=>r(url,{...side,method:'POST',body});
for(const p of sides)assert.equal((await post(p,{kind:'register-hero-player'})).status,200);
const a=uuid(),b=uuid(),x=uuid(),y=uuid();
async function act(o){const r=await post(sides[0],{revision:(await view()).revision,...o});assert.equal(r.status,200)}
for(const id of [a,b])await act({kind:'create-player-hero',id,card:{name:id.slice(0,6),description:''}});
await act({kind:'inventory-add',requestId:x,holder:'shared',name:'Food',quantity:3});
await act({kind:'inventory-transfer',requestId:y,entryId:x,holder:b,quantity:2});
const spend={kind:'inventory-spend',requestId:uuid(),entryId:y,quantity:1,revision:(await view()).revision};
await act(spend);await act(spend);
const v=await view(service(store));
assert.ok([a,b].every(id=>v.heroCards.some(c=>c.id===id)));
for(const [id,holder] of [[x,'shared'],[y,b]])assert.ok(v.inventory.some(r=>r.id===id&&r.quantity===1&&r.holder===holder));
console.log('OK',Object.keys(v).filter(k=>k.includes('hero')));
for(const mode of ['remembered','current']){
 const revision=(await view()).revision;
 assert.equal((await post({key},{kind:'set-visibility-mode',mode,revision},req,'/state')).status,200);
 for(const p of sides){const guest=await (await req('/state',p)).json();assert.equal(guest.visibilityMode,mode);assert.equal(guest.revision,revision+1)}
}
console.log('all guest views ok');
const start=await view();
assert.equal((await post(sides[1],{kind:'propose',direction:2,revision:start.revision},req,'/state')).status,200);
assert.equal((await post({key},{kind:'cancel',revision:(await view()).revision},req,'/state')).status,200);
const end=await view();
assert.deepEqual(start.position,end.position);assert.equal(end.proposal,null);
assert.deepEqual(start.history,end.history);
console.log('cancel ok',start.position);
