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
  await clickVttNeighbor(master,Math.random()<0.5?1:3);
  await master.locator('[data-vtt-confirm]').click();
  await tab(master,'chat');
  const movement = /0, 1.*→/;
  const hostChat=master.locator('.vtt-chat');
  await hostChat.locator('li').filter({hasText:movement}).waitFor();
  for(let i=0;i<42;i++){
    await hostChat.locator('[name=message]').fill('1d6+'+(10+i));
    await hostChat.locator('[data-message] button').click();
  }
const draft='meet by the well',start=Date.now();
for (const [p,id] of [[master,'pc'],[guest,'touch'],[other,'other']]){
 const snap=async name=>{await p.waitForTimeout(360);await p.screenshot({path:'/tmp/acalt-'+id+'-'+name+'.png'});console.log(id,name,await p.evaluate(()=>[innerWidth,document.body.scrollWidth,innerHeight]),await p.locator('.vtt-chat').innerText().then(s=>name==='start'?'draft':s.slice(0,230)))};
 const touch=async node=>id==='touch'?node.tap():node.click();
 const msg=p.locator('.vtt-chat [name=message]'),field=p.getByRole('searchbox');
 await msg.fill(draft); await snap('start');
 await touch(field);await p.keyboard.type(speaker);await snap('speaker');
 const close=p.getByText('×',{exact:true}).filter({visible:true}).first();
 await touch(close);await touch(field);await p.keyboard.type('0,1');await snap('origin');
 if(p===guest){await p.setViewportSize({width:844,height:390});await snap('land')}
 await p.keyboard.type('x');await snap('wrong');
 await p.keyboard.press('Backspace');await snap('back');
 await touch(msg);await p.keyboard.press('End');await p.keyboard.type(' tomorrow');
 await snap('finish');assert.equal(await msg.inputValue(),draft+' tomorrow');
 if(p===guest){await p.setViewportSize({width:390,height:490});await touch(field);await snap('short');await field.fill('1d6');await snap('many')}
}
console.log('auto ms',Date.now()-start)
}finally{await browser.close();await server.close()}
