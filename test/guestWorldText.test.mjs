import test from 'node:test';
import assert from 'node:assert/strict';
import {roomView} from '../scripts/vtt-preview/room-model.mjs';

const world={name:'Мир проверки',description:'Первый абзац.\n\nВторой абзац.'};
const room={
 state:{position:{q:0,r:0},revision:0,proposal:null,mapMode:'crows',rotated:false},
 cells:new Map([[0,0],[1,0],[2,0]].map(([q,r])=>[q+','+r,{q,r,biome:'open_plains',height:1}])),
 routes:[],marks:[],pois:new Map(),history:['0,0'],
 authorSave:{map:{world:{...world,private:'UNPROJECTED'},gmEntityNotes:{world:'DO NOT LEAK'},gmNotesByHexKey:{'0,0':'HIDDEN'}}}
};

test('guest receives only authored world title and prose without consent to hidden terrain or private notes',()=>{
 const view=roomView(room,false);
 assert.deepEqual(view.world,world);
 assert.ok(!JSON.stringify(view).includes('DO NOT LEAK'));
 assert.ok(!JSON.stringify(view).includes('UNPROJECTED'));
 assert.ok(!JSON.stringify(view).includes('HIDDEN'));
 assert.ok(!Object.hasOwn(view,'authorSave'));
 const old=roomView({...room,authorSave:undefined},false);
 assert.equal(old.world,undefined);
 assert.deepEqual(view.cells,old.cells);assert.deepEqual(view.pois,old.pois);assert.deepEqual(view.routes,old.routes);
 const partial={...room,visibilityOverrides:{'hex:0,0':'hide'}};
 assert.deepEqual(roomView(partial,false).world,world);
 const explicitHidden={...room,visibilityOverrides:Object.fromEntries([...room.cells.keys()].map(k=>['hex:'+k,'hide']))};
 assert.equal(roomView(explicitHidden,false).world,undefined);
 assert.deepEqual(roomView({...explicitHidden,visibilityOverrides:{}},false).world,world);
});
