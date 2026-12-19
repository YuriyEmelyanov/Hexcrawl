import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';
import {toPixel} from '../../src/rendering/baseHexArtwork.ts';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback = createVttLoopbackFixture();
const origin = server.resolvedUrls.local[0];
const tab = (page, name) => page.locator(`[role=tab][data-vtt-tab="${name}"]`).click();
const editor = page => page.locator('.vtt-crow-sheet');
const sheet = page => page.locator('.crow-position-pack');
const panel = page => page.locator('[data-vtt-section=heroes]');
const roster = page => page.getByRole('dialog',{name:/^(Отряд|Party)$/});
const openEditor = async page => {
  const box=editor(page);
  if (!await box.evaluate(el=>el.open)) await box.locator(':scope > summary').click();
};
async function capture(page,name) {
  const dir=process.env.CROWS_HERO_EVIDENCE;
  if (!dir) return;
  await mkdir(dir,{recursive:true});
  await page.screenshot({path:join(dir,name)});
}
async function run(english) {
  const tr=(ru,en)=>english?en:ru;
  const gmContext=await browser.newContext({viewport:{width:1363,height:936}});
  const playerContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
  const otherContext=await browser.newContext({viewport:{width:390,height:844}});
  await Promise.all([gmContext,playerContext,otherContext].map(context=>loopback.attach(context)));
  const [gm,guest,other]=await Promise.all([gmContext,playerContext,otherContext].map(context=>context.newPage()));
  for (const page of [gm,guest,other]) page.setDefaultTimeout(18000);
  const fixture=regionFixture();
  fixture.ui.crowsEnabled=true;
  await gm.goto(origin);
  await gm.locator('.controls--transfer > button:not([disabled])').waitFor();
  await gm.locator('input[type=file]').first().setInputFiles({name:'folio.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
  await gm.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(gm);
  await tab(gm,'settings');
  const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
  invite.searchParams.set('lang',tr('ru','en'));
  await Promise.all([guest.goto(invite.href),other.goto(invite.href)]);
  await Promise.all([tab(guest,'characters'),tab(other,'characters')]);
  await guest.locator('#hero-player-name').waitFor();
  await other.locator('#hero-player-name').waitFor();
  await guest.getByRole('button',{name:tr('Сгенерировать героя','Generate hero'),exact:true}).click();
  await sheet(guest).waitFor();
  const hero=await guest.locator('#assigned-heroes [aria-pressed=true]').textContent();
  assert.ok(hero);
  assert.equal(await other.locator('#assigned-heroes').getByRole('button',{name:hero,exact:true}).count(),0);
  await tab(gm,'characters');
  await panel(gm).getByRole('button',{name:hero,exact:true}).click();
  const guestSave = guest.locator('#save-assigned-hero');
  const gmActions = panel(gm).locator('form.vtt-hero-card > div.controls');
  await gmActions.waitFor({state:'attached'});
  await capture(guest,tr('idle-guest-ru.png','idle-guest-en.png'));
  await capture(gm,tr('idle-gm-ru.png','idle-gm-en.png'));
  assert.deepEqual([await guestSave.isVisible(),await gmActions.isVisible()],[false,false],
    'guest and GM clean play sheets show no full-form save actions');
  const gmIdentity = panel(gm).locator('.crow-identity-edit > summary');
  await gmIdentity.click();
  await gmActions.waitFor({state:'visible'});
  await gmIdentity.click();
  await gmActions.waitFor({state:'hidden'});
  // The actual Generate action must already show all gear and one empty home.
  const guestPack=sheet(guest), stock=sheet(gm);
  await guestPack.getByRole('button',{name:/^(Дом |Home ).* · 0$/}).waitFor();
  assert.equal(await guest.locator('[data-inventory-holder]').count(),0);
  assert.ok(await guestPack.locator('[data-crow-slot][data-inventory-entry]').count()>0);
  assert.equal(await guestPack.locator('[data-crow-place="hand:1"]').evaluate(e=>getComputedStyle(e).cursor),'default');
  const purse=guestPack.locator('[data-crow-place][data-inventory-entry][data-crow-anchor=true]').filter({hasText:/ gc/});
  const coins=Number((await purse.innerText()).match(/(\d+) gc/)[1]);
  await purse.click();
  await guestPack.getByRole('button',{name:tr('Потратить монеты','Spend coins'),exact:true}).click();
  await guestPack.getByRole('spinbutton',{name:tr('Количество монет','Coin amount'),exact:true}).fill('2');
  await guestPack.getByRole('button',{name:tr('Подтвердить расход','Confirm spend'),exact:true}).click();
  await purse.filter({hasText:new RegExp('· '+(coins-2)+' gc(?:$|\\s)')}).waitFor();
  await stock.locator('[data-crow-place][data-inventory-entry][data-crow-anchor=true]')
    .filter({hasText:new RegExp('· '+(coins-2)+' gc(?:$|\\s)')}).waitFor();
  // Move starter items by the UI before arranging the separate wounded-pack fixture.
  const carried=stock.locator('[data-crow-place][data-inventory-entry][data-crow-anchor=true]');
  while(await carried.count()){
    const n=await carried.count();
    await carried.first().click();
    await stock.getByRole('button',{name:/^(Переложить|Move item)$/}).click();
    await stock.locator('button.crow-position-destination').filter({hasText:/^(Дом |Home )/}).first().click();
    await gm.waitForFunction(count=>document.querySelectorAll('.crow-position-pack [data-crow-place][data-inventory-entry][data-crow-anchor=true]').length<count,n);
  }
  const add=async name=>{
    await stock.getByRole('button',{name:/^(Добавить|Add)$/}).click();
    const entry=stock.locator('[data-inventory-action=inventory-add]');
    await entry.getByRole('textbox').fill(name);
    await entry.getByRole('spinbutton').fill('1');
    await entry.getByRole('button',{name:/^(Добавить вещь|Add item)$/}).click();
    await stock.locator('[data-inventory-entry]').filter({hasText:name}).waitFor().catch(async error=>{console.log('Pack after issuing',name,await stock.innerText());throw error;});
  };
  for(const name of ['Фляга','Верёвка запасная','Масло','Мел','Тент','Ключ','Крюк','Верёвка походная','Записная книжка'])await add(name);
  await openEditor(gm);
  await gmActions.waitFor({state:'visible'});
  const ru=await gm.locator('html').getAttribute('lang')==='ru';
  const guestField = (field) => guest.getByLabel(field,{exact:true});
  const gmField = (r,e) => panel(gm).getByLabel(ru?r:e,{exact:true});
  await gmField('Слот 8','Slot 8').selectOption({value:'1'});
  await gmField('Скорость','Speed').fill('5');
  for(const [r,e] of [['Сбит с ног','Prone'],['Ослаблен','Weakened'],['Благословлён','Blessed']]) await gmField(r,e).check();
  await panel(gm).getByRole('button',{name:/^(Сохранить героя|Save hero)$/}).click();
  await sheet(guest).locator('[data-crow-slot="8"]').getByText('Верёвка походная',{exact:true}).waitFor().catch(async error=>{
    console.log('GM backpack',await stock.locator('[data-crow-slot]').allTextContents());
    console.log('Guest backpack',await sheet(guest).locator('[data-crow-slot]').allTextContents());
    throw error;
  });
  await sheet(guest).locator('[data-crow-slot="8"] .crow-position-wound').waitFor();
  await capture(guest,'loaded-390.png');
  assert.equal(await sheet(guest).locator('[data-crow-slot]').count(),10);
  assert.match(await sheet(guest).locator('[data-crow-slot="8"]').textContent(),/08.*(?:Рана|Wound)/);
  const visible = await sheet(guest).locator('[data-crow-slot]').evaluateAll(nodes=>nodes.every(node=>{
    const rect=node.getBoundingClientRect();
    return rect.left>=0 && rect.right<=innerWidth && rect.top>=0 && rect.bottom<=innerHeight;
  }));
  assert.ok(visible,'first 390 px view keeps all ten positions');
  await guest.getByRole('button',{name:tr('К карте','Back to map'),exact:true}).tap();
  const map = guest.locator('#map');
  await map.press('ArrowRight');
  const originalView = await map.getAttribute('viewBox');
  await tab(guest,'characters');
  await sheet(guest).locator('[data-crow-slot="8"]').tap();
  await sheet(guest).getByRole('button',{name:tr('Переложить','Move item'),exact:true}).tap();
  const destination=sheet(guest).getByRole('button',{name:tr('10 · скорость 4 → 5','10 · speed 4 → 5'),exact:true});
  await destination.waitFor();
  await capture(guest,'forecast-390.png');
  await destination.tap();
  await sheet(guest).locator('[data-crow-slot="10"]').getByText('Верёвка походная',{exact:true}).waitFor();
  assert.match(await sheet(guest).locator('[data-crow-slot="8"]').textContent(),/08.*(?:Рана|Wound)/);
  assert.equal(await guestSave.isVisible(),false,'a positional move is saved directly without showing the form submit');
  await guest.getByRole('button',{name:tr('К карте','Back to map'),exact:true}).tap();
  await guest.locator('[data-vtt-tab=hexcrawl][aria-selected=true]').waitFor();
  assert.equal(await map.getAttribute('viewBox'),originalView,'returning to the map preserves its camera at the same viewport');
  await guest.locator('[data-party-widget]').click();
  await roster(guest).getByRole('button',{name:hero,exact:true}).click();
  await roster(guest).getByText(/(?:Пеший ход|Walking) · 5/).waitFor();
  await roster(guest).getByRole('button',{name:tr('Открыть лист героя','Open hero sheet'),exact:true}).click();
  await sheet(guest).locator('[data-crow-slot="10"]').getByText('Верёвка походная',{exact:true}).waitFor();
  assert.equal(await guestSave.isVisible(),false,'opening a clean sheet from the roster does not show Save');
  await openEditor(guest);
  await guestSave.waitFor();
  const note=guestField(tr('Заметки','Notes'));
  await guest.setViewportSize({width:320,height:760});
  await note.tap();
  await note.pressSequentially('Draft survived the viewport change');
  const guestDetails = editor(guest).locator(':scope > summary');
  await guestDetails.tap();
  assert.equal(await guestSave.isVisible(),true,'a dirty draft remains savable when the editor is collapsed');
  await guestDetails.tap();
  await note.tap();
  const save = guestSave;
  await guest.evaluate(() => {
    window.heroEditEvents = {click:0,submit:0};
    document.querySelector('#save-assigned-hero').addEventListener('click',()=>window.heroEditEvents.click++);
    document.querySelector('#assigned-hero-form').addEventListener('submit',()=>window.heroEditEvents.submit++);
  });
  async function checkHitTargets(label) {
    await guest.waitForFunction(() => {
      const field=Array.from(document.querySelectorAll('.vtt-crow-sheet label')).find(label=>/^(Notes|Заметки)$/.test(label.textContent))?.querySelector('input');
      const button=document.querySelector('#save-assigned-hero');
      if(!field || !button) return false;
      const vv=window.visualViewport;
      return document.activeElement===field && [field,button].every(el=>{
        const r=el.getBoundingClientRect(), x=r.x+r.width/2, y=r.y+r.height/2;
        return x>=vv.offsetLeft && x<vv.offsetLeft+vv.width && y>=vv.offsetTop && y<vv.offsetTop+vv.height
          && el.contains(document.elementFromPoint(x,y));
      });
    },null,{timeout:3500}).catch(error=>{throw new Error(label,{cause:error});});
    assert.equal(await note.inputValue(),'Draft survived the viewport change',label);
  }
  await guest.setViewportSize({width:320,height:486});
  await checkHitTargets('320x486 layout resize');
  await guest.setViewportSize({width:320,height:760});
  await guest.evaluate(() => {
    Object.defineProperties(visualViewport,{
      height:{configurable:true,value:486}, offsetTop:{configurable:true,value:54}
    });
    visualViewport.dispatchEvent(new Event('resize'));
    visualViewport.dispatchEvent(new Event('scroll'));
  });
  await checkHitTargets('visual resize + offset');
  await capture(guest,tr('save-offset-ru.png','save-offset-en.png'));
  await guest.evaluate(() => {
    delete visualViewport.height;
    delete visualViewport.offsetTop;
  });
  await guest.setViewportSize({width:700,height:350});
  await checkHitTargets('landscape while focused');
  await openEditor(gm);
  await gmField('Разум','Mind').fill('4');
  await panel(gm).getByRole('button',{name:/^(Сохранить героя|Save hero)$/}).click();
  await checkHitTargets('GM projection during edit');
  await capture(guest,tr('save-landscape-ru.png','save-landscape-en.png'));
  const box=await save.boundingBox();
  await guest.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
  await save.waitFor();
  await gm.waitForFunction(() => /Draft survived the viewport change/.test(Array.from(document.querySelectorAll('.vtt-crow-sheet label')).find(label=>/^(Notes|Заметки)$/.test(label.textContent))?.querySelector('input')?.value ?? ''));
  assert.deepEqual(await guest.evaluate(()=>window.heroEditEvents),{click:1,submit:1});
  await guest.setViewportSize({width:390,height:844});
  await guest.getByRole('button',{name:tr('К карте','Back to map'),exact:true}).tap();
  await guest.locator('[data-vtt-tab=hexcrawl][aria-selected=true]').waitFor();
  const view=await map.getAttribute('viewBox');
  const camera = value => {
    const [x,y,w,h]=value.split(' ').map(Number);
    return [x+w/2,y+h/2,w];
  };
  assert.deepEqual(camera(view),camera(originalView),'portrait/landscape editing preserves map center and horizontal scale');
  await guest.reload();
  await tab(guest,'characters');
  await guest.locator('#assigned-heroes').getByRole('button',{name:hero,exact:true}).click();
  assert.equal(await guestSave.isVisible(),false,'reconnected existing hero opens into clean play');
  await openEditor(guest);
  assert.equal(await guestField(tr('Разум','Mind')).inputValue(),'4');
  assert.equal(await note.inputValue(),'Draft survived the viewport change');
  await sheet(guest).locator('[data-crow-slot="10"]').getByText('Верёвка походная',{exact:true}).waitFor();
  assert.equal(await other.locator('#assigned-heroes').getByRole('button',{name:hero,exact:true}).count(),0);
  await add('Spare cord');
  await sheet(guest).locator('[data-crow-slot="8"]').getByText('Spare cord',{exact:true}).waitFor();
  await sheet(guest).locator('[data-crow-slot="8"]').tap();
  await sheet(guest).getByRole('button',{name:tr('Переложить','Move item'),exact:true}).tap();
  assert.equal(await sheet(guest).locator('button.crow-position-destination').filter({hasText:/^\d{2}(?: ·|$)/}).count(),0);
  await sheet(guest).locator('button.crow-position-destination').filter({hasText:/^(Дом |Home )/}).first().tap();
  await sheet(guest).locator('[data-crow-slot="8"][data-crow-empty=true]').waitFor();
  await sheet(guest).getByRole('button',{name:/^(Дом |Home )/}).tap();
  await sheet(guest).locator('[data-inventory-entry]').filter({hasText:'Spare cord'}).waitFor();
  assert.equal(await other.getByRole('button',{name:/^(Дом |Home )/}).count(),0);

  const homeTab=sheet(guest).locator('[data-crow-home]');
  const homeId=await homeTab.getAttribute('data-crow-home');
  const homeName=tr('Дом ','Home ')+hero;
  const before=Number((await homeTab.innerText()).split(' · ').at(-1));
  assert.ok(homeId&&before>0);
  const animal='Bailey’s crow';
  const guestParty=roster(guest);
  const openParty=async()=>{
    await guest.locator('[data-vtt-tab="hexcrawl"]').click();
    await guest.locator('[data-party-widget]').click();
  };
  await openParty();
  await guestParty.getByRole('button',{name:hero,exact:true}).click();
  await guestParty.getByRole('button',{name:tr('＋ Добавить','＋ Add'),exact:true}).click();
  await guestParty.getByRole('button',{name:tr('Питомец','Pet'),exact:true}).click();
  await guestParty.getByRole('textbox',{name:tr('Имя','Name'),exact:true}).fill(animal);
  await guestParty.locator('.jr-submit').click();
  await guestParty.getByRole('button',{name:new RegExp('^'+animal)}).click();
  await guestParty.getByRole('button',{name:homeName,exact:true}).click();
  await guestParty.locator('.jr-caches summary').click();
  const countedHome=homeName+' · '+(before+1);
  await guestParty.getByRole('button',{name:countedHome,exact:true}).click();
  await guestParty.getByRole('heading',{name:countedHome,exact:true}).waitFor();
  await guestParty.locator('[data-crow-home-summary]').getByText('Spare cord',{exact:true}).waitFor();
  const id=await guestParty.locator('[data-crow-stored-asset]').filter({hasText:animal}).getAttribute('data-crow-stored-asset');
  assert.ok(id);
  await capture(guest,tr('one-home-party-ru.png','one-home-party-en.png'));
  await guestParty.getByRole('button',{name:tr('Открыть дом в листе героя','Open home on hero sheet'),exact:true}).click();
  await sheet(guest).getByRole('heading',{name:countedHome,exact:true}).waitFor();
  assert.equal(await sheet(guest).getAttribute('data-crow-store'),homeId);
  await sheet(guest).locator('[data-inventory-entry]').getByText('Spare cord',{exact:true}).waitFor();
  await sheet(guest).locator('[data-crow-stored-asset="'+id+'"]').getByText(animal,{exact:true}).waitFor();
  await capture(guest,tr('one-home-folio-ru.png','one-home-folio-en.png'));

  // Membership stays owned by Party even if a transport panel is available.
  await openParty();
  await guestParty.getByRole('button',{name:hero+tr(' в отряд',' take'),exact:true}).click();
  await guestParty.locator('.jr-group:not(.jr-base) .jr-token').filter({hasText:hero}).waitFor();
  await guestParty.getByRole('button',{name:tr('Закрыть','Close'),exact:true}).click();
  await tab(gm,'hexcrawl');
  await gm.locator('[data-vtt-roster-toggle]').click();
  const gmCargo=gm.locator('[data-vtt-roster]');
  await gmCargo.locator('[data-party-membership=active]').waitFor();
  await gmCargo.getByText(/^(Транспорт|Vehicles)$/).click();
  await gmCargo.getByRole('combobox',{name:/^(Транспорт|Vehicles)$/}).selectOption('canoe');
  await gmCargo.getByRole('button',{name:/^(Добавить транспорт|Add vehicle)$/}).click();
  await gmCargo.getByText(/Каноэ · Свободных мест|Canoe · Seats available/).waitFor().catch(async error=>{
    console.error('GM transport after creation',await gmCargo.innerText(),await gm.locator('html').getAttribute('lang'));throw error;
  });
  const destinationHex='1,0';
  await gm.locator('[data-vtt-party="2,0"]').waitFor({state:'attached'});
  await gm.locator('[data-vtt-movement]').click();
  await gm.locator('[data-vtt-next-hex="'+destinationHex+'"]').waitFor({state:'attached'});
  const hex=gm.locator('polygon.hex[data-hex-key="'+destinationHex+'"]');
  const bounds=await hex.boundingBox();
  assert.ok(bounds,'travel target is present on the real map');
  await gm.mouse.click(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
  await gm.locator('[data-vtt-confirm]:enabled').click();
  await gm.locator('[data-vtt-party="'+destinationHex+'"]').waitFor({state:'attached'});
  await guest.reload();
  await tab(guest,'hexcrawl');
  await guest.waitForFunction(({x,y})=>[...document.querySelectorAll('#map [data-party]')].some(marker=>
    Number(marker.getAttribute('cx'))===x&&Number(marker.getAttribute('cy'))===y),toPixel(1,0));
  await guest.locator('[data-vtt-roster-toggle]').click();
  const travel=guest.locator('[data-vtt-roster] .vtt-roster-member').filter({hasText:hero});
  const vehicle=travel.locator('[data-roster-hero]');
  assert.equal(await travel.locator('[data-party-membership=active]').innerText(),tr('В отряде','In the party'));
  assert.equal(await vehicle.inputValue(),'foot');
  assert.equal(await vehicle.locator('option:checked').innerText(),tr('Пешком','On foot'));
  assert.equal(await vehicle.locator('option[value=""]').count(),0);
  await capture(guest,tr('active-transport-ru.png','active-transport-en.png'));
  await openParty();
  await guestParty.locator('.jr-caches summary').click();
  await guestParty.getByRole('button',{name:countedHome,exact:true}).click();
  await guestParty.getByRole('button',{name:tr('Открыть дом в листе героя','Open home on hero sheet'),exact:true}).click();
  assert.equal(await sheet(guest).getAttribute('data-crow-store'),homeId);
  await sheet(guest).locator('[data-crow-stored-asset="'+id+'"]').getByText(animal,{exact:true}).waitFor();
  await sheet(guest).locator('[data-inventory-entry]').getByText('Spare cord',{exact:true}).waitFor();
  console.log(`Crows ${tr('RU','EN')} 390/320: loaded inventory, forecast, map center, layout/visual viewport and rotation, one coordinate save and reconnect; one item/pet Home; confirmed route still On foot after reload`);
  await Promise.all([gmContext,playerContext,otherContext].map(context=>context.close()));
}
try {
  await run(false);
  await run(true);
} finally {
  await browser.close();
  await new Promise(resolve=>server.httpServer.close(resolve));
}
