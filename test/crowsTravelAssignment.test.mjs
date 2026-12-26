import {test} from 'node:test';
import assert from 'node:assert/strict';
import {crowTravelProjection} from '../scripts/vtt-preview/roster.mjs';
import {pace,movementLabel} from '../src/expedition.ts';
import {dawn} from '../src/crowsDay.ts';
const heroes=[{id:'a',name:'Мира',away:false,pace:3,gear:0,limit:10,load:0},{id:'b',name:'Рен',away:false,pace:6,gear:0,limit:10,load:0}];
const pets=[{id:'horse-a',heroId:'a',type:'riding-horse',stamina:15},{id:'horse-b',heroId:'b',type:'draft-horse',stamina:10}];
const roster={pets,vehicles:[],members:[],cargo:[],passengerSlots:10};
const calc=(r,hs=heroes,assets=[])=>{const j={heroes:hs,assets,day:dawn,segments:[],steps:0,crowTravel:crowTravelProjection(r,hs.filter(h=>!h.away).map(h=>h.id),{entries:[]},assets)};return {j,...pace(j)};};
test('PT3 p24: active rider substitutes mount Speed and slowest walking or mounted creature limits party',()=>{
 let s=calc(roster);assert.equal(s.calculated,3);assert.equal(s.mounted,false);assert.equal(s.walking[0].id,'a');
 const a={heroId:'a',mode:'mount',petId:'horse-a'},b={heroId:'b',mode:'mount',petId:'horse-b'};
 s=calc({...roster,members:[a]});assert.equal(s.calculated,6);assert.equal(s.walking[0].id,'b');assert.equal(s.mounted,false);assert.equal(movementLabel(s.j,true),'Пешком');assert.equal(s.day.total,2);
 s=calc({...roster,members:[a,b]});assert.equal(s.calculated,8);assert.equal(s.mounted,true);assert.equal(s.rideLimitHero.id,'b');assert.equal(s.walking.length,0);assert.equal(s.day.total,3);assert.equal(movementLabel(s.j,true),'Верхом');
 const restored=JSON.parse(JSON.stringify(s.j));assert.equal(pace(restored).calculated,8);assert.deepEqual(restored.crowTravel.assignments,[{id:'a',mode:'mount',speed:10},{id:'b',mode:'mount',speed:8}]);assert.doesNotMatch(JSON.stringify(restored.crowTravel),/horse-[ab]/);
 s=calc({...roster,members:[a,{heroId:'b',mode:'unassigned'}]});assert.equal(s.calculated,6);assert.equal(s.walking[0].id,'b');
});
test('unridden active animals may limit journey, parked/base animals do not, unavailable assignments require known speed',()=>{
 const hs=heroes.map(h=>({...h,pace:10}));let s=calc({...roster,pets:[{...pets[0],type:'donkey'}]},hs);assert.equal(s.calculated,6);assert.equal(s.animalLimit,true);
 s=calc({...roster,pets:[{...pets[0],type:'donkey',stashId:'home'}]},hs);assert.equal(s.calculated,10);
 s=calc({...roster,pets:[{...pets[0],type:'donkey'}]},hs.map(h=>h.id==='a'?{...h,away:true}:h));assert.equal(s.calculated,10);
 s=calc({...roster,pets:[{...pets[0],stamina:0}],members:[{heroId:'a',mode:'mount',petId:'horse-a'}]},hs);assert.equal(s.calculated,null);assert.equal(s.unknownPace,true);assert.equal(s.day.ready,false);
});
test('assigned water vehicle uses its real speed; ordinary legacy/Classic calculation unchanged',()=>{
 const v={id:'canoe',type:'canoe',label:'Каноэ',cargoSlots:0};const hs=heroes.map(h=>({...h,pace:10}));let s=calc({...roster,pets:[],vehicles:[v],members:[{heroId:'a',mode:'driver',vehicleId:v.id},{heroId:'b',mode:'passenger',vehicleId:v.id}]},hs);assert.equal(s.calculated,5);assert.equal(s.vehicleTravel,true);assert.equal(movementLabel(s.j,true),'Едем');
 const assets=hs.map((h,i)=>({id:'legacy-'+i,holder:h.id,kind:'horse',seats:1,speed:8}));s=calc({...roster,pets:[]},hs,assets);assert.equal(s.j.crowTravel,undefined);assert.equal(s.calculated,8);
 assert.equal(pace({...s.j,day:undefined,manual:0,km:1}).speed,8);
});

test('mixed saved expedition mounts and assigned modern animals preserve pooled legacy seats without guessing riders or double-counting migrated assets',()=>{
 const typed={pets:[pets[0]],vehicles:[],members:[{heroId:'a',mode:'mount',petId:'horse-a'}],cargo:[],passengerSlots:10};
 const old={id:'old-b',holder:'b',kind:'horse',seats:1,speed:8};
 const same={id:'horse-a',holder:'a',kind:'horse',seats:1,speed:10};
 const parked={id:'parked',holder:'stash',kind:'horse',seats:1,speed:3};
 let s=calc(typed,heroes,[old,same,parked]);assert.equal(s.seats,2);assert.equal(s.calculated,8);assert.equal(s.mounted,true);assert.equal(s.j.crowTravel.legacySeats,1);assert.equal(s.j.crowTravel.legacySpeed,8);assert.equal(s.j.crowTravel.assignments.find(a=>a.id==='b').mode,'foot');assert.doesNotMatch(JSON.stringify(s.j.crowTravel),/old-b|parked|horse-a/);
 s=calc(typed,heroes,[same,parked]);assert.equal(s.seats,1);assert.equal(s.mounted,false);assert.equal(s.calculated,6);
 const partial=[...heroes,{id:'c',name:'К',away:false,pace:4,gear:0,limit:10,load:0}];s=calc(typed,partial,[old]);assert.equal(s.seats,2);assert.equal(s.mounted,false);assert.equal(s.calculated,4,'partial pooled legacy seats cannot guess which walker is mounted');
 assert.equal(pace(JSON.parse(JSON.stringify(calc(typed,heroes,[old]).j))).calculated,8);
});
