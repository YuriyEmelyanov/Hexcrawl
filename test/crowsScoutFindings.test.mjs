import test from 'node:test';
import assert from 'node:assert/strict';
import {regionFixture} from './helpers/region-fixture.mjs';
import {candidateRoom,nextRoom,roomView,serialiseRoom,restoreRoom} from '../scripts/vtt-preview/room-model.mjs';
import {emptyExpedition,expeditionView,readExpedition} from '../scripts/vtt-preview/expedition.mjs';
import {changeCrowDay,baseProcedure,campPreview,validDayProcedure} from '../scripts/vtt-preview/crow-day-procedure.mjs';
import {dawn} from '../src/crowsDay.ts';
const cave='/poi/v2/land/cave.svg',village='/poi/v2/land/village.svg',icons=new Set([cave,village]);
const point=(q,icon,id,discovery,label)=>({q,r:0,icon,visibilityKey:'poi:'+id,discovery,label,fill:'#aaaaaa'});
function fixture(){
 const save=regionFixture();
 save.ui.crowsEnabled=true;save.map.roads=[];save.map.rivers=[];save.map.biomeOverrideByHexKey={};
 save.map.regions[0].hexes=[0,1,2,3,4,5].map(q=>({q,r:0}));save.map.regions[0].heightLevel=1;save.map.regions[0].biomeId='open_plains';save.map.regions[1].hexes=[{q:6,r:0}];
 // Same hex can have several POIs: secret and explicitly Hidden must not be suggested.
 const pois=[point(0,village,'base','passage','home'),point(1,cave,'find','exploration','cave'),point(1,village,'secret','interaction','secret'),point(1,cave,'hidden','exploration','hidden'),point(2,cave,'next','exploration','next'),point(4,cave,'far',null,'far')];
 const room=candidateRoom({save,position:{q:0,r:0},routes:[],marks:[],connectedOverview:true,pois},icons);
 const hero=crypto.randomUUID();
 const heroCards=[{id:hero,name:'Scout',description:'',revision:0,crow:{version:1,edition:'PT3',stamina:3,maxStamina:7,effort:0,maxEffort:2,speed:5,mind:2,agility:1,strength:1}}];
 const expedition={...emptyExpedition(),day:{...dawn},profiles:[{id:hero,away:false,pace:5,load:0,limit:10,color:'#ff947b'}],assets:[],stores:[],clock:false};
 return {...room,masterKey:'m'.repeat(32),playerPath:'/play/'+'p'.repeat(22),mapDigest:'0'.repeat(64),heroCards,expedition,inventory:{version:1,entries:[],receipts:[]}};
}
const act=(r,kind,options={},master=true)=>nextRoom(r,{kind,revision:r.state.revision,...options},master,{sharedHeroControl:true});
const proc=r=>baseProcedure(r);
const op=(r,op,extra={},random=()=>.9)=>changeCrowDay(r,{kind:'expedition',op,revision:r.state.revision,serial:proc(r).serial,...extra},true,[],{random});
const eligible=r=>roomView(r,true).expedition.scoutFindings.map(x=>x.visibilityKey);
const guestLabels=r=>roomView(r,false).pois.map(x=>x.label);
const east=async r=>{const offered=await act(r,'propose',{direction:0});assert.ok(offered);const confirmed=await act(offered,'confirm');assert.ok(confirmed);return confirmed;};

test('shelter III sets a safe default, but role correction and explicit GM choice remain authoritative',()=>{
 let r=fixture(),hero=r.heroCards[0].id;
 assert.equal(proc(r).camp.miasma,true);
 r=op(r,'crow-role',{hero,task:'scoutShelter',stat:'mind'});r=op(r,'crow-roles-all');
 assert.equal(proc(r).roles[0].tier,3);assert.equal(proc(r).camp.miasma,false);assert.equal(proc(r).camp.miasmaChosen,undefined);
 r=op(r,'crow-role-override',{hero,tier:1});assert.equal(proc(r).camp.miasma,true);
 r=op(r,'crow-camp-set',{field:'miasma',value:true});r=op(r,'crow-role-override',{hero,tier:3});
 assert.equal(proc(r).camp.miasma,true);assert.equal(proc(r).camp.miasmaChosen,true);
 r=op(r,'crow-camp-set',{field:'miasma',value:false});r=op(r,'crow-role-override',{hero,tier:1});assert.equal(proc(r).camp.miasma,false);
 assert.equal(proc(r).camp.miasmaChosen,true);
});
test('successful sheltered camp automatically restores Effort and needs no Miasma resistance; inhabitants check still required',()=>{
 let r=fixture(),hero=r.heroCards[0].id;
 r=op(r,'crow-role',{hero,task:'scoutShelter',stat:'mind'});r=op(r,'crow-roles-all');
 r=op(r,'crow-check',{kindOf:'travel',skip:true});r=op(r,'crow-check',{kindOf:'travel',skip:true});
 r=op(r,'crow-camp-set',{field:'food',value:'equivalent',hero});assert.equal(campPreview(r).needMiasma,false);
 assert.equal(op(r,'crow-check',{kindOf:'camp',skip:true}),null,'inhabitants check first');
 r=op(r,'crow-camp-request');r=op(r,'crow-camp-plan',{key:'all',enabled:false});
 assert.equal(campPreview(r).canConfirm,true);assert.equal(op(r,'crow-resist',{hero}),null,'no resistance in safe shelter');
 const done=op(r,'crow-confirm-camp',{requestId:crypto.randomUUID()});
 assert.ok(done);assert.equal(done.heroCards[0].crow.effort,2);assert.equal(done.heroCards[0].crow.stamina,7);
 assert.equal(baseProcedure(done).camp.miasma,true,'next day no shelter effect');
});
test('scout sees only actual traversed sites, never secret/hidden/untraversed, and disclosure uses contextual visibility',async()=>{
 let r=fixture();const hero=r.heroCards[0].id;
 r=await act(r,'set-object-visibility',{visibility:'hide',targets:['poi:hidden']});
 r=op(r,'crow-role',{hero,task:'scoutPlaces'});r=op(r,'crow-roles-all');
 assert.deepEqual(eligible(r),[]);
 assert.deepEqual(guestLabels(r),['home']);
 const proposed=await act(r,'propose',{direction:0});assert.ok(proposed);assert.deepEqual(eligible(proposed),[]);
 r=await act(proposed,'confirm');assert.ok(r);
 assert.deepEqual(proc(r).scoutedHexes,['1,0']);
 assert.deepEqual(eligible(r),['poi:find']);
 assert.ok(!JSON.stringify(roomView(r,false)).includes('scoutFindings'));
 assert.ok(!JSON.stringify(roomView(r,false)).includes('scoutedHexes'));
 assert.ok(!guestLabels(r).includes('cave'),'no automatic spoilers');
 for(const target of ['poi:hidden','poi:secret','poi:next','poi:far']){
   assert.equal(await act(r,'expedition',{op:'crow-scout-reveal',target,serial:proc(r).serial}),null,target);
 }
 assert.equal(await act(r,'expedition',{op:'crow-scout-reveal',target:'poi:find',serial:proc(r).serial},false),null);
 assert.equal(await act(r,'expedition',{op:'crow-scout-reveal',target:'poi:find',serial:proc(r).serial+1}),null);
 const anchor=r.overview.knowledge.local;
 r=await act(r,'expedition',{op:'crow-scout-reveal',target:'poi:find',serial:proc(r).serial});
 assert.ok(r);assert.equal(r.visibilityOverrides['poi:find'],'show');assert.ok(r.overview.knowledge.elements['poi:find'].includes(anchor));
 assert.ok(guestLabels(r).includes('cave'));assert.deepEqual(eligible(r),[]);
 assert.ok(!guestLabels(r).includes('secret'));assert.ok(!guestLabels(r).includes('hidden'));
 r=await east(r);assert.deepEqual(proc(r).scoutedHexes,['1,0','2,0']);assert.deepEqual(eligible(r),['poi:next']);assert.ok(!guestLabels(r).includes('cave'),'offroad does not pin revealed point');
 const restored=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(r))),icons);
 assert.ok(restored);assert.deepEqual(proc(restored).scoutedHexes,['1,0','2,0']);assert.deepEqual(eligible(restored),['poi:next']);
 assert.ok(readExpedition(restored.expedition,restored.heroCards));
 assert.equal(validDayProcedure({...proc(restored),scoutedHexes:['1,0','1,0']}),false);
 assert.equal(validDayProcedure({...proc(restored),scoutedHexes:['invalid']}),false);
 // Confirming camp begins a new travel day, and today's findings queue is cleared.
 let fresh=restored;
 for(let i=0;i<baseProcedure(fresh).checks.length;i++)if(!baseProcedure(fresh).checks[i].done)fresh=op(fresh,'crow-check-done',{index:i,detail:'',cancel:true});
 fresh=op(fresh,'crow-camp-set',{field:'miasma',value:false});fresh=op(fresh,'crow-camp-set',{field:'food',value:'equivalent',hero});
 fresh=op(fresh,'crow-camp-request');fresh=op(fresh,'crow-camp-plan',{key:'all',enabled:false});fresh=op(fresh,'crow-confirm-camp',{requestId:crypto.randomUUID()});
 assert.ok(fresh);assert.equal(proc(fresh).scoutedHexes,undefined);assert.deepEqual(eligible(fresh),[]);
});
test('on an unconnected fragment, an old traversed hex out of sight cannot be disclosed from the new anchor',async()=>{
 let r=fixture(),hero=r.heroCards[0].id;
 r=op(r,'crow-role',{hero,task:'scoutPlaces'});r=op(r,'crow-roles-all');
 r=await east(r);assert.ok(eligible(r).includes('poi:find'));
 r=await east(r);r=await east(r);assert.ok(proc(r).scoutedHexes.includes('1,0'));
 assert.ok(!eligible(r).includes('poi:find'),'old disconnected out-of-sight location not eligible');
 assert.equal(await act(r,'expedition',{op:'crow-scout-reveal',target:'poi:find',serial:proc(r).serial}),null);
});

test('movement auto-resolves risky and safe roles once, commits route and records actual roll with no extra action',async()=>{
 let r=fixture(),hero=r.heroCards[0].id;
 const guide=crypto.randomUUID();r.heroCards.push({...r.heroCards[0],id:guide,name:'Guide'});r.expedition.profiles.push({...r.expedition.profiles[0],id:guide});
 r=op(r,'crow-role',{hero,task:'supportAll',stat:'mind',targets:[guide]});
 r=op(r,'crow-role',{hero:guide,task:'normalRoute'});
 r=await act(r,'propose',{direction:0});
 let dice=0;const action={kind:'confirm',revision:r.state.revision,routeBasis:r.routeInputRevision};
 // Unauthorized or stale original route can never consume random values.
 assert.equal(await nextRoom(r,action,false,{random:()=>{dice++;return .9}}),null);
 assert.equal(dice,0);
 const moved=await nextRoom(r,action,true,{random:()=>{dice++;return .9}});
 assert.ok(moved);assert.equal(dice,4);assert.deepEqual(moved.state.position,{q:1,r:0});assert.equal(moved.expedition.day.spent,1);
 assert.equal(proc(moved).roles.find(x=>x.hero===hero).tier,3);assert.equal(proc(moved).roles.find(x=>x.hero===guide).faces,undefined);
 assert.equal(moved.rollHistory.length,3);assert.equal(moved.rollHistory[0].visibility,'gm');
 assert.equal(await nextRoom(moved,action,true,{random:()=>{dice++;return .9}}),null);assert.equal(dice,4);
});
test('new Lost outcome holds position and invalidates basis; explicit GM actual move never rerolls or reveals reason',async()=>{
 let r=fixture(),hero=r.heroCards[0].id;r=op(r,'crow-role',{hero,task:'shortcut',stat:'mind'});r=await act(r,'propose',{direction:0});
 let dice=0;const action={kind:'confirm',revision:r.state.revision,routeBasis:r.routeInputRevision};
 const held=await nextRoom(r,action,true,{random:()=>{dice++;return dice<=2?0:.9}});
 assert.ok(held);assert.equal(dice,4);assert.deepEqual(held.state.position,{q:0,r:0});assert.equal(held.state.proposal,0);assert.equal(held.expedition.day.spent,0);assert.equal(proc(held).roles[0].tier,1);assert.notEqual(held.routeInputRevision,r.routeInputRevision);
 const guest=expeditionView(held,[held.heroCards[0]]);assert.equal(guest.heroes[0].roleOutcome,'hidden');assert.equal(guest.procedureRoles[0].tier,undefined);assert.equal(guest.procedureRoles[0].faces,undefined);
 assert.equal(await nextRoom(held,{...action,revision:held.state.revision},true,{random:()=>{dice++;return 0}}),null);
 const actual=await nextRoom(held,{kind:'confirm',revision:held.state.revision,routeBasis:held.routeInputRevision,crowLostMode:'override',actualRoute:[0]},true,{random:()=>{dice++;return 0}});
 assert.ok(actual);assert.deepEqual(actual.state.position,{q:1,r:0});assert.equal(dice,4);assert.equal(actual.rollHistory.length,3);
});
test('a shorter day permits the GM to confirm the entire overlong route, not a partial move; results remain committed',async()=>{
 let r=fixture(),hero=r.heroCards[0].id;r.expedition.clock=true;
 r=op(r,'crow-role',{hero,task:'secretPath',stat:'mind'});r=await act(r,'propose-route',{route:[0,0]});
 let dice=0;const action={kind:'confirm',revision:r.state.revision,routeBasis:r.routeInputRevision};
 const moved=await nextRoom(r,action,true,{random:()=>{dice++;return dice<=2?.4:.9}});
 assert.ok(moved);assert.equal(dice,4);assert.deepEqual(moved.state.position,{q:2,r:0});assert.equal(moved.state.proposal,null);assert.equal(proc(moved).roles[0].tier,2);assert.equal(moved.expedition.day.spent,2);
 assert.equal(await nextRoom(moved,action,true,{random:()=>{dice++;return .9}}),null);assert.equal(dice,4);
});
test('manual own risky roll follows predecessor order; safe predecessors cost no dice, guests cannot roll foreign roles',()=>{
 let r=fixture(),first=r.heroCards[0].id,second=crypto.randomUUID();
 r.heroCards.push({...r.heroCards[0],id:second,name:'Guide'});r.expedition.profiles.push({...r.expedition.profiles[0],id:second});
 r=op(r,'crow-role',{hero:first,task:'supportAll',stat:'mind',targets:[second]});r=op(r,'crow-role',{hero:second,task:'shortcut',stat:'mind'});
 let dice=0;const roll=(r,id,owner)=>changeCrowDay(r,{op:'crow-role-roll',hero:id,revision:r.state.revision,serial:proc(r).serial},false,[owner],{random:()=>{dice++;return .9}});
 assert.equal(roll(r,first,r.heroCards[1]),null);assert.equal(roll(r,second,r.heroCards[1]),null);assert.equal(dice,0);
 assert.equal(expeditionView(r,[r.heroCards[1]]).heroes[1].roleWaitFor,'Scout');
 r=roll(r,first,r.heroCards[0]);assert.ok(r);assert.equal(dice,2);assert.equal(roll(r,first,r.heroCards[0]),null);
 r=roll(r,second,r.heroCards[1]);assert.ok(r);assert.equal(dice,4);assert.equal(proc(r).roles.find(x=>x.hero===second).tier,3);
 assert.equal(expeditionView(r,[r.heroCards[1]]).heroes[1].roleOutcome,'hidden');assert.equal(expeditionView(r).heroes[1].roleOutcome,3);
});
test('daily encounter schedule auto rolls after role effects, including extra check, and remains private and deferred until GM picks actual location',async()=>{
 let r=fixture(),scout=r.heroCards[0].id,hunter=crypto.randomUUID();
 r.heroCards.push({...r.heroCards[0],id:hunter,name:'Hunter'});r.expedition.profiles.push({...r.expedition.profiles[0],id:hunter});
 r=op(r,'crow-role',{hero:scout,task:'scoutDanger'});r=op(r,'crow-role',{hero:hunter,task:'hunt',stat:'agility'}); // safe scout then risky tracker
 r=await act(r,'propose',{direction:0});
 let dice=0;const action={kind:'confirm',revision:r.state.revision,routeBasis:r.routeInputRevision};
 // Doom on Hunt adds a third travel check; scout danger decreases EN to 3.
 const moved=await nextRoom(r,action,true,{random:()=>{dice++;return 0}});
 assert.ok(moved);assert.deepEqual(moved.state.position,{q:1,r:0});
 const checks=proc(moved).checks;assert.equal(checks.length,3);assert.ok(checks.every(c=>c.kind==='travel'&&c.en===3&&!c.done&&c.plannedFrom.q===0&&c.hex===undefined));
 assert.equal(proc(moved).roles.find(a=>a.hero===hunter).tier,1);
 assert.ok(moved.rollHistory.every(row=>row.visibility==='gm'));
 assert.equal(moved.rollHistory.filter(row=>/^Daily encounter [0-9]+ · EN/.test(row.restEvent?.text.en)&&row.rolls[0].formula==='1d10').length,3);
 assert.equal(expeditionView(moved,[moved.heroCards[0]]).procedure,undefined);
 assert.ok(!JSON.stringify(roomView(moved,false)).includes('plannedFrom'));
 assert.ok(!JSON.stringify(roomView(moved,false)).includes('Daily encounter'));
 const count=dice;
 assert.equal(await nextRoom(moved,action,true,{random:()=>{dice++;return 0}}),null);assert.equal(dice,count);
 let restored=restoreRoom(JSON.parse(JSON.stringify(serialiseRoom(moved))),icons);assert.ok(restored);assert.deepEqual(proc(restored).checks,checks);
 restored=op(restored,'crow-check-done',{index:0,detail:'',cancel:true});assert.equal(proc(restored).checks[0].cancelled,true);assert.equal(proc(restored).checks[0].hex,undefined);
 restored=op(restored,'crow-check-done',{index:1,detail:'Avoided by the party.'});assert.deepEqual(proc(restored).checks[1].hex,{q:1,r:0});
 assert.equal(op(restored,'crow-adjust',{field:'adjustTravel',value:1}),null);
 let next=await act(restored,'propose',{direction:0});next=await nextRoom(next,{kind:'confirm',revision:next.state.revision,routeBasis:next.routeInputRevision},true,{random:()=>{dice++;return 0}});
 assert.ok(next);assert.equal(dice,count);assert.equal(proc(next).checks.length,3);
 // Battle preparation anchors a planned check at the *current* position,
 // never the origin where the private daily roll was made.
 const actors=proc(next).checks[2].suggestion?.actors;
 assert.ok(actors?.length);
 const prepared=op(next,'crow-check-battle',{index:2});
 assert.ok(prepared);assert.deepEqual(proc(prepared).checks[2].hex,{q:2,r:0});assert.equal(proc(prepared).checks[2].plannedFrom.q,0);
 assert.equal(prepared.battleScene.status,'paused');
 assert.equal(op(prepared,'crow-check-done',{index:2,detail:'',cancel:true}),null,'cannot silently cancel a linked battle');
});
test('a physically valid overlong route can be confirmed by the GM and resolves roles and daily encounters once',async()=>{
 let r=fixture(),hero=r.heroCards[0].id;r.expedition.clock=true;r=op(r,'crow-role',{hero,task:'scoutShelter',stat:'mind'});
 r=await act(r,'propose-route',{route:[0,0,0,0]});
 let calls=0;const action={kind:'confirm',revision:r.state.revision,routeBasis:r.routeInputRevision};
 assert.equal(await nextRoom(r,{...action,revision:r.state.revision-1},true,{random:()=>{calls++;return .9}}),null);assert.equal(calls,0);assert.equal(proc(r).roles[0].tier,undefined);assert.equal(proc(r).checks.length,0);
 const moved=await nextRoom(r,action,true,{random:()=>{calls++;return .9}});
 assert.ok(moved);assert.deepEqual(moved.state.position,{q:4,r:0});assert.equal(moved.expedition.day.spent,4);
 assert.ok(calls>0);assert.equal(proc(moved).roles[0].tier,3);assert.ok(proc(moved).checks.length>0);
 const count=calls;assert.equal(await nextRoom(moved,action,true,{random:()=>{calls++;return .9}}),null);assert.equal(calls,count);
});
test('manual own risky roll automatically applies safe predecessor without dice or a GM command',()=>{
 let r=fixture(),guide=r.heroCards[0].id,scout=crypto.randomUUID();
 r.heroCards.push({...r.heroCards[0],id:scout,name:'Shelter scout'});r.expedition.profiles.push({...r.expedition.profiles[0],id:scout});
 r=op(r,'crow-role',{hero:guide,task:'normalRoute'});
 r=op(r,'crow-role',{hero:scout,task:'scoutShelter',stat:'mind'});
 let calls=0;const out=changeCrowDay(r,{op:'crow-role-roll',hero:scout,revision:r.state.revision,serial:proc(r).serial},false,[r.heroCards[1]],{random:()=>{calls++;return .9}});
 assert.ok(out);assert.equal(calls,2);assert.equal(proc(out).roles.find(x=>x.hero===guide).faces,undefined);assert.equal(proc(out).roles.find(x=>x.hero===guide).tier,3);assert.equal(out.rollHistory.length,1);
});
test('normal pace is the default, the chosen pace locks through movement and interruption, and only next day resets it',async()=>{
 let r=fixture(),hero=r.heroCards[0].id;
 assert.equal(expeditionView(r).day.mode,2);
 r=await act(r,'expedition',{op:'day',mode:1});assert.equal(expeditionView(r).day.mode,1);
 r=op(r,'crow-role',{hero,task:'scoutShelter',stat:'mind'});r=changeCrowDay(r,{op:'crow-role-roll',hero,revision:r.state.revision,serial:proc(r).serial},true,[],{random:()=>.9});
 assert.ok(r);assert.equal(op(r,'crow-role-reset'),null,'committed result cannot be discarded for a reroll');
 assert.equal(await act(r,'expedition',{op:'day',mode:3}),null);
 r=await act(r,'propose',{direction:0});r=await nextRoom(r,{kind:'confirm',revision:r.state.revision,routeBasis:r.routeInputRevision},true,{random:()=>.9});
 assert.ok(r);assert.equal(expeditionView(r).day.mode,1);assert.equal(await act(r,'expedition',{op:'day',mode:2}),null);
 r=op(r,'crow-camp-set',{field:'food',value:'equivalent',hero});r=op(r,'crow-camp-request');
 const active=op(r,'crow-confirm-camp',{requestId:crypto.randomUUID()},()=>0);
 assert.ok(active);assert.equal(proc(active).rest.phase,'event');assert.equal(await act(active,'expedition',{op:'day',mode:2}),null);
 const interrupted=op(active,'crow-interrupt');assert.ok(interrupted);assert.equal(expeditionView(interrupted).day.mode,1);assert.equal(await act(interrupted,'expedition',{op:'day',mode:2}),null);
 let next=op(interrupted,'crow-camp-request');next=op(next,'crow-camp-plan',{key:'all',enabled:false});next=op(next,'crow-confirm-camp',{requestId:crypto.randomUUID()});
 assert.ok(next);assert.equal(expeditionView(next).day.mode,2);assert.equal(proc(next).roles.length,0);
});
test('departure before checks clears the pending role and only invalid support targets; a new guide can be assigned',async()=>{
 let r=fixture(),guide=r.heroCards[0].id,support=crypto.randomUUID(),newGuide=crypto.randomUUID();
 for(const [id,name] of [[support,'Support'],[newGuide,'New guide']]){r.heroCards.push({...r.heroCards[0],id,name});r.expedition.profiles.push({...r.expedition.profiles[0],id});}
 r=op(r,'crow-role',{hero:guide,task:'normalRoute'});
 r=op(r,'crow-role',{hero:support,task:'supportAll',stat:'mind',targets:[guide,newGuide]});
 r=await act(r,'expedition',{op:'hero',hero:guide,fields:{away:true}});
 assert.ok(r);assert.equal(proc(r).roles.some(a=>a.hero===guide),false);assert.deepEqual(proc(r).roles.find(a=>a.hero===support).targets,[newGuide]);
 r=op(r,'crow-role',{hero:newGuide,task:'normalRoute'});assert.ok(r);
 r=op(r,'crow-roles-all');const accepted=proc(r).roles;
 const after=await act(r,'expedition',{op:'hero',hero:newGuide,fields:{away:true}});
 assert.ok(after);assert.deepEqual(proc(after).roles,accepted,'committed historical role outcomes not changed by subsequent party departure');
 assert.equal(expeditionView(after).heroes.find(h=>h.id===newGuide).roleGroup,'none');
});
