import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from '../app/test/browser/vtt-loopback-fixture.mjs';
import {chooseVttStart} from '../app/test/browser/vtt-start.mjs';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0}
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback = createVttLoopbackFixture();
const origin = server.resolvedUrls.local[0];
const fixture = JSON.parse(await readFile(new URL('../app/test/fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
fixture.ui.selectedHex = {q:0,r:1};
const tab = (page, name) => page.locator(`[role=tab][data-vtt-tab="${name}"]`).click();
async function openPage(viewport, hasTouch = false) {
  const context = await browser.newContext({viewport,hasTouch});
  await loopback.attach(context);
  return context.newPage();
}

const out=process.env.CONTROL_EVIDENCE;
const screens=[[1363,936],[936,1363],[768,1024],[1024,768],[390,844],[844,390],[320,640]];
try {
for(const lang of ['ru','en']){
 const master=await openPage({width:1363,height:936}),guest=await openPage({width:390,height:844},true);
 for(const p of [master,guest])p.setDefaultTimeout(7500);
 await master.goto(origin+'?lang='+lang);
 await master.locator('.controls--transfer > button:not([disabled])').waitFor();
 const mode=master.locator('select[aria-label="Mode"],select[aria-label="Режим"]').first();
 assert.equal(await mode.count(),1);
 {
  const start=Date.now();await mode.selectOption('mythic');assert.equal(await mode.inputValue(),'mythic');await mode.selectOption('classic');assert.equal(await mode.inputValue(),'classic');
  console.log('mode',lang,Date.now()-start);
 }
 await master.locator('input[type=file]').first().setInputFiles({name:'workspace-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await master.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});

 await master.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
 await chooseVttStart(master);
 await tab(master,'settings');
 const invite=new URL(await master.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
 invite.searchParams.set('lang',lang);await guest.goto(invite.href);
 await guest.locator('#weather:not([hidden])').waitFor();
 for(const [role,p] of [['master',master],['guest',guest]]){

  for(const [width,height] of screens){
   await p.setViewportSize({width,height});await p.waitForTimeout(300);
   const times=[];
   for(let i=0;i<3;i++){
    await p.locator('[role=tab]').first().click();
    let t=Date.now(); await tab(p,'chat');await p.locator('.vtt-chat [name=message]').waitFor();let chat=Date.now()-t;
    let dice=p.locator('[data-vtt-dice-toggle]');
    if(await dice.getAttribute('aria-expanded')==='true')await dice.click();
    t=Date.now();await dice.click();await p.locator('[data-vtt-dice-submit]').waitFor();
    times.push([chat,Date.now()-t]);
    if(i===2){
      const size=await p.evaluate(()=>['.map-viewport','.side-panel','.vtt-panel-header'].map(sel=>{
        const el=document.querySelector(sel),r=el?.getBoundingClientRect();
        return r?[r.width,r.height,el.scrollWidth-el.clientWidth]:null;
      }));
      console.log(JSON.stringify({role,lang,width,height,times,size}));
      await p.screenshot({path:join(out,[role,lang,width].join('-')+'.jpg'),quality:68});
    }
    await dice.click();
   }
  }
 }
 await master.context().close();await guest.context().close();
}
}finally{await browser.close();await server.close()}
