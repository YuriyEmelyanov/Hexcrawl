import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nextRoom,roomHeroView} from '../scripts/vtt-preview/room-model.mjs';
import {readExpedition} from '../scripts/vtt-preview/expedition.mjs';

const uuid=()=>crypto.randomUUID();
const actor={id:uuid(),name:'Дозорный',digest:'a'.repeat(64)};
const other={id:uuid(),name:'Чужой',digest:'b'.repeat(64)};
const hero=uuid(), outsider=uuid(), token='c'.repeat(64);
const opts=(player=actor)=>({sharedHeroControl:true,heroAccessToken:token,digestMap:async()=>player.digest});
const action=(room,a,player=actor)=>nextRoom(room,{...a,kind:'expedition',revision:room.state.revision},false,opts(player));
const project=(room,player=actor)=>roomHeroView(room,token,opts(player).digestMap,true);
function fixture(){
 const at={q:0,r:0},visible={q:1,r:0},secret={q:0,r:1};
 const cards=[hero,outsider].map(id=>({id,revision:0,name:'Crow',description:'',crow:{edition:'PT3',version:1}}));
 return {at,visible,secret,room:{state:{position:at,mapMode:'crows',revision:0},
  heroCards:cards,heroAccess:{revision:1,players:[actor,other],assignments:{[hero]:actor.id,[outsider]:other.id}},
  cells:new Map([at,visible,secret].map(p=>[p.q+','+p.r,{...p,height:1}])),
  visibilityOverrides:{'hex:0,1':'hide'},pois:new Map(),marks:[],routes:[],history:['0,0']}};
}

test('Crows stash locations use one store ID, only visible map cells, and existing custody/disclosure',async()=>{
 const {room,at,secret,visible}=fixture(),storeId=uuid();
 const create={op:'store',storeId,hero,name:'Старый мост',location:visible};
 assert.equal(await action(room,{...create,location:secret}),null);
 assert.equal(await action(room,{...create,location:{q:3,r:20}}),null);
 assert.equal(await action(room,{...create,location:{q:'1',r:0}}),null);
 assert.equal(await action(room,create,other),null);
 const created=await action(room,create);
 assert.deepEqual(created.expedition.stores,[{id:storeId,owner:hero,name:create.name,location:visible}]);
 assert.equal(created.pois,room.pois,'no additional point or marker');
 assert.equal((await project(created,other)).expedition.stores.some(s=>s.id===storeId),false);
 assert.deepEqual((await project(created)).expedition.stores.find(s=>s.id===storeId).location,visible);
 assert.equal(await action(created,{op:'locate-store',storeId,location:at},other),null);
 assert.equal(await action(created,{op:'locate-store',storeId,location:secret}),null);
 const moved=await action(created,{op:'locate-store',storeId,location:at});
 const restored={...moved,expedition:readExpedition(structuredClone(moved.expedition),moved.heroCards)};
 assert.deepEqual((await project(restored)).expedition.stores.find(s=>s.id===storeId).location,at);
 assert.equal(restored.expedition.stores.length,1);
 const hidden={...moved,visibilityOverrides:{...moved.visibilityOverrides,'hex:0,0':'hide'}};
 assert.equal((await project(hidden)).expedition.stores.find(s=>s.id===storeId).location,undefined);
 assert.equal(await action(moved,{op:'locate-store',storeId:'shared',location:at}),null);
 const master=await nextRoom(moved,{kind:'expedition',op:'locate-store',storeId,location:secret,revision:moved.state.revision},true,opts());
 assert.deepEqual(master.expedition.stores[0].location,secret);
 assert.equal((await project(master)).expedition.stores.find(s=>s.id===storeId).location,undefined);
 assert.equal(await nextRoom(moved,{kind:'expedition',op:'locate-store',storeId,location:{q:20,r:0},revision:moved.state.revision},true,opts()),null);
});
