import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback=createVttLoopbackFixture();
const contexts=await Promise.all([1363,390,390].map(width=>browser.newContext({viewport:{width,height:844},hasTouch:width===390})));
await Promise.all(contexts.map(context=>loopback.attach(context)));
const [gm,guest,other]=await Promise.all(contexts.map(context=>context.newPage()));
for(const page of [gm,guest,other])page.setDefaultTimeout(15000);
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`).click();
const guestForm=guest.locator('#assigned-hero-form');
const pack=guestForm.locator('.crow-position-pack');
const animals=pack.locator('[data-crow-pet-cargo]');
const hero='Хозяин слона', pet='Большой слон', ration='Грузовой паёк';
try {
  const fixture=regionFixture();fixture.ui.crowsEnabled=true;
  await gm.addInitScript(()=>localStorage.setItem('hexcrawl-ui-language','ru'));
  await gm.goto(server.resolvedUrls.local[0]);
  await gm.locator('.controls--transfer > button:not([disabled])').waitFor();
  await gm.locator('input[type=file]').first().setInputFiles({name:'folio.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
  await gm.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(gm);
  await tab(gm,'settings');
  const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
  invite.searchParams.set('lang','ru');
  await Promise.all([guest.goto(invite.href),other.goto(invite.href)]);
  await Promise.all([tab(guest,'characters'),tab(other,'characters')]);
  await other.locator('#player-heroes .crow-create-toggle').waitFor();
  const create=guest.locator('.crow-create-menu');
  await create.locator('.crow-create-toggle').filter({hasText:'Добавить'}).click();
  await create.getByRole('button',{name:'Добавить вручную',exact:true}).click();
  await guest.locator('#assigned-hero-name').fill(hero);
  await guest.locator('#save-assigned-hero').click();
  await guest.locator('#assigned-heroes').getByRole('button',{name:hero,exact:true}).waitFor();
  await guestForm.locator('[data-section=sheet]').click();

  const card=name=>pack.locator('[data-crow-anchor=true][data-inventory-entry]').filter({hasText:name});
  async function add(name,quantity){
    await pack.locator('[data-crow-slot][data-crow-empty=true]:visible').first().or(pack.getByRole('button',{name:'Добавить в схрон',exact:true})).click();
    const editor=pack.locator('[data-inventory-action=inventory-add]');
    await editor.getByRole('textbox').fill(name);
    await editor.getByRole('spinbutton').fill(String(quantity));
    await editor.getByRole('button',{name:'Добавить вещь'}).click();
    await card(name).waitFor();
    return card(name).getAttribute('data-inventory-entry');
  }
  const rationId=await add(ration,6);
  assert.ok(rationId);
  const petsTab=guestForm.locator('[data-section=pets]'), playTab=guestForm.locator('[data-section=sheet]'), homeTab=guestForm.locator('[data-section=home]');
  await petsTab.click();
  const pane=guestForm.locator('.crow-pet-pane');
  await pane.getByRole('button',{name:'＋ Питомец'}).click();
  await pane.getByRole('combobox',{name:'Вид питомца'}).selectOption('elephant');
  await pane.getByRole('textbox',{name:'Имя питомца'}).fill(pet);
  await pane.getByRole('button',{name:'Добавить',exact:true}).click();
  const petCard=pane.locator('[data-crow-pet]').filter({hasText:pet});
  await petCard.getByText(pet+' · 0/25',{exact:true}).waitFor();
  const location=petCard.getByRole('combobox',{name:'Место питомца · '+pet});
  const cargoTitle=animals.locator('[data-crow-cargo-pet]');
  const capacity=used=>cargoTitle.filter({hasText:pet+' · '+used+'/25'});
  const free=animals.locator('[data-crow-cargo-free]');
  const loaded=(name,n)=>animals.locator('.crow-pet-cargo-load').getByText(name+' ×'+n,{exact:true});
  async function load(id,num){
    await animals.getByRole('button',{name:'Загрузить предмет',exact:true}).click();
    const editor=animals.locator('[data-crow-cargo-load-form]');
    await editor.getByRole('combobox').selectOption(id);
    await editor.getByRole('spinbutton').fill(String(num));
    await editor.getByRole('button',{name:'Загрузить',exact:true}).click();
  }
  async function unload(name){
    await animals.getByRole('button',{name:'Снять с питомца: '+name,exact:true}).click();
  }
  await playTab.click();
  await capacity(0).waitFor();
  assert.equal(await free.count(),0,'no expanded grid until the pet card opens');
  await capacity(0).click();
  assert.equal(await free.count(),25);
  await load(rationId,2);
  await loaded(ration,2).waitFor();
  await card(ration).filter({hasText:'×4'}).waitFor();
  await unload(ration);
  await card(ration).filter({hasText:'×6'}).waitFor();
  assert.equal(await card(ration).getAttribute('data-inventory-entry'),rationId);
  await petsTab.click();
  await location.selectOption({label:'Дом '+hero});
  await location.locator('option:checked').filter({hasText:'Дом '+hero}).waitFor({state:'attached'});
  await playTab.click();
  assert.equal(await cargoTitle.count(),0,'stashed pet does not appear in Play');
  await homeTab.click();
  await capacity(0).waitFor();
  if(await capacity(0).getAttribute('aria-expanded')==='false')await capacity(0).click();
  assert.equal(await free.count(),25);
  assert.equal(await animals.getByRole('button',{name:'Загрузить предмет',exact:true}).count(),0,'hero stock cannot be chosen at Home');
  const stashRation='Рацион дома', stashId=await add(stashRation,3);
  assert.ok(stashId);
  await load(stashId,3);
  await loaded(stashRation,3).waitFor();
  assert.equal(await card(stashRation).count(),0);
  assert.equal(await other.getByText(/Большой слон|Грузовой паёк|Рацион дома/).count(),0);
  await guest.reload();await tab(guest,'characters');
  await guest.locator('#assigned-heroes').getByRole('button',{name:hero,exact:true}).click();
  await homeTab.click();
  await capacity(3).click();
  await loaded(stashRation,3).waitFor();
  assert.equal(await free.count(),22);
  await unload(stashRation);
  await card(stashRation).waitFor();
  assert.equal(await card(stashRation).getAttribute('data-inventory-entry'),stashId);
  assert.equal(await loaded(stashRation,3).count(),0);
  console.log('Elephant cargo: 25 cells on demand; owner loaded/unloaded in Play and Home; same entity returned; Home persisted after reload; other guest isolated.');
}finally{
  await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));
}
