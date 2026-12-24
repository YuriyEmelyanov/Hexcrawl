import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {classicCreatureCatalog,getClassicCreature} from '../scripts/vtt-preview/creature-catalog.mjs';
import {candidateRoom,nextRoom,roomHeroView,restoreRoom,serialiseRoom} from '../scripts/vtt-preview/room-model.mjs';
import {projectBattleScene,readBattleScene} from '../scripts/vtt-preview/battle-scene.mjs';
import {heroAvatarSource} from '../scripts/vtt-preview/hero-identity.mjs';
import {readClassicCompanion} from '../src/vttHeroCards.ts';

const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const a={id:crypto.randomUUID(),name:'A',digest:digest('a'.repeat(64))},b={id:crypto.randomUUID(),name:'B',digest:digest('b'.repeat(64))};
const save={schema:'hexcrawl-map',version:10,counters:{},ui:{generationMode:'classic',isMapRotated:false},map:{regions:[{biomeId:'forest',heightLevel:1,hexes:[{q:0,r:0}]}],terrainByHexKey:{},biomeOverrideByHexKey:{}}};
const paths=new Set(), opts=(player=a)=>({sharedHeroControl:true,heroAccessToken:(player===a?'a':'b').repeat(64),digestMap:digest});
const initial=async()=>({...await candidateRoom({save,position:{q:0,r:0},routes:[],marks:[],pois:[]},digest,paths),
 masterKey:'c'.repeat(32),playerPath:'/play/'+'d'.repeat(22),mapDigest:digest(['classic',save.map]),retiredPlayerKeys:[],
 heroCards:[],heroAccess:{revision:1,players:[a,b],assignments:{}}});
const act=(room,action,master=true,player=a)=>nextRoom(room,{revision:room.state.revision,...action},master,opts(player));
const battle=(room,action,master=true,player=a)=>act(room,{sceneId:room.battleScene?.id,revision:room.battleScene?.revision,...action},master,player);
const add=(id,role,templateId,seats,name,player=a)=>({kind:'create-hero',id,classicCompanion:{role,templateId,seats},companionName:name,companionSpecialty:'Тестовая специальность',companionPlayerId:player.id});
test('neutral creature catalogue is a whitelist of names, art, size and description',()=>{
 assert.equal(classicCreatureCatalog.length,117);
 assert.deepEqual(['monster','animal','human'].map(k=>classicCreatureCatalog.filter(p=>p.category===k).length),[45,33,39]);
 assert.equal(new Set(classicCreatureCatalog.map(p=>p.token)).size,117);
 for(const p of classicCreatureCatalog){
  assert.deepEqual(Object.keys(p).sort(),['id','category','description','name','size','token'].sort());
  assert.ok(p.description.ru&&p.description.en);assert.doesNotMatch(JSON.stringify(p.name),/Power|мощь/i);
 }
});
test('Classic catalog opponent manual parameters, description, no rules or hidden data leak, action and custom condition persist',async()=>{
 let room=await battle(await initial(),{kind:'battle-create',blank:{columns:12,rows:10},private:true});
 room=await battle(room,{kind:'battle-add-opponent',profileId:'angel-a',position:{col:5,row:5}});
 assert.ok(room);
 const id=room.battleScene.participants[0].id;
 const hp={id:crypto.randomUUID(),name:'Хиты',kind:'maximum',current:3,maximum:8};
 const action={id:crypto.randomUUID(),kind:'fixed',name:'Свет',effect:'Описание'};
 room=await battle(room,{kind:'battle-update-opponent',id,changes:{description:'Светящийся странник',classicFields:[hp],actions:[action]}});
 assert.deepEqual(room.battleScene.participants[0].stats,{});
 assert.equal(room.battleScene.participants[0].profileId,undefined);
 assert.equal(projectBattleScene(room,false,a.id),undefined);
 room=await battle(room,{kind:'battle-open'});
 const conditionId=crypto.randomUUID(),label='Проклятие';
 assert.equal(await battle(room,{kind:'battle-classic-condition',id,conditionId,label,icon:'Unconscious',enabled:true},false),null);
 room=await battle(room,{kind:'battle-classic-condition',id,conditionId,label,icon:'Unconscious',enabled:true});
 assert.equal(projectBattleScene(room,false,a.id).participants[0].classicConditions[0].label,label);
 assert.equal(projectBattleScene(room,false,a.id).participants[0].classicFields,undefined);
 const roll={kind:'battle-opponent-action',sceneId:room.battleScene.id,revision:room.battleScene.revision,participantId:id,requestId:crypto.randomUUID(),actionId:action.id};
 const resolved=await act(room,roll);assert.ok(resolved);
 assert.equal(resolved.rollHistory.length,1);assert.deepEqual(resolved.rollHistory[0].rolls,[]);
 assert.equal(await act(resolved,roll),resolved);
 const restored=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(resolved))),paths);
 assert.deepEqual(restored.battleScene, JSON.parse(JSON.stringify(resolved.battleScene)));
});
test('Classic hireling and mount: GM creates, assigns, item stays neutral, two riders move together and third rejected',async()=>{
 let room=await initial();const mountId=crypto.randomUUID(),first=crypto.randomUUID(),second=crypto.randomUUID(),third=crypto.randomUUID();
 const mountCommand=add(mountId,'mount','elephant',2,'Слон');
 assert.equal(await act(room,mountCommand,false),null);
 room=await act(room,mountCommand);assert.ok(room);
 assert.equal(await act(room,mountCommand),room);
 for(const [id,name] of [[first,'Страж'],[second,'Проводник'],[third,'Третий']])room=await act(room,add(id,'hireling','guide',0,name));
 assert.equal(room.heroCards.length,4);assert.ok(room.heroCards.every(c=>!c.crow));
 assert.equal(heroAvatarSource(room.heroCards[0]),getClassicCreature('elephant').token);
 const mine=await roomHeroView(room,opts().heroAccessToken,digest,true),foreign=await roomHeroView(room,opts(b).heroAccessToken,digest,true);
 assert.equal(mine.cards.length,4);assert.equal(foreign.cards.length,0);
 const item={kind:'classic-inventory-add',holder:first,slot:0,definitionId:'crow-pt3-item-sword',requestId:crypto.randomUUID()};
 assert.equal(await act(room,item,false,b),null);
 room=await act(room,item,false);assert.ok(room);
 assert.equal(room.inventory.entries[0].gear,undefined);
 room=await battle(room,{kind:'battle-create',blank:{columns:12,rows:10}});
 for(const [heroId,col,row] of [[mountId,3,3],[first,2,3],[second,3,2],[third,6,3]])room=await battle(room,{kind:'battle-add-hero',heroId,position:{col,row}});
 const [mount,p1,p2,p3]=room.battleScene.participants;
 assert.equal(mount.size,3);assert.equal(mount.mountSeats,2);
 for(const p of [p1,p2]){room=await battle(room,{kind:'battle-mount',id:p.id,mountId:mount.id},false);assert.ok(room);}
 assert.equal(await battle(room,{kind:'battle-mount',id:p3.id,mountId:mount.id},false),null);
 assert.equal(await battle(room,{kind:'battle-move',id:mount.id,position:{col:7,row:6}},false,b),null);
 room=await battle(room,{kind:'battle-move',id:mount.id,position:{col:7,row:6}},false);assert.ok(room);
 for(const p of room.battleScene.participants.slice(0,3))assert.deepEqual(p.position,{col:7,row:6});
 const restored=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(room))),paths);
 assert.deepEqual(restored.heroCards[0].classicCompanion,room.heroCards[0].classicCompanion);
 assert.equal(projectBattleScene(restored,false,a.id).participants[0].token,getClassicCreature('elephant').token);
 assert.equal(restored.inventory.entries[0].holder,first);
 const dismounted=await battle(restored,{kind:'battle-dismount',id:p1.id},false);assert.ok(dismounted);
 assert.equal(dismounted.battleScene.participants[1].mountedOn,undefined);
});

test('ordinary Classic pets: all animal portraits allowed, no mount capacity, owner can control the token and inventory',async()=>{
 let room=await initial();const id=crypto.randomUUID();
 for(const creature of classicCreatureCatalog.filter(p=>p.category==='animal'))assert.deepEqual(readClassicCompanion({role:'pet',templateId:creature.id,seats:0}),{role:'pet',templateId:creature.id,seats:0});
 assert.equal(await act(room,add(id,'pet','commoner',0,'Пушок')),null);
 assert.equal(await act(room,add(id,'pet','dog',1,'Пушок')),null);
 room=await act(room,add(id,'pet','dog',0,'Пушок'));assert.ok(room);
 const card=room.heroCards[0];assert.equal(card.classicCompanion.role,'pet');assert.equal(card.crow,undefined);assert.equal(heroAvatarSource(card),getClassicCreature('dog').token);
 room=await act(room,{kind:'classic-inventory-add',holder:id,slot:0,definitionId:'crow-pt3-item-sword',requestId:crypto.randomUUID()},false);assert.ok(room);
 assert.equal(room.inventory.entries[0].gear,undefined);
 room=await battle(room,{kind:'battle-create',blank:{columns:12,rows:10}});room=await battle(room,{kind:'battle-add-hero',heroId:id,position:{col:2,row:2}});
 const token=room.battleScene.participants[0];assert.equal(token.size,1);assert.equal(token.mountSeats,undefined);
 assert.equal(await battle(room,{kind:'battle-move',id:token.id,position:{col:3,row:2}},false,b),null);
 room=await battle(room,{kind:'battle-move',id:token.id,position:{col:3,row:2}},false);assert.ok(room);
 const saved=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(room))),paths);assert.equal(saved.heroCards[0].classicCompanion.role,'pet');assert.deepEqual(saved.battleScene.participants[0].position,{col:3,row:2});
 assert.equal(projectBattleScene(saved,false,a.id).participants[0].token,getClassicCreature('dog').token);
});
