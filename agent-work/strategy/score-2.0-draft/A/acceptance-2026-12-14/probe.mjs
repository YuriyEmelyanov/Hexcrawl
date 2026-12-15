// Run from checkout root using node --expose-gc audit/probe.mjs
import {readFileSync as read} from 'node:fs';
import {appendConfirmedRoute,finishRouteExpedition,routeArchivePage,readConfirmedRouteJournal} from '../scripts/vtt-preview/confirmed-route.mjs';
import assert from 'node:assert/strict';
import {createLocalVttRoomService} from '../scripts/vtt-static/room-service.mjs';
import {performance} from 'node:perf_hooks';
const src=read('test/vttStaticRoomService.test.mjs','utf8');
const env=src.slice(src.indexOf('const save ='),src.indexOf("test('PLACE-AC02")).replace(/const save = .*;/,"const save = JSON.parse(readFileSync('test/fixtures/classic-six-regions-seed42.json'));");
const {service,openRoom,memoryRoomStore}=Function('readFileSync','createLocalVttRoomService','assert',env+src.slice(src.indexOf('async function openRoom'),src.indexOf("test('local VTT stages"))+';return {service,openRoom,memoryRoomStore}')(read,createLocalVttRoomService,assert);
const uuid=()=>crypto.randomUUID();
const samples={};
function timed(label,fn){const t=performance.now(),value=fn();(samples[label]??=[]).push(performance.now()-t);return value}
let journal; const lineage=uuid();
for(let i=0;i<100;i++){
 for(let j=0;j<20;j++)journal=appendConfirmedRoute(journal,lineage,20*i+j+1,[{direction:j%2?3:0,from:{q:j%2,r:0},to:{q:1-j%2,r:0}}]);
 journal=finishRouteExpedition(journal,journal.active.id);
}
const saved=JSON.stringify(journal);
for(let i=0;i<30;i++){
 const j=timed('history',()=>{const copy=JSON.parse(saved);assert.equal(routeArchivePage(copy,null,0).expeditions[0].number,100);return copy});
 assert.equal(routeArchivePage(j,j.archive[0].id,0).turns[0].order,1);
 assert.equal(routeArchivePage(j,j.archive[99].id,10).turns.at(-1).order,2000);
}
const expr=read('src/VttPlaceFields.tsx','utf8').match(/const matches=(cards.filter.*);/)[1];
const search=Function('cards','term','return '+expr);
const cards=Array.from({length:10000},(_,id)=>({id,title:'Village '+String(id).padStart(5,'0'),...(id<1000&&{link:9999-id})}));
for(let i=0;i<10;i++)for(let [query,ids] of [[cards[i].title,[i]],['VILLAGE 0'+i,cards.slice(i*1000,(i+1)*1000).map(c=>c.id)],['Empty'+i,[]]]){
 assert.deepEqual(timed('search',()=>search(cards,query)).map(c=>c.id),ids);
}
const store=memoryRoomStore(),req=service(store),{key}=await openRoom(req);
const view=async(r=req)=> (await r('/state',{key})).json();
const invite=(await view()).playerPath;
const sides=['a','b','c'].map(k=>({invite,heroToken:k.repeat(64)}));
const post=(side,body,r=req,url='/state?view=heroes')=>r(url,{...side,method:'POST',body});
for(const p of sides)assert.equal((await post(p,{kind:'register-hero-player'})).status,200);
const hero=uuid();
assert.equal((await post(sides[1],{kind:'create-player-hero',id:hero,card:{name:'M',description:''}})).status,200);
for(let n=0;n<3;n++){
 const id=uuid(), revision=(await view()).revision;
 assert.equal((await post(sides[0],{kind:'inventory-add',requestId:id,holder:'shared',name:'R',quantity:1,revision})).status,200);
 const cmd=sides.map((p,i)=>({kind:n===1&&i===1?'inventory-transfer':'inventory-spend',requestId:uuid(),holder:hero,entryId:id,quantity:1,revision:revision+1}));
 const replies=await Promise.all(sides.slice(0,n?2:3).map((p,i)=>post(p,cmd[i])));
 const codes=replies.map(r=>r.status);
 assert.deepEqual([...codes].sort(),n?[200,409]:[200,409,409]);
 const won=codes.indexOf(200),fresh=service(store);
 assert.equal((await post(sides[won],cmd[won],fresh)).status,200);
 const after=await view(fresh);
 assert.equal(after.revision,revision+2);
 assert.equal(after.inventory.find(e=>e.id===id).quantity,0);
 console.log('race',n,codes,'balance=0 replay after service restart OK');
}
const before=await view();
const ref=await post(sides[0],{kind:'reference-save-card',revision:before.revision,card:{type:'item',title:'X',id:uuid(),text:'X',public:false}},req,'/state?view=reference');
assert.equal(ref.status,404);
assert.deepEqual((await view()).referenceLibrary,before.referenceLibrary);
assert.equal((await post({invite},{kind:'propose-route',revision:before.revision,route:[0]},req,'/state')).status,200);
const proposed=await view();
assert.equal((await post({invite},{kind:'confirm',revision:proposed.revision},req,'/state')).status,409);
assert.deepEqual((await view()).position,proposed.position);
assert.equal((await view()).revision,proposed.revision);
console.log('reference and move denied, state unchanged');
const attempt={kind:'confirm',revision:proposed.revision};
const update=store.update;
store.update=()=>{throw new DOMException('Full','QuotaExceededError')};
const failed=await post({key},attempt,req,'/state').then(r=>r.status,e=>e.name);
assert.notEqual(failed,200);
store.update=update;
const after=await view(service(store));
assert.deepEqual(after.position,proposed.position);
assert.equal(after.revision,proposed.revision);
console.log('quota:',failed,'old position and revision retained');
for(const [k,v] of Object.entries(samples))console.log(k,JSON.stringify(v),'p95',v.sort((a,b)=>a-b)[28]);
assert.deepEqual(readConfirmedRouteJournal(JSON.parse(saved),{lineageId:lineage,revision:2000}),journal);
const run=async(body,side={key},url='/state')=>{
 const r=await post(side,{...body,revision:(await view()).revision},req,url);
 assert.equal(r.status,200,body.kind+' '+r.status);
};
await run({kind:'confirm'});
await run({kind:'set-time-effect',operation:'add',name:'Beacon',unit:'indefinite'});
const card={id:uuid(),type:'item',title:'Private',text:'Research',public:false};
await run({kind:'reference-save-card',card},{key},'/state?view=reference');
let item=uuid();
await run({kind:'inventory-add',requestId:item,holder:'shared',quantity:1,name:'Token'});
const sender={invite,chatClient:uuid()};
const times=[];
for(let i=0;i<48;i++){
 const start=performance.now();
 await run({kind:'message',text:'m'+i,requestId:uuid()},sender,'/state?view=chat');
 await run({kind:'propose-route',route:[i%2?0:3]},{invite});
 await run({kind:'confirm'});
 await run({kind:'advance-calendar',amount:1,unit:'hours'});
 const next=uuid();
 await run({kind:'inventory-transfer',entryId:item,requestId:next,holder:i%2?'shared':hero,quantity:1},sides[1],'/state?view=heroes');
 item=next;
 const master=await view();
 for(const [index,side] of sides.entries()){
  if(index===2&&[10,11].includes(i)) continue;
  const g=await (await req('/state',side)).json();
  assert.equal(g.revision,master.revision);assert.deepEqual(g.position,master.position);
  const own=await (await req('/state?view=heroes',side)).json();
  assert.equal(own.inventory.find(e=>e.id===item)?.quantity,i%2||index===1?1:undefined);
 }
 times.push(performance.now()-start);
}
console.log('240 actions, 3 readers, two skipped cycles on reader 3, cycle times ms',JSON.stringify(times));
const doc=JSON.parse(read('test/fixtures/classic-six-regions-seed42.json'));
const snap=await (await req('/open?backup=1',{key})).json();
const original=await view();
const restoreTimes=[];
for(let i=0;i<30;i++){
 const dest=service(memoryRoomStore()),start=performance.now();
 const restore=await dest('/open?recover=1',{method:'POST',key,body:{save:doc,snapshot:snap,deferActivation:true}});
 assert.equal(restore.status,200);
 const newKey=(await restore.json()).masterPath.slice('/master#'.length);
 assert.equal((await dest('/activate',{method:'POST',key:newKey})).status,204);
 const copy=await (await dest('/state',{key:newKey})).json();
 for(const k of ['position','calendar','timedEffects','heroCards','heroAssignments','inventory','referenceLibrary'])assert.deepEqual(copy[k],original[k],k);
 assert.equal(copy.lastRouteTurn.order,49);
 assert.equal((await dest('/state',{invite})).status,404);
 assert.notEqual(newKey,key);
 assert.notEqual((await dest('/state',{method:'POST',key,body:{kind:'advance-calendar',amount:1,unit:'hours',revision:copy.revision}})).status,200);
 const res=await dest('/state',{method:'POST',key:newKey,body:{kind:'propose-route',route:[3],revision:copy.revision}});
 assert.equal(res.status,200);
 const ready=await (await dest('/state',{key:newKey})).json();
 assert.equal((await dest('/state',{method:'POST',key:newKey,body:{kind:'confirm',revision:ready.revision}})).status,200);
 restoreTimes.push(performance.now()-start);
}
console.log('restore x30 ms',JSON.stringify(restoreTimes),'p95',restoreTimes.sort((a,b)=>a-b)[28]);
const prior=await view();
const lookup=async side=> (await req('/state?view=heroes',side)).json();
const players=await Promise.all(sides.map(lookup));
for(const cmd of [{kind:'edit-assigned-hero',cardRevision:0,card:{name:'Unauthorized',description:''}},
 {kind:'grant-hero-control',playerId:players[2].player.id}]){
 assert.equal((await post(sides[0],{...cmd,id:hero})).status,409);
 assert.deepEqual((await view()).heroCards,prior.heroCards);assert.deepEqual((await view()).heroAssignments,prior.heroAssignments);
}
const privateItem=uuid();
await run({kind:'inventory-add',requestId:privateItem,holder:hero,quantity:1,name:'Private'});
const prev=await view();
const revoke={kind:'assign-hero',id:hero,playerIds:[players[2].player.id],accessRevision:prev.heroAccessRevision,revision:prev.revision};
const spend={kind:'inventory-spend',requestId:uuid(),quantity:1,entryId:privateItem,revision:prev.revision};
const results=await Promise.all([post({key},revoke,req,'/state'),post(sides[1],spend)]);
const final=await view(),balance=final.inventory.find(e=>e.id===privateItem).quantity;
assert.equal(balance,results[1].ok?0:1);
assert.ok(results[0].ok||results[1].ok);
console.log('reassign vs spend',results.map(r=>r.status),'balance',balance);
if(!results[0].ok)await run({...revoke,revision:final.revision});
assert.equal((await lookup(sides[1])).inventory.some(e=>e.id===privateItem),false);
const oldLink=await view();
await run({kind:'rotate-player-link',expectedPlayerPath:invite});
const updated=await view();
assert.notEqual(updated.playerPath,invite);
const chat='/state?view=chat';
const privateMessage='after-rotation-private 1d17';
const receipt=await post({invite:updated.playerPath,chatClient:uuid()},{kind:'gm-message',text:privateMessage,requestId:uuid()},req,chat);
assert.equal(receipt.status,200);
const forbidden=await req(chat,sender);
assert.equal(forbidden.status,404);
assert.ok(!(await forbidden.text()).includes(privateMessage));
assert.ok((await (await req(chat,{key,chatClient:uuid()})).text()).includes(privateMessage));
console.log('private message only on live master feed; old link 404');
