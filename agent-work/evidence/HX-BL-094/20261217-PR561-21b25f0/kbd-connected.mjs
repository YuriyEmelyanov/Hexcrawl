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
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback = createVttLoopbackFixture();
const origin = server.resolvedUrls.local[0];
const fixture = JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
fixture.ui.selectedHex = {q:0,r:1};
const tab = (page, name) => page.locator(`[role=tab][data-vtt-tab="${name}"]`).click();
async function openPage(viewport, hasTouch = false) {
  const context = await browser.newContext({viewport,hasTouch});
  await loopback.attach(context);
  return context.newPage();
}
try {
  const [master, guest, other] = await Promise.all([
    openPage({width:1363,height:936}),openPage({width:390,height:844},true),openPage({width:1100,height:800})
  ]);
  for (const page of [master,guest,other]) page.setDefaultTimeout(60000);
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
  await tab(master,'hexcrawl');
  await clickVttNeighbor(master,2);
  await master.locator('[data-vtt-confirm]').click();
  await tab(master,'chat');
  const movement = /\(0, 1\) → \(0, 0\)/;
  const hostChat=master.locator('.vtt-chat');
  const shell=await guest.context().newPage();
  await shell.route('**/keyboard.html',r=>r.fulfill({contentType:'text/html',body:`<style>body{margin:0;background:#262628}iframe{display:block;width:100%;height:520px;border:none}body .hg-theme-default .hg-button{height:56px}</style><iframe></iframe><div class="simple-keyboard"></div>`}));
  await shell.goto(origin+'/keyboard.html');
  await shell.addStyleTag({path:'/tmp/hxkbd/node_modules/simple-keyboard/build/css/index.css'});
  await shell.addScriptTag({path:'/tmp/hxkbd/node_modules/simple-keyboard/build/index.js'});
  await shell.evaluate(url=>{
    document.querySelector('iframe').src=url;
    new window.SimpleKeyboard.default({
      preventMouseDownDefault:true,
      layout:{default:['1 2 3 4 5 6 7 8 9 0','q w e r t y u i o p','a s d f g h j k l','z x c v b n m , .','{space} {bksp}']},
      onKeyPress:key=>{
        const doc=document.querySelector('iframe').contentDocument;
        doc.execCommand('insertText',false,key);
      }
    });
  },invite);
  const frame=shell.frameLocator('iframe');
  await frame.locator('[role=tab][data-vtt-tab=chat]').tap({timeout:45000});
  await frame.locator('.vtt-chat [data-profile]').waitFor({timeout:45000});
  const search=frame.getByRole('searchbox');
  await search.tap({timeout:45000});
  for(const key of '0,1') await shell.locator('[data-skbtn="'+key+'"]').tap();
  console.log('screen keyboard',await search.inputValue());
  assert.equal(await search.inputValue(),'0,1');
  const result=frame.locator('.vtt-chat li').filter({hasText:/^\d\d\.\d\d.*\(0, 1\) → \(0, 0\)/});
  await shell.waitForTimeout(1400);console.log(await frame.locator('.vtt-chat').innerText());await shell.screenshot({path:'/tmp/chatproof/kbd-connected.png'});
  await result.waitFor();
  await shell.screenshot({path:'/tmp/chatproof/keyboard-connected.png'});
  const rect=await result.boundingBox();
  assert.ok(rect.y+rect.height<=520);
  console.log('keyboard PASS',rect);
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
