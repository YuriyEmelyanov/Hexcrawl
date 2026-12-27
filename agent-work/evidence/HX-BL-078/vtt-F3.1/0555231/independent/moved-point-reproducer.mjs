import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const {applyMasterBackup,candidateRoom,confirmedMasterBackup,editedRoom,roomView} =
  await import(pathToFileURL(resolve('scripts/vtt-preview/room-model.mjs')));
const digest = x => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const icon='/poi/v2/land/monastery.svg', poiPaths=new Set([icon]);
const identity='31549014-03e4-4f2b-bf26-b8a6b578a445';
const make = (q,r,name) => {
  const addr='poi:1:'+q+','+r;
  const save={schema:'hexcrawl-map',version:10,ui:{generationMode:'classic'},map:{
    regions:[{id:1,biomeId:'forest',heightLevel:1,centerHex:{q:0,r:0},
      hexes:[{q:0,r:0},{q:0,r:1},{q:0,r:2}],pointsOfInterest:[{q,r}]}],
    terrainByHexKey:{},biomeOverrideByHexKey:{},editorNames:{[addr]:{ru:name,en:name}},vttPoiSourceIds:{[addr]:identity}
  }};
  const visibilityKey='poi:'+addr+':monastery';
  const room={...candidateRoom({save,position:{q:0,r:0},routes:[],marks:[],
    pois:[{q,r,icon,fill:'#112233',visibilityKey,authorFields:{name}}],
    crossingArtworkVersion:6},poiPaths),mapDigest:digest(['classic',save.map])};
  return {room,save,addr,visibilityKey};
};
const old=make(0,1,'Старое имя'), next=make(0,2,'Новое имя');
const original={...old.room,masterKey:'M'.repeat(32),playerPath:'/play/'+'A'.repeat(22),retiredPlayerKeys:[]};
const id=roomView(original,true).pois[0].noteId;
const snapshot=await confirmedMasterBackup({...original,fieldPermissions:{[id]:['name']},
  visibilityOverrides:{[old.visibilityKey]:'show'}},digest);
const live=editedRoom(original,next.room,0,'1'.repeat(36));
assert.equal(roomView(live,true).pois[0].noteId,id);
const {room}=await applyMasterBackup(live,{save:old.save,snapshot,expectedRevision:1,policy:'keep-newer'},digest,poiPaths);
const restored=roomView(room,false).pois[0];
assert.equal(restored.noteId,id);
assert.equal(restored.fields.name,'Старое имя');
assert.equal(room.detachedMasterRecords[0].value.ru,'Новое имя');
console.log(JSON.stringify({sameStablePointId:true,revisions:[0,1,2],originalLocation:old.addr,liveLocation:next.addr,
  restoredLocation:[restored.q,restored.r],restoredPointName:restored.fields.name,detached:room.detachedMasterRecords},null,2));
