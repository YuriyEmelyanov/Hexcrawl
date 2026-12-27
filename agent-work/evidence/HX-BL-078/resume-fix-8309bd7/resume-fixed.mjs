import assert from 'node:assert/strict';
import {Miniflare} from 'miniflare';
import {readFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const root = resolve(process.argv[2]);
const scriptPath = join(root,'dist/server/index.js');
const service = (await import(pathToFileURL(scriptPath))).default;
const runtime = new Miniflare({
  modules:true, scriptPath, compatibilityDate:'2026-07-30', cf:false,
  d1Databases:{DB:'ba782cf5-0da4-47ed-b98e-34ebcf47700f'}, bindings:{VTT_LOCAL_PILOT:'1'}
});
const origin='http://127.0.0.1';
const post = (participant, path, headers, data) => participant.fetch(origin+path,{
  method:'POST', headers:{...headers,'content-type':'application/json'}, body:JSON.stringify(data)
});
try {
  const db=await runtime.getD1Database('DB');
  const peer=await runtime.getWorker();
  await db.prepare(await readFile(join(root,'db/migrations/0001_vtt_pilot_rooms.sql'),'utf8')).run();
  const save=JSON.parse(await readFile(join(root,'test/fixtures/classic-six-regions-seed42.json'),'utf8'));
  const inputs={save,position:{q:0,r:1},routes:[],marks:[],crossingArtworkVersion:3};
  const start=await post(peer,'/open',{origin},inputs);
  assert.equal(start.status,200);
  const {masterPath}=await start.json();
  const master={authorization:'Bearer '+masterPath.split('#')[1]};
  const view=async()=>(await peer.fetch(origin+'/state',{headers:master})).json();
  const before=await view();

  let reachedWrite, releaseWrite;
  const pending=new Promise(resolve=>{reachedWrite=resolve;});
  const released=new Promise(resolve=>{releaseWrite=resolve;});
  // Pause the existing resume's commit. The second Worker still uses real D1.
  const controlledDb={prepare(sql){
    const statement=db.prepare(sql);
    if(!sql.startsWith('UPDATE vtt_rooms')) return statement;
    return {bind(...parameters){
      const bound=statement.bind(...parameters);
      return {async run(){
        reachedWrite();
        await released;
        return bound.run();
      }};
    }};
  }};
  const rotated={...save,ui:{...save.ui,isMapRotated:!before.rotated}};
  const resumeInputs={...inputs,save:rotated,resume:true};
  const opening=post({fetch:(url, options)=>service.fetch(new Request(url,options),{
    DB:controlledDb,VTT_LOCAL_PILOT:'1'
  })},'/open',{origin,...master},resumeInputs);
  const first=await Promise.race([pending.then(()=>({pending:true})),opening.then(r=>({status:r.status}))]);
  assert.deepEqual(first,{pending:true});
  try {
    const response=await post(peer,'/state',{'x-preview-room':before.playerPath},{kind:'propose',direction:2});
    assert.equal(response.status,200);
  } finally {
    releaseWrite();
  }
  const reopened = await opening;
  assert.equal(reopened.status,200);
  assert.equal((await reopened.json()).masterPath,masterPath);
  const restored = await view();
  assert.equal(restored.playerPath,before.playerPath);
  assert.equal(restored.proposal,2);
  assert.equal(restored.rotated,!before.rotated);
  assert.deepEqual(restored.position,before.position);
  assert.equal(restored.revision,before.revision+2);

  let competed = 0;
  const busyDb = {prepare(sql){
    const statement = db.prepare(sql);
    if(!sql.startsWith('UPDATE vtt_rooms')) return statement;
    return {bind(...parameters){
      const bound = statement.bind(...parameters);
      return {async run(){
        const proposal = await post(peer,'/state',{'x-preview-room':before.playerPath},
          {kind:'propose',direction:competed++ % 2});
        assert.equal(proposal.status,200);
        return bound.run();
      }};
    }};
  }};
  const busy = await post({fetch:(url, request)=>service.fetch(new Request(url,request),{
    DB:busyDb,VTT_LOCAL_PILOT:'1'
  })},'/open',{origin,...master},{...inputs,resume:true});
  assert.equal(busy.status,409);
  assert.deepEqual(await busy.json(),{code:'room-changed',error:'Room changed'});
  assert.equal(competed,3);
  const afterBusy = await view();
  assert.equal(afterBusy.playerPath,before.playerPath);
  assert.equal(afterBusy.rotated,!before.rotated);
  assert.deepEqual(afterBusy.position,before.position);
  assert.equal(afterBusy.revision,restored.revision+3);
  const afterBusyRetry = await post(peer,'/open',{origin,...master},{...inputs,resume:true});
  assert.equal(afterBusyRetry.status,200);
  assert.equal((await afterBusyRetry.json()).masterPath,masterPath);
  const afterRetry = await view();
  assert.equal(afterRetry.proposal,afterBusy.proposal);
  assert.equal(afterRetry.rotated,before.rotated);
  assert.equal(afterRetry.playerPath,before.playerPath);

  const different = structuredClone(save);
  different.map.regions[0].name = 'Changed region name';
  const mismatch = await post(peer,'/open',{origin,...master},{...inputs,save:different,resume:true});
  assert.equal(mismatch.status,409);
  assert.equal((await mismatch.json()).code,'different-map');
  assert.deepEqual(await view(),afterRetry);

  console.log(JSON.stringify({sameMap:true,rotationChange:true,simultaneousProposalPreserved:true,
    reopenedStatus:200,sameMasterKey:true,samePlayerInvite:true,samePosition:true,
    sustainedContention:{status:409,code:'room-changed',competingWrites:competed,retryStatus:200},
    realMapMismatch:{status:409,code:'different-map'}}));
} finally {
  await runtime.dispose();
}
