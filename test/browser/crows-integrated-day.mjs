import assert from 'node:assert/strict';
import {freshR4,btn,tab,heroBundle} from './crows-r4-fixture.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {dayBtn,dayText,rolePane,roleField,roleClose,roleDialog,selectRole} from './crows-day-ui.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';
import {selectVttPoint} from './vtt-select-point.mjs';
import {waitVttResume} from './vtt-start.mjs';
import {readFile} from 'node:fs/promises';

// One continuous actual two-guest session: NPC edit, late roles, map move,
// compatible watch and repair, receipt, then saved/reloaded campaign state.
const map=regionFixture(),armor=crypto.randomUUID();map.version=8;
map.map.biomeOverrideByHexKey={};map.map.roads=[{id:1,regionId:1,segments:[{from:{q:2,r:0},to:{q:1,r:0},kind:'road'},{from:{q:1,r:0},to:{q:0,r:0},kind:'road'}]}];map.counters.nextRoadId=2;map.map.rivers=[];map.map.crossings=[];
map.map.poiDiscovery={'poi:1:2,0':'passage'};map.map.editorNames={'poi:1:2,0':{ru:'Деревня Нира',en:'Nira village'}};
map.map.crowsSettlements={starterGranted:true,byPoi:{'poi:1:2,0':{home:true,prosperity:0,buildings:[{type:'shop',level:1}]}}};
const {gm,guests:[a,b],errors,close,relay}=await freshR4({clearWeather:true,map,heroSpecs:[
 {name:'Ада',owner:0,rations:2,traits:{village:'Деревня Нира',npc:'Старая Ива',relationship:'Друг',benefit:'ЛЬГОТА АДЫ'}},
 {name:'Брам',owner:1,rations:2,traits:{slotEntry2:armor},items:[{id:armor,name:'Light armor',quantity:1,gear:{width:2,stack:1,itemId:'crow-pt3-item-light-armor',catalogue:'Light armor',defenseRemaining:1}}]},
 {name:'Клео',owner:0,rations:2}, {name:'Дорен',owner:1,rations:2}],guestCount:2});
const widget=p=>p.locator('.jr-crows-widget');
const token=(p,n)=>widget(p).getByRole('button',{name:new RegExp('^'+n+' · ')});
const snap=async()=>{await tab(gm,'settings');const [d]=await Promise.all([gm.waitForEvent('download'),gm.locator('[data-vtt-game-files]').getByRole('button',{name:'JSON игры мастера',exact:true}).click()]);return JSON.parse(await readFile(await d.path(),'utf8')).vttMaster.snapshot.recovery;};
let stage='legacy NPC';
try {
 await selectVttPoint(gm,'2,0');const legacy=gm.locator('[data-village-npcs]:visible:not([data-village-npcs="detached"]) [data-village-npc]').filter({hasText:'Старая Ива'});await legacy.waitFor();
 const npcId=await legacy.getAttribute('data-village-npc');
 await legacy.locator('[data-npc-relation-edit]').click();await legacy.getByLabel('Связь',{exact:true}).fill('Союзник');await legacy.getByLabel('Выгода связи',{exact:true}).fill('ПРОВЕРКА СОЮЗНИКА');await legacy.getByRole('button',{name:'Сохранить связь',exact:true}).click();await legacy.locator('[data-npc-relation-edit]').filter({hasText:'Союзник'}).waitFor();
 await tab(a,'world');const dir=a.locator('#known-npc-directory');await dir.waitFor();if(!await dir.evaluate(x=>x.open))await dir.locator('summary').click();await a.locator('[data-known-npc="'+npcId+'"]').click();const contact=a.locator('[data-village-npc="'+npcId+'"]');await contact.filter({hasText:/Союзник.*ПРОВЕРКА СОЮЗНИКА/s}).waitFor();assert.match(await contact.innerText(),/Союзник.*ПРОВЕРКА СОЮЗНИКА/);await tab(b,'world');assert.equal(await b.locator('[data-known-npc="'+npcId+'"]').count(),0);assert.doesNotMatch(await b.locator('body').innerText(),/ПРОВЕРКА СОЮЗНИКА/);
 await Promise.all([gm,a,b].map(p=>tab(p,'hexcrawl')));
 stage='first player rolls, other role still editable';
 await gm.evaluate(()=>{window.__combinedRandom=Math.random;Math.random=()=>.999;});
 await rolePane(a,['Ада']);await selectRole(a,'Ада','shortcut');await roleClose(a);await token(a,'Ада').click();await roleDialog(a).getByRole('button',{name:'Проверить роль',exact:true}).click();await widget(gm).getByRole('button',{name:'Ада · Проводник · III',exact:true}).waitFor();await roleClose(a);const committed=await token(gm,'Ада').innerText();
 await rolePane(b,['Брам']);await selectRole(b,'Брам','scoutDanger');await roleClose(b);await rolePane(gm,['Клео']);await selectRole(gm,'Клео','forage');await roleClose(gm);
 await widget(gm).getByRole('button',{name:'Брам · Разведчик',exact:true}).waitFor();await widget(gm).getByRole('button',{name:'Клео · Следопыт',exact:true}).waitFor();assert.equal(await token(gm,'Ада').innerText(),committed);assert.equal(await token(b,'Ада').isDisabled(),true);
 stage='guest movement';
 await clickVttNeighbor(b,3);await gm.locator('[data-vtt-confirm]').waitFor();await gm.locator('[data-vtt-confirm]').click();await gm.locator('[data-vtt-party="1,0"]').waitFor();await b.waitForFunction(()=>document.querySelector('[data-vtt-party]')?.getAttribute('data-vtt-party')==='1,0'||document.querySelector('#position')?.value==='1,0');assert.equal(await token(gm,'Ада').innerText(),committed);
 stage='player request camp and independent watch plus repair';
 if(!await dayBtn(b,'Разбить лагерь').isVisible())await dayBtn(b,'Лагерь').click();await dayBtn(b,'Разбить лагерь').click();await gm.locator('[data-crow-rest-plan-summary]').waitFor();await b.getByText('Ваш дозор и запасы',{exact:true}).waitFor();
 const activity=b.getByRole('combobox',{name:'Занятие на отдыхе · Брам',exact:true});await activity.selectOption('repair');const repair=b.getByRole('combobox',{name:'Починка · Брам',exact:true});await repair.waitFor();await repair.selectOption({label:'Light armor · AD 1/5'});await repair.locator('option:checked').filter({hasText:'Light armor · AD 1/5'}).waitFor({state:'attached'});await repair.and(b.locator('select:enabled')).waitFor();const chosen=await repair.inputValue();assert.ok(chosen);
 const watch=b.getByRole('group',{name:'Дозор · Брам',exact:true});await watch.getByRole('button',{name:'Дозор',exact:true}).click();await watch.getByRole('button',{name:'Дозор · 2 ч',exact:true}).and(b.locator('button:enabled')).waitFor();assert.equal(await activity.inputValue(),'repair');assert.equal(await repair.inputValue(),chosen);
 await gm.locator('[data-camp-detail=recovery]').click();const gmBram=gm.locator('[data-camp-person="Брам"]');await gmBram.getByRole('button',{name:'Дозор · 2 ч',exact:true}).waitFor();assert.equal(await gmBram.getByRole('combobox',{name:'Починка · Брам'}).inputValue(),chosen);
 stage='complete and reload without replay';
 await btn(gm,'Подтвердить отдых').click();const receipt=b.locator('[data-crow-guest-rest-receipt]');await receipt.waitFor();assert.match(await receipt.innerText(),/Починить броню или щит.*выполнено/);assert.doesNotMatch(await receipt.innerText(),/Ада|Клео/);
 const bram=await heroBundle(b,'Брам');assert.equal(bram.items.find(x=>x.gear?.itemId==='crow-pt3-item-light-armor').gear.defenseRemaining,5);const ration=bram.items.find(x=>x.gear?.itemId==='crow-pt3-item-ration');assert.equal(ration.quantity,1);
 const before=await snap(),beforeAda=before.heroes.cards.find(c=>c.name==='Ада');assert.equal(before.villageNpcs.links[beforeAda.id],npcId);assert.equal(beforeAda.crow.relationship,'Союзник');
 await gm.reload();await waitVttResume(gm);await tab(gm,'hexcrawl');await gm.locator('[data-vtt-party="1,0"]').waitFor();await dayBtn(gm,'Лагерь').click();await dayText(gm,'Предыдущий отдых: 4');assert.equal(await dayBtn(gm,'Подтвердить отдых').count(),0);
 const after=await snap();assert.deepEqual(after.villageNpcs,before.villageNpcs);const bramAfter=await heroBundle(b,'Брам');assert.equal(bramAfter.items.find(x=>x.gear?.itemId==='crow-pt3-item-ration').quantity,1);assert.deepEqual(errors,[]);
 console.log('PASS combined Crows workflow: NPC connection persists/private, independent post-roll roles, one map movement, guest watch + repair, private receipt, recovery, ration consumed once, reload; controlled transport.');
}catch(e){console.error('BLOCKED',stage,e.message,JSON.stringify(relay.commands).slice(-2000));console.error('GM',(await gm.locator('body').innerText()).slice(-4000));console.error('B',(await b.locator('body').innerText()).slice(-3000));await gm.screenshot({path:'/tmp/crows-integrated-day-error.png'}).catch(()=>{});throw e;}
finally{await close();}
