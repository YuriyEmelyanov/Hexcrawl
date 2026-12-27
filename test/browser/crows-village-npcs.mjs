import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {freshR4,tab} from './crows-r4-fixture.mjs';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {selectVttPoint} from './vtt-select-point.mjs';
import {waitVttResume} from './vtt-start.mjs';

const map=regionFixture();map.version=8;
map.map.poiDiscovery={'poi:1:2,0':'passage'};
map.map.editorNames={'poi:1:2,0':{ru:'Деревня Нира',en:'Nira village'}};
map.map.crowsSettlements={starterGranted:true,byPoi:{'poi:1:2,0':{home:true,prosperity:0,buildings:['shop','smithy','inn','temple','alchemyLab','bookshop'].map(type=>({type,level:1}))}}};
const {gm,guests:[one,two],relay,errors,close}=await freshR4({map,heroSpecs:[{name:'Ada',owner:0,traits:{relationship:'Друг',benefit:'ЛИЧНАЯ ЛЬГОТА АДА'}},{name:'Bob',owner:1}],guestCount:2});
const root='/tmp/crows-village-npc-evidence';await mkdir(root,{recursive:true});
let stage='home';try{
 // Assign the actual hero's home through the ordinary master sheet.
 await tab(gm,'characters');for(const name of ['Ada','Bob']){
   await gm.getByRole('button',{name,exact:true}).click();
   await gm.locator('[data-section=about]:visible').click();
   const picker=gm.getByLabel('Деревня на карте',{exact:true});
   const options=await picker.locator('option').allTextContents();assert.ok(options.some(t=>t.includes('Деревня Нира')),options.join(';'));
   const target=await picker.locator('option').filter({hasText:'Деревня Нира'}).getAttribute('value');
   await picker.selectOption(target);
 }
 stage='initial six stewards';
 await selectVttPoint(gm,'2,0');const masterList=gm.locator('[data-village-npcs]:visible');
 await masterList.waitFor();assert.equal(await masterList.locator('[data-village-npc]').count(),6);
 const managerIds=await masterList.locator('[data-village-npc]').evaluateAll(xs=>xs.map(x=>x.dataset.villageNpc));
 await gm.screenshot({path:root+'/master-six.png'});
 await tab(one,'world');await tab(two,'world');
 for(const p of [one,two]){
  await p.locator('#known-npc-directory').waitFor();
  assert.equal(await p.locator('#known-npc-directory [data-known-npc]').count(),6);
  await p.locator('#point-npcs').waitFor();
 }
 stage='create and private details';
 await masterList.locator('[data-npc-add]').click();
 await masterList.getByLabel('Имя NPC').fill('Рыбак');
 await masterList.getByLabel('Профессия NPC').fill('Рыбак');
 await masterList.getByRole('button',{name:'Создать',exact:true}).click();
 const fisher=masterList.locator('[data-village-npc]').filter({hasText:'Рыбак'});await fisher.waitFor();
 const fisherId=await fisher.getAttribute('data-village-npc');
 await fisher.locator('[data-npc-edit]').click();
 await fisher.getByLabel('Описание для игроков').fill('Добрый старик');
 await fisher.getByLabel('Заметки мастера').fill('СЕКРЕТ МАСТЕРА');
 await fisher.getByLabel('Скрытая цель').fill('СКРЫТАЯ ЦЕЛЬ');
 await fisher.getByRole('button',{name:'Сохранить',exact:true}).click();
 await fisher.locator('summary').click();
 await fisher.getByLabel('Связать с героем').selectOption({label:'Ada'});
 await fisher.getByRole('button',{name:'Связать',exact:true}).click();
 await one.locator('#known-npc-directory [data-known-npc="'+fisherId+'"]').waitFor({state:'attached'});
 assert.equal(await two.locator('#known-npc-directory [data-known-npc="'+fisherId+'"]').count(),0);
 if(!await one.locator('#known-npc-directory').evaluate(e=>e.open))await one.locator('#known-npc-directory summary').click();
 await one.locator('[data-known-npc="'+fisherId+'"]').click();
 const known=one.locator('#point-npcs [data-village-npc="'+fisherId+'"]');await known.waitFor();
 assert.match(await known.innerText(),/Добрый старик/);assert.match(await known.innerText(),/ЛИЧНАЯ ЛЬГОТА АДА/);
 assert.doesNotMatch(await one.locator('body').innerText(),/СЕКРЕТ МАСТЕРА|СКРЫТАЯ ЦЕЛЬ/);
 await one.screenshot({path:root+'/guest-private-connection.png'});
 stage='public reveal and departure';
 await fisher.getByLabel('Открыт всем игрокам').click();
 await two.locator('#known-npc-directory [data-known-npc="'+fisherId+'"]').waitFor({state:'attached'});
 if(!await two.locator('#known-npc-directory').evaluate(e=>e.open))await two.locator('#known-npc-directory summary').click();
 await two.locator('[data-known-npc="'+fisherId+'"]').click();
 const other=two.locator('#point-npcs [data-village-npc="'+fisherId+'"]');await other.waitFor();
 assert.doesNotMatch(await other.innerText(),/ЛИЧНАЯ ЛЬГОТА АДА|СЕКРЕТ МАСТЕРА|СКРЫТАЯ ЦЕЛЬ/);
 await tab(gm,'hexcrawl');await gm.getByRole('button',{name:/^Выйти ·/}).click();
 await known.getByText('Знакомы · не здесь').waitFor();await one.reload();await tab(one,'world');
 await one.locator('#known-npc-directory [data-known-npc="'+fisherId+'"]').waitFor({state:'attached'});
 stage='export and restoration';await tab(gm,'settings');
 const [download]=await Promise.all([gm.waitForEvent('download'),gm.locator('[data-vtt-game-files]').getByRole('button',{name:'JSON игры мастера',exact:true}).click()]);
 const save=JSON.parse(await readFile(await download.path(),'utf8')),registry=save.vttMaster.snapshot.recovery.villageNpcs;
 assert.equal(registry.people.filter(p=>p.institution).length,6);
 assert.deepEqual(new Set(registry.people.filter(p=>p.institution).map(p=>p.id)),new Set(managerIds));
 assert.equal(registry.people.find(p=>p.id===fisherId).notes,'СЕКРЕТ МАСТЕРА');
 await gm.reload();await waitVttResume(gm);
 await selectVttPoint(gm,'2,0');await gm.locator('[data-village-npc="'+fisherId+'"]').waitFor();assert.deepEqual(new Set(await gm.locator('[data-village-npc]').evaluateAll(xs=>xs.map(x=>x.dataset.villageNpc))),new Set([...managerIds,fisherId]));
 assert.deepEqual(errors,[]);
 console.log('PASS actual two guests: six stewards, master-created fisherman linked without duplicate, only own relation and GM-hidden notes, explicit public reveal, after exit/reload knowledge persists, master backup exact stable IDs');
}catch(e){console.error('BLOCKED',stage,e.message,JSON.stringify(relay.commands).slice(-2000));console.error('GM',(await gm.locator('body').innerText()).slice(0,3500));console.error('guest1',(await one.locator('body').innerText()).slice(0,1500));await gm.screenshot({path:root+'/error.png'});throw e;}finally{await close();}
