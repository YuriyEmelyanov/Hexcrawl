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

test('a stash is created at the actual party position, not any selected visible hex',async()=>{
 const {room,at,secret,visible}=fixture(),storeId=uuid();
 const create={op:'store',storeId,hero,name:'Старый мост'};
 assert.equal(await action(room,{...create,location:secret}),null);
 assert.equal(await action(room,{...create,location:visible}),null);
 assert.equal(await action(room,{...create,location:{q:3,r:20}}),null);
 assert.equal(await action(room,{...create,location:{q:'1',r:0}}),null);
 assert.equal(await action(room,create,other),null);
 assert.equal(await action(room,{...create,hero:''}),null,'only GM creates a communal local stash');
 const created=await action(room,create);
 assert.deepEqual(created.expedition.stores,[{id:storeId,owner:hero,name:create.name,location:at}]);
 assert.equal(created.pois,room.pois,'no additional point or marker');
 assert.equal((await project(created,other)).expedition.stores.some(s=>s.id===storeId),false);
 assert.deepEqual((await project(created)).expedition.stores.find(s=>s.id===storeId).location,at);
 assert.equal((await project(created)).expedition.stores.some(s=>s.id==='shared'),false);
 assert.equal(await action(created,{op:'locate-store',storeId,location:visible}),null);
 assert.equal(await nextRoom(created,{kind:'expedition',op:'locate-store',storeId,location:visible,revision:created.state.revision},true,opts()),null);
 const away={...created,state:{...created.state,position:visible,revision:2}};
 const saved={...away,expedition:readExpedition(structuredClone(away.expedition),away.heroCards)};
 assert.equal((await project(saved)).expedition.stores.some(s=>s.id===storeId),false);
 assert.equal((await project({...saved,state:{...saved.state,position:at}})).expedition.stores[0].id,storeId);
});
