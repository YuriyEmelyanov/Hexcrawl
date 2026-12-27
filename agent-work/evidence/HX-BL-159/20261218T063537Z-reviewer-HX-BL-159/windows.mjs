import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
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
async function openPage(viewport, hasTouch = false) {
  const context = await browser.newContext({viewport,hasTouch});
  await loopback.attach(context);
  return context.newPage();
}
for(const lang of ["ru","en"])for(let width of [1363,320]){let master=await openPage({width,height:width===320?640:936},width===320);
  await master.goto(origin+"?lang="+lang);
  await master.locator('.controls--transfer > button:not([disabled])').waitFor();
  await master.locator('input[type=file]').first().setInputFiles({name:'workspace-map.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify(fixture))});
  await master.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  await master.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(master);
master.setDefaultTimeout(3000)
for(const [id,q,sub] of [['calendar','[data-vtt-calendar] button','.vtt-calendar-editor button'],['weather','summary[data-vtt-weather]','[data-vtt-weather-value]'],['party','[data-party-widget]','.jr-dialog button']]){
const p=master,o=p.locator(q).first(),panel=p.locator(sub).first()
await o.press('Enter')
await panel.waitFor()
const ax=await p.context().newCDPSession(p)
const nodes=(await ax.send('Accessibility.getFullAXTree')).nodes.filter(n=>!n.ignored&&['button','tab','combobox','textbox','dialog','spinbutton'].includes(n.role.value))
console.log(lang,width,id,'unlabelled',nodes.filter(n=>!n.name?.value).map(n=>n.role.value))
await p.screenshot({path:'../tech/'+id+lang+width+'.jpg'})
await panel.press('Escape')
await p.waitForTimeout(300)
console.log(lang,width,id,'closed',!await panel.isVisible(),'returned',await o.evaluate(e=>e===document.activeElement),'at',await p.evaluate(()=>document.activeElement.outerHTML.slice(0,90)))
}
}
await browser.close();await server.close()
