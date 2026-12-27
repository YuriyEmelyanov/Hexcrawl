import assert from 'node:assert/strict';
import {freshR4,btn,tab,heroBundle,heroState,recordFrame} from './crows-r4-fixture.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
const map=regionFixture();
map.map.regions[0].pointOfInterestKinds['2,0']='cave';
map.map.poiDiscovery={'poi:1:2,0':'passage'};
map.map.crowsSettlements={starterGranted:true,byPoi:{},institutionSitesByPoi:{'poi:1:2,0':{prosperity:10,buildings:[{type:'smithy',level:4},{type:'inn',level:1}]}}};
const purse=crypto.randomUUID(), money=crypto.randomUUID();
const {gm,guests:[guest],relay,errors,close}=await freshR4({map,heroSpecs:[{name:'Ada',rations:2,traits:{slotEntry2:purse},items:[{id:purse,name:'Coin purse',quantity:1,gear:{width:1,stack:1,itemId:'crow-pt3-item-coin-purse',catalogue:'Coin purse',coinPurse:true}},{id:money,name:'gc',quantity:13,containedIn:purse}]}],guestCount:1});
let stage='previsit';
const point=()=>guest.locator('[data-vtt-note-id]').first();
const balance=b=>b.items.filter(x=>x.name==='gc').reduce((n,x)=>n+x.quantity,0);
const enter=()=>gm.getByRole('button',{name:/^Войти ·/});
try{
 assert.equal(await gm.locator('[data-vtt-party]').getAttribute('data-vtt-party'),'2,0');
 assert.equal(await guest.locator('[data-vtt-note-id]').count(),1);
 await enter().waitFor({timeout:8000});
 await point().click();
 await guest.locator('#point-card').waitFor();
 assert.equal(await guest.locator('#point-services').isVisible(),false);
 stage='enter';
 await enter().click();
 await gm.getByRole('button',{name:/^Выйти ·/}).waitFor();
 await guest.locator('#point-services').waitFor();
 const services=guest.locator('#point-services');
 const smith=services.locator('details').filter({hasText:'Кузница'});
 const inn=services.locator('details').filter({hasText:'Трактир'});
 if(!await smith.evaluate(e=>e.open))await smith.locator('summary').click();if(!await inn.evaluate(e=>e.open))await inn.locator('summary').click();
 assert.match(await smith.innerText(),/Заточка/);
 assert.match(await inn.innerText(),/5 зм/);
 await recordFrame(guest,'restored-service-guest');
 stage='manual service request';
 const repair=smith.locator('div').filter({has:guest.getByText('Ремонт',{exact:true})});
 await repair.getByRole('textbox').fill('Щит Ada');
 await repair.getByRole('button',{name:'Запросить'}).click();
 await repair.getByText('Запрос передан мастеру').waitFor();
 await tab(gm,'chat');
 await gm.locator('.vtt-chat li').filter({hasText:/Щит Ada/}).waitFor();
 const manual=await heroBundle(guest,'Ada');assert.equal(balance(manual),13);
 assert.equal(heroState(manual).rations,2);
 stage='leave';
 // The separate chat projection can expose a service request before the GM's
 // map view reaches its revision. Force that real ordering at the Request body
 // boundary; no mocked authority response or injected model state. This holds
 // one master POST after capturing its actual UI revision while a second real
 // guest service request commits, then releases the unchanged original body.
 await tab(guest,'hexcrawl');await point().click();await guest.locator('#point-services').waitFor();
 const secondSmith=guest.locator('#point-services details').filter({hasText:'Кузница'});if(!await secondSmith.evaluate(e=>e.open))await secondSmith.locator('summary').click();
 const secondRepair=secondSmith.locator('div').filter({has:guest.getByText('Ремонт',{exact:true})});await secondRepair.getByRole('textbox').fill('Одновременный запрос на выходе');
 await tab(gm,'hexcrawl');await gm.evaluate(()=>{const RequestOriginal=window.Request, responseJson=Response.json;window.__visitTrace={requests:[],stale:0};Response.json=function(data,init){if(init?.status===409&&data?.code==='room-changed')window.__visitTrace.stale++;return responseJson.call(Response,data,init)};window.Request=class extends RequestOriginal{constructor(input,init){let command;try{command=JSON.parse(init?.body)}catch{}if(command?.kind==='leave-village'){window.__visitTrace.requests.push(command.revision);if(window.__visitTrace.requests.length===1){const bytes=new TextEncoder().encode(init.body);const body=new ReadableStream({start(controller){window.__releaseVisit=()=>{controller.enqueue(bytes);controller.close()};}});super(input,{...init,body,duplex:'half'});return;}}super(input,init)}};});
 const leave=gm.getByRole('button',{name:/^Выйти ·/});await leave.click();await gm.waitForFunction(()=>typeof window.__releaseVisit==='function');
 const beforeService=relay.commands.filter(c=>c.kind==='crow-village-service-request').length;
 await secondRepair.getByRole('button',{name:'Запросить'}).click();
 const committed=()=>relay.commands.filter(c=>c.kind==='crow-village-service-request'&&c.status===200).length;
 const until=Date.now()+15000;while(committed()<beforeService+1&&Date.now()<until)await new Promise(r=>setTimeout(r,20));
 assert.equal(committed(),beforeService+1,'second real service request committed before releasing leave');await secondRepair.getByText('Запрос передан мастеру').waitFor();
 await gm.evaluate(()=>window.__releaseVisit());await enter().waitFor({timeout:8000});
 const trace=await gm.evaluate(()=>window.__visitTrace);assert.equal(trace.stale,1,'one actual stale revision rejection');assert.equal(trace.requests.length,2,'one successful rebase, no duplicate exit');assert.ok(trace.requests[1]>trace.requests[0]);console.log('VISIT RACE',JSON.stringify(trace),JSON.stringify(relay.commands.filter(c=>c.kind==='crow-village-service-request')));

 await tab(guest,'hexcrawl');await point().click();await guest.locator('#point-card').waitFor();
 await guest.locator('#point-services').waitFor({state:'hidden'});
 const after=await heroBundle(guest,'Ada');assert.equal(balance(after),13);assert.equal(heroState(after).rations,2);
 assert.deepEqual(errors,[]);
 console.log('PASS current POI inspectable while moving; two institutions and permitted services after explicit entry; GM private request with no debit; leave removes menu; zero JS errors',relay.commands??'');
}catch(e){console.error('BLOCKED',stage,e.message,await gm.evaluate(()=>window.__visitTrace).catch(()=>null),relay.commands);console.error('GM', (await gm.locator('body').innerText()).slice(0,2000));console.error('Guest',(await guest.locator('body').innerText()).slice(0,2000));throw e;}
finally{await close();}
