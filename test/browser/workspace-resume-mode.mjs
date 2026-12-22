import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {clickVttNeighbor} from './vtt-movement.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';

const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const fixture=JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url)));
fixture.ui.selectedHex={q:3,r:-1};
const loopback=createVttLoopbackFixture();
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`).click();
const party=(page,key)=>page.locator(`[data-vtt-party="${key}"]`).waitFor({state:'attached'});
try {
  for(const locale of ['ru','en']){
    const ctx=await browser.newContext({viewport:{width:1363,height:936}});
    try{
      await loopback.attach(ctx);
      const page=await ctx.newPage();
      const game=page.locator('[data-vtt-map-edit]');
      const selectHex=key=>page.locator(`polygon.hex[data-hex-key="${key}"]:not(.candidate)`).click();
      const url=new URL(server.resolvedUrls.local[0]);url.searchParams.set('lang',locale);
      await page.goto(url.href);
      await tab(page,'files');
      const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.locator('.controls--transfer > button:not([disabled])').click()]);
      await chooser.setFiles({name:'classic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
      await page.locator('[data-selected-hex="3,-1"]').waitFor({state:'attached'});
      await page.locator('.vtt-preview-entry__actions > button').first().click();
      await game.waitFor();
      await tab(page,'hexcrawl');
      await selectHex('3,-1');
      await page.locator('[data-vtt-start-confirm]').click();
      await party(page,'3,-1');
      await clickVttNeighbor(page,3);
      await page.locator('[data-vtt-confirm]:enabled').waitFor();
      await tab(page,'chat');
      await tab(page,'hexcrawl');
      assert.equal(await page.locator('[data-vtt-movement]').getAttribute('aria-pressed'),'true');
      await party(page,'3,-1');
      await page.locator('[data-vtt-confirm]:enabled').click();
      await party(page,'2,-1');
      const calendar=page.locator('[data-vtt-calendar]');
      const date=await calendar.first().textContent();
      assert.ok(date?.trim());
      const invite=page.getByRole('link',{name:/^(Ссылка игроков|Player link)$/});
      await tab(page,'settings');
      const room=await invite.getAttribute('href');
      assert.ok(room);
      const draft=page.locator('.vtt-chat [name=message]');
      await tab(page,'chat');
      await draft.fill('F5 check '+locale);
      await tab(page,'characters');
      await page.waitForFunction(()=>!!sessionStorage.getItem('hexcrawl:resume-master-screen:v1'));
      await page.reload();
      await game.waitFor();
      await page.locator('[data-vtt-tab="characters"][aria-selected="true"]').waitFor();
      await party(page,'2,-1');
      assert.equal(await page.locator('html').getAttribute('lang'),locale);
      assert.equal(await calendar.first().textContent(),date);
      await tab(page,'chat');assert.equal(await draft.inputValue(),'F5 check '+locale);
      await tab(page,'settings');assert.equal(await invite.getAttribute('href'),room);
      await game.click();
      await page.reload();
      await page.locator('.vtt-preview-entry__actions > button').first().waitFor();
      await page.locator('[data-selected-hex]').first().waitFor({state:'attached'});
      assert.equal(await game.count(),0,'editor must remain editor on F5');
      assert.equal(await page.locator('html').getAttribute('lang'),locale);
      console.log(locale+': same room, tab, language, date, draft and position 2,-1 after F5; editor F5 stays editor.');
    }finally{await ctx.close();}
  }
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r));}
