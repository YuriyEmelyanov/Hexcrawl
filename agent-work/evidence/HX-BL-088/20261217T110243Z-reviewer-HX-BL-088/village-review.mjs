import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '../review555-dec17/node_modules/playwright/index.mjs';
import {createServer, preview} from '../review555-dec17/node_modules/vite/dist/node/index.js';
import {regionFixture} from '../review555-dec17/test/helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from '../review555-dec17/test/browser/vtt-loopback-fixture.mjs';

const server = process.env.REVIEW_DEV ? await createServer({server:{host:'127.0.0.1',port:0}}) : await preview({...(process.env.REVIEW_DIST && {build:{outDir:process.env.REVIEW_DIST}}), preview:{host:'127.0.0.1',port:0}});
if (process.env.REVIEW_DEV) await server.listen();
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const origin = server.resolvedUrls.local[0];
const tab = (page, name) => page.locator('[role=tab][data-vtt-tab="'+name+'"]').click();
const gmNote = 'GM-Private-village-note-135';
const sourcePlaceId = '80a10b2c-73bd-48ff-9c6a-7cc75058c2cb';
const gameName = 'Independent Draft Test';
const original = 'Initial guest village';
const draft = 'Quiet Ford unsaved';
const npc = 'Briar survives';
const hexNote = 'GM-private-location-details-682';
const gmSheetSelector = '[data-vtt-section="heroes"]';
async function download(page, trigger) {
  const [file] = await Promise.all([page.waitForEvent('download'), trigger.click()]);
  return readFile(await file.path());
}
async function expand(page, summary) {
  const control = page.getByText(summary);
  if (!await control.locator('..').evaluate(node => node.open)) await control.click();
}

try {
  for (const [lang, width, height] of [['ru',390,844],['en',1363,936],['en',390,844],['ru',1363,936]]) {
    const ru = lang === 'ru';
    const prefix = lang+'-'+width;
    const named = (page, label, english) => page.getByLabel(ru ? label : english,{exact:true});
    const loopback = createVttLoopbackFixture();
    const masterContext = await browser.newContext({viewport:{width:1363,height:936},acceptDownloads:true});
    const guestContext = await browser.newContext({viewport:{width,height},acceptDownloads:true,hasTouch:width===390});
    try {
      await Promise.all([loopback.attach(masterContext,{fragmentPackets:true}),loopback.attach(guestContext)]);
      const master = await masterContext.newPage();
      const guest = await guestContext.newPage();
      master.setDefaultTimeout(20000);
      guest.setDefaultTimeout(20000);
      const fixture = regionFixture();
      fixture.ui.crowsEnabled = true;
      fixture.map.gmNotesByHexKey = {'2,0':hexNote};
      fixture.map.vttPoiSourceIds = {'poi:1:2,0':sourcePlaceId};
      await master.goto(origin);
      await master.locator('.controls--transfer > button:not([disabled])').waitFor();
      await master.locator('input[type=file]').first().setInputFiles({name:'review-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
      await master.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
      await master.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
      const choose = master.locator('[data-vtt-start-pick]');
      if (await choose.isVisible()) await choose.click();
      await master.locator('[data-vtt-start] [role=status]').waitFor();
      await master.locator('polygon.hex[data-hex-key="0,0"]').click();
      await master.locator('[data-vtt-start-confirm]').click();
      await master.locator('[data-vtt-party]').waitFor({state:'attached'});
      console.log(prefix+': started master room');
      await tab(master,'settings');
      const invite = new URL(await master.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
      invite.searchParams.set('lang',lang);
      await guest.goto(invite.href);
      await tab(guest,'characters');
      const identity = guest.locator('#hero-player-name');
      await identity.waitFor();
      console.log(prefix+': guest connected');
      assert.equal(await guest.locator('html').getAttribute('lang'),lang);
      const memberName = (await identity.textContent()).replace(/^(Вы|You): /,'');
      await guest.locator('#create-assigned-hero').click();
      await guest.locator('#assigned-hero-name').fill(gameName);
      const guestForm = guest.locator('#assigned-hero-form');
      const openGuest = async () => {
        await guest.locator('#assigned-heroes').getByRole('button',{name:gameName,exact:true}).click();
        await expand(guestForm,/^(Лист Crows|Crows sheet)/);
      };
      await expand(guestForm,/^(Лист Crows|Crows sheet)/);
      const village = named(guest,'Деревня','Village');
      const mind = named(guest,'Разум','Mind');
      await village.fill(original);
      await mind.fill('2');
      await named(guest,'Житель','Villager').fill(npc);
      await guest.locator('#save-assigned-hero').click();
      await openGuest();
      assert.equal(await village.inputValue(),original);
      assert.equal(await mind.inputValue(),'2');
      console.log(prefix+': saved unlinked village and Mind=2');
      await village.fill(draft);
      await mind.fill('1');
      await tab(master,'characters');
      const gmSheet = master.locator(gmSheetSelector);
      const openMaster = async () => {
        await gmSheet.getByRole('button',{name:gameName,exact:true}).click();
        await expand(gmSheet,/^(Лист Crows|Crows sheet)/);
      };
      await openMaster();
      assert.equal(await gmSheet.getByLabel(/^(?:Деревня|Village)$/).inputValue(),original);
      const selector = gmSheet.getByLabel(/^(?:Деревня на карте|Village on the map)$/);
      const option = selector.locator('option').filter({hasText:/ · 2, 0$/});
      const villageLabel = (await option.textContent()).replace(/ · 2, 0$/,'');
      const placeId = await option.getAttribute('value');
      assert.match(placeId,/^[0-9a-f-]{36}$/);
      await gmSheet.getByLabel(/^(?:Деревня|Village)$/).fill(gmNote);
      await selector.selectOption(placeId);
      await gmSheet.getByRole('button',{name:/^(?:Сохранить героя|Save hero)$/}).click();
      await guest.waitForFunction(([caption, value]) => [...document.querySelectorAll('#assigned-hero-form input')].some(node => node.labels?.[0]?.textContent===caption && node.readOnly && node.value===value),[ru?'Деревня':'Village',draft]);
      assert.equal(await mind.inputValue(),'1');
      assert.doesNotMatch(await guestForm.innerText(),new RegExp(gmNote+'|'+hexNote+'|'+placeId));
      assert.ok(!(await guestForm.innerText()).includes(villageLabel));
      await guest.locator('#save-assigned-hero').click();
      await guest.locator('#hero-player-status').filter({hasText:/Карточка изменилась|The card changed/}).waitFor();
      assert.equal(await village.inputValue(),draft);
      assert.equal(await mind.inputValue(),'1');
      await guest.screenshot({path:'../review555-evidence/'+prefix+'-conflict.png'});
      await openMaster();
      assert.equal(await gmSheet.getByLabel(/^(?:Разум|Mind)$/).inputValue(),'2');
      assert.equal(await gmSheet.getByLabel(/^(?:Запись из листа|Written note)$/).inputValue(),gmNote);
      assert.equal(await selector.inputValue(),placeId);
      console.log(prefix+': live link made the typed village read-only; rejected old edit keeps draft and Mind=1 in guest form; master retains Mind=2, ID, note');
      await guest.locator('#save-assigned-hero').click();
      await guest.locator('#hero-player-status').filter({hasText:/Карточка изменилась|The card changed/}).waitFor();
      assert.equal(await mind.inputValue(),'1');
      await openGuest();
      await village.waitFor({state:'hidden'});
      assert.equal(await mind.inputValue(),'2');
      console.log(prefix+': prescribed reopen discarded compatible Mind=1 draft and reloads stored Mind=2; saving it needs re-entry');
      await guest.reload();
      await tab(guest,'characters');
      await openGuest();
      await village.waitFor({state:'hidden'});
      assert.equal(await mind.inputValue(),'2');
      await mind.fill('1');
      await guest.locator('#save-assigned-hero').click();
      await guestForm.waitFor({state:'hidden'});
      await openGuest();
      await village.waitFor({state:'hidden'});
      assert.equal(await mind.inputValue(),'1');
      assert.equal(await named(guest,'Житель','Villager').inputValue(),npc);
      await tab(guest,'settings');
      const archive = guest.locator('#player-archive-actions');
      if (!await archive.evaluate(node => node.open)) await archive.locator(':scope > summary').click();
      const archiveJson = (await download(guest,archive.locator('#export-player-archive'))).toString();
      assert.doesNotMatch(archiveJson,new RegExp(gmNote+'|'+hexNote+'|'+placeId+'|'+sourcePlaceId+'|'+draft));
      assert.ok(!archiveJson.includes(villageLabel));
      await tab(guest,'characters');
      await tab(master,'settings');
      const files = master.locator('[data-vtt-section="files"]');
      if (!await files.evaluate(node => node.open)) await files.locator(':scope > summary').click();
      const game = await download(master,files.getByRole('button',{name:/^(JSON игры мастера|Master game JSON)$/}));
      const backup = JSON.parse(game).vttMaster.snapshot.recovery;
      const saved = backup.heroes.cards.find(card => card.name===gameName);
      assert.equal(saved.crow.villageId,placeId);
      assert.equal(saved.crow.village,gmNote);
      assert.equal(saved.crow.mind,1);
      console.log(prefix+': reconnected guest field hidden; Mind=1 saved independently; archive excludes the linked ID, hidden village name, GM village and map notes');
      if (width===390) {
        const restoredContext = await browser.newContext({viewport:{width:1363,height:936}});
        try {
          await loopback.attach(restoredContext);
          const restored = await restoredContext.newPage();
          restored.setDefaultTimeout(20000);
          await restored.goto(origin);
          await restored.locator('.controls--transfer > button:not([disabled])').waitFor();
          await restored.locator('input[type=file]').first().setInputFiles({name:'review-game.json',mimeType:'application/json',buffer:game});
          await tab(restored,'characters');
          const form = restored.locator(gmSheetSelector);
          await form.getByRole('button',{name:gameName,exact:true}).click();
          await expand(form,/^(Лист Crows|Crows sheet)/);
          assert.equal(await form.getByLabel(/^(?:Деревня на карте|Village on the map)$/).inputValue(),placeId);
          assert.equal(await form.getByLabel(/^(?:Запись из листа|Written note)$/).inputValue(),gmNote);
          assert.equal(await form.getByLabel(/^(?:Разум|Mind)$/).inputValue(),'1');
          console.log(prefix+': fresh GM context restored the same linked place ID, GM note and guest Mind=1');
        } finally {await restoredContext.close();}
      }
      await tab(master,'characters');
      const assignments = gmSheet.locator('details').filter({hasText:/Назначения игрокам|Player assignments/});
      if (!await assignments.evaluate(node=>node.open)) await assignments.locator(':scope > summary').click();
      await assignments.getByRole('combobox').selectOption({label:memberName});
      await assignments.getByRole('checkbox',{name:gameName,exact:true}).click();
      await guestForm.waitFor({state:'hidden'});
      assert.equal(await guest.locator('#assigned-heroes').getByRole('button',{name:gameName,exact:true}).count(),0);
      console.log(prefix+': assignment revocation closes the open form and removes the hero');
    } finally {await Promise.all([masterContext.close(),guestContext.close()]);}
  }
} finally {
  await browser.close();
  if (process.env.REVIEW_DEV) await server.close();
  else await new Promise(resolve=>server.httpServer.close(resolve));
}
