import assert from 'node:assert/strict';
import {Miniflare} from 'miniflare';
import {readFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const root=resolve(process.argv[2]);
const scriptPath=join(root,'dist/server/index.js');
const app=(await import(pathToFileURL(scriptPath))).default;
const pilot={VTT_LOCAL_PILOT:'1'};
const runtime=new Miniflare({modules:true,scriptPath,compatibilityDate:'2026-07-30',cf:false,
  d1Databases:{DB:'f327ccce-c2e4-47f5-a9eb-0bfbec7c3f61'},bindings:pilot});
const origin='http://localhost';
const post=(peer,path,headers,data)=>peer.fetch(origin+path,{method:'POST',
  headers:{...headers,'content-type':'application/json'},body:JSON.stringify(data)});
try {
  const db=await runtime.getD1Database('DB');
  await db.prepare(await readFile(join(root,'db/migrations/0001_vtt_pilot_rooms.sql'),'utf8')).run();
  const client=await runtime.getWorker();
  const save=JSON.parse(await readFile(join(root,'test/fixtures/classic-six-regions-seed42.json'),'utf8'));
  const input={save,position:{q:0,r:1},routes:[],marks:[],crossingArtworkVersion:3};
  const creation=await post(client,'/open',{origin},input);
  assert.equal(creation.status,200);
  const {masterPath}=await creation.json();
  const master={authorization:'Bearer '+masterPath.split('#')[1]};
  const state=async(headers,expected=200)=>{
    const r=await client.fetch(origin+'/state',{headers}); assert.equal(r.status,expected); return r.json();
  };
  const initial=await state(master);
  const player=path=>({'x-preview-room':path});
  assert.equal((await post(client,'/state',player(initial.playerPath),{kind:'propose',direction:2})).status,200);
  const proposal=await state(master);

  // Arrange a single ordinary game action between the editor's read and write.
  function reopenWithInterleavedCommit(mapData,commit){
    let fired=false;
    let attempted=0;
    const competingDb={prepare(sql){
      const prepared=db.prepare(sql);
      if(!sql.startsWith('UPDATE vtt_rooms'))return prepared;
      return {bind(...args){
        const bound=prepared.bind(...args);
        return {async run(){
          attempted++;
          if(!fired){fired=true;await commit();}
          return bound.run();
        }};
      }};
    }};
    const peer={fetch:(u,init)=>app.fetch(new Request(u,init),{...pilot,DB:competingDb})};
    return post(peer,'/open',{origin,...master},{...input,save:mapData,resume:true}).then(async response=>{
      assert.equal(response.status,200);
      assert.equal((await response.json()).masterPath,masterPath);
      assert.equal(attempted,2);
    });
  }

  const rotated={...save,ui:{...save.ui,isMapRotated:!initial.rotated}};
  await reopenWithInterleavedCommit(rotated,async()=>{
    assert.equal((await post(client,'/state',master,{kind:'confirm',revision:proposal.revision})).status,200);
  });
  const confirmed=await state(master);
  assert.deepEqual(confirmed.position,{q:0,r:0});
  assert.equal(confirmed.proposal,null);
  assert.equal(confirmed.revision,proposal.revision+2);
  assert.equal(confirmed.playerPath,initial.playerPath);
  assert.equal(confirmed.rotated,!initial.rotated);

  assert.equal((await post(client,'/state',player(initial.playerPath),{kind:'propose',direction:5})).status,200);
  const nextProposal=await state(master);
  await reopenWithInterleavedCommit(save,async()=>{
    assert.equal((await post(client,'/state',master,{kind:'rotate-player-link',
      expectedPlayerPath:initial.playerPath})).status,200);
  });
  const final=await state(master);
  assert.equal(final.rotated,initial.rotated);
  assert.equal(final.proposal,5);
  assert.equal(final.revision,nextProposal.revision+2);
  assert.deepEqual(final.position,confirmed.position);
  assert.notEqual(final.playerPath,initial.playerPath);
  assert.equal((await state(player(initial.playerPath),404)).revoked,true);
  const visitor=await state(player(final.playerPath));
  assert.deepEqual(visitor.position,final.position);
  assert.equal(visitor.proposal,5);
  assert.equal(visitor.history,undefined);
  console.log(JSON.stringify({fixture:'classic-six-regions-seed42.json',confirmWhileReopening:'one move stays at 0,0',
    confirmedRevisionIncrement:2,revocationWhileReopening:'old invite stays revoked and new invite opens current position',
    pendingProposalStillVisible:5,retainedPosition:'0,0',reauthenticatedSameRoom:true}));
} finally {await runtime.dispose();}
