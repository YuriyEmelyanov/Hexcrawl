import test from 'node:test';
import assert from 'node:assert/strict';
import {pendingPartyDecisions,unresolvedEncounter} from '../src/crowsDailyDecision.ts';
import {dawn} from '../src/crowsDay.ts';
import {emptyProcedure} from '../src/crowsProcedure.ts';

const encounter=(overrides={})=>({kind:'travel',die:2,en:4,done:false,...overrides});
const journey=(procedure=emptyProcedure(),extra={})=>({master:true,day:{...dawn},procedure,heroes:[],steps:0,...extra});
test('only actual positive unresolved checks occupy widget; zero and completed/skipped/cancelled/no-contact results absent',()=>{
 const p={...emptyProcedure(),checks:[encounter(),encounter({done:true}),encounter({die:0,skipped:true}),encounter({die:9}),encounter({done:true,cancelled:true})]};
 assert.deepEqual(pendingPartyDecisions(journey(p)),[{kind:'encounters',count:1}]);
 assert.equal(unresolvedEncounter(encounter({die:9})),false);
 assert.deepEqual(pendingPartyDecisions(journey({...p,checks:p.checks.slice(1)})),[]);
 assert.deepEqual(pendingPartyDecisions(journey()),[]);
});
test('guest projection never produces even a count or warning; confirmed historical lost does not occupy later widget',()=>{
 const p={...emptyProcedure(),checks:[encounter()],roles:[{hero:'guide',task:'shortcut',tier:1,targets:[]}]};
 assert.deepEqual(pendingPartyDecisions(journey(p,{master:false,steps:1})),[]);
 assert.deepEqual(pendingPartyDecisions(journey(p,{steps:1})),[{kind:'encounters',count:1},{kind:'route'}]);
 assert.deepEqual(pendingPartyDecisions(journey(p,{steps:1,day:{...dawn,spent:1}})),[{kind:'encounters',count:1}]);
 assert.deepEqual(pendingPartyDecisions(journey({...p,checks:[]})),[]);
 const waiting={...p,roles:[...p.roles,{hero:'scout',task:'scoutShelter',targets:[]}]};
 assert.deepEqual(pendingPartyDecisions(journey(waiting,{steps:1,heroes:[{id:'scout',away:false}]})),[{kind:'encounters',count:1}]);
});
test('camp request and active pause distinguish actual state; active Miasma only if actionable',()=>{
 const p={...emptyProcedure(),checks:[encounter(),encounter({kind:'camp'})]};
 assert.deepEqual(pendingPartyDecisions(journey({...p,rest:{phase:'draft'}})),[{kind:'encounters',count:1},{kind:'rest-request'}]);
 assert.deepEqual(pendingPartyDecisions(journey({...p,rest:{phase:'event',eventIndex:1}})),[{kind:'camp',count:1}]);
 assert.deepEqual(pendingPartyDecisions(journey({...p,rest:{phase:'event',eventIndex:4}})),[{kind:'camp'}]);
 assert.deepEqual(pendingPartyDecisions(journey({...p,rest:{phase:'miasma'}},{procedureCamp:{pendingMiasma:['hero']}})),[{kind:'miasma',count:1}]);
 assert.deepEqual(pendingPartyDecisions(journey({...p,rest:{phase:'miasma'}},{procedureCamp:{pendingMiasma:[]}})),[]);
});
