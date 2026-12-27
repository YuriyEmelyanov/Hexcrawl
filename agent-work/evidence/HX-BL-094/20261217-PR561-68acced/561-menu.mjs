import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true,args:['--screen-info={390x844}']});
const loopback = createVttLoopbackFixture();
const origin = server.resolvedUrls.local[0];
const fixture = JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
fixture.ui.selectedHex = {q:0,r:1};
const tab = (page, name) => page.locator(`[role=tab][data-vtt-tab="${name}"]`).click();
async function openPage(viewport, hasTouch = false) {
  const context = await browser.newContext({viewport,hasTouch,isMobile:hasTouch,screen:viewport});
  await loopback.attach(context);
  return context.newPage();
}
try {
  const [master, guest, other] = await Promise.all([
    openPage({width:1363,height:936}),openPage({width:390,height:844},true),openPage({width:1100,height:800})
  ]);
  for (const page of [master,guest,other]) page.setDefaultTimeout(15000);
  await master.goto(origin);
  await master.locator('.controls--transfer > button:not([disabled])').waitFor();
  await master.locator('input[type=file]').first().setInputFiles({name:'workspace-map.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture))});
  await master.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(master);
  await tab(master,'settings');
  const invite = await master.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
  assert.ok(invite);
  const english = new URL(invite);
  english.searchParams.set('lang','en');
  await guest.goto(origin);
  const host = new URLSearchParams(new URL(invite).hash.slice(1)).get('host');
  await guest.evaluate(async scope => {
    const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(scope));
    const cacheKey = 'hexcrawl-chat:' + Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
    const message = {kind:'message',role:'player',at:Date.now()};
    localStorage.setItem(cacheKey,JSON.stringify({events:[
      {...message,sequence:1,text:'earlier public message'},
      {...message,sequence:2,text:'earlier protected message',visibility:'gm'}
    ]}));
  },host);
  await Promise.all([guest.goto(invite),other.goto(english.href)]);
  assert.equal(await other.locator('html').getAttribute('lang'),'en');
  for (const page of [guest,other]) {
    await tab(page,'characters');
    await page.locator('#hero-player-name').waitFor();
  }
  for(const page of [guest,other,master]) await tab(page,'chat');
  const chat=guest.locator('.vtt-chat');
  await chat.locator('[data-profile]').waitFor();
  await other.locator('.vtt-chat [data-profile]').waitFor();
  await chat.locator('li').getByText('earlier public message').waitFor();
  assert.doesNotMatch(await chat.locator('ol').innerText(),/earlier protected message/);
  await chat.locator('[name=message]').fill('public-before');
  await chat.locator('[data-message] button').click();
  for (const page of [master,other]) await page.getByText('public-before',{exact:false}).first().waitFor();
  const speaker = await master.locator('.vtt-chat li').filter({hasText:'public-before'}).locator('strong').innerText();
  await chat.locator('[name=visibility]').selectOption('self');
  await chat.locator('[name=message]').fill('secret-note 2d6+37');
  await chat.locator('[data-message] button').click();
  await chat.locator('li').filter({hasText:'secret-note'}).waitFor();
  await chat.locator('[name=visibility]').selectOption('public');
  await chat.locator('[name=message]').fill('public-after');
  await chat.locator('[data-message] button').click();
  for (const page of [master,other]) {
    await page.getByText('public-after',{exact:false}).first().waitFor();
    assert.doesNotMatch(await page.locator('.vtt-chat').innerText(),/secret-note|2d6\+37/);
  }
  await chat.locator('[name=message]').fill('Shared archive 2d6+23');
  await chat.locator('[data-message] button').click();
  await other.locator('.vtt-chat li').filter({hasText:'Shared archive'}).waitFor();
  await chat.locator('[name=visibility]').selectOption('gm');
  await chat.locator('[name=message]').fill('GM archive 1d17+43');
  await chat.locator('[data-message] button').click();
  await master.locator('.vtt-chat li').filter({hasText:'GM archive'}).waitFor();
  await chat.getByRole('searchbox').tap();
  await chat.getByRole('searchbox').fill('0,1');
  await guest.waitForTimeout(1000);
  const sel=chat.locator('.vtt-history-scope select');
  await sel.tap();
  await guest.waitForTimeout(500);
  await guest.screenshot({path:'/tmp/561review/menu-open.png'});
  const rect=await sel.boundingBox();
  console.log(rect,await guest.evaluate(()=>[innerWidth,screen.width,innerHeight]));
  await guest.touchscreen.tap(rect.x-30,rect.y+70);
  await guest.waitForTimeout(500);
  console.log('selected',await sel.inputValue());
  await guest.screenshot({path:'/tmp/561review/menu-after.png'});
} finally { await browser.close(); await new Promise(resolve => server.httpServer.close(resolve)); }
