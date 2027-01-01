import test from 'node:test';
import assert from 'node:assert/strict';
import {crowCraftRecipes,crowCraftRecipe} from '../scripts/vtt-preview/crow-crafting-recipes.mjs';
import {craftAvailability,craftChoices,craftRoll,craftResolve,applyCraftPoints} from '../scripts/vtt-preview/crow-crafting.mjs';
import {crowPT3BaseItemById} from '../scripts/vtt-preview/crow-pt3-base-items.mjs';
import {crowItemStarterKey} from '../scripts/vtt-preview/crow-item-catalogue.mjs';
import {changeCrowDay,campPreview,validDayProcedure,procedureFor} from '../scripts/vtt-preview/crow-day-procedure.mjs';
import {emptyExpedition} from '../scripts/vtt-preview/expedition.mjs';
import {readStoredInventory} from '../scripts/vtt-preview/inventory.mjs';
import {readCrowPortable} from '../scripts/vtt-preview/crow-portable.mjs';
import {dawn} from '../src/crowsDay.ts';
import {emptyProcedure} from '../src/crowsProcedure.ts';
const uuid=()=>crypto.randomUUID(),prefix='crow-pt3-item-';
function fixture({materials=16,member=true,materialId='crafting-material-bar-iron',legacy=false,tool='blacksmith-s-tools',expertise='blacksmithing',mind=1}={}){
 const ada=uuid(),bram=uuid(),a={id:ada,name:'Ada',revision:0,description:'',crow:{edition:'PT3',version:1,mind,agility:1,strength:1,stamina:3,maxStamina:7,effort:1,maxEffort:2,speed:5,xp:0,level:1,restedXP:0,skills:expertise==='blacksmithing'?'Blacksmithing':'Alchemy',rules:{skills:[expertise]}}};
 const b={...a,id:bram,name:'Bram',crow:{...a.crow}};
 const entries=[];
 function add(c,key,n,place,name){
  const base=crowPT3BaseItemById(prefix+key),id=uuid(),catalogue=crowItemStarterKey(base.id);
  const row={id,holder:c.id,name:name??base.en,quantity:n,gear:{width:base.slots,stack:base.stack,itemId:base.id,...(catalogue&&{catalogue})}};
  c.crow[place]=id;entries.push(row);return row;
 }
 add(a,tool,1,'beltEntry1'); add(a,'ration',6,'beltEntry2');
 add(b,tool,1,'beltEntry1'); add(b,'ration',6,'beltEntry2');
 const base=crowPT3BaseItemById(prefix+materialId);
 for(let i=0,left=materials;left>0;i++){const n=Math.min(left,base.stack);add(a,materialId,n,'slotEntry'+(i+1),legacy?'Iron bar':undefined);left-=n;}
 const heroCards=member?[a,b]:[a],inventory={version:1,entries:entries.filter(e=>heroCards.some(c=>c.id===e.holder)),receipts:[]};
 const expedition={...emptyExpedition(),day:{...dawn},profiles:heroCards.map(({id})=>({id,away:false,pace:5,load:0,limit:10,color:'#ff947b'})),assets:[],stores:[]};
 const room={state:{mapMode:'crows',position:{q:0,r:0},revision:0},heroCards,inventory,expedition,roster:{version:1,pets:[],cargo:[],members:[],vehicles:[],receipts:[]},cells:new Map([['0,0',{q:0,r:0,biome:'open_plains',height:1}]]),pois:new Map(),routes:[],marks:[],history:['0,0']};
 return {room,ada,bram,add};
}
const proc=r=>r.expedition.procedure??emptyProcedure();
const cmd=(r,op,extra={},who='master',random=()=>.999)=>changeCrowDay(r,{kind:'expedition',op,revision:r.state.revision,serial:proc(r).serial,...extra},who==='master',who==='master'?[]:r.heroCards.filter(c=>c.id===who),{random});
function draft(r,hero,choice){
 r=cmd(r,'crow-camp-request');
 r=cmd(r,'crow-camp-set',{field:'miasma',value:false});
 r=cmd(r,'crow-camp-set',{field:'outdoors',value:false});
 if(proc(r).last)r=cmd(r,'crow-camp-set',{field:'afterThreeDT',value:true});
 r=cmd(r,'crow-camp-set',{hero,field:'activities',value:'craft'},hero);
 assert.ok(r);
 if(choice!==undefined){r=cmd(r,'crow-camp-set',{hero,field:'craftChoice',value:choice},hero);assert.ok(r);}
 return r;
}
const qty=(r,id,key)=>r.inventory.entries.filter(x=>x.holder===id&&x.gear?.itemId===prefix+key).reduce((n,x)=>n+x.quantity,0);
const projects=(r,id)=>r.inventory.entries.filter(x=>x.holder===id&&x.gear?.craft&&x.quantity>0);
const dice=(...faces)=>()=>{assert.ok(faces.length);return (faces.shift()-.5)/10;};
function roll(r,hero,faces,effort=false,stop=true,edge=0){
 const work=proc(r).rest.crafting.find(x=>x.hero===hero);
 const n=work.rolls.length;
 r=cmd(r,'crow-craft-roll',{hero,rollIndex:n,edge},hero,dice(...faces));assert.ok(r);
 r=cmd(r,'crow-craft-resolve',{hero,rollIndex:n,effort,stop},hero);assert.ok(r);
 return r;
}
test('all 57 standard recipes resolve exact canonical output cards, no enchants',()=>{
 assert.equal(crowCraftRecipes.length,57);
 assert.ok(crowCraftRecipes.every(r=>{const b=crowPT3BaseItemById(r.id);return b?.slots&&b?.stack&&r.complexity>0&&r.goal>0&&r.yield>0;}));
 assert.deepEqual(crowCraftRecipe(prefix+'medium-armor'),{id:prefix+'medium-armor',expertise:'blacksmithing',complexity:1,material:'iron',quantity:16,goal:20,yield:1});
 assert.equal(crowCraftRecipe(prefix+'spear').goal,5);
 assert.equal(crowCraftRecipe(prefix+'torch').yield,4);
 assert.equal(crowCraftRecipe(prefix+'healing-potion').material,'monster');
});
test('multi-rest project uses first positive roll, survives stored/portable validation, completes once; another guest cannot roll',()=>{
 let {room:r,ada,bram}=fixture();
 r=draft(r,ada,'new:'+prefix+'medium-armor');
 assert.ok(campPreview(r).canConfirm);assert.equal(qty(r,ada,'crafting-material-bar-iron'),16);
 assert.equal(cmd(r,'crow-camp-set',{hero:ada,field:'craftChoice',value:'new:'+prefix+'spear'},bram),null);
 const requestId=uuid();
 const selected=r;
 r=cmd(r,'crow-confirm-camp',{requestId});assert.ok(r);
 assert.equal(proc(r).rest.crafting.length,1);assert.equal(qty(r,ada,'crafting-material-bar-iron'),16);
 assert.equal(procedureFor(r,false,[r.heroCards[1]]).procedureRest.crafting.length,0);
 assert.equal(cmd(r,'crow-craft-roll',{hero:ada,rollIndex:0},bram),null);
 r=roll(r,ada,[2,3],false,true);assert.equal(proc(r).serial,2);assert.equal(qty(r,ada,'crafting-material-bar-iron'),0);
 assert.equal(qty(r,ada,'medium-armor'),0);assert.equal(projects(r,ada).length,1);assert.equal(projects(r,ada)[0].gear.craft.points,6);
 assert.ok(validDayProcedure(proc(r)));assert.doesNotThrow(()=>readStoredInventory(structuredClone(r.inventory),r.heroCards));
 const own=r.heroCards[0];const pack=readCrowPortable({schema:'hexcrawl-crows-hero',version:1,edition:'PT3',hero:{name:own.name,description:own.description,crow:own.crow},items:r.inventory.entries.filter(e=>e.holder===ada&&e.quantity).map(({holder,...x})=>x),pets:[],cargo:[]});
 assert.ok(pack);assert.equal(pack.items.find(x=>x.gear?.craft).gear.craft.points,6);
 const previous=r;
 assert.equal(changeCrowDay(r,{kind:'expedition',op:'crow-confirm-camp',revision:selected.state.revision,serial:1,requestId},true),r);
 r=draft(r,ada,'resume:'+projects(r,ada)[0].id);
 r=cmd(r,'crow-confirm-camp',{requestId:uuid()});assert.ok(r);
 r=roll(r,ada,[6,7],false,true);assert.equal(proc(r).serial,3);assert.equal(qty(r,ada,'medium-armor'),1);
 assert.equal(projects(r,ada).length,0);assert.equal(qty(r,ada,'crafting-material-bar-iron'),0);
 assert.equal(previous.inventory.entries.find(x=>x.gear?.craft).gear.craft.points,6);
 assert.equal(cmd(r,'crow-craft-roll',{hero:ada,rollIndex:0},ada),null);
 assert.ok(validDayProcedure(proc(r)));
});
test('doom never debits, Effort is after roll and double edge/bane points; rejected replay leaves state unchanged',()=>{
 let {room:r,ada}=fixture({materials:1});
 r=draft(r,ada,'new:'+prefix+'spear');
 r=cmd(r,'crow-confirm-camp',{requestId:uuid()});
 r=cmd(r,'crow-craft-roll',{hero:ada,rollIndex:0,edge:2},ada,dice(1,2));assert.ok(r);
 assert.equal(proc(r).rest.crafting[0].pending.doom,true);
 assert.equal(cmd(r,'crow-craft-resolve',{hero:ada,rollIndex:0,effort:true},ada),null);
 assert.equal(cmd(r,'crow-craft-roll',{hero:ada,rollIndex:0},ada),null);
 r=cmd(r,'crow-craft-resolve',{hero:ada,rollIndex:0,effort:false,stop:true},ada);
 assert.equal(qty(r,ada,'crafting-material-bar-iron'),1);assert.equal(qty(r,ada,'spear'),0);assert.equal(projects(r,ada).length,0);
 r=draft(r,ada,'new:'+prefix+'spear');r=cmd(r,'crow-confirm-camp',{requestId:uuid()});
 // Raw 4, Mind +1, double bane -4, then spend +4 for 5.
 r=roll(r,ada,[2,2],true,true,-2);
 assert.equal(qty(r,ada,'spear'),1);assert.equal(qty(r,ada,'crafting-material-bar-iron'),0);
 assert.equal(r.heroCards[0].crow.effort,1);
});
test('helper contributes to same physical project, not own output, only own rolls projected; critical grants additional roll',()=>{
 let {room:r,ada,bram}=fixture();
 r=draft(r,ada,'new:'+prefix+'medium-armor');
 r=cmd(r,'crow-camp-set',{hero:bram,field:'activities',value:'craft'},bram);assert.ok(r);
 const opts=procedureFor(r,false,[r.heroCards[1]]).procedureRest.own[0].craftChoices;
 assert.ok(opts.some(o=>o.key==='help:'+ada));assert.equal(opts.some(o=>o.key.startsWith('new:')),false);
 r=cmd(r,'crow-camp-set',{hero:bram,field:'craftChoice',value:'help:'+ada},bram);assert.ok(r);
 r=cmd(r,'crow-confirm-camp',{requestId:uuid()});assert.ok(r);
 r=roll(r,ada,[2,2],false,true);assert.ok(proc(r).rest);
 r=roll(r,bram,[10,9],false,false);assert.equal(proc(r).rest.crafting.find(w=>w.hero===bram).quota,2);
 r=roll(r,bram,[1,1],false,true);
 assert.equal(qty(r,ada,'medium-armor'),1);assert.equal(qty(r,bram,'medium-armor'),0);assert.equal(qty(r,ada,'crafting-material-bar-iron'),0);
 assert.ok(validDayProcedure(proc(r)));
});
test('negative prerequisites reject generic name impostors, wrong family, no expertise or tools, remote materials, insufficient space',()=>{
 let {room:r,ada}=fixture({materials:1,legacy:true,materialId:'crafting-material-bar'});
 const p=emptyProcedure();p.camp.activities[ada]='craft';
 assert.ok(craftChoices(r,p,ada).some(x=>x.recipe===prefix+'spear'));
 const material=r.inventory.entries.find(x=>x.gear?.itemId===prefix+'crafting-material-bar');
 const bad=(room)=>assert.equal(craftChoices(room,p,ada).some(x=>x.recipe===prefix+'spear'),false);
 bad({...r,inventory:{...r.inventory,entries:r.inventory.entries.map(x=>x===material?{...x,gear:{width:1,stack:2}}:x)}});
 bad({...r,inventory:{...r.inventory,entries:r.inventory.entries.map(x=>x===material?{...x,name:'Treated iron bar'}:x)}});
 bad({...r,heroCards:r.heroCards.map(c=>c.id===ada?{...c,crow:{...c.crow,skills:'',rules:{skills:['alchemy']}}}:c)});
 bad({...r,inventory:{...r.inventory,entries:r.inventory.entries.filter(x=>x.gear?.itemId!==prefix+'blacksmith-s-tools'||x.holder!==ada)}});
 bad({...r,roster:{...r.roster,cargo:[{entryId:material.id,quantity:1}]}});
 const {room:small,ada:one}=fixture({materials:1,materialId:'creature-part-animal',tool:'alchemist-s-tools',expertise:'alchemy'});
 const pp=emptyProcedure();pp.camp.activities[one]='craft';
 assert.ok(craftChoices(small,pp,one).some(x=>x.recipe===prefix+'soap'));assert.ok(!craftChoices(small,pp,one).some(x=>x.recipe===prefix+'healing-potion'));
});
test('surplus converts additional matching materials and four-item yield uses ordinary stack sizes',()=>{
 let {room:r,ada}=fixture({materials:3,materialId:'creature-part-demon',tool:'alchemist-s-tools',expertise:'alchemy'});
 r=draft(r,ada,'new:'+prefix+'healing-potion');r=cmd(r,'crow-camp-set',{hero:ada,field:'craftSurplus',value:true},ada);r=cmd(r,'crow-confirm-camp',{requestId:uuid()});assert.ok(r);
 r=roll(r,ada,[8,7],false,true);assert.equal(qty(r,ada,'healing-potion'),3);assert.equal(qty(r,ada,'creature-part-demon'),0);
 const x=fixture({materials:1,materialId:'crafting-material-log-hickory',tool:'alchemist-s-tools',expertise:'alchemy'});
 r=draft(x.room,x.ada,'new:'+prefix+'torch');r=cmd(r,'crow-confirm-camp',{requestId:uuid()});assert.ok(r);
 r=roll(r,x.ada,[3,3],false,true);assert.equal(qty(r,x.ada,'torch'),4);
 assert.deepEqual(r.inventory.entries.filter(e=>e.quantity&&e.gear?.itemId===prefix+'torch').map(e=>e.quantity),[2,2]);
});
test('full capacity refuses batch before spending, stale material after roll is not debited and no item is generated',()=>{
 const {room:r0,ada}=fixture({materials:1,materialId:'crafting-material-log-hickory',tool:'alchemist-s-tools',expertise:'alchemy'});
 let r=r0; const c=r.heroCards[0];
 // One log will free only one cell, while a four-torch batch needs two.
 for(let i=2;i<=10;i++) {const id=uuid();c.crow['slotEntry'+i]=id;r.inventory.entries.push({id,holder:ada,name:'Filler',quantity:1,gear:{width:1,stack:1}});}
 for(const key of ['beltEntry3','beltEntry4','handEntry1','handEntry2']) {const id=uuid();c.crow[key]=id;r.inventory.entries.push({id,holder:ada,name:'Filler',quantity:1,gear:{width:1,stack:1}});}
 const p=emptyProcedure();p.camp.activities[ada]='craft';
 assert.equal(craftChoices(r,p,ada).some(x=>x.recipe===prefix+'torch'),false);
 assert.equal(qty(r,ada,'crafting-material-log-hickory'),1);
 const x=fixture({materials:2});r=draft(x.room,x.ada,'new:'+prefix+'spear');
 r=cmd(r,'crow-confirm-camp',{requestId:uuid()});
 const before=r,revision=r.state.revision,serial=proc(r).serial;
 r=cmd(r,'crow-craft-roll',{hero:x.ada,rollIndex:0},x.ada,dice(3,3));assert.ok(r);
 assert.equal(changeCrowDay(r,{kind:'expedition',op:'crow-craft-roll',revision,serial,hero:x.ada,rollIndex:0},false,[r.heroCards[0]],{random:()=>{throw Error('replay rolled');}}),null);
 // During the completed-rest decision someone used the last carried bar.
 r={...r,inventory:{...r.inventory,entries:r.inventory.entries.map(e=>e.gear?.itemId===prefix+'crafting-material-bar-iron'?{...e,quantity:0}:e)}};
 r=cmd(r,'crow-craft-resolve',{hero:x.ada,rollIndex:0,effort:true,stop:true},x.ada);assert.ok(r);
 assert.equal(qty(r,x.ada,'spear'),0);assert.equal(r.heroCards[0].crow.effort,2);
 assert.equal(proc(r).last.activities.find(a=>a.id===x.ada).craft.reason,'materials');
 assert.equal(qty(before,x.ada,'crafting-material-bar-iron'),2);
});
test('surplus copies are optional and saved unfinished data cannot masquerade as usable gear',()=>{
 let {room:r,ada}=fixture({materials:2});
 r=draft(r,ada,'new:'+prefix+'spear');r=cmd(r,'crow-confirm-camp',{requestId:uuid()});
 r=roll(r,ada,[8,7]);assert.equal(qty(r,ada,'spear'),1);assert.equal(qty(r,ada,'crafting-material-bar-iron'),1);
 const bad={id:uuid(),holder:ada,name:'Bad',quantity:1,gear:{width:1,stack:1,itemId:prefix+'spear',craft:{recipe:prefix+'spear',points:2}}};
 assert.throws(()=>readStoredInventory({...r.inventory,entries:[...r.inventory.entries,bad]},r.heroCards),/Invalid unfinished craft/);
});
import {nextRoom} from '../scripts/vtt-preview/room-model.mjs';
test('lost tool after completed rest can be skipped by owner or GM without additional spending or duplicate receipt',async()=>{
 let {room:r,ada,bram}=fixture();
 r=draft(r,ada,'new:'+prefix+'medium-armor');
 r=cmd(r,'crow-camp-set',{hero:bram,field:'activities',value:'craft'},bram);
 r=cmd(r,'crow-camp-set',{hero:bram,field:'craftChoice',value:'help:'+ada},bram);
 r=cmd(r,'crow-confirm-camp',{requestId:uuid()});
 const serial=proc(r).serial,restId=proc(r).rest.requestId;
 r=roll(r,bram,[10,10],false,true);
 const tool=r.inventory.entries.find(x=>x.holder===ada&&x.gear?.itemId===prefix+'blacksmith-s-tools');
 r=await nextRoom(r,{kind:'inventory-spend',requestId:uuid(),entryId:tool.id,quantity:1,revision:r.state.revision},true,{sharedHeroControl:true});
 assert.ok(r);assert.equal(r.inventory.entries.find(x=>x.id===tool.id).quantity,0);
 assert.equal(cmd(r,'crow-craft-roll',{hero:ada,rollIndex:0,edge:0}),null);
 assert.equal(cmd(r,'crow-craft-skip',{hero:ada,rollIndex:0},bram),null);
 assert.equal(cmd(r,'crow-craft-skip',{hero:ada,rollIndex:1},ada),null);
 const before=r,foods=qty(r,ada,'ration');
 for(const who of [ada,'master']){
  const next=cmd(before,'crow-craft-skip',{hero:ada,rollIndex:0},who);
  assert.ok(next);assert.equal(proc(next).rest,undefined);assert.equal(proc(next).last.requestId,restId);
  assert.equal(proc(next).serial,serial+1);assert.equal(proc(next).last.activities.find(x=>x.id===ada).craft.reason,'skipped');
  assert.equal(proc(next).last.activities.find(x=>x.id===bram).craft.reason,'skipped');
  assert.equal(qty(next,ada,'ration'),foods);assert.equal(qty(next,ada,'crafting-material-bar-iron'),16);
  assert.equal(qty(next,ada,'medium-armor'),0);assert.equal(projects(next,ada).length,0);
  assert.equal(next.heroCards[0].crow.effort,2);assert.ok(validDayProcedure(proc(next)));
  assert.equal(cmd(next,'crow-craft-skip',{hero:ada,rollIndex:0}),null);
 }
});
test('helper can skip without losing owner progress; master can skip archived actor',()=>{
 let {room:r,ada,bram}=fixture();
 r=draft(r,ada,'new:'+prefix+'medium-armor');
 r=cmd(r,'crow-camp-set',{hero:bram,field:'activities',value:'craft'},bram);
 r=cmd(r,'crow-camp-set',{hero:bram,field:'craftChoice',value:'help:'+ada},bram);
 r=cmd(r,'crow-confirm-camp',{requestId:uuid()});
 r=roll(r,ada,[2,3],false,true);assert.ok(proc(r).rest);
 const abandoned=cmd(r,'crow-craft-skip',{hero:bram,rollIndex:0},bram);
 assert.ok(abandoned);assert.equal(projects(abandoned,ada)[0].gear.craft.points,6);
 assert.equal(proc(abandoned).last.activities.find(x=>x.id===bram).craft.reason,'skipped');
 r={...r,heroCards:r.heroCards.map(c=>c.id===bram?{...c,archived:true}:c)};
 const master=cmd(r,'crow-craft-skip',{hero:bram,rollIndex:0});
 assert.ok(master);assert.equal(proc(master).rest,undefined);assert.equal(projects(master,ada)[0].gear.craft.points,6);
 assert.ok(validDayProcedure(proc(master)));
});

test('recipe availability explains exact blockers from own stock and rejects unavailable selection',()=>{
 let {room:r,ada,bram}=fixture({materials:15});
 r=cmd(r,'crow-camp-request');
 r=cmd(r,'crow-camp-set',{hero:ada,field:'activities',value:'craft'},ada);
 const options=craftAvailability(r,proc(r),ada);
 const blocker=(x,key)=>x.unavailable.find(c=>c.recipe===prefix+key);
 assert.deepEqual(blocker(options,'medium-armor'),{key:'new:'+prefix+'medium-armor',recipe:prefix+'medium-armor',reason:'materials',material:'iron',missing:1});
 assert.ok(options.choices.some(c=>c.recipe===prefix+'spear'));
 assert.equal(blocker(options,'bear-trap').reason,'stat');
 assert.equal(blocker(options,'oil-flask').reason,'expertise');
 const toolMissing={...r,inventory:{...r.inventory,entries:r.inventory.entries.map(x=>x.holder===ada&&x.gear?.itemId===prefix+'blacksmith-s-tools'?{...x,quantity:0}:x)}};
 assert.deepEqual(blocker(craftAvailability(toolMissing,proc(r),ada),'spear'),{key:'new:'+prefix+'spear',recipe:prefix+'spear',reason:'tool',tool:prefix+'blacksmith-s-tools'});
 const own=procedureFor(r,false,[r.heroCards[0]]).procedureRest.own;
 assert.equal(own.length,1);assert.deepEqual(own[0].craftUnavailable,options.unavailable);
 assert.equal(procedureFor(r,false,[r.heroCards[1]]).procedureRest.own[0].craftUnavailable,undefined);
 assert.equal(cmd(r,'crow-camp-set',{hero:ada,field:'craftChoice',value:'new:'+prefix+'medium-armor'},ada),null);
 assert.ok(cmd(r,'crow-camp-set',{hero:ada,field:'craftChoice',value:'new:'+prefix+'spear'},ada));
});
test('a removed unfinished item retains exact disabled selected key and private concrete cause; reselect or cancel resolves without spending',async()=>{
 let {room:r,ada,bram}=fixture();r=draft(r,ada,'new:'+prefix+'medium-armor');r=cmd(r,'crow-confirm-camp',{requestId:uuid()});r=roll(r,ada,[2,3],false,true);
 const key='resume:'+projects(r,ada)[0].id;r=draft(r,ada,key);assert.ok(r);
 const removed=await nextRoom(r,{kind:'inventory-spend',requestId:uuid(),entryId:key.slice(7),quantity:1,revision:r.state.revision},true,{sharedHeroControl:true});assert.ok(removed);
 const own=procedureFor(removed,false,[removed.heroCards[0]]).procedureRest.own[0];
 assert.equal(own.activityPending,true);assert.equal(own.craftChoice,key);assert.ok(!own.craftChoices.some(x=>x.key===key));
 assert.deepEqual(own.craftUnavailable.find(x=>x.key===key),{key,reason:'resume-missing'});
 assert.equal(procedureFor(removed,false,[removed.heroCards[1]]).procedureRest.own[0].craftUnavailable,undefined);
 assert.equal(cmd(removed,'crow-camp-set',{hero:ada,field:'craftChoice',value:key},ada),null);
 assert.equal(cmd(removed,'crow-confirm-camp',{requestId:uuid()}),null);
 const cleared=cmd(removed,'crow-camp-set',{hero:ada,field:'activities',value:'none'},ada);
 assert.ok(cleared);assert.equal(procedureFor(cleared,false,[cleared.heroCards[0]]).procedureRest.own[0].craftUnavailable,undefined);
 const done=cmd(cleared,'crow-confirm-camp',{requestId:uuid()});assert.ok(done);assert.equal(qty(done,ada,'medium-armor'),0);
});
test('helper choice remains disabled with generic private reason if selected owner abandons their project',()=>{
 let {room:r,ada,bram}=fixture();r=draft(r,ada,'new:'+prefix+'medium-armor');
 r=cmd(r,'crow-camp-set',{hero:bram,field:'activities',value:'craft'},bram);const key='help:'+ada;
 r=cmd(r,'crow-camp-set',{hero:bram,field:'craftChoice',value:key},bram);assert.ok(r);
 r=cmd(r,'crow-camp-set',{hero:ada,field:'activities',value:'none'},ada);assert.ok(r);
 const own=procedureFor(r,false,[r.heroCards[1]]).procedureRest.own[0];
 assert.equal(own.activityPending,true);assert.equal(own.craftChoice,key);assert.ok(!own.craftChoices.some(x=>x.key===key));
 assert.deepEqual(own.craftUnavailable.find(x=>x.key===key),{key,reason:'help-unavailable'});
 assert.equal(cmd(r,'crow-camp-set',{hero:bram,field:'craftChoice',value:key},bram),null);
 assert.equal(cmd(r,'crow-confirm-camp',{requestId:uuid()}),null);
 r=cmd(r,'crow-camp-set',{hero:bram,field:'activities',value:'none'},bram);
 assert.ok(cmd(r,'crow-confirm-camp',{requestId:uuid()}));
});
