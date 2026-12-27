import {createHash} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import assert from 'node:assert/strict';
import test from 'node:test';
import {getHeroAvatarId} from '../scripts/vtt-preview/hero-identity.mjs';
import {listCrowOpponents} from '../scripts/vtt-preview/crow-opponents-catalog.mjs';
import {battleSceneAsset,changeBattleScene,projectBattleScene,battleHeroActionVisibility,readBattleScene,reconcileBattlePetRoster} from '../scripts/vtt-preview/battle-scene.mjs';
import {candidateRoom,confirmedMasterBackup,confirmedRoomSnapshot,recoverMasterBackup,restoreRoom,roomView,serialiseRoom} from '../scripts/vtt-preview/room-model.mjs';
import {createLocalVttRoomService} from '../scripts/vtt-static/room-service.mjs';

const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const ownerToken='a'.repeat(64),wrongToken='b'.repeat(64);
const ownerId='d80268c5-bc00-47a6-9ef0-9493240d1365';
const roomKey='c'.repeat(32),invite='/play/'+'d'.repeat(22),heroId='a80268c5-bc00-47a6-9ef0-9493240d1365';
const save={schema:'hexcrawl-map',version:10,counters:{},ui:{generationMode:'classic',isMapRotated:false},
  map:{regions:[{biomeId:'forest',heightLevel:1,hexes:[{q:0,r:0}]}],terrainByHexKey:{},biomeOverrideByHexKey:{}}};
const pathSet=new Set();
function createAsset(width,height) {
  function chunk(type,bytes) {
    const length=Buffer.alloc(4), checksum=Buffer.alloc(4);
    length.writeUInt32BE(bytes.length);
    const inner=Buffer.concat([Buffer.from(type),bytes]);
    let c=0xffffffff;
    for(const n of inner){c^=n;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}
    checksum.writeUInt32BE((c^0xffffffff)>>>0);
    return Buffer.concat([length,inner,checksum]);
  }
  const header=Buffer.alloc(13);
  header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=6;
  const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),
    chunk('IDAT',deflateSync(Buffer.alloc((width*4+1)*height))),chunk('IEND',Buffer.alloc(0))]);
  return {mime:'image/png',width,height,data:png.toString('base64')};
}
const asset=createAsset(80,40);
const create={kind:'battle-create',grid:{columns:8},asset};
const write=(room,action,master=true,heroAccessToken=undefined)=>changeBattleScene(room,{
  sceneId:room.battleScene?.id,revision:room.battleScene?.revision,...action
},master,{digestMap:digest,heroAccessToken});
const testRoom=async () => ({...await candidateRoom({save,position:{q:0,r:0},routes:[],marks:[],pois:[]},digest,pathSet),
  masterKey:roomKey,playerPath:invite,mapDigest:digest(['classic',save.map]),retiredPlayerKeys:[],
  heroCards:[{id:heroId,name:'Лис',description:'',revision:0,avatarId:'hero-01'}],
  heroAccess:{revision:1,players:[{id:ownerId,name:'Юрий',digest:digest(ownerToken)}],assignments:{[heroId]:[ownerId]}}});

test('battle scene authority, current controller, optimistic revision, footprint, and pause/resume',async()=>{
  const base=await testRoom();
  assert.equal(await write(base,create,false,ownerToken),null);
  for(const payload of [{...asset,mime:'image/svg+xml'},{...asset,width:81},{...asset,data:'===='}]) {
    assert.equal(await write(base,{...create,asset:payload}),null);
  }
  let room=await write(base,create);
  assert.deepEqual(room.battleScene.grid,{columns:8,rows:4,cellSize:10,offsetX:0,offsetY:0});
  assert.equal(room.cells,base.cells);assert.equal(room.heroCards,base.heroCards);
  assert.equal(await write(room,{...create,replace:{sceneId:crypto.randomUUID(),revision:0}}),null);
  room=await write(room,{kind:'battle-add-hero',heroId,position:{col:3,row:0}});
  const hero=room.battleScene.participants[0];
  const add={kind:'battle-add-opponent',name:'Волк',stats:{stamina:5},size:2};
  for(const position of [{col:7,row:1},{col:2,row:0},{col:3,row:-1},{col:0.5,row:0}]) {
    assert.equal(await write(room,{...add,position}),null);
  }
  room=await write(room,{...add,position:{col:0,row:0}});
  const wolf=room.battleScene.participants[1];
  assert.equal(projectBattleScene(room,false,ownerId).participants[0].avatarId,getHeroAvatarId(base.heroCards[0]));
  assert.equal(projectBattleScene(room,false,ownerId).participants[0].canMove,true);
  assert.equal(projectBattleScene(room,false,ownerId).participants[0].heroId,heroId);
  assert.equal(projectBattleScene(room,false,'two').participants[0].heroId,undefined);
  assert.equal(projectBattleScene(room,false).participants[0].heroId,undefined);
  assert.equal(projectBattleScene({...room,heroAccess:{...room.heroAccess,assignments:{}}},false,ownerId).participants[0].heroId,undefined);
  assert.equal(projectBattleScene(room,false,'two').participants[0].canMove,false);
  assert.equal(projectBattleScene(room,false,ownerId).participants[1].stats,undefined);
  assert.equal(projectBattleScene(room,true).participants[1].stats.stamina,5);
  assert.equal(projectBattleScene(room,true).mapAsset.data,undefined);
  const move={kind:'battle-move',id:hero.id,position:{col:5,row:3}};
  assert.equal(await write(room,move,false,wrongToken),null);
  assert.equal(await write({...room,heroAccess:{...room.heroAccess,assignments:{}}},move,false,ownerToken),null);
  assert.equal(await write(room,{...move,id:wolf.id},false,ownerToken),null);
  assert.equal(await write(room,{...move,revision:0},false,ownerToken),null);
  room=await write(room,move,false,ownerToken);
  assert.deepEqual(room.battleScene.participants[0].position,move.position);
  room=await write(room,{kind:'battle-order',order:[wolf.id,hero.id]});
  room=await write(room,{kind:'battle-turn',phase:'turns'});
  room=await write(room,{kind:'battle-turn',next:true});
  room=await write(room,{kind:'battle-turn',next:true});
  assert.equal(room.battleScene.round,2);assert.equal(room.battleScene.activeParticipantId,wolf.id);
  const before=room.battleScene;
  room=await write(room,{kind:'battle-pause'});
  assert.equal(projectBattleScene(room,false,ownerId),undefined);
  assert.equal(battleSceneAsset(room,false,before.mapAsset.id),undefined);
  assert.equal(await write(room,move,false,ownerToken),null);
  room=await write(room,{kind:'battle-open'});
  assert.deepEqual(room.battleScene,{...before,revision:before.revision+2});
  const replacement=await write(room,{...create,replace:{sceneId:before.id,revision:room.battleScene.revision}});
  assert.equal(replacement.battleScene.id,before.id);
  assert.deepEqual(replacement.battleScene.participants,before.participants);
  assert.equal(battleSceneAsset(replacement,true,before.mapAsset.id),undefined);
});

test('scene and protected raster round-trip room snapshots and private master backups only',async()=>{
  let room=await write(await testRoom(),create);
  room=await write(room,{kind:'battle-pause'});
  assert.deepEqual(restoreRoom(serialiseRoom(room),pathSet).battleScene,room.battleScene);
  assert.equal(confirmedRoomSnapshot(room).battleScene,undefined);
  assert.equal(confirmedRoomSnapshot(room).recovery,undefined);
  const saved=await confirmedMasterBackup(room,digest);
  const restored=await recoverMasterBackup(roomKey,{snapshot:saved,save:room.authorSave},digest,pathSet);
  assert.deepEqual(restored.battleScene,room.battleScene);
});

test('static room asset GET requires live room link, active scene and exact asset ID',async()=>{
  const room=await write(await testRoom(),create);
  let row={...room,snapshot:serialiseRoom(room),writeId:0};
  const store={master:key=>key===roomKey?row:undefined,guest:path=>path===row.playerPath?row:undefined,revoked:retired=>row.retiredPlayerKeys.includes(retired),
    update:(previous,next)=>{if(previous.writeId!==row.writeId)return false;row={...next,snapshot:next,writeId:row.writeId+1};return true;}};
  const authority=createLocalVttRoomService({store,poiPaths:pathSet});
  const rq=(query,headers={},data)=>authority.request(new Request('https://battle.example/state'+query,{
    headers,method:data?'POST':'GET',body:data?JSON.stringify(data):undefined}));
  const guest={'x-preview-room':invite,'x-vtt-hero-access':ownerToken};
  const master={authorization:'Bearer '+roomKey};
  const query='?view=battle-scene-asset&asset='+room.battleScene.mapAsset.id;
  assert.equal((await rq(query)).status,404);
  assert.equal((await rq(query+'x',guest)).status,404);
  // Shared raster access is scoped to the live room invitation, not hero access.
  const image=await rq(query,{'x-preview-room':invite});
  assert.equal(image.headers.get('content-type'),asset.mime);
  assert.equal(Buffer.from(await image.arrayBuffer()).toString('base64'),asset.data);
  const view=await rq('',guest);
  assert.equal((await view.json()).battleScene.mapAsset.data,undefined);
  const anno={kind:'battle-mark-add',sceneId:room.battleScene.id,revision:0,mark:{kind:'text',x:1,y:1,text:'Trap'}};
  assert.equal((await rq('?view=heroes',guest,anno)).status,404);
  assert.equal((await rq('?view=battle-scene',{...guest,'x-vtt-hero-access':wrongToken},anno)).status,409);
  const marked=await rq('?view=battle-scene',guest,anno);
  assert.equal(marked.status,200);
  assert.equal((await marked.json()).view.battleScene.marks[0].text,'Trap');
  const pause={kind:'battle-pause',sceneId:room.battleScene.id,revision:1};
  assert.equal((await rq('?view=battle-scene-upload',guest,create)).status,404);
  assert.equal((await rq('?view=battle-scene',guest,pause)).status,404);
  assert.equal((await rq('?view=battle-scene',master,pause)).status,200);
  assert.equal((await rq(query,guest)).status,404);
  assert.equal((await rq(query,master)).status,200);
  assert.equal((await rq(query,{'x-preview-room':invite})).status,404);
  const reopen={kind:'battle-open',sceneId:room.battleScene.id,revision:2};
  assert.equal((await rq('?view=battle-scene',master,reopen)).status,200);
  const rotated=await rq('',master,{kind:'rotate-player-link',expectedPlayerPath:invite});
  assert.equal(rotated.status,200);
  const nextPath=(await rotated.json()).view.playerPath;
  assert.notEqual(nextPath,invite);
  assert.equal((await rq(query,guest)).status,404,'rotated invite does not return asset even with old hero access');
  const nextImage=await rq(query,{'x-preview-room':nextPath});
  assert.equal(nextImage.status,200);
  assert.equal(Buffer.from(await nextImage.arrayBuffer()).toString('base64'),asset.data);
  assert.equal((await rq('',master,{kind:'close-player-access',expectedPlayerPath:nextPath})).status,200);
  assert.equal((await rq(query,{'x-preview-room':nextPath})).status,404);
  const restored=await rq('',master,{kind:'rotate-player-link',expectedPlayerPath:null});
  assert.equal(restored.status,200);
  const restoredPath=(await restored.json()).view.playerPath;
  const restoredImage=await rq(query,{'x-preview-room':restoredPath});
  assert.equal(restoredImage.status,200);
  assert.equal(Buffer.from(await restoredImage.arrayBuffer()).toString('base64'),asset.data);
  assert.equal((await rq(query,{'x-preview-room':nextPath})).status,404,'closed invite never revives with replacement link');
});

test('battle marks preserve author palette, only owner or GM can remove; paused scene and raster bounds are enforced',async()=>{
  const base=await testRoom();
  const otherId='f80268c5-bc00-47a6-9ef0-9493240d1365';
  base.heroAccess.players.push({id:otherId,name:'Other',digest:digest(wrongToken)});
  let room=await write(base,create);
  assert.equal(projectBattleScene(room,false).canAnnotate,false);
  assert.equal(projectBattleScene(room,false,ownerId).canAnnotate,true);
  const mark={kind:'stroke',points:[{x:0,y:0},{x:19.25,y:2.6}],author:'master',color:'#f00'};
  const add={kind:'battle-mark-add',mark};
  assert.equal(await write(room,add,false),null);
  for(const bad of [{...mark,points:[{x:1,y:1},{x:81,y:0}]},{kind:'text',x:0,y:0,text:'g'.repeat(161)},
    {kind:'text',x:0,y:0,text:'x\ny'},{kind:'text',x:-1,y:0,text:'x'},{...mark,points:[{x:1,y:1},{x:1,y:1}]}]) {
    assert.equal(await write(room,{...add,mark:bad},false,ownerToken),null);
  }
  room=await write(room,add,false,ownerToken);
  const saved=room.battleScene.marks[0];
  const remove={kind:'battle-mark-remove',id:saved.id};
  assert.equal(saved.author,ownerId);
  assert.equal(saved.color,'#ff947b');
  assert.equal(saved.authorName,'Юрий');
  assert.deepEqual(saved.points,[{x:0,y:0},{x:19.3,y:2.6}]);
  assert.equal(await write(room,remove,false,wrongToken),null);
  assert.equal(projectBattleScene(room,false,ownerId).marks[0].canDelete,true);
  assert.equal(projectBattleScene(room,false,otherId).marks[0].canDelete,false);
  assert.equal(projectBattleScene(room,false,otherId).marks[0].author,undefined);
  assert.equal((await write(room,remove,false,ownerToken)).battleScene.marks.length,0);
  assert.equal((await write(room,remove)).battleScene.marks.length,0);
  const note={kind:'text',x:1,y:3,text:'Колонна'};
  const priorRevision=room.battleScene.revision-1;
  room=await write(room,{...add,mark:note,revision:priorRevision});
  assert.equal((await write(room,{...remove,id:room.battleScene.marks[1].id})).battleScene.marks.length,1);
  room=await write(room,{kind:'battle-pause'});
  assert.equal(await write(room,add,false,ownerToken),null);
  assert.deepEqual(restoreRoom(serialiseRoom(room),pathSet).battleScene.marks,room.battleScene.marks);
  const backup=await confirmedMasterBackup(room,digest);
  const recovered=await recoverMasterBackup(roomKey,{snapshot:backup,save:room.authorSave},digest,pathSet);
  assert.deepEqual(recovered.battleScene.marks,room.battleScene.marks);
});

test('all 117 sourced Crows profiles persist canonical actions, traits, stats and tokens; only GM sees private data', async()=>{
  const base=await testRoom();
  const crowsSave={...save,ui:{...save.ui,crowsEnabled:true}};
  const crows={...base,...await candidateRoom({save:crowsSave,position:{q:0,r:0},routes:[],marks:[],pois:[]},digest,pathSet),
    mapDigest:digest(['crows',crowsSave.map])};
  const profiles=listCrowOpponents();
  assert.equal(profiles.length,117);
  assert.equal(new Set(profiles.map(profile=>profile.id)).size,117);
  let room=await write(crows,create);
  for(const profile of profiles){
    const imported=await write(room,{kind:'battle-add-opponent',profileId:profile.id,name:'Forged',size:8,position:{col:0,row:0},
      stats:{stamina:99999},actions:[{id:'forged'}]});
    assert.ok(imported,profile.id);
    room=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(imported))),pathSet);
    const gm=projectBattleScene(room,true).participants[0];
    const guest=projectBattleScene(room,false,ownerId).participants[0];
    assert.equal(gm.profileId,profile.id);
    assert.deepEqual(gm.nameI18n,profile.name);
    assert.equal(gm.size,profile.size);
    assert.equal(gm.token,profile.token);
    assert.deepEqual(gm.actions,profile.actions);
    assert.deepEqual(gm.traits,profile.traits??[]);
    assert.deepEqual(gm.source,profile.source);
    assert.equal(gm.stats.stamina,profile.stamina);
    assert.equal(gm.stats.ad,profile.ad);
    for(const prop of ['profileId','stats','actions','traits','source','sizeClass','category']) assert.equal(guest[prop],undefined,profile.id+':'+prop);
    assert.equal(guest.token,profile.token);
    const {stamina,...stats}=gm.stats;
    const updated=await write(room,{kind:'battle-update-opponent',id:gm.id,changes:{stats:{...stats,stamina:(stamina??0)+1}}});
    const recovered=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(updated))),pathSet);
    const edited=projectBattleScene(recovered,true).participants[0];
    assert.equal(edited.stats.stamina,(stamina??0)+1,profile.id);
    assert.deepEqual(edited.actions,profile.actions);
    assert.deepEqual(edited.traits,profile.traits??[]);
    room=await write(recovered,{kind:'battle-remove',id:gm.id});
  }
});

test('blank battle uses exact party hex artwork color, dimensions, and no persisted or served image',async()=>{
  const base=await testRoom();
  const cell=base.cells.get('0,0');
  base.cells=new Map(base.cells).set('0,0',{...cell,biome:'open_hills'});
  const request={kind:'battle-create',blank:{columns:13,rows:7,color:'#ff0000'}};
  assert.equal(await write(base,request,false,ownerToken),null);
  for(const rows of [0,161,0.5,'7']) assert.equal(await write(base,{...request,blank:{columns:13,rows}}),null);
  assert.equal(await write(base,{...request,asset}),null);
  let rejection;
  assert.equal(await changeBattleScene({...base,state:{...base.state,position:null}},request,true,{rejected:code=>{rejection=code;}}),null);
  assert.equal(rejection,'battle-no-party-hex');
  let room=await write(base,request);
  assert.deepEqual(room.battleScene.grid,{columns:13,rows:7,cellSize:24,offsetX:0,offsetY:0});
  assert.deepEqual(room.battleScene.mapAsset,{kind:'blank',id:room.battleScene.mapAsset.id,width:312,height:168,color:'#B49C62'});
  assert.equal(battleSceneAsset(room,true,room.battleScene.mapAsset.id),undefined);
  assert.deepEqual(projectBattleScene(room,false).mapAsset,room.battleScene.mapAsset);
  room=await write(room,{kind:'battle-add-hero',heroId,position:{col:12,row:6}});
  assert.equal(await write(room,{kind:'battle-grid',grid:{columns:2,rows:3}}),null);
  const mark={kind:'text',x:312,y:168,text:'K'};
  room=await write(room,{kind:'battle-mark-add',mark});
  assert.equal(room.battleScene.marks[0].text,'K');
  room=await write(room,{kind:'battle-pause'});
  const recovered=await recoverMasterBackup(roomKey,{snapshot:await confirmedMasterBackup(room,digest),save:room.authorSave},digest,pathSet);
  assert.deepEqual(recovered.battleScene,room.battleScene);
});

test('named encounters at the same or another hex are isolated, private until opened, and restore from private backup',async()=>{
  const base=await testRoom();
  const camp={q:0,r:0},bridge={q:1,r:0};
  const enlarged={...save,map:{...save.map,regions:[{...save.map.regions[0],hexes:[camp,bridge]}]}};
  const expanded=await candidateRoom({save:enlarged,position:camp,routes:[],marks:[],pois:[]},digest,pathSet);
  let room={...base,...expanded,mapDigest:digest(['classic',enlarged.map])};
  room=await write(room,{...create,name:'Ambush',hex:camp});
  const first=room.battleScene.id;
  const firstAsset=room.battleScene.mapAsset.id;
  room=await write(room,{kind:'battle-add-opponent',name:'Reserve',stats:{stamina:5}});
  const reserve=room.battleScene.participants[0].id;
  room=await write(room,{kind:'battle-turn',phase:'turns'});
  assert.equal(projectBattleScene(room,false).participants.length,0);
  assert.deepEqual(projectBattleScene(room,false).order,[]);
  assert.equal(projectBattleScene(room,false).activeParticipantId,null);
  assert.equal(projectBattleScene(room,true).activeParticipantId,reserve);
  const markRequest={kind:'battle-mark-add',mark:{kind:'text',x:10,y:10,text:'First encounter'}};
  room=await write(room,markRequest);
  room=await write(room,{...create,name:'Second fight',hex:camp});
  const second=room.battleScene.id;
  assert.notEqual(first,second);
  assert.equal(room.battleSceneArchive[first].status,'paused');
  assert.equal(room.battleSceneArchive[first].marks[0].text,'First encounter');
  const secondView=roomView(room,false);
  assert.equal(secondView.battleSceneIndex,undefined);
  assert.equal(secondView.battleScene.name,'Second fight');
  assert.equal(battleSceneAsset(room,false,firstAsset),undefined);
  assert.equal(battleSceneAsset(room,true,firstAsset),undefined);
  room=await write(room,{kind:'battle-create',blank:{columns:12,rows:8},name:'Bridge defense',hex:bridge});
  const third=room.battleScene.id;
  assert.deepEqual(room.state.position,camp);
  assert.equal(room.battleScene.status,'paused');
  assert.equal(roomView(room,false).battleScene,undefined);
  assert.equal(roomView(room,true).battleSceneIndex.length,3);
  assert.equal(await write(room,{kind:'battle-load',id:first,hex:bridge}),null);
  assert.equal(await write(room,{kind:'battle-load',id:first,hex:camp,revision:99}),null);
  assert.equal(await write(room,{kind:'battle-load',id:first,hex:camp},false,ownerToken),null);
  room=await write(room,{kind:'battle-add-hero',heroId,position:{col:2,row:2}});
  assert.equal(projectBattleScene(room,true).participants.length,1);
  room=await write(room,{kind:'battle-rename',sceneId:second,revision:room.battleSceneArchive[second].revision,name:'Retreat'});
  assert.equal(room.battleSceneArchive[second].name,'Retreat');
  room=await write(room,{kind:'battle-load',id:first,hex:camp});
  assert.equal(room.battleScene.id,first);
  assert.equal(room.battleScene.status,'paused');
  assert.equal(room.battleScene.activeParticipantId,reserve);
  assert.equal(room.battleSceneArchive[third].participants.length,1);
  assert.equal(battleSceneAsset(room,true,firstAsset).mime,asset.mime);
  assert.equal(battleSceneAsset(room,false,firstAsset),undefined);
  room=await write(room,{kind:'battle-open'});
  room=await write(room,{kind:'battle-move',id:reserve,position:{col:2,row:1}});
  assert.equal(projectBattleScene(room,false).participants[0].id,reserve);
  assert.deepEqual(projectBattleScene(room,false).order,[reserve]);
  assert.equal(projectBattleScene(room,false).activeParticipantId,reserve);
  assert.equal(battleSceneAsset(room,false,firstAsset).mime,asset.mime);
  assert.equal(await write(room,{kind:'battle-delete',sceneId:second,revision:0}),null);
  room=await write(room,{kind:'battle-delete',sceneId:second,revision:room.battleSceneArchive[second].revision});
  assert.equal(room.battleSceneArchive[second],undefined);
  assert.equal(room.battleScene.id,first);
  assert.equal(confirmedRoomSnapshot(room).battleSceneArchive,undefined);
  const exported=await confirmedMasterBackup(room,digest);
  const recovered=await recoverMasterBackup(roomKey,{snapshot:exported,save:room.authorSave},digest,pathSet);
  assert.deepEqual(recovered.battleScene,room.battleScene);
  assert.deepEqual(recovered.battleSceneArchive,room.battleSceneArchive);
  room=await write(room,{kind:'battle-delete'});
  assert.equal(room.battleScene,undefined);
  const loaded=await write(room,{kind:'battle-load',id:third,hex:bridge});
  assert.equal(loaded.battleScene.id,third);
});

test('legacy single battle state binds to the current hex when restored, without altering the map',async()=>{
  const original=await write(await testRoom(),create);
  const snapshot=serialiseRoom(original);
  delete snapshot.battleScene.hex;
  delete snapshot.battleScene.name;
  const restored=restoreRoom(snapshot,pathSet);
  const view=roomView(restored,true);
  assert.deepEqual(view.battleScene.hex,original.state.position);
  assert.equal(view.battleScene.name,'');
  assert.equal(view.battleSceneIndex.length,1);
  assert.equal(view.battleSceneIndex[0].id,original.battleScene.id);
  assert.deepEqual(restored.state,original.state);
});


test('explicit private preparation on the party hex is not published until GM opens it',async()=>{
  let room=await write(await testRoom(),{...create,name:'Private ambush',private:true});
  assert.equal(room.battleScene.status,'paused');
  assert.equal(roomView(room,false).battleScene,undefined);
  assert.equal(battleSceneAsset(room,false,room.battleScene.mapAsset.id),undefined);
  room=await write(room,{kind:'battle-add-hero',heroId,position:{col:1,row:1}});
  assert.equal(projectBattleScene(room,true).participants[0].heroId,heroId);
  assert.equal(projectBattleScene(room,false,ownerId),undefined);
  room=await write(room,{kind:'battle-open'});
  assert.equal(projectBattleScene(room,false,ownerId).participants[0].heroId,heroId);
});

test('private prepared action stays private through service commit, retry, show and chat rehydration',async()=>{
  const base=await testRoom();
  const crowsSave={...save,ui:{...save.ui,crowsEnabled:true}};
  const crows={...base,...await candidateRoom({save:crowsSave,position:{q:0,r:0},routes:[],marks:[],pois:[]},digest,pathSet),
    mapDigest:digest(['crows',crowsSave.map])};
  let room=await write(crows,{...create,private:true});
  room=await write(room,{kind:'battle-add-opponent',profileId:'warrior-pike-power-10',position:{col:1,row:1}});
  let row={...room,snapshot:serialiseRoom(room),writeId:0};
  const store={master:key=>key===roomKey?row:undefined,guest:path=>path===invite?row:undefined,revoked:()=>false,
    update:(previous,next)=>{if(previous.writeId!==row.writeId)return false;row={...next,snapshot:next,writeId:row.writeId+1};return true;}};
  let service=createLocalVttRoomService({store,poiPaths:pathSet});
  const rq=(query,headers={},data)=>service.request(new Request('https://battle.example/state'+query,{
    headers,method:data?'POST':'GET',body:data?JSON.stringify(data):undefined}));
  const guest={'x-preview-room':invite,'x-vtt-hero-access':ownerToken,'x-vtt-chat-client':crypto.randomUUID()};
  const master={authorization:'Bearer '+roomKey,'x-vtt-chat-client':crypto.randomUUID()};
  const command={kind:'battle-opponent-action',sceneId:room.battleScene.id,revision:room.battleScene.revision,
    participantId:room.battleScene.participants[0].id,actionId:'pike',requestId:crypto.randomUUID()};
  assert.equal((await rq('?view=battle-scene',guest,command)).status,409);
  assert.equal((await rq('?view=battle-scene',master,command)).status,200);
  let privateEvent=(await (await rq('?view=chat',master)).json()).events.find(e=>e.kind==='battle-opponent');
  assert.equal(privateEvent.visibility,'gm');
  assert.equal(privateEvent.itemRolls.length,1);
  assert.equal((await (await rq('?view=chat',guest)).json()).events.length,0);
  assert.equal((await (await rq('?view=roll-history',guest)).json()).rows.length,0);
  assert.equal((await rq('?view=battle-scene',master,{kind:'battle-open',sceneId:command.sceneId,revision:command.revision})).status,200);
  assert.equal((await rq('?view=battle-scene',master,command)).status,200);
  service=createLocalVttRoomService({store,poiPaths:pathSet});
  assert.equal((await (await rq('?view=chat',guest)).json()).events.length,0);
  assert.equal((await (await rq('?view=roll-history',guest)).json()).rows.length,0);
  const reopened=(await (await rq('?view=chat',master)).json()).events.filter(e=>e.kind==='battle-opponent');
  assert.equal(reopened.length,1);
  assert.equal(reopened[0].eventId,privateEvent.eventId);
});

test('Crows condition edits share the hero sheet, keep independent opponent instances, and enforce visibility/ownership',async()=>{
 const base=await testRoom();
 base.state={...base.state,mapMode:'crows'};
 base.heroCards[0].crow={edition:'PT3',version:1,stamina:5};
 let room=await write(base,create);
 room=await write(room,{kind:'battle-add-hero',heroId,position:{col:3,row:0}});
 room=await write(room,{kind:'battle-add-opponent',name:'Wolf',size:1,position:{col:1,row:0},stats:{stamina:5}});
 room=await write(room,{kind:'battle-add-opponent',name:'Wolf',size:1,stats:{stamina:5}});
 const [hero,wolf,reserve]=room.battleScene.participants;
 const change=(id,condition,enabled=true)=>({kind:'battle-condition',id,condition,enabled,requestId:crypto.randomUUID()});
 assert.equal(await write(room,change(hero.id,'Unknown')),null);
 assert.equal(await write(room,change(hero.id,'Prone',1)),null);
 assert.equal(await write(room,change(reserve.id,'Prone')),null);
 assert.equal(await write(room,change(hero.id,'Prone'),false,wrongToken),null);
 assert.equal(await write(room,change(wolf.id,'Prone'),false,ownerToken),null);
 room=await write(room,change(hero.id,'Prone'),false,ownerToken);
 assert.equal(room.heroCards[0].crow.Prone,1);
 assert.equal(room.battleScene.participants[0].conditions,undefined);
 room=await write(room,change(wolf.id,'Blessed'));
 const visible=projectBattleScene(room,false,'other').participants;
 assert.deepEqual(visible.map(p=>p.conditions),[['Prone'],['Blessed']]);
 assert.equal(visible[0].heroId,undefined);assert.equal(visible[1].stats,undefined);
 assert.deepEqual(projectBattleScene(room,true).participants[2].conditions,[]);
 room=await write(room,change(hero.id,'Unconscious'),false,ownerToken);
 assert.equal(battleHeroActionVisibility(room,{battleSceneId:room.battleScene.id,battleSceneStatus:'active'},false,heroId),null);
 assert.equal(await write(room,{kind:'battle-move',id:hero.id,position:{col:5,row:0}},false,ownerToken),null);
 room=await write(room,{kind:'battle-move',id:hero.id,position:{col:5,row:0}},true);
 room=await write(room,change(hero.id,'Unconscious',false));
 room=await write(room,change(hero.id,'Prone',false));
 assert.equal(room.heroCards[0].crow.Prone,0);
 assert.deepEqual(projectBattleScene({...room,heroCards:[{...room.heroCards[0],crow:{...room.heroCards[0].crow,Grabbed:1}}]},false,'other').participants[0].conditions,['Grabbed']);
 room=await write(room,{kind:'battle-pause'});
 assert.equal(await write(room,change(hero.id,'Prone'),false,ownerToken),null);
 assert.equal(projectBattleScene(room,false,ownerId),undefined);
 assert.deepEqual(room.battleScene.participants[1].conditions,['Blessed']);
 assert.deepEqual(readBattleScene(JSON.parse(JSON.stringify(room.battleScene))).participants[1].conditions,['Blessed']);
 const invalid=JSON.parse(JSON.stringify(room.battleScene));invalid.participants[1].conditions=['Blessed','Blessed'];
 assert.throws(()=>readBattleScene(invalid),/Invalid saved VTT battle scene/);
});

test('Crows condition speed applies after occupied wound slots',async()=>{
 const {crowWalking}=await import('../scripts/vtt-preview/crow-walking.mjs');
 assert.equal(crowWalking({speed:5,Prone:1}).speed,2.5);
 assert.equal(crowWalking({speed:5,Prone:1,Grabbed:1}).speed,0);
 assert.equal(crowWalking({speed:5,Unconscious:1}).speed,0);
 assert.equal(crowWalking({speed:5,Prone:1,slotEntry1:'x',wound1:1}).speed,2);
});

test('owned battle pets mount, move, dismount, preserve roster stamina and reject forged guest commands',async()=>{
 const base=await testRoom();
 base.state={...base.state,mapMode:'crows'};
 base.heroCards[0].crow={edition:'PT3',version:1,stamina:5,purchasedTraits:['trait-pets-3'],xp:500,restedXP:500,spentXP:500};
 const petId=crypto.randomUUID(),donkey=crypto.randomUUID();
 base.roster={version:1,pets:[{id:petId,type:'riding-horse',heroId,label:'Moss',stamina:13},{id:donkey,type:'donkey',heroId,label:'Small',stamina:5}]};
 let room=await write(base,create);
 room=await write(room,{kind:'battle-add-hero',heroId,position:{col:3,row:1}});
 assert.equal(await write(room,{kind:'battle-add-pet',petId,position:{col:0,row:0}},false,wrongToken),null);
 assert.equal(projectBattleScene(room,false,'other').petSources.length,0);
 room=await write(room,{kind:'battle-add-pet',petId,position:{col:1,row:0}},false,ownerToken);
 room=await write(room,{kind:'battle-add-pet',petId:donkey,position:{col:4,row:1}});
 const [hero,horse,small]=room.battleScene.participants;
 assert.equal(await write(room,{kind:'battle-add-pet',petId},false,ownerToken),null);
 assert.equal(await write(room,{kind:'battle-mount',id:hero.id,mountId:small.id},false,ownerToken),null,'Medium donkey cannot carry medium hero');
 assert.equal(await write(room,{kind:'battle-mount',id:hero.id,mountId:horse.id},false,wrongToken),null);
 const command={kind:'battle-mount',id:hero.id,mountId:horse.id};
 for(const patch of [{stamina:0},{vehicleId:crypto.randomUUID()},{stashId:'shared'}]){
  const fake={...room,roster:{...room.roster,pets:room.roster.pets.map(p=>p.id===petId?{...p,...patch}:p)}};
  assert.equal(await write(fake,command,false,ownerToken),null);
 }
 const entryId=crypto.randomUUID();
 const loaded={...room,inventory:{entries:[{id:entryId,quantity:5}]},roster:{...room.roster,cargo:[{entryId,petId,quantity:5,stackSize:1,slotsPerStack:1}]}};
 assert.equal(await write(loaded,command,false,ownerToken),null,'5 cargo + 6 rider > 10 slots');
 const alreadyTravelMounted={...loaded,inventory:{entries:[{id:entryId,quantity:4}]},roster:{...loaded.roster,members:[{heroId,mode:'mount',petId}]}};
 assert.ok(await write(alreadyTravelMounted,command,false,ownerToken),'same rider is not charged twice');
 room=await write(room,{kind:'battle-mount',id:hero.id,mountId:horse.id},false,ownerToken);
 assert.equal(room.battleScene.participants[0].mountedOn,horse.id);
 assert.deepEqual(room.battleScene.participants[0].position,horse.position);
 assert.equal(projectBattleScene(room,false,ownerId).participants[1].stats.stamina,13);
 assert.equal(projectBattleScene(room,false,ownerId).participants[1].petSpeed,11);
 const removed=reconcileBattlePetRoster({...room,roster:{...room.roster,pets:room.roster.pets.filter(p=>p.id!==petId)}});
 assert.equal(removed.battleScene.participants[0].mountedOn,undefined);
 assert.equal(removed.battleScene.participants.some(p=>p.petId===petId),false);
 const archived=reconcileBattlePetRoster({...room,heroCards:room.heroCards.map(card=>card.id===heroId?{...card,archived:true}:card)});
 assert.equal(archived.battleScene.participants.some(p=>p.id===hero.id||p.petId===petId),false,'archiving the mounted owner removes both stale battle representations');
 assert.ok(readBattleScene(JSON.parse(JSON.stringify(archived.battleScene))),'cleaned scene remains valid');
 const zero=await write(room,{kind:'battle-pet-stamina',id:horse.id,stamina:0});
 assert.equal(zero.battleScene.participants[0].mountedOn,undefined);
 assert.ok(await write(zero,{kind:'battle-pet-stamina',id:horse.id,stamina:1}),'GM can restore a pet at zero stamina');
 const anotherHero=crypto.randomUUID();
 const transferred=reconcileBattlePetRoster({...room,heroCards:[...room.heroCards,{...room.heroCards[0],id:anotherHero}],roster:{...room.roster,pets:room.roster.pets.map(p=>p.id===petId?{...p,heroId:anotherHero}:p)}});
 assert.equal(transferred.battleScene.participants[0].mountedOn,undefined);
 assert.equal(await write(transferred,{kind:'battle-move',id:horse.id,position:{col:5,row:2}},false,ownerToken),null);
 assert.equal(projectBattleScene(room,false,'other').participants[1].stats,undefined);
 assert.equal(await write(room,{kind:'battle-move',id:hero.id,position:{col:4,row:1}},false,ownerToken),null,'shared footprint blocked');
 room=await write(room,{kind:'battle-move',id:hero.id,position:{col:5,row:2}},false,ownerToken);
 assert.deepEqual(room.battleScene.participants[0].position,{col:5,row:2});
 assert.deepEqual(room.battleScene.participants[1].position,{col:5,row:2});
 assert.equal(readBattleScene(JSON.parse(JSON.stringify(room.battleScene))).participants[0].mountedOn,horse.id);
 room=await write(room,{kind:'battle-pet-stamina',id:horse.id,stamina:9},false,ownerToken);
 assert.equal(room.roster.pets[0].stamina,9);
 assert.equal(await write(room,{kind:'battle-pet-stamina',id:horse.id,stamina:16},false,ownerToken),null);
 room=await write(room,{kind:'battle-dismount',id:hero.id},false,ownerToken);
 assert.equal(room.battleScene.participants[0].mountedOn,undefined);
 assert.notDeepEqual(room.battleScene.participants[0].position,room.battleScene.participants[1].position);
 room=await write(room,{kind:'battle-mount',id:hero.id,mountId:horse.id},false,ownerToken);
 room=await write(room,{kind:'battle-remove',id:horse.id});
 assert.equal(room.battleScene.participants[0].mountedOn,undefined);
 assert.equal(room.roster.pets[0].stamina,9);
 assert.equal(projectBattleScene(room,false,ownerId).petSources[0].id,petId);
});

test('battle-only multi-seat capacity: elephant 4 riders, horse 1, passenger cannot steer',async()=>{
 const base=await testRoom();
 base.state={...base.state,mapMode:'crows'};
 const ids=[heroId,...Array.from({length:4},()=>crypto.randomUUID())],passengerId=crypto.randomUUID();
 base.heroCards=ids.map((id,i)=>({id,name:'Hero '+i,description:'',revision:0,avatarId:'hero-01',crow:{edition:'PT3',version:1,stamina:5}}));
 base.heroAccess={...base.heroAccess,players:[...base.heroAccess.players,{id:passengerId,name:'Passenger',digest:digest(wrongToken)}],assignments:{[heroId]:[ownerId],[ids[1]]:[passengerId]}};
 const petId=crypto.randomUUID(),horseId=crypto.randomUUID();
 base.roster={version:1,pets:[{id:petId,type:'elephant',heroId,label:'Elephant',stamina:25},{id:horseId,type:'riding-horse',heroId,label:'Horse',stamina:15}],members:[],cargo:[]};
 let room=await write(base,{kind:'battle-create',blank:{columns:12,rows:12}});
 const positions=[{col:4,row:3},{col:5,row:3},{col:6,row:3},{col:3,row:4},{col:7,row:4}];
 for(let i=0;i<ids.length;i++)room=await write(room,{kind:'battle-add-hero',heroId:ids[i],position:positions[i]});
 room=await write(room,{kind:'battle-add-pet',petId,position:{col:4,row:4}});
 const riders=room.battleScene.participants.slice(0,5),mount=room.battleScene.participants[5];
 const board=(i)=>({kind:'battle-mount',id:riders[i].id,mountId:mount.id});
 assert.equal(await write(room,board(1),false,wrongToken),null,'guest cannot board before the owner');
 room=await write(room,board(0),false,ownerToken);
 room=await write(room,board(1),false,wrongToken);
 for(const i of [2,3])room=await write(room,board(i));
 assert.equal(await write(room,board(4)),null,'4×6 seats fit; fifth would exceed 25 slots');
 assert.equal(projectBattleScene(room,false,ownerId).participants[5].mountCapacity,4);
 const incapacitated={...room,heroCards:room.heroCards.map(c=>c.id===heroId?{...c,crow:{...c.crow,Unconscious:1}}:c)};
 assert.equal(projectBattleScene(incapacitated,false,ownerId).participants[5].canDrive,false);
 assert.equal(await write(incapacitated,{kind:'battle-move',id:mount.id,position:{col:8,row:8}},false,ownerToken),null);
 assert.ok(await write(incapacitated,{kind:'battle-move',id:mount.id,position:{col:8,row:8}}),'GM can forcibly relocate the animal');
 assert.equal(await write(room,{kind:'battle-move',id:riders[1].id,position:{col:8,row:8}},false,wrongToken),null,'passenger cannot steer');
 const oldRevision=room.battleScene.revision;
 room=await write(room,{kind:'battle-move',id:riders[0].id,position:{col:8,row:8}},false,ownerToken);
 assert.equal(await write(room,{kind:'battle-dismount',id:riders[1].id,revision:oldRevision},false,wrongToken),null,'pre-move passenger projection must not write stale state');
 assert.equal(room.battleScene.participants.filter(p=>p.mountedOn===mount.id).length,4);
 assert.ok(room.battleScene.participants.filter(p=>p.mountedOn===mount.id).every(p=>p.position.col===8&&p.position.row===8));
 assert.equal(readBattleScene(JSON.parse(JSON.stringify(room.battleScene))).participants.filter(p=>p.mountedOn===mount.id).length,4);
 room=await write(room,{kind:'battle-dismount',id:riders[1].id},false,wrongToken);
 assert.equal(room.battleScene.participants[1].mountedOn,undefined);
 room=await write(room,{kind:'battle-remove',id:mount.id});
 assert.ok(room.battleScene.participants.every(p=>!p.mountedOn));
 // Horse has 10 slots: one 6-slot rider, no second passenger.
 room=await write(room,{kind:'battle-add-pet',petId:horseId,position:{col:0,row:0}});
 const horse=room.battleScene.participants.at(-1);
 room=await write(room,{kind:'battle-move',id:riders[0].id,position:{col:2,row:0}});
 room=await write(room,{kind:'battle-move',id:riders[1].id,position:{col:2,row:1}});
 room=await write(room,{kind:'battle-mount',id:riders[0].id,mountId:horse.id});
 assert.equal(await write(room,{kind:'battle-mount',id:riders[1].id,mountId:horse.id}),null);
});

test('basic attack rejected at pre-share room revision is safely retried once only with the same scene audience',async()=>{
 const {activateCrowCombat}=await import('../scripts/vtt-preview/crow-basic-combat-room.mjs');
 const {sameCrowActivationInputs}=await import('../scripts/vtt-preview/crow-activation-retry.mjs');
 const base=await testRoom();base.state={...base.state,mapMode:'crows'};
 base.heroCards[0].crow={edition:'PT3',version:1,stamina:5,maxStamina:5,strength:1,agility:2,speed:5};
 let room=await write(base,{kind:'battle-create',blank:{columns:8,rows:4},private:true});
 room=await write(room,{kind:'battle-add-hero',heroId,position:{col:3,row:0}});
 const beforeShare=room;
 room=await write(room,{kind:'battle-open'});
 const command={kind:'crow-combat-action',id:heroId,actionId:'unarmed',requestId:crypto.randomUUID(),revision:beforeShare.state.revision,battleSceneId:room.battleScene.id,battleSceneStatus:'active'};
 const dispatch=(r,a,token=ownerToken)=>activateCrowCombat(r,a,false,{digestMap:digest,heroAccessToken:token});
 assert.ok(room.state.revision>command.revision);
 assert.equal(await dispatch(room,command),null,'pre-share hero projection cannot submit a stale revision');
 assert.equal(sameCrowActivationInputs(heroId,beforeShare.heroCards,[],room.heroCards,[]),true);
 const retried={...command,revision:room.state.revision};
 assert.equal(await dispatch(room,retried,wrongToken),null,'foreign guest cannot gain authority by retrying');
 const submitted=await dispatch(room,retried);
 assert.ok(submitted);assert.equal(submitted.rollHistory.length,1);
 assert.equal(submitted.rollHistory[0].visibility,'public');
 assert.equal(await dispatch(submitted,retried),submitted,'same request ID cannot reroll or duplicate');
 const paused=await write(submitted,{kind:'battle-pause'});
 assert.equal(await dispatch(paused,{...retried,requestId:crypto.randomUUID(),revision:paused.state.revision}),null,'no public result after the shared scene is paused');
 const altered={...room.heroCards[0],crow:{...room.heroCards[0].crow,Unconscious:1}};
 assert.equal(sameCrowActivationInputs(heroId,room.heroCards,[],[altered],[]),false,'changed actor is not safe to retry');
});
for(const profile of ['classic','crows'])test('Model3 '+profile+' one live hero ID, duplicate rejected, invalid replacement leaves same field',async()=>{
 const base=await testRoom();
 base.state={...base.state,mapMode:profile};
 if(profile==='crows')base.heroCards[0].crow={edition:'PT3',version:1,stamina:5,maxStamina:5,mind:1,strength:1,agility:1,speed:5};
 let room=await write(base,create);assert.ok(room);
 room=await write(room,{kind:'battle-add-hero',heroId,position:{col:3,row:0}});assert.ok(room);
 const saved=JSON.parse(JSON.stringify(room.battleScene)), roster=JSON.parse(JSON.stringify(room.heroCards));
 assert.equal(await write(room,{kind:'battle-add-hero',heroId,position:{col:2,row:2}}),null);
 assert.deepEqual(room.battleScene,saved);assert.deepEqual(room.heroCards,roster);
 const first=room.battleScene.participants[0];assert.equal(first.heroId,heroId);assert.equal(projectBattleScene(room,false,ownerId).participants[0].heroId,heroId);
 assert.equal(projectBattleScene(room,false,'other').participants[0].heroId,undefined);
 const bad={...create,asset:{...asset,mime:'image/svg+xml'},replace:{sceneId:saved.id,revision:saved.revision}};
 assert.equal(await write(room,bad),null);assert.deepEqual(room.battleScene,saved);
 room=await write(room,{kind:'battle-pause'});assert.equal(await write(room,{kind:'battle-move',id:first.id,position:{col:5,row:1}},false,ownerToken),null);
 room=await write(room,{kind:'battle-open'});assert.deepEqual(room.battleScene.participants,saved.participants);assert.deepEqual(room.heroCards,roster);
 console.log('Model3 '+profile+': one actor ID, duplicate rejected, invalid replacement nonmutating, pause/reopen preserved');
});
