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
 await Promise.all([guest.goto(english.href),other.goto(invite)])
 for(const page of [guest,other]){
 await page.locator('#calendar-summary').waitFor()
 await tab(page,'chat')
 const input=page.locator('.vtt-chat [name=message]')
 await input.fill('abc 123')
 for(const [width,height] of [[1363,936],[936,1363],[768,1024],[1024,768],[390,844],[844,390],[320,640],[640,320]]){
 await page.setViewportSize({width,height})
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 const dice=page.locator('[data-vtt-dice-toggle]')
 await dice.focus()
 await page.keyboard.press('Enter')
 await page.locator('[data-die="20"]:visible').first().waitFor()
 const data=await page.evaluate(()=>{
 const m=document.querySelector('#map').getBoundingClientRect()
 const blocked=[]
 for(const el of document.querySelectorAll('.vtt-panel-header button,[data-die],#calendar-summary,#weather')){
 const b=el.getBoundingClientRect()
 if(!b.width||!b.height)continue
 const target=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)
 if(getComputedStyle(el).pointerEvents==='none'&&['calendar-summary','weather'].includes(el.id))continue; if(!el.contains(target))blocked.push([el.getAttribute('aria-label')||el.className,target?.className])
 }
 return {lang:document.documentElement.lang,map:[m.width,m.height],blocked,overflow:document.documentElement.scrollWidth-window.innerWidth}
 })
 console.log(JSON.stringify({width,height,...data}))
 if(width===390||width===1363)await page.screenshot({path:'../hx17-audit-extra/'+process.argv[2]+data.lang+width+'.jpg'})
 await dice.click()
 assert.equal(await input.inputValue(),'abc 123')
 }
 }
}finally{await browser.close();await server.close()}
