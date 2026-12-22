import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart,clickVttEntry,waitVttResume,vttSelectedTab} from './vtt-start.mjs';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback=createVttLoopbackFixture();
const gmContext=await browser.newContext({viewport:{width:1363,height:936}});
const guestContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
await Promise.all([loopback.attach(gmContext),loopback.attach(guestContext)]);
const [gm,guest]=await Promise.all([gmContext.newPage(),guestContext.newPage()]);
for(const p of [gm,guest])p.setDefaultTimeout(16000);
const tab=(page,name)=>page.locator(`[role=tab][data-vtt-tab="${name}"]`).click();
const existing=()=>gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/});
const heroNames=['Мира','Рен'];
const english='Dirksburg';
const initial='Дирксбург';
const revised='Северный фонарь';
const anchor='0,0';
const choose= async (page,name)=>{
  await page.getByRole('button',{name,exact:true}).click();
  await page.locator('[data-section=about]').click();
};
async function capture(page,file){
  const dir=process.env.CROWS_HERO_EVIDENCE;
  if(!dir)return;
  await mkdir(dir,{recursive:true});
  await page.screenshot({path:join(dir,file)});
}
async function setLocale(page,locale){
  await tab(page,'settings');
  const picker=page.getByRole('group',{name:/^(Язык интерфейса|Interface language)$/});
  await picker.locator(`[data-workspace-language="${locale}"]`).click();
  const applied=page.getByRole('group',{name:locale==='ru'?'Язык интерфейса':'Interface language',exact:true});
  await applied.locator(`[data-workspace-language="${locale}"][aria-pressed=true]`).waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'),locale);
}

async function roomInvite(){
  await tab(gm,'settings');
  return new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
}
async function checkMaster(expected,villageId){
  await tab(gm,'characters');
  for(const name of heroNames){
    await choose(gm,name);
    const village=gm.getByLabel(/^(Деревня на карте|Village on the map)$/);
    await village.locator('option:checked').filter({hasText:expected+' · 0, 0'}).waitFor({state:'attached'});
    assert.equal(await village.inputValue(),villageId);
    assert.equal(await gm.getByLabel(/^(Значимый человек|Village contact)$/, {exact:true}).inputValue(),'Briar '+name);
  }
}
try {
  const origin=server.resolvedUrls.local[0];
  const fixture=JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
  fixture.ui.crowsEnabled=true;
  fixture.ui.selectedHex={q:0,r:0};
  fixture.map.regions[0].pointOfInterestKinds['0,1']='village';
  fixture.map.editorNames={...fixture.map.editorNames,'poi:1:0,1':{ru:'Вторая деревня',en:'Second Village'}};

  await gm.addInitScript(()=>{if(!localStorage.getItem('hexcrawl-ui-language'))localStorage.setItem('hexcrawl-ui-language','ru');});
  await gm.goto(origin);
  await gm.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
  await gm.locator('input[type=file]').first().setInputFiles({name:'village.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await gm.locator('[data-selected-hex="0,0"]').waitFor({state:'attached'});
  await existing().click();
  await chooseVttStart(gm);
  const marker=()=>gm.locator(`[data-vtt-party="${anchor}"]`);
  await marker().waitFor({state:'attached'});
  const invite=await roomInvite();
  const room=invite.hash;
  invite.searchParams.set('lang','ru');
  await guest.goto(invite.href);
  await tab(guest,'characters');
  await guest.locator('#hero-player-name').filter({hasText:/^Вы: .+/}).waitFor({state:'attached'});
  const recipient=(await guest.locator('#hero-player-name').textContent()).replace(/^Вы: /,'');
  for(const name of heroNames){
    await guest.locator('.crow-create-menu .crow-create-toggle').click();
    await guest.locator('#create-assigned-hero').click();
    await guest.locator('#assigned-hero-name').fill(name);
    await guest.locator('#save-assigned-hero').click();
    await guest.locator('#assigned-heroes').getByRole('button',{name,exact:true}).waitFor();
  }
  await tab(gm,'characters');
  let villageId;
  for(const name of heroNames){
    await choose(gm,name);
    const control=gm.getByLabel('Деревня на карте',{exact:true});
    await control.selectOption({label:initial+' · 0, 0'});
    const selected=await control.inputValue();
    if(villageId)assert.equal(selected,villageId);
    villageId=selected;
    const villager=gm.getByLabel('Значимый человек',{exact:true});
    await gm.locator('[data-crow-edit-field=npc]').click();
    await villager.fill('Briar '+name);
    await villager.press('Enter');
  }
  assert.ok(villageId);
  await checkMaster(initial,villageId);

  await tab(gm,'hexcrawl');
  await gm.locator('[data-vtt-visibility-select]:enabled').waitFor();
  const selection=gm.locator('[data-vtt-visibility-select]');
  if(await selection.getAttribute('aria-pressed')!=='true')await selection.click();
  const point=await gm.locator('[data-engraved-poi="0,0"] circle').first().boundingBox();
  assert.ok(point);
  await gm.mouse.click(point.x+point.width/2,point.y+point.height/2);
  const fields=gm.locator('[data-vtt-point-fields]');
  await fields.waitFor();
  await gm.locator('[data-vtt-visibility-show]').click();
  await fields.waitFor({state:'hidden'});
  const published=await gm.locator('[data-engraved-poi="0,0"] circle').first().boundingBox();
  assert.ok(published);
  await gm.mouse.click(published.x+published.width/2,published.y+published.height/2);
  await fields.waitFor();
  await gm.locator('[data-vtt-point-audience="name"]').click();
  await gm.locator('.place-readers').getByRole('checkbox',{name:recipient,exact:true}).click();
  await gm.locator('[data-vtt-point-field="name"][aria-pressed=true]:enabled').waitFor();
  await gm.locator('[data-vtt-point-audience="name"]').click();
  await choose(guest,heroNames[0]);
  const guestName=name=>guest.getByLabel(/^(Деревня на карте|Village on the map)$/).locator('option:checked').filter({hasText:name});
  await guestName(initial).waitFor({state:"attached"});

  const guestPicker=guest.getByLabel('Деревня на карте',{exact:true});
  assert.equal(await guestPicker.locator('option[value]:not([value=""])').count(),1,
    'an undisclosed village is not listed');
  const clear=gm.getByRole('button',{name:/^(Снять выделение|Clear selection)$/});
  if(await clear.isVisible())await clear.click();
  const second=async()=>{
    const bounds=await gm.locator('[data-engraved-poi="0,1"] circle').first().boundingBox();
    assert.ok(bounds);
    await gm.mouse.click(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
  };
  await second();
  await fields.waitFor();
  await gm.locator('[data-vtt-visibility-show]').click();
  await fields.waitFor({state:'hidden'});
  await second();
  await fields.waitFor();
  await gm.locator('[data-vtt-point-audience="name"]').click();
  await gm.locator('.place-readers').getByRole('checkbox',{name:recipient,exact:true}).click();
  await gm.locator('[data-vtt-point-field="name"][aria-pressed=true]:enabled').waitFor();
  await gm.locator('[data-vtt-point-audience="name"]').click();
  await guestPicker.locator('option').filter({hasText:'Вторая деревня'}).waitFor({state:'attached'});
  if(await clear.isVisible())await clear.click();
  await gm.locator('[data-vtt-map-edit]').click();
  await tab(gm,'hexcrawl');
  const poiDetail=gm.locator('[role=tab][data-editor-detail=poi]');
  if (await poiDetail.count()) await poiDetail.click();
  const edit=gm.getByRole('button',{name:'Редактировать',exact:true});
  if(await edit.isVisible())await edit.click();
  const nameControl=gm.locator('[data-name-key="poi:1:0,0"],[data-name-key="settlement:1:0,0"]').filter({has:gm.locator('strong')});
  await nameControl.click();
  const nameInput=gm.locator('[data-inline-name] input').first();
  await nameInput.fill(revised);
  await nameInput.press('Enter');
  await gm.locator('[data-poi-done]').click();
  await clickVttEntry(gm,existing());
  // The editor deliberately keeps the previous party marker while Play
  // synchronizes the map. Wait for the live workspace before opening Settings.
  await waitVttResume(gm);
  await marker().waitFor({state:'attached'});
  assert.equal((await roomInvite()).hash,room);
  await checkMaster(revised,villageId);
  await capture(gm,'village-before-f5-ru.png');
  await guestName(revised).waitFor({state:"attached"});

  await setLocale(gm,'en');
  const beforeReloadTab=await vttSelectedTab(gm);
  await gm.reload();
  await gm.waitForFunction(()=>localStorage.getItem('hexcrawl-ui-language')==='en');
  await waitVttResume(gm,beforeReloadTab);
  await marker().waitFor({state:'attached'});
  assert.equal((await roomInvite()).hash,room);
  await checkMaster(english,villageId);
  await capture(gm,'village-after-f5-en.png');
  await setLocale(gm,'ru');
  await checkMaster(revised,villageId);
  await capture(gm,'village-reopened-ru.png');
  await guest.reload();
  await tab(guest,'characters');
  await choose(guest,heroNames[0]);
  await guestName(revised).waitFor({state:"attached"});
  await capture(guest,'village-guest-reopened-ru.png');

  assert.equal(await guestPicker.inputValue(),villageId);
  await guest.locator('.crow-create-menu .crow-create-toggle').click();
  await guest.getByRole('button',{name:'Сгенерировать',exact:true}).click();
  await guest.locator('#assigned-heroes [data-crow-hero-tab]').nth(2).waitFor();
  const generated=guest.locator('#assigned-heroes [data-crow-hero-tab][aria-pressed=true]');
  const generatedName=await generated.textContent();
  await guest.locator('[data-section=about]').click();
  await guestPicker.locator('option:checked').filter({hasText:revised}).waitFor({state:'attached'});
  assert.equal(await guestPicker.inputValue(),villageId,'creation takes the disclosed nearest village');

  await guestPicker.locator('option').filter({hasText:'Вторая деревня'}).waitFor({state:'attached'});
  const alternate=await guestPicker.locator('option').filter({hasText:'Вторая деревня'}).getAttribute('value');
  assert.ok(alternate&&alternate!==villageId);
  await guestPicker.selectOption(alternate);
  await guestName('Вторая деревня').waitFor({state:"attached"});
  await guest.reload();
  await tab(guest,'characters');
  await choose(guest,generatedName);
  assert.equal(await guestPicker.inputValue(),alternate,'player selection survives a reload');

  console.log('Crows villages: actual RU rename, chosen EN F5 same room and locus, RU restores the confirmed name for both links and authorized guest; point ID + NPC unchanged.');
} finally {
  await browser.close();
  await new Promise(resolve=>server.httpServer.close(resolve));
}
