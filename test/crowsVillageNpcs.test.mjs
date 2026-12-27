import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectVillageNpcs,syncVillageNpcs,villageNpcContact,readVillageNpcs} from '../scripts/vtt-preview/crow-village-npcs.mjs';
import {nextRoom,roomView,serialiseRoom,restoreRoom,confirmedMasterBackup,recoverMasterBackup} from '../scripts/vtt-preview/room-model.mjs';
import {createHash} from 'node:crypto';
const digest=async x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const fields=['shop','smithy','inn','temple','alchemyLab','bookshop'];
function fixture(){
 const point={q:0,r:0,icon:'/poi/v2/land/village.svg',fill:'#112233',visibilityKey:'poi:poi:1:0,0:village',noteId:crypto.randomUUID(),discovery:'passage',authorFields:{name:'Home'}};
 const a=crypto.randomUUID(),b=crypto.randomUUID(),h1=crypto.randomUUID(),h2=crypto.randomUUID(),map={crowsSettlements:{starterGranted:true,byPoi:{'poi:1:0,0':{home:true,prosperity:0,buildings:fields.map(type=>({type,level:1}))}}}};
 const hero=(id,name,npc,benefit)=>({id,name,description:'',revision:0,crow:{version:1,edition:'PT3',villageId:point.noteId,npc,relationship:'Friend',benefit}});
 const room=syncVillageNpcs({state:{mapMode:'crows',revision:0,rotated:false,position:{q:0,r:0},proposal:null},pois:new Map([['0,0',[point]]]),cells:new Map([['0,0',{q:0,r:0,height:1,biome:'forest',water:null}],['1,0',{q:1,r:0,height:1,biome:'forest',water:null}]]),marks:[],routes:[],history:['0,0'],visibilityOverrides:{},authorSave:{schema:'hexcrawl-map',version:7,map,ui:{generationMode:'classic',crowsEnabled:true}},masterKey:'a'.repeat(32),mapDigest:'b'.repeat(64),playerPath:null,
  heroCards:[hero(h1,'Hero 1','Contact', 'private benefit A'),hero(h2,'Hero 2','Contact','private benefit B')],
  heroAccess:{revision:1,players:[{id:a,name:'P1',digest:'1'.repeat(64)},{id:b,name:'P2',digest:'2'.repeat(64)}],assignments:{[h1]:a,[h2]:b}}});
 return {point,a,b,h1,h2,room};
}
const act=(r,a,master=true)=>nextRoom(r,{revision:r.state.revision,...a},master);
test('six stewards, distinct legacy contacts, level change, reload, detached/removed role identity',async()=>{
 const {room,point}=fixture(),registry=room.villageNpcs;
 assert.equal(registry.people.filter(p=>p.institution).length,6);
 assert.equal(registry.people.filter(p=>p.name==='Contact').length,2,'same written name is never identity');
 const smith=registry.people.find(p=>p.institution==='smithy');assert.equal(smith.templateId,'blacksmith');
 const changed=structuredClone(room);changed.authorSave.map.crowsSettlements.byPoi['poi:1:0,0'].buildings[1].level=4;
 const next=syncVillageNpcs(changed);assert.deepEqual(next.villageNpcs,registry);
 assert.deepEqual(readVillageNpcs(JSON.parse(JSON.stringify(registry))),registry);
 const restored=restoreRoom(serialiseRoom(room),new Set([point.icon]));assert.deepEqual(restored.villageNpcs,registry);
 const deleted=structuredClone(room);deleted.authorSave.map.crowsSettlements.byPoi['poi:1:0,0'].buildings=fields.filter(t=>t!=='smithy').map(type=>({type,level:1}));
 const after=syncVillageNpcs(deleted),former=after.villageNpcs.people.find(p=>p.id===smith.id);
 assert.equal(former.institution,undefined);assert.equal(former.formerInstitution,'smithy');
 const removed=syncVillageNpcs({...after,pois:new Map()});assert.ok(removed.villageNpcs.people.every(p=>p.detached));
});
test('private contact and master-only NPC, explicit visit knowledge, no distant interaction, no private fields',async()=>{
 const {room,point,a,b,h1,h2}=fixture();
 const one=projectVillageNpcs(room,false,a),two=projectVillageNpcs(room,false,b);
 assert.equal(one.length,1);assert.equal(two.length,1);assert.notEqual(one[0].id,two[0].id);
 assert.doesNotMatch(JSON.stringify(one),/private benefit B|knownBy|templateId|notes|goal/);
 const created=await act(room,{kind:'village-npc',op:'create',pointId:point.noteId,name:'Fisher',profession:'Fisher'});
 const fisher=created.villageNpcs.people.find(p=>p.name==='Fisher');
 assert.equal(await act(created,{kind:'village-npc',op:'edit',npcId:fisher.id,changes:{open:true}},false),null);
 const edit=await act(created,{kind:'village-npc',op:'edit',npcId:fisher.id,changes:{notes:'SECRET NOTES',goal:'SECRET GOAL',description:'public info'}});
 const linked=await act(edit,{kind:'village-npc',op:'link',heroId:h1,npcId:fisher.id});
 assert.equal(linked.villageNpcs.people.length,created.villageNpcs.people.length);
 assert.equal(villageNpcContact(linked,linked.heroCards[0]).id,fisher.id);
 const entered=await act(linked,{kind:'enter-village',noteId:point.noteId});
 const gp1=roomView(entered,false,undefined,a),gp2=roomView(entered,false,undefined,b);
 assert.equal(gp1.villageNpcs.filter(n=>n.institution).length,6);assert.equal(gp2.villageNpcs.filter(n=>n.institution).length,6);
 assert.ok(gp1.villageNpcs.some(n=>n.id===fisher.id&&n.relationships[0].benefit==='private benefit A'));
 assert.ok(!gp2.villageNpcs.some(n=>n.id===fisher.id));
 assert.doesNotMatch(JSON.stringify(gp1.villageNpcs),/SECRET|private benefit B|knownBy|templateId|battleState/);
 assert.doesNotMatch(JSON.stringify(gp1),/SECRET NOTES|SECRET GOAL|private benefit B/);assert.doesNotMatch(JSON.stringify(gp2),/SECRET NOTES|SECRET GOAL|private benefit A/);
 const opened=await act(entered,{kind:'village-npc',op:'edit',npcId:fisher.id,changes:{open:true}});
 const publicFisher=projectVillageNpcs(opened,false,b).find(n=>n.id===fisher.id);assert.equal(publicFisher.description,'public info');assert.deepEqual(publicFisher.relationships,[]);
 const left=await act(opened,{kind:'leave-village'});
 assert.equal(projectVillageNpcs(left,false,b).filter(n=>n.institution).length,6);assert.ok(projectVillageNpcs(left,false,b).every(n=>!n.canInteract));
});
test('two actual scene tokens keep same world NPC and shared stamina after edits, reload and backup',async()=>{
 const {room,point}=fixture();const npc=room.villageNpcs.people.find(n=>n.institution==='smithy');
 const create=async r=>act(r,{kind:'battle-create',blank:{columns:8,rows:8},hex:{q:0,r:0},name:'Village'});
 const add=async r=>act(r,{kind:'battle-add-opponent',revision:r.battleScene.revision,sceneId:r.battleScene.id,worldNpcId:npc.id});
 const first=await create(room);assert.ok(first,'scene created');
 const placed=await add(first);assert.ok(placed,'world NPC added');
 const p=placed.battleScene.participants[0];assert.equal(p.worldNpcId,npc.id);
 const edited=await act(placed,{kind:'battle-update-opponent',sceneId:placed.battleScene.id,revision:placed.battleScene.revision,id:p.id,changes:{stats:{...p.stats,stamina:1}}});
 assert.equal(edited.villageNpcs.people.find(n=>n.id===npc.id).battleState.stats.stamina,1);
 const second=await add(await create(edited));const q=second.battleScene.participants[0];assert.equal(q.worldNpcId,npc.id);assert.notEqual(p.id,q.id);assert.equal(q.stats.stamina,1);
 assert.equal(await add(second),null,'duplicate participant within a scene denied');
 const updated=await act(second,{kind:'battle-update-opponent',sceneId:second.battleScene.id,revision:second.battleScene.revision,id:q.id,changes:{stats:{...q.stats,stamina:2}}});
 assert.equal(updated.battleSceneArchive[placed.battleScene.id].participants[0].stats.stamina,2);
 assert.equal(updated.battleSceneArchive[placed.battleScene.id].participants[0].worldNpcId,npc.id);
 assert.equal(updated.battleScene.participants[0].worldNpcId,npc.id);
 const restored=restoreRoom(serialiseRoom(updated),new Set([point.icon]));assert.equal(restored.villageNpcs.people.find(n=>n.id===npc.id).battleState.stats.stamina,2);
 const valid={...restored,mapDigest:await digest(['crows',restored.authorSave.map])};
 const snapshot=await confirmedMasterBackup(valid,digest);
 assert.equal(snapshot.recovery.villageNpcs.people.find(n=>n.id===npc.id).battleState.stats.stamina,2);
});
