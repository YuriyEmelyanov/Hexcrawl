import {toggleWorkspaceLanguage} from './workspace-language.mjs';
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
const existing=()=>gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/});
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
  await toggleWorkspaceLanguage(gm); // switch initial editor to RU before opening VTT
  await gm.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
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

  const plus=page=>page.locator('.crow-create-toggle');
  const menu=page=>page.locator('.crow-add-options:visible');
  const trash=page=>page.getByRole('button',{name:/^(Управление удалением персонажа|Manage character removal)$/});
  await plus(guest).getByText('Добавить персонажа',{exact:true}).waitFor();
  assert.equal(await trash(guest).count(),0);
  await plus(guest).press('Enter');
  assert.deepEqual(await menu(guest).locator('button').allTextContents(),['Сгенерировать','Загрузить','Добавить вручную','Вернуть из архива']);
  assert.equal(await guest.evaluate(()=>document.activeElement?.textContent),'Сгенерировать');
  await guest.keyboard.press('Escape');
  assert.equal(await plus(guest).getAttribute('aria-expanded'),'false');
  await plus(guest).click();
  await menu(guest).getByRole('button',{name:'Добавить вручную'}).click();
  await guest.locator('#assigned-hero-name').fill('Мира');
  await guest.locator('#save-assigned-hero').click();
  await guest.getByRole('button',{name:'Мира',exact:true}).click();
  const id=await guest.locator('[data-crow-hero-tab]').getAttribute('data-crow-hero-tab');
  assert.equal(await plus(guest).textContent(),'+');
  assert.equal(await guest.getByRole('button',{name:'Переименовать'}).isVisible(),false);
  const [file]=await Promise.all([guest.waitForEvent('download'),guest.getByRole('button',{name:'Выгрузить героя',exact:true}).click()]);
  assert.equal(file.suggestedFilename(),'crows-hero.json');
  await tab(gm,'characters');
  const gmHero=gm.locator('[data-crow-hero-tab="'+id+'"]');
  await gmHero.waitFor();
  await trash(guest).click();
  assert.equal(await guest.getByRole('button',{name:'Удалить навсегда'}).count(),0);
  await guest.getByRole('button',{name:'Убрать в архив',exact:true}).click();
  await guest.locator('[data-crow-hero-tab]').waitFor({state:'detached'});
  // The host polls independently. Observe the actual archive before restoring:
  // seeing the original active tab is not proof the host has the new revision.
  await gmHero.waitFor({state:'detached'});
  await plus(guest).getByText('Добавить персонажа',{exact:true}).waitFor();
  await plus(guest).click();
  await menu(guest).getByRole('button',{name:'Вернуть из архива'}).click();
  await menu(guest).getByRole('button',{name:'Мира',exact:true}).click();
  await guest.locator('[data-crow-hero-tab="'+id+'"]').waitFor();

  await gmHero.click();
  const tabs=await gm.locator('.crow-hero-tabs').boundingBox();
  const add=await plus(gm).boundingBox();
  const management=await gm.locator('.crow-roster-actions').boundingBox();
  assert.ok(tabs&&add&&management&&Math.abs(tabs.x+tabs.width-add.x)<12&&management.x>add.x+add.width,
    'plus follows the short desktop tab list while export and trash are aligned at the far side');
  await trash(gm).click();
  await gm.getByRole('button',{name:/^(Удалить навсегда|Delete permanently)$/}).click();
  await gm.locator('[data-crow-hero-tab="'+id+'"]').waitFor();
  await gm.getByRole('button',{name:/^(Да, удалить навсегда|Yes, delete permanently)$/}).click();
  await gm.locator('[data-crow-hero-tab="'+id+'"]').waitFor({state:'detached'});
  await guest.locator('[data-crow-hero-tab="'+id+'"]').waitFor({state:'detached'});
  await guest.reload();await tab(guest,'characters');
  await plus(guest).getByText('Добавить персонажа',{exact:true}).waitFor();
  await plus(guest).click();
  await menu(guest).getByRole('button',{name:'Вернуть из архива'}).click();
  await menu(guest).getByText('Архив пуст.',{exact:true}).waitFor();
  console.log('Crows roster: one keyboard-accessible add control, same-row export, owned player archive/restore, permanent GM-only empty hero deletion and reload.');
} finally {
  await browser.close();
  await new Promise(resolve=>server.httpServer.close(resolve));
}
