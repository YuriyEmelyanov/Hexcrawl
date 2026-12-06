import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {startPreview} from './scripts/vtt-preview/server.mjs';
import {createServer} from 'vite';
import {clickVttEntry} from './test/browser/vtt-start.mjs';
let editorUrl;
const room = await startPreview({editorOrigin:() => editorUrl});
const editor = await createServer({cacheDir:'../work-tmp/hx090/hx540-inline-vite',
  define:{__HEXCRAWL_VTT_PREVIEW_URL__:JSON.stringify(room.base)},
  server:{host:'127.0.0.1',port:0}});
await editor.listen();
editorUrl = 'http://127.0.0.1:' + editor.httpServer.address().port;
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,
  headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
  const page = await browser.newPage({viewport:{width:390,height:844}});
  await page.clock.install();
  const commands = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname === '/chat' && request.method() === 'POST') {
      commands.push({kind:request.postDataJSON()?.kind, tab:request.headers()['x-vtt-chat-tab']});
    }
  });
  const presenceResponse = () => page.waitForResponse(response =>
    new URL(response.url()).pathname === '/chat' && response.request().method() === 'POST' &&
    response.request().postDataJSON()?.kind === 'presence');
  await page.goto(editorUrl);
  await page.locator('.controls--transfer > button:not([disabled])').waitFor();
  const save = JSON.parse(await readFile('./test/fixtures/classic-six-regions-seed42.json','utf8'));
  save.ui.selectedHex = {q:0,r:1};
  await page.locator('input[type=file]').setInputFiles({name:'map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(save))});
  await page.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  const [first] = await Promise.all([presenceResponse(), clickVttEntry(page, page.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}))]);
  assert.equal(first.status(),200);
  await page.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).waitFor();
  await page.locator('[data-vtt-map-edit]').click();
  await page.locator('[data-vtt-map-edit]').waitFor({state:'detached'});
  const [second] = await Promise.all([presenceResponse(),page.clock.fastForward(30_000)]);
  assert.equal(second.status(),200);
  assert.equal(commands.filter(c=>c.kind==='leave').length,0);
  assert.equal(commands[0].tab,commands.at(-1).tab);
  assert.match(commands[0].tab,/^[\da-f-]{36}$/);
  console.log('Exact inline VTT at 390px: same server-confirmed tab renews after switching to map editing, no leave request');
} finally {
  await browser.close();
  await Promise.all([editor.close(),room.close()]);
}
