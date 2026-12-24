import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import {getHeroAvatarId,isHeroAvatarId} from '../scripts/vtt-preview/hero-identity.mjs';
import {activateBattleOpponentAction} from '../scripts/vtt-preview/battle-opponent-actions.mjs';
import {getCrowOpponent} from '../scripts/vtt-preview/crow-opponents-catalog.mjs';
import {changeBattleScene,projectBattleScene,readBattleScene} from '../scripts/vtt-preview/battle-scene.mjs';
import {candidateRoom,confirmedMasterBackup,recoverMasterBackup,restoreRoom,serialiseRoom} from '../scripts/vtt-preview/room-model.mjs';

const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const ownerToken='a'.repeat(64), ownerId=crypto.randomUUID(), roomKey='c'.repeat(32);
const save={schema:'hexcrawl-map',version:10,counters:{},ui:{generationMode:'classic',isMapRotated:false},
 map:{regions:[{biomeId:'forest',heightLevel:1,hexes:[{q:0,r:0}]}],terrainByHexKey:{},biomeOverrideByHexKey:{}}};
const paths=new Set();
const create={kind:'battle-create',blank:{columns:8,rows:4},private:true};
const write=(room,action,master=true)=>changeBattleScene(room,{
 sceneId:room.battleScene?.id,revision:room.battleScene?.revision,...action
},master,{digestMap:digest,heroAccessToken:ownerToken});
async function base(mode){
 const mapSave={...save,ui:{...save.ui,crowsEnabled:mode==='crows'}};
 return {...await candidateRoom({save:mapSave,position:{q:0,r:0},routes:[],marks:[],pois:[]},digest,paths),
  masterKey:roomKey,playerPath:'/play/'+'d'.repeat(22),mapDigest:digest([mode,mapSave.map]),retiredPlayerKeys:[],
  heroAccess:{revision:1,players:[{id:ownerId,name:'Игрок',digest:digest(ownerToken)}],assignments:{}}};
}

for(const mode of ['classic','crows'])test(mode+' custom NPC avatar is automatic, stable, canonical and GM-only editable',async()=>{
 let room=await write(await base(mode),create);
 assert.ok(room);
 room=await write(room,{kind:'battle-add-opponent',name:'NPC',position:{col:1,row:1}});
 assert.ok(room);
 const npc=room.battleScene.participants[0];
 assert.equal(room.state.mapMode,mode);
 if(mode==='crows'){
  const commoner=getCrowOpponent('commoner');
  assert.equal(npc.templateId,commoner.id);
  assert.deepEqual(npc.actions,commoner.actions);
  assert.equal(npc.stats.stamina,5);assert.equal(npc.stats.speed.walk,5);
  assert.equal(npc.stats.strength,0);
  assert.equal(await write(room,{kind:'battle-add-opponent',name:'NPC',templateId:'not-real'}),null);
  const event=await activateBattleOpponentAction(room,{kind:'battle-opponent-action',sceneId:room.battleScene.id,revision:room.battleScene.revision,participantId:npc.id,requestId:crypto.randomUUID(),actionId:'unarmed-strike'},true,{digestMap:digest});
  assert.ok(event?.rollHistory?.length);
 }else {
  assert.equal(npc.templateId,undefined);assert.deepEqual(npc.actions,[]);
  assert.equal(await write(room,{kind:'battle-add-opponent',name:'NPC',templateId:'commoner'}),null);
 }
 if(mode==='classic'){
  assert.ok(isHeroAvatarId(npc.avatarId));assert.equal(npc.avatarId,getHeroAvatarId({id:npc.id}));
 }else{
  assert.equal(npc.avatarId,undefined);assert.equal(npc.token,getCrowOpponent('commoner').token);
 }
 // Unknown/malicious avatar IDs cannot enter saved room or leak through projection.
 assert.equal(await write(room,{kind:'battle-update-opponent',id:npc.id,changes:{avatarId:'../../secret'}}),null);
 if(mode==='classic')assert.equal(await write(room,{kind:'battle-update-opponent',id:npc.id,changes:{avatarId:null}}),null);
 assert.throws(()=>readBattleScene({...room.battleScene,participants:[{...npc,avatarId:'hero-41'}]}),/Invalid saved VTT battle scene/);
 const legacy={...room,battleScene:{...room.battleScene,participants:[{...npc,avatarId:undefined,templateId:undefined,token:undefined}]}};
 const legacyRead=readBattleScene(legacy.battleScene);
 assert.equal(legacyRead.participants[0].avatarId,undefined);
 assert.equal(projectBattleScene(legacy,true).participants[0].avatarId,getHeroAvatarId({id:npc.id}));
 assert.equal(projectBattleScene(legacy,true).participants[0].avatarId,getHeroAvatarId({id:npc.id}));
 // Open to players first; only GM may change the portrait.
 room=await write(room,{kind:'battle-open'});
 assert.equal(projectBattleScene(room,false,ownerId).participants[0].avatarId,npc.avatarId);
 const selected=npc.avatarId==='hero-40'?'hero-01':'hero-40';
 assert.equal(await write(room,{kind:'battle-update-opponent',id:npc.id,changes:{avatarId:selected}},false),null);
 room=await write(room,{kind:'battle-update-opponent',id:npc.id,changes:{avatarId:selected}});
 assert.ok(room);
 assert.equal(projectBattleScene(room,false,ownerId).participants[0].avatarId,selected);
 assert.equal(projectBattleScene(room,true).participants[0].name,npc.name);
 assert.deepEqual(room.battleScene.participants[0].stats,npc.stats);
 const saved=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(room))),paths);
 assert.equal(projectBattleScene(saved,true).participants[0].avatarId,selected);
 const backup=await confirmedMasterBackup(room,digest);
 const recovered=await recoverMasterBackup(roomKey,{snapshot:backup,save:room.authorSave},digest,paths);
 assert.equal(projectBattleScene(recovered,true).participants[0].avatarId,selected);
 if(mode==='crows'){
  const profile=getCrowOpponent('warrior-pike-power-10');
  assert.equal(await write(room,{kind:'battle-update-opponent',id:npc.id,changes:{templateId:profile.id}},false),null);
  room=await write(room,{kind:'battle-update-opponent',id:npc.id,changes:{templateId:profile.id}});
  assert.equal(room.battleScene.participants[0].avatarId,selected);
  assert.equal(room.battleScene.participants[0].templateId,profile.id);
  assert.equal(room.battleScene.participants[0].token,profile.token);
  const reset=await write(room,{kind:'battle-update-opponent',id:npc.id,changes:{avatarId:null}});
  assert.equal(projectBattleScene(reset,true).participants[0].avatarId,undefined);
  assert.equal(projectBattleScene(reset,false,ownerId).participants[0].token,profile.token);
  assert.equal(readBattleScene(reset.battleScene).participants[0].token,profile.token);
  assert.deepEqual(room.battleScene.participants[0].actions,profile.actions);
  assert.equal(projectBattleScene(room,false,ownerId).participants[0].templateId,undefined);
  assert.throws(()=>readBattleScene({...room.battleScene,participants:[{...npc,templateId:'unknown'}]}),/Invalid saved VTT battle scene/);
  room=await write(room,{kind:'battle-add-opponent',profileId:profile.id,position:{col:2,row:1}});
  const canonical=room.battleScene.participants[1];
  assert.equal(canonical.avatarId,undefined);
  assert.equal(projectBattleScene(room,true).participants[1].token,profile.token);
  assert.equal(projectBattleScene(room,false,ownerId).participants[1].token,profile.token);
  assert.equal(await write(room,{kind:'battle-update-opponent',id:canonical.id,changes:{avatarId:'hero-01'}}),null);
 }
});
