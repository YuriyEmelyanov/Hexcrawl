import assert from 'node:assert/strict';
import {expeditionView,readExpedition} from './scripts/vtt-preview/expedition.mjs';
import {rosterView} from './scripts/vtt-preview/roster.mjs';
import {defaults,palette} from './src/expedition.ts';
import {crowWalking} from './scripts/vtt-preview/crow-walking.mjs';

const id=crypto.randomUUID(), item=crypto.randomUUID(), horse=crypto.randomUUID();
const original={id,name:'Iva',description:'Original paper profile',revision:0,crow:{version:1,edition:'PT3'}};
const inventory={entries:[{id:item,holder:id,name:'Rope',quantity:1}],receipts:[]};
const room={state:{mapMode:'crows',position:{q:0,r:0},revision:8},cells:new Map(),inventory,heroCards:[original],
 expedition:readExpedition({...defaults,profiles:[{id,pace:99,wounds:9,load:0,limit:10,away:false,color:palette[0]}],assets:[],stores:[]},[original])};
assert.equal(room.expedition.profiles[0].pace,99);
assert.equal(room.expedition.profiles[0].wounds,9);
const observed=[];
for(const [v,need] of [[{},null],[{speed:0},0],[{speed:5},5],[{speed:5,wound8:1},5],[{speed:5,wound8:1,slotEntry8:item},4],[{speed:5,wound8:1,slotEntry10:item},5]]){
 const card={...original,crow:{...original.crow,...v}};
 const fn=crowWalking(card.crow,k=>inventory.entries.some(e=>e.id===k)).speed;
 const exp=expeditionView({...room,heroCards:[card]},[]).heroes[0];
 assert.equal(fn,need);
 assert.equal(exp.unknownPace,need===null);
 assert.equal(exp.publicWalk,need===null?undefined:need);
 const ros={members:[{heroId:id, mode:'foot'}],vehicles:[],pets:[],cargo:[]};
 assert.equal(rosterView(ros,[card],true,inventory).members[0].speed,need===null?undefined:need);
 if(need===null){
  const mount={id:horse,heroId:id,type:'riding-horse',label:'Wind',stamina:15};
  assert.equal(rosterView({...ros,pets:[mount],members:[{heroId:id,mode:'mounted',petId:horse}]},[card],true,inventory).members[0].speed,10);
  assert.equal(rosterView({...ros,pets:[mount]},[card],true,inventory).members[0].speed,undefined);
 }
 observed.push({sheet:fn,expedition:exp.publicWalk??null,roster:need,legacyPace:99,legacyWounds:9});
}
console.log(JSON.stringify({observed,mountedUnknownWalkSpeed:10,dismountedUnknownWalkSpeed:null},null,2));
