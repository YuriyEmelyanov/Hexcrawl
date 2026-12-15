import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server = await preview({preview:{host:'127.0.0.1',port:0}});
const browser = await chromium.launch({executablePath:'/tmp/chromium'});
const fixture = JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
fixture.ui.selectedHex = {q:0,r:1};
const loopback = createVttLoopbackFixture();
const out = '/tmp/hxm0800-160-evidence';
await mkdir(out,{recursive:true});
const metrics = {};
async function evidence(page, label) {
  metrics[label] = await page.evaluate(() => {
    const rect = element => { const {x,y,width,height} = element.getBoundingClientRect();return {x,y,width,height}; };
    const q = select => { const element = document.querySelector(select);return element ? rect(element) : null; };
    return {
      viewport:[innerWidth,innerHeight],map:q('.map-viewport'),panel:q('.side-panel'),
      selected:document.querySelector('[data-selected-hex]')?.getAttribute('data-selected-hex') ?? null,
      gameHeader:q('.vtt-panel-header'), movement:q('#movement'),
      transfer:q('.controls--transfer'), display:q('.controls--display')
    };
  });
  await page.screenshot({path:out+'/'+label+'.jpg',quality:68});
}
try {
  const author = await browser.newContext({viewport:{width:1363,height:936}});
  await loopback.attach(author);
  const master = await author.newPage();
  await master.goto(server.resolvedUrls.local[0]);
  await master.locator('.controls--transfer > button:not([disabled])').waitFor();
  await master.locator('input[type=file]').first().setInputFiles({name:'layout-fixture.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture))});
  await master.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  await evidence(master,'editor-before');
  const compact = await master.addStyleTag({content:`
    [data-workspace-panel] { --workspace-width:300px; }
    #side-panel-controls .control-block { margin-block:.15rem; padding-block:.3rem; }
    #side-panel-controls :is(.controls--history,.controls--transfer,.controls--display) { gap:.3rem; border:0; }
  `});
  await evidence(master,'editor-compact-mock');
  await compact.evaluate(style => style.remove());
  await master.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(master);
  await master.locator('[data-vtt-tab="settings"]').click();
  const invite = await master.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href');
  const player = await browser.newContext({viewport:{width:844,height:390},hasTouch:true});
  await loopback.attach(player);
  const guest = await player.newPage();
  await guest.goto(invite);
  await guest.locator('#movement:not([disabled])').waitFor();
  await evidence(guest,'guest-before');
  await guest.addStyleTag({content:`
    @media (orientation:landscape) and (max-width:900px) {
      [data-workspace-panel] { --workspace-height:166px; }
      #vtt-panel-hexcrawl > section { margin-block:.25rem; padding-block:.25rem; }
    }
  `});
  await evidence(guest,'guest-compact-mock');
  await writeFile(out+'/layout.json',JSON.stringify(metrics,null,2)+'\n');
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
