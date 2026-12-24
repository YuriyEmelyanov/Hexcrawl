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
    // The projected map may be replaced as the stash picker opens. The
    // centre may also contain a POI image; the actual picker resolves the
    // first hex in the physical hit stack, not just the topmost element.
    const point=await guest.waitForFunction(coordinate=>{
      const hex=document.querySelector('#map polygon[data-cell="'+CSS.escape(coordinate)+'"]');
      const r=hex?.getBoundingClientRect();
      const x=r?.x+r?.width/2,y=r?.y+r?.height/2;
      const stack=document.elementsFromPoint(x||0,y||0);
      if(!r?.width||!r.height||!stack[0]?.closest('#map')||
        stack.find(node=>node.matches('polygon.hex:not(.candidate)[data-hex-key], #map polygon[data-cell]'))!==hex){
        delete window.__stashHexSample;return false;
      }
      const prior=window.__stashHexSample;
      const frames=prior?.coordinate===coordinate&&prior.x===x&&prior.y===y?prior.frames+1:1;
      window.__stashHexSample={coordinate,x,y,frames};
      if(frames<5)return false;
      delete window.__stashHexSample;return {x,y};
    },coordinate);
    const {x,y}=await point.jsonValue();
    await guest.mouse.click(x,y);
    await picker.waitFor({state:'detached'});
  };
  await guest.getByRole('button',{name:'+ Схрон',exact:true}).click();
  await guest.getByLabel('Название схрона',{exact:true}).fill('У старого моста');
  await guest.getByRole('button',{name:'Выбрать гекс на карте',exact:true}).click();
  await picker.waitFor();
  await atHex('0,0');
  await pending.click();
  await location('Гекс: 0, 0').waitFor();
  const bridge=guest.locator('[data-crow-stash-card]').filter({hasText:'У старого моста'});
  await bridge.getByRole('button',{name:'Добавить в схрон',exact:true}).click();
  const add=guest.locator('[data-inventory-action="inventory-add"]');
  await add.getByRole('textbox').fill('Факел у моста');
  await add.getByRole('button',{name:'Добавить вещь'}).click();
  const stored=guest.locator('[data-inventory-entry]').getByText('Факел у моста',{exact:true});
  await stored.waitFor();
  await guest.getByRole('button',{name:'Изменить гекс',exact:true}).click();
  await picker.waitFor();
  await atHex('0,1');
  await location('Гекс: 0, 1').waitFor();
  const storeId=await bridge.getAttribute('data-crow-stash-card');
  assert.match(storeId,/^[a-f0-9-]{36}$/);
  await guest.reload();
  await tab(guest,'characters');
  await guest.getByRole('button',{name:'Мира',exact:true}).click();
  await stashTab.click();
  await bridge.waitFor();
  assert.ok(await guest.locator('[data-crow-stash-card]').count()>1,'both stashes are visible in one list');
  await location('Гекс: 0, 1').waitFor();
  assert.equal(await bridge.getAttribute('data-crow-stash-card'),storeId);
  const title=bridge.locator('[data-crow-collapse-id]');
  await title.click();assert.equal(await title.getAttribute('aria-expanded'),'false');
  await title.click();assert.equal(await title.getAttribute('aria-expanded'),'true');
  for(let i=0,n=await guest.locator('[data-crow-stash-card]').count();i<n;i++)await bridge.locator('[data-crow-order]').press('ArrowUp');
  assert.equal(await guest.locator('[data-crow-stash-card]').first().getAttribute('data-crow-stash-card'),storeId);
  await title.click();
  await guest.reload();await tab(guest,'characters');
  await guest.getByRole('button',{name:'Мира',exact:true}).click();
  await stashTab.click();
  assert.equal(await guest.locator('[data-crow-stash-card]').first().getAttribute('data-crow-stash-card'),storeId);
  assert.equal(await title.getAttribute('aria-expanded'),'false','collapse and order are presentation preferences retained after reload');
  await title.click();
  assert.equal(await stored.count(),1,'the existing store retains exactly one owned entry');
  console.log('Crows stash: player created at a clicked real hex, rebound to a second, same store ID and coordinate after reload.');
} finally {
  await browser.close();
  await new Promise(resolve=>server.httpServer.close(resolve));
}
