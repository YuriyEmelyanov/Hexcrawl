import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const at = path=>pathToFileURL(resolve(path)).href;
const {default:worker}=await import(at('dist/server/index.js'));
const {startPreview}=await import(at('scripts/vtt-preview/server.mjs'));
const editorOrigin='https://editor.example.test';
const start={q:0,r:1};
const save=JSON.parse(await readFile('test/fixtures/classic-six-regions-seed42.json','utf8'));
const input={save,position:start,routes:[],marks:[],pois:[],masterLines:[],crossingArtworkVersion:4};
const addr='https://vtt.example.test';
const json={'content-type':'application/json'};
function caller(request,origin){
 return (path,{method='GET',data,auth,player}={})=>request(path,{
   method,headers:{origin,...(data?json:{}),...(auth?{authorization:'Bearer '+auth}:{}),...(player?{'x-preview-room':player}:{})},
   ...(data?{body:JSON.stringify(data)}:{})
 });
}
async function begin(call,defer=true){
 const open=await call('/open',{method:'POST',data:{...input,deferActivation:defer}});
 assert.equal(open.status,200,'room reservation/creation');
 const data=await open.json();
 const auth=data.masterPath.split('#')[1];
 assert.match(auth,/^[\w-]{32}$/);
 if(defer){
  assert.equal((await call('/open',{method:'HEAD',auth})).status,202);
  assert.equal((await call('/activate',{method:'POST',auth})).status,204);
 }
 assert.equal((await call('/open',{method:'HEAD',auth})).status,204);
 const state=await call('/state',{auth});assert.equal(state.status,200);
 const view=await state.json();
 assert.deepEqual(view.position,start);
 assert.ok(view.playerPath);
 return {auth,player:view.playerPath};
}
async function move(call,first){
 const proposal=await call('/state',{method:'POST',player:first.player,data:{kind:'propose',direction:2}});
 assert.equal(proposal.status,200);
 const revision=(await proposal.json()).view.revision;
 const confirm=await call('/state',{method:'POST',auth:first.auth,data:{kind:'confirm',revision}});
 assert.equal(confirm.status,200);
 assert.deepEqual((await confirm.json()).view.position,{q:0,r:0});
}
async function checkFirst(call,first){
 const guest=await call('/state',{player:first.player});
 assert.equal(guest.status,200);const v=await guest.json();
 assert.deepEqual(v.position,{q:0,r:0});
 assert.equal(v.revision,2);assert.equal(Object.hasOwn(v,'history'),false);
 const master=await call('/state',{auth:first.auth});
 assert.equal(master.status,200);
 const m=await master.json();assert.equal(m.playerPath,first.player);assert.deepEqual(m.position,v.position);
}
async function many(call){
 const first=await begin(call);
 await move(call,first);
 for(let i=1;i<65;i++)await begin(call);
 // After crossing 64, also cover the direct create path while creating
 // separate rooms concurrently.
 await Promise.all([begin(call,false),begin(call,true)]);
 await checkFirst(call,first);
 return first;
}
const sqlite=new DatabaseSync(':memory:');
for(const path of ['drizzle/0001_vtt_pilot_rooms.sql','drizzle/0002_vtt_room_launches.sql'])sqlite.exec(await readFile(path,'utf8'));
const DB={
 prepare(sql){return {bind(...args){const s=sqlite.prepare(sql);return {first:()=>s.get(...args)??null,run:()=>({meta:s.run(...args)})};}};},
 batch(rows){sqlite.exec('BEGIN');try{const r=rows.map(row=>row.run());sqlite.exec('COMMIT');return r;}catch(error){sqlite.exec('ROLLBACK');throw error;}}
};
const temp=await mkdtemp(join(tmpdir(),'hx078-restore-'));
const storagePath=join(temp,'rooms.json');let server;
try{
 const workerCall=caller((p,opts)=>worker.fetch(new Request(addr+p,opts),{DB}),addr);
 const first=await many(workerCall);
 const workerTotal=sqlite.prepare('SELECT count(*) AS count FROM vtt_rooms').get().count;
 assert.equal(workerTotal,67);
 sqlite.prepare('INSERT INTO vtt_room_launches VALUES(?,?,?,?)').run('expired-test','/play/AAAAAAAAAAAAAAAAAAAAAA','{}',Date.now()-1000);
 await begin(workerCall);
 assert.equal(sqlite.prepare('SELECT count(*) AS count FROM vtt_room_launches').get().count,0);
 await checkFirst(workerCall,first);
 server=await startPreview({editorOrigin:()=>editorOrigin,storagePath});
 const before=await many(caller((p,o)=>fetch(server.base+p,o),editorOrigin));
 const previewTotal=(JSON.parse(await readFile(storagePath,'utf8'))).rooms.length;
 assert.equal(previewTotal,67);
 await server.close();server=null;
 server=await startPreview({editorOrigin:()=>editorOrigin,storagePath});
 await checkFirst(caller((p,o)=>fetch(server.base+p,o),editorOrigin),before);
 console.log(JSON.stringify({worker:{rooms_after_concurrent_creates:workerTotal,first_turn_and_link_preserved:true,expired_reservation_pruned:true},preview:{persisted_rooms:previewTotal,first_turn_and_link_preserved_after_restart:true}}));
}finally{
 await server?.close();sqlite.close();await rm(temp,{recursive:true,force:true});
}
