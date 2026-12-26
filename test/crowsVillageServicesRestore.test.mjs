import test from 'node:test';
import assert from 'node:assert/strict';
import {CROWS_BUILDINGS} from '../src/crowsSettlements.ts';
import {crowsServiceOptions,requestCrowVillageService} from '../scripts/vtt-preview/crow-village-services.mjs';
test('every institution offers services; capstones only at maximum L and P10; prosperity pricing',()=>{
 for(const [type,{max}] of Object.entries(CROWS_BUILDINGS)){
  const site=(level,prosperity)=>({buildings:[{type,level}],prosperity});
  assert.ok(crowsServiceOptions(site(1,0)).length,type);
  assert.deepEqual(crowsServiceOptions(site(max+1,10)),[]);
  assert.deepEqual(crowsServiceOptions(site(max,11)),[]);
 }
 const inn=(l,p)=>crowsServiceOptions({buildings:[{type:'inn',level:l}],prosperity:p});
 assert.ok(inn(5,10).some(x=>x.id==='travellingMerchant'));
 assert.ok(!inn(5,9).some(x=>x.id==='travellingMerchant'));
 assert.ok(!inn(4,10).some(x=>x.id==='travellingMerchant'));
 const shop=p=>crowsServiceOptions({buildings:[{type:'shop',level:3}],prosperity:p})[0].hintEn;
 assert.match(shop(-10),/30%/);assert.match(shop(0),/50%/);assert.match(shop(10),/70%/);
});
test('service request is owner-only, visit-bound, GM-only history, no debit or item grant',()=>{
 const id=crypto.randomUUID(),noteId=crypto.randomUUID(),visitId=crypto.randomUUID(),locator='poi:1:0,0';
 const hero={id,name:'Mira',crow:{},revision:0},inventory={entries:[]};
 const room={state:{mapMode:'crows',position:{q:0,r:0},revision:1},routeInputRevision:3,heroCards:[hero],inventory,pois:new Map([['0,0',[{q:0,r:0,noteId,discovery:'passage',visibilityKey:'poi:'+locator+':village'}]]]),authorSave:{map:{crowsSettlements:{byPoi:{[locator]:{prosperity:0,buildings:[{type:'smithy',level:1}]}}}}},villageVisit:{id:visitId,locator,noteId,position:{q:0,r:0}}};
 const a={id,village:noteId,villageVisitBasis:visitId,routeBasis:3,requestId:crypto.randomUUID(),building:'smithy',service:'repair',level:1,detail:'Sword'};
 assert.equal(requestCrowVillageService(room,a,false,[]),null);
 assert.equal(requestCrowVillageService(room,{...a,service:'honed'},false,[hero]),null);
 assert.equal(requestCrowVillageService({...room,villageVisit:undefined},a,false,[hero]),null);
 assert.equal(requestCrowVillageService(room,{...a,routeBasis:2},false,[hero]),null);
 const next=requestCrowVillageService(room,a,false,[hero]);assert.ok(next);assert.equal(next.inventory,inventory);assert.equal(next.heroCards,room.heroCards);
 assert.equal(next.rollHistory.length,1);assert.equal(next.rollHistory[0].visibility,'gm');
 assert.equal(requestCrowVillageService(next,a,false,[hero]),next);
});
test('Enchanter upgrades are level gated; Ward requires L4 and P10; bookshop L1 sells rank zero',()=>{
 const opts=(level,prosperity)=>crowsServiceOptions({buildings:[{type:'enchanter',level}],prosperity});
 assert.ok(!opts(1,10).some(x=>x.id==='retrofit'));
 assert.ok(opts(2,0).some(x=>x.id==='retrofit'&&x.hintEn.includes('10%')));
 assert.ok(!opts(2,10).some(x=>x.id==='lastLonger'));
 assert.ok(opts(3,0).some(x=>x.id==='lastLonger'&&x.hintEn.includes('50%')));
 assert.ok(!opts(4,9).some(x=>x.id==='ward'));
 assert.ok(opts(4,10).some(x=>x.id==='ward'&&x.hintEn.includes('10 AD')));
 assert.ok(crowsServiceOptions({buildings:[{type:'bookshop',level:1}],prosperity:0}).some(x=>x.id==='spellbooks'&&x.hintEn.includes('Rank up to 0')));
});
