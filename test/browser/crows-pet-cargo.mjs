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
const panel=page=>page.locator('[data-vtt-roster]');
const toggle=page=>page.locator('[data-vtt-roster-toggle]');
const guestForm=guest.locator('#assigned-hero-form');
const pack=guestForm.locator('.crow-position-pack');
const animals=pack.locator('[data-crow-pet-cargo]');
const hero='Хозяин Мосса', pet='Мосс', rope='Rope', ration='Грузовой паёк';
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
  await other.locator('#player-heroes').getByRole('button',{name:'Загрузить',exact:true}).waitFor();
  const create=guest.locator('.crow-create-menu');
  await create.locator('summary').filter({hasText:'Добавить'}).click();
  await create.getByRole('button',{name:'Внести с листа',exact:true}).click();
  await guest.locator('#assigned-hero-name').fill(hero);
  await guest.locator('#save-assigned-hero').click();
  await guest.locator('#assigned-heroes').getByRole('button',{name:hero,exact:true}).waitFor();
  await guestForm.locator('[data-section=sheet]').click();

  const card=name=>pack.locator('[data-crow-anchor=true][data-inventory-entry]').filter({hasText:name});
  async function add(name,quantity){
    await pack.locator('[data-crow-slot][data-crow-empty=true]').first().click();
    const editor=pack.locator('[data-inventory-action=inventory-add]');
    await editor.getByRole('textbox').fill(name);
    await editor.getByRole('spinbutton').fill(String(quantity));
    await editor.getByRole('button',{name:'Добавить вещь'}).click();
    await card(name).waitFor();
    return card(name).getAttribute('data-inventory-entry');
  }
  const ropeId=await add(rope,1),rationId=await add(ration,6);
  assert.ok(ropeId&&rationId);
  await tab(gm,'hexcrawl');await toggle(gm).click();
  const pets=panel(gm).locator('details').filter({has:gm.getByText('Питомцы',{exact:true})});
  await pets.locator('summary').waitFor().catch(async error=>{console.error('GM roster:',await panel(gm).textContent());throw error;});
  if(!await pets.evaluate(node=>node.open))await pets.locator('summary').click();
  await pets.getByRole('combobox',{name:'Герой',exact:true}).selectOption({label:hero});
  await pets.getByRole('combobox',{name:'Вид питомца',exact:true}).selectOption('donkey');
  await pets.getByRole('textbox',{name:'Имя питомца',exact:true}).fill(pet);
  await pets.getByRole('button',{name:'Добавить питомца',exact:true}).click();
  await pets.getByText(new RegExp(pet+' · Свободных слотов')).waitFor({state:'attached'}).catch(async error=>{console.error('GM after pet:',await panel(gm).textContent());throw error;});

  async function carry(id,quantity){
    await tab(guest,'hexcrawl');
    if(!await panel(guest).isVisible())await toggle(guest).click();
    const detail=panel(guest).locator('details').filter({has:guest.getByText('Груз',{exact:true})});
    if(!await detail.evaluate(node=>node.open))await detail.locator('summary').click();
    const form=detail.locator('[data-vtt-roster-cargo]');
    await form.getByRole('combobox',{name:'Запас',exact:true}).selectOption(id);
    const destination=form.getByRole('combobox',{name:'Транспорт для груза'});
    if(quantity){
      const option=destination.locator('option').filter({hasText:pet});
      await destination.selectOption(await option.getAttribute('value'));
      await form.getByRole('spinbutton',{name:'Количество',exact:true}).fill(String(quantity));
      await form.getByRole('spinbutton',{name:'В стопке'}).fill('1');
      await form.getByRole('spinbutton',{name:'Слотов на стопку'}).fill('1');
    }else await destination.selectOption('');
    await form.getByRole('button',{name:'Сохранить',exact:true}).click();
    await tab(guest,'characters');
    await guestForm.locator('[data-section=sheet]').click();
  }
  await animals.getByText(pet,{exact:true}).waitFor();
  await carry(ropeId,1);
  await card(rope).waitFor({state:'detached'});
  await animals.getByText(pet+' · Rope ×1',{exact:true}).waitFor();
  await carry(rationId,2);
  await animals.getByText(/Мосс.*Rope ×1.*Грузовой паёк ×2/).waitFor();
  await card(ration).filter({hasText:'×4'}).waitFor();
  assert.equal(await other.getByText(/Мосс|Грузовой паёк|^Rope$/).count(),0);
  await guest.reload();await tab(guest,'characters');
  await guest.locator('#assigned-heroes').getByRole('button',{name:hero,exact:true}).click();
  await guestForm.locator('[data-section=sheet]').click();
  await animals.getByText(/Мосс.*Rope ×1.*Грузовой паёк ×2/).waitFor();
  assert.equal(await card(rope).count(),0);
  await card(ration).filter({hasText:'×4'}).waitFor();
  await carry(ropeId,0);
  await card(rope).waitFor();
  assert.equal(await card(rope).getAttribute('data-inventory-entry'),ropeId);
  await animals.getByText(pet+' · '+ration+' ×2',{exact:true}).waitFor();
  await carry(rationId,0);
  await card(ration).filter({hasText:'×6'}).waitFor();
  assert.equal(await card(ration).getAttribute('data-inventory-entry'),rationId);
  await animals.getByText(pet,{exact:true}).waitFor();
  console.log('Pet cargo: fully loaded Rope labelled only at the pet; split ration 4+2, reload and both same-ID returns; outsider isolated.');
}finally{
  await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));
}
