import test from 'node:test';
import assert from 'node:assert/strict';
import {generateTravelEncounter} from '../scripts/vtt-preview/crow-travel-encounters.mjs';
import {getCrowOpponent} from '../scripts/vtt-preview/crow-opponents-catalog.mjs';

const die=(n,s)=>(n-.5)/s;
const seq=(...values)=>()=>values.length?values.shift():.5;
const tableRolls=(...values)=>seq(...values.map(([n,s])=>die(n,s)));
const room=(biome='open_plains',month=4)=>({
 state:{position:{q:0,r:0}},cells:new Map([['0,0',{q:0,r:0,biome,height:1}]]),
 calendar:month?{mode:'date',date:{year:100,month,day:1}}:{mode:'off'},
 heroCards:[],expedition:{profiles:[]}
});
const run=(category,values,r=room(),option)=>generateTravelEncounter(r,category,tableRolls(...values),option);
const ids=x=>(x.actors??[]).map(a=>a.id);
const actorCounts=x=>Object.fromEntries((x.actors??[]).map(a=>[a.id,a.n]));
const valid=x=>{
 for(const lang of ['ru','en']){assert.ok(x[lang].length>0);assert.ok(x[lang].length<=500,x[lang]);}
 for(const a of x.actors??[]){assert.ok(getCrowOpponent(a.id),a.id);assert.ok(Number.isInteger(a.n)&&a.n>0&&a.n<=100);}
 assert.equal(ids(x).length,new Set(ids(x)).size);
};

test('merchant sales boundaries, institution level, correct buying price and omitted Enchanter mapping',()=>{
 const expected=[
  [1,'Alchemist Lv 1','alchemist'],[10,'Alchemist Lv 1','alchemist'],
  [11,'Alchemist Lv 2','alchemist'],[15,'Alchemist Lv 2','alchemist'],
  [16,'Alchemist Lv 3','alchemist'],[18,'Alchemist Lv 3','alchemist'],
  [19,'Alchemist Lv 4','alchemist'],[20,'Alchemist Lv 4','alchemist'],
  [21,'Blacksmith Lv 1','blacksmith'],[40,'Blacksmith Lv 4','blacksmith'],
  [41,'Bookseller Lv 1','sage-power-6'],[60,'Bookseller Lv 4','sage-power-6'],
  [61,'Enchanter Lv 1',null],[80,'Enchanter Lv 4',null],
  [81,'General store Lv 1','commoner'],[90,'General store Lv 1','commoner'],
  [91,'General store Lv 2','commoner'],[95,'General store Lv 2','commoner'],
  [96,'General store Lv 3','commoner'],[98,'General store Lv 3','commoner']
 ];
 for(const [roll,label,id] of expected){
  const x=run('merchant',[[roll,100],[7,10]]);
  assert.ok(x.en.includes(label),x.en);
  assert.match(x.en,/Merchant buys goods at 70%/);
  assert.equal(ids(x)[0],id??undefined);
  if(!id)assert.match(x.en,/GM chooses merchant profile/);
  valid(x);
 }
});

test('merchant two distinct consecutive institutions, no extra merchant, bounded repeat, explicit profile choice',()=>{
 const x=run('merchant',[[99,100],[5,100],[17,100],[35,100],[4,10]]);
 assert.match(x.en,/Alchemist Lv 3 \+ Blacksmith Lv 2/);assert.match(x.en,/GM chooses merchant profile/);
 assert.equal(x.actors,undefined);valid(x);
 const stuck=generateTravelEncounter(room(),'merchant',()=>.999);
 assert.match(stuck.en,/2 different institutions\/levels — GM chooses/);valid(stuck);
});
test('guard rolls per active party member, hireling included, archived/away excluded and Archer Power 8 is not invented',()=>{
 const r=room();
 r.heroCards=[{id:'one'},{id:'hire',crow:{hirelingProfile:'...'}},{id:'away'},{id:'archived',archived:true}];
 r.expedition.profiles=[{id:'one',away:false},{id:'hire',away:false},{id:'away',away:true},{id:'archived',away:false}];
 // 1 + 2 = 3 guards, one of whom has absent printed profile Archer8.
 const x=run('merchant',[[1,6],[2,6],[5,100],[1,10],[21,100],[20,100],[100,100]],r);
 assert.match(x.en,/guards 3/);assert.match(x.en,/Archer Power 8 \(21\): GM chooses profile/);
 assert.deepEqual(actorCounts(x),{'archer-power-7':1,'warrior-sword-power-10':1,'alchemist':1});
 valid(x);
});

test('touched table exact gap 29, reaction boundaries and known profiles',()=>{
 const expected=[[28,'cultist-power-7'],[29,null],[30,'cultist-power-10'],[1,'alchemist'],[100,'warrior-sword-power-10']];
 for(const [roll,id] of expected){
  const x=run('touched',[[1,6],[roll,100],[14,100]]);
  assert.match(x.en,/Cannibals/);assert.equal(ids(x)[0],id??undefined);
  if(!id)assert.match(x.en,/Table gap d100 \(29\): GM chooses profile/);
  valid(x);
 }
 const boundaries=[[10,'Bandits'],[11,'Cannibals'],[14,'Cannibals'],[15,'Contest'],[18,'Contest'],[19,'Cruel'],[22,'Cruel'],[23,'Necromantic'],[32,'Necromantic'],[33,'God-haters'],[36,'God-haters'],[37,'Deceivers'],[40,'Deceivers'],[41,'Despondent'],[44,'Despondent'],[45,'Destructive'],[48,'Destructive'],[49,'Braggarts'],[52,'Braggarts'],[53,'Greedy'],[56,'Greedy'],[57,'Lore seekers'],[60,'Lore seekers'],[61,'Mage hunters'],[64,'Mage hunters'],[65,'Monster-haters'],[68,'Monster-haters'],[69,'Monster devotees'],[72,'Monster devotees'],[73,'Sluggish'],[76,'Sluggish'],[77,'Suspicious'],[80,'Suspicious'],[81,'Thieves'],[84,'Thieves'],[85,'Tyrant'],[88,'Tyrant'],[89,'Vain'],[92,'Vain'],[93,'Violent'],[96,'Violent'],[97,'Corrupted Crows'],[100,'Corrupted Crows']];
 for(const [roll,label] of boundaries){
  const x=run('touched',[[1,6],[3,100],[roll,100]]);assert.ok(x.en.includes(label),x.en);valid(x);
 }
});

test('traveler profiles and all ten situations including conditional rewards and extra actors',()=>{
 const behaviors=[
 [1,'Hunt'],[2,'Battle'],[3,'Camping'],[4,'Crows'],[5,'Injury'],[6,'Lost'],[7,'Escort'],[8,'Monster pursuit'],[9,'Starving'],[10,'Treasure hunt']
 ];
 for(const [roll,label] of behaviors){
  const x=run('traveler',[[1,10],[24,100],[roll,10]]);
  assert.equal(x.actors[0].id,'commoner');assert.ok(x.en.includes(label),x.en);
  assert.match(x.en,/wary until shown kindness/);valid(x);
  assert.equal(x.en.includes('Reward if helped'),[1,2,5,6,7,9,10].includes(roll));
 }
 const battle=run('traveler',[[1,10],[24,100],[2,10],[1,6],[1,6],[28,100],[29,100],[1,6],[3,6],[6,6]]);
 assert.deepEqual(actorCounts(battle),{commoner:1,'cultist-power-7':1});
 assert.match(battle.en,/2 touched \(bandits\)/);assert.match(battle.en,/Table gap d100 \(29\): GM chooses profile/);
 assert.match(battle.en,/Reward if helped: 600 gc/);valid(battle);
 const hunting=run('traveler',[[1,10],[24,100],[1,10],[1,100],[1,6]]);
 assert.deepEqual(actorCounts(hunting),{commoner:1,bear:1});valid(hunting);
 const pursued=run('traveler',[[1,10],[24,100],[8,10],[1,100],[6,6]],room(),'undead');
 assert.deepEqual(actorCounts(pursued),{commoner:1,'undead-a':6});valid(pursued);
 for(let i=1;i<=100;i++){
  const result=run('traveler',[[1,10],[i,100],[3,10]]);assert.equal(result.actors.length,1);valid(result);
 }
});

test('weather uses explicit GM climate, not inferred dates or habitat; one roll supplies all four choices when unset',()=>{
 const tests=[
 ['winter',1,'Blizzard','4d6/3d6/2d6'],['winter',2,'Cold snap','3d6/2d6/1d6'],
 ['desert',1,'Heat wave','2d6/1d6/0'],['desert',2,'Sandstorm','ambiguous modifier'],
 ['spring',1,'Rain','−(1d6+1)/−1/0'],['autumn',2,'Thunderstorm','−2d6/−1d6/0'],
 ['summer',1,'Heat wave','2d6/1d6/0'],['summer',2,'Thunderstorm','Bane']
 ];
 for(const [climate,roll,word,mechanic] of tests){
  const r=room('snow_plains',7);r.calendar={...r.calendar,climate};
  const x=run('weather',[[roll,2]],r);assert.ok(x.en.includes(word),x.en);assert.ok(x.en.includes(mechanic),x.en);assert.match(x.en,/24 h/);assert.equal(x.weatherOptions.length,1);assert.equal(x.weatherAuto,true);valid(x);
 }
 const odd=run('weather',[[1,2]],room('desert',12));assert.match(odd.en,/Choose a season/);assert.deepEqual(odd.weatherClimates.map(row=>row.weather),['blizzard','rain','heatWave','heatWave']);valid(odd);
 const even=run('weather',[[2,2]],room('snow_plains',null));assert.deepEqual(even.weatherClimates.map(row=>row.weather),['coldSnap','thunderstorm','thunderstorm','sandstorm']);assert.equal(even.weatherClimates.length,4);valid(even);
 const strong=run('strong',[]);assert.match(strong.en,/1d10 hexes/);assert.match(strong.en,/No encounter if protected by beacon all day/);valid(strong);
});

test('deterministic output remains serializable, all known IDs from bestiary',()=>{
 const r=room();r.heroCards=Array.from({length:6},(_,i)=>({id:String(i)}));
 for(const category of ['merchant','touched','traveler','weather','strong'])for(let i=0;i<100;i++){
  const a=generateTravelEncounter(r,category,()=>i/100);
  valid(a);
 }
});
