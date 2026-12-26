import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {regionFixture} from './helpers/region-fixture.mjs';
import {candidateRoom,nextRoom,roomView,confirmedMasterBackup,recoverMasterBackup,restoreRoom,serialiseRoom} from '../scripts/vtt-preview/room-model.mjs';
import {emptyExpedition} from '../scripts/vtt-preview/expedition.mjs';
import {anchorVttVillageCycle} from '../src/vttCalendar.ts';
const uuid=()=>crypto.randomUUID(),hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const icon='/poi/v2/land/tower.svg',paths=new Set([icon]);
function fixture(){const save=regionFixture();save.ui.crowsEnabled=true;const hero=uuid(),away=uuid(),torch=uuid(),lantern=uuid(),spare=uuid(),oil=uuid();const card=(id,name,crow)=>({id,name,description:'',revision:0,crow:{version:1,edition:'PT3',stamina:5,maxStamina:7,effort:1,maxEffort:2,speed:5,mind:1,agility:1,strength:1,...crow}});const cards=[card(hero,'Scout',{handEntry1:torch,handEntry2:lantern,slotEntry1:spare,slotEntry2:oil}),card(away,'Away',{})];const mk=(id,name,itemId,stack,quantity)=>({id,name,holder:hero,quantity,gear:{width:1,stack,itemId:'crow-pt3-item-'+itemId,catalogue:name}});const rows=[mk(torch,'Torch','torch',2,1),mk(lantern,'Lantern','lantern',2,1),mk(spare,'Torch','torch',2,2),mk(oil,'Oil flask','oil-flask',2,1)];
 const r=candidateRoom({save,position:{q:2,r:0},routes:[],marks:[],pois:[{q:2,r:0,icon,fill:'#112233',visibilityKey:'poi:secret',authorFields:{name:'PRIVATE TOWER'},discovery:'interaction'},{q:2,r:0,icon,fill:'#112233',visibilityKey:'poi:other',authorFields:{name:'OTHER TOWER'},discovery:'interaction'},{q:1,r:0,icon,fill:'#112233',visibilityKey:'poi:remote'}]},paths);
 const room={...r,calendar:anchorVttVillageCycle({mode:'date-time',date:{year:2000,month:2,day:19},time:'17:42',parts:['date','time'],climate:'winter'}),masterKey:'m'.repeat(32),playerPath:'/play/'+'p'.repeat(22),mapDigest:hash([r.state.mapMode,save.map]),retiredPlayerKeys:[],heroCards:cards,inventory:{version:1,entries:rows,receipts:[]},expedition:{...emptyExpedition(),profiles:cards.map(c=>({id:c.id,away:c.id===away,pace:5,load:0,limit:10,color:'#ff947b'}))}};
 return {room,hero,away,torch,lantern,spare,oil,point:room.pois.get('2,0')[0].noteId,remote:room.pois.get('1,0')[0].noteId,other:room.pois.get('2,0').find(p=>p.authorFields?.name==='OTHER TOWER').noteId};
}
const cmd=(r,op,fields={},master=true,random=()=>0)=>nextRoom(r,{kind:'dungeon',revision:r.state.revision,dungeonId:r.dungeon?.id,op,...fields},master,{now:()=>1000,digestMap:hash,sharedHeroControl:true,random});
const row=(r,id)=>r.inventory.entries.find(e=>e.id===id);
test('dungeon maps use stable point-specific ownership and the same scene across encounters, switching, portable restore and reentry',async()=>{
 let {room:r,hero,point,other}=fixture();
 const battle=(room,kind,fields={})=>nextRoom(room,{kind,sceneId:room.battleScene?.id,revision:room.battleScene?.revision,...fields},true,{digestMap:hash,sharedHeroControl:true});
 const make=(room,name)=>battle(room,'battle-create',{name,blank:{columns:8,rows:6},private:true});
 r=await make(r,'Prepared landing');const first=r.battleScene.id;
 r=await battle(r,'battle-add-hero',{heroId:hero});const token=r.battleScene.participants[0].id;
 r=await battle(r,'battle-move',{id:token,position:{col:1,row:2}});const original=r.battleScene;
 r=await cmd(r,'enter',{pointId:point});assert.deepEqual(roomView(r,true).dungeon.maps,[]);assert.equal(roomView(r,true).dungeon.attachableMaps[0].id,first);
 assert.equal(await cmd(r,'map-attach',{sceneId:first},false),null);r=await cmd(r,'map-attach',{sceneId:first});assert.equal(r.battleScene.dungeonPointId,point);
 r=await cmd(r,'noise');const encounter=r.dungeon.encounters[0].id;
 r=await cmd(r,'battle',{encounterId:encounter,sceneId:first});assert.equal(r.battleScene.id,first);assert.equal(r.battleScene.mapAsset.id,original.mapAsset.id);assert.deepEqual(r.battleScene.participants,original.participants);
 r=await cmd(r,'resolve',{encounterId:encounter});r=await make(r,'Deep room');const second=r.battleScene.id;assert.equal(r.battleScene.dungeonPointId,point);assert.equal(r.battleScene.status,'paused');
 r=await cmd(r,'map-open',{sceneId:first});assert.equal(r.battleScene.id,first);assert.equal(r.battleScene.status,'paused');r=await cmd(r,'map-open',{sceneId:second});assert.equal(r.battleScene.id,second);r=await battle(r,'battle-open');assert.equal(await cmd(r,'exit'),null,'a shared bound scene also blocks exit without a linked encounter');r=await battle(r,'battle-pause');
 r=await cmd(r,'exit');r=await cmd(r,'enter',{pointId:other});assert.deepEqual(roomView(r,true).dungeon.maps,[]);assert.deepEqual(roomView(r,true).dungeon.attachableMaps,[]);assert.equal(await cmd(r,'map-open',{sceneId:first}),null);assert.equal(await cmd(r,'map-attach',{sceneId:first}),null);
 r=await make(r,'Other tower');const unrelated=r.battleScene.id;r=await cmd(r,'exit');r=await cmd(r,'enter',{pointId:point});assert.deepEqual(new Set(roomView(r,true).dungeon.maps.map(m=>m.id)),new Set([first,second]));assert.equal(await cmd(r,'map-open',{sceneId:unrelated}),null);
 assert.doesNotMatch(JSON.stringify(roomView(r,false)),/Prepared landing|Deep room|Other tower|dungeonPointId|attachableMaps/);
 r=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(r))),paths);const backup=await confirmedMasterBackup(r,hash);r=await recoverMasterBackup(r.masterKey,{snapshot:backup,save:r.authorSave},hash,paths);
 assert.deepEqual(new Set(roomView(r,true).dungeon.maps.map(m=>m.id)),new Set([first,second]));r=await cmd(r,'map-open',{sceneId:first});assert.equal(r.battleScene.mapAsset.id,original.mapAsset.id);assert.deepEqual(r.battleScene.participants,original.participants);assert.equal(r.battleScene.dungeonPointId,point);
});
test('new encounter scene and an older still-linked encounter become persistent dungeon maps without a new scene',async()=>{
 let {room:r,point}=fixture();r=await cmd(r,'enter',{pointId:point});r=await cmd(r,'noise');const encounterId=r.dungeon.encounters[0].id;
 r=await cmd(r,'battle',{encounterId});const sceneId=r.battleScene.id,assetId=r.battleScene.mapAsset.id;
 assert.equal(r.battleScene.dungeonPointId,point);assert.equal(roomView(r,true).dungeon.maps[0].id,sceneId);
 // Earlier saves know the encounter link, but have no explicit dungeon map tag.
 const {dungeonPointId,...legacy}=r.battleScene;r={...r,battleScene:legacy};assert.equal(roomView(r,true).dungeon.maps[0].id,sceneId);
 r=await cmd(r,'resolve',{encounterId});assert.equal(r.battleScene.dungeonPointId,point);r=await cmd(r,'exit');r=await cmd(r,'enter',{pointId:point});
 assert.equal(roomView(r,true).dungeon.maps[0].id,sceneId);assert.equal(r.battleScene.mapAsset.id,assetId);assert.equal(Object.keys(r.battleSceneArchive).length,0);
});
