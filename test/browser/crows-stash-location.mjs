import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback=createVttLoopbackFixture();
const gmContext=await browser.newContext({viewport:{width:1363,height:936}});
const guestContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
await Promise.all([loopback.attach(gmContext),loopback.attach(guestContext)]);
const [gm,guest]=await Promise.all([gmContext.newPage(),guestContext.newPage()]);
for(const p of [gm,guest])p.setDefaultTimeout(16000);
const tab=(page,name)=>page.locator(`[role=tab][data-vtt-tab="${name}"]`).click();
const existing=()=>gm.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/});
const anchor='0,0';
async function roomInvite(){
  await tab(gm,'settings');
  return new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
}
try {
  const origin=server.resolvedUrls.local[0];
  const fixture=JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
  fixture.ui.crowsEnabled=true;
  fixture.ui.selectedHex={q:0,r:0};

  await gm.goto(origin);
  await gm.locator('.language-toggle').click(); // switch initial editor to RU before opening VTT
  await gm.locator('.controls--transfer > button:not([disabled])').waitFor();
  await gm.locator('input[type=file]').first().setInputFiles({name:'village.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await gm.locator('[data-selected-hex="0,0"]').waitFor({state:'attached'});
  await existing().click();
  await chooseVttStart(gm);
  const marker=()=>gm.locator(`[data-vtt-party="${anchor}"]`);
  await marker().waitFor({state:'attached'});
  const invite=await roomInvite();
  invite.searchParams.set('lang','ru');
  await guest.goto(invite.href);
  await tab(guest,'characters');
  await guest.locator('#hero-player-name').filter({hasText:/^Вы: .+/}).waitFor({state:'attached'});
  await guest.locator('.crow-create-menu .crow-create-toggle').click();
  await guest.locator('#create-assigned-hero').click();
  await guest.locator('#assigned-hero-name').fill('Мира');
  await guest.locator('#save-assigned-hero').click();
  await guest.getByRole('button',{name:'Мира',exact:true}).click();
  const stashTab=guest.locator('[data-section=home]');
  await stashTab.click();
  const picker=guest.locator('[data-crow-stash-map-pick]');
  const pending=guest.locator('[data-crow-stash-confirm]');
  const location=text=>guest.locator('[data-crow-stash-location]').filter({hasText:text});
  const atHex=async coordinate=>{
    const hex=guest.locator('#map polygon[data-cell="'+coordinate+'"]');
    await hex.waitFor();
    const box=await hex.boundingBox();assert.ok(box);
    await guest.mouse.click(box.x+box.width/2,box.y+box.height/2);
    await picker.waitFor({state:'detached'});
  };
  await guest.getByRole('button',{name:'+ Схрон',exact:true}).click();
  await guest.getByLabel('Название схрона',{exact:true}).fill('У старого моста');
  await guest.getByRole('button',{name:'Выбрать гекс на карте',exact:true}).click();
  await picker.waitFor();
  await atHex('0,0');
  await pending.click();
  await location('Гекс: 0, 0').waitFor();
  await guest.getByRole('button',{name:'Добавить в схрон',exact:true}).click();
  const add=guest.locator('[data-inventory-action="inventory-add"]');
  await add.getByRole('textbox').fill('Факел у моста');
  await add.getByRole('button',{name:'Добавить вещь'}).click();
  const stored=guest.locator('[data-inventory-entry]').getByText('Факел у моста',{exact:true});
  await stored.waitFor();
  await guest.getByRole('button',{name:'Изменить гекс',exact:true}).click();
  await picker.waitFor();
  await atHex('0,1');
  await location('Гекс: 0, 1').waitFor();
  const storeId=await guest.locator('[data-crow-store]').getAttribute('data-crow-store');
  assert.match(storeId,/^[a-f0-9-]{36}$/);
  await guest.reload();
  await tab(guest,'characters');
  await guest.getByRole('button',{name:'Мира',exact:true}).click();
  await stashTab.click();
  await guest.getByLabel('Другие схроны',{exact:true}).selectOption({label:'У старого моста'});
  await location('Гекс: 0, 1').waitFor();
  assert.equal(await guest.locator('[data-crow-store]').getAttribute('data-crow-store'),storeId);
  assert.equal(await stored.count(),1,'the existing store retains exactly one owned entry');
  console.log('Crows stash: player created at a clicked real hex, rebound to a second, same store ID and coordinate after reload.');
} finally {
  await browser.close();
  await new Promise(resolve=>server.httpServer.close(resolve));
}
