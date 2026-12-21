import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,devices} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const site=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true,
  args:['--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns']});
const origin=site.resolvedUrls.local[0],loopback=createVttLoopbackFixture();
const tab=(page,key)=>page.locator('[role=tab][data-vtt-tab="'+key+'"]').click();
const panel=page=>page.locator('#vtt-panel-reference');
const readInventory = page => page.evaluate(() => new Promise((resolve,reject) => {
  const opening=indexedDB.open('hexcrawl-vtt-rooms',1);
  opening.onerror=()=>reject(opening.error);
  opening.onsuccess=()=>{
    const db=opening.result;
    const items=db.transaction('roomSnapshots').objectStore('roomSnapshots').getAll();
    items.onerror=()=>{db.close();reject(items.error);};
    items.onsuccess=()=>{db.close();resolve(items.result.map(room=>room.inventory));};
  };
}));
let armorArt;
try {
  for (const mode of ['classic','crows']) {
    const gmCtx=await browser.newContext({viewport:{width:1363,height:930}});
    const guestCtx=await browser.newContext({...devices['Pixel 7'],viewport:{width:390,height:844}});
    for(const context of [gmCtx,guestCtx]){
      await context.addInitScript(()=>localStorage.setItem('hexcrawl-ui-language','ru'));
      await loopback.attach(context);
    }
    const gm=await gmCtx.newPage(),guest=await guestCtx.newPage();
    const fixture=JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url)));
    fixture.ui.selectedHex={q:0,r:1}; fixture.ui.crowsEnabled=mode==='crows';
    await gm.goto(origin);
    await gm.locator('.controls--transfer > button:not([disabled])').first().waitFor();
    await gm.locator('input[type=file]').first().setInputFiles({name:'map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
    await gm.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
    await chooseVttStart(gm);
    await tab(gm,'settings');
    const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
    invite.searchParams.set('lang','ru');
    await guest.goto(invite.href);
    const before=await readInventory(gm);
    await Promise.all([tab(gm,'reference'),tab(guest,'reference')]);
    const catalogue=panel(guest).locator('[data-compendium-items="'+mode+'"]');
    await catalogue.getByText('Предметы',{exact:true}).click();
    const search=catalogue.getByRole('searchbox',{name:'Поиск предметов'});
    await search.fill('Heavy Armor');
    await catalogue.getByRole('button',{name:'Тяжёлая броня',exact:true}).click();
    const card=catalogue.locator('[data-compendium-item-id="crow-pt3-item-heavy-armor"]');
    await card.getByRole('heading',{name:'Тяжёлая броня'}).waitFor();
    const art=await card.locator('svg path').getAttribute('d');
    assert.ok(art);
    if(mode==='classic'){
      armorArt=art;
      assert.doesNotMatch(await card.innerText(),/Защита|Мест:|600/);
      const master=panel(gm).locator('[data-compendium-items="classic"]');
      await master.getByText('Предметы',{exact:true}).click();
      await master.getByRole('searchbox').fill('Heavy Armor');
      await master.getByRole('button',{name:'Тяжёлая броня',exact:true}).click();
      await master.locator('[data-compendium-item-id="crow-pt3-item-heavy-armor"]').waitFor();
    }else{
      assert.equal(art,armorArt);
      assert.match(await card.innerText(),/Защита 15/);
      assert.match(await card.innerText(),/Мест: 4/);
      await search.fill('Minor Healing Book');
      await catalogue.getByRole('button',{name:'Книга: Малое исцеление',exact:true}).click();
      const healing=catalogue.locator('[data-compendium-item-id="crow-pt3-item-spellbook-minor-healing"]');
      const text=await healing.innerText();
      for(const field of [/Ранг 0/,/Благодеяние/,/КИ 1/,/Ступень I: 1\+Р/,/Ступень III: 4\+Р/,/не снимает раны/]) assert.match(text,field);
      await panel(gm).locator('[data-vtt-reference-tables]').selectOption('system:crow-pt3-starter-items');
      const master=panel(gm).locator('[data-vtt-reference-table]');
      await master.getByRole('searchbox',{name:'Поиск вещей'}).fill('Heavy Armor');
      await master.getByRole('button',{name:'Выбрать строку'}).click();
      await master.locator('[data-compendium-item-id="crow-pt3-item-heavy-armor"]').getByText('Защита 15',{exact:true}).waitFor();
    }
    assert.deepEqual(await readInventory(gm),before,'viewing an item never mutates inventory');
    await Promise.all([gmCtx.close(),guestCtx.close()]);
  }
  console.log('PASS direct built-in item lookup: mobile guest and desktop master, Classic/Crows stable art and IDs, Crows PT3 facts, empty inventory unchanged.');
} finally {await browser.close();await new Promise(r=>site.httpServer.close(r));}

