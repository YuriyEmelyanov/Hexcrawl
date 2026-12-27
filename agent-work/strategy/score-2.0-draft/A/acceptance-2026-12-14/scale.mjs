import {candidateRoom,roomView} from '../scripts/vtt-preview/room-model.mjs';
import {readFileSync as read} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const small=read('test/fixtures/classic-six-regions-seed42.json','utf8');
const save=JSON.parse(small);
const hexes=Array.from({length:10000},(_,i)=>({q:i%100,r:Math.floor(i/100)}));
save.map.regions=Array.from({length:100},(_,i)=>({...save.map.regions[0],id:i+1,hexes:hexes.slice(100*i,100*i+100)}));
save.map.terrainByHexKey={};
save.map.biomeOverrideByHexKey={};
const icon='/mill.svg',paths=new Set([icon]);
const places=hexes.filter((_,i)=>i%20===0).map(h=>({...h,icon,fill:'#445566'}));
const routes=Array.from({length:200},(_,i)=>({kind:i%2?'river':'road',points:[[i*24,28],[i*24+24,14]],width:2}));
const large=JSON.stringify({save,position:{q:0,r:0},marks:[],routes,pois:places});
console.log('SHA256',createHash('sha256').update(large).digest('hex'));
const times=[];
for(let i=0;i<30;i++){
 const start=performance.now();
 const room=candidateRoom(JSON.parse(large),paths);
 const view=roomView(room,true);
 times.push(performance.now()-start);
 assert.equal(view.cells.length,10000);assert.equal(view.pois.length,500);
 assert.equal(view.routes.length,200);
}
console.log('room ms',JSON.stringify(times),'p95',times.sort((a,b)=>a-b)[28]);
function loadSmall(count){
 let current;
 for(let i=0;i<count;i++)current=candidateRoom({save:JSON.parse(small),position:{q:0,r:1},routes:[],marks:[],pois:[]},paths);
 global.gc();assert.equal(current.cells.size,52);return process.memoryUsage().heapUsed;
}
const growth=[];
for(let i=0;i<3;i++){
 const base=loadSmall(3),after=loadSmall(20);growth.push(100*(after/base-1));console.log({base,after});
}
console.log('Node heap %',growth.sort((a,b)=>a-b));
