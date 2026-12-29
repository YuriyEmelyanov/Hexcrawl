import {selectSettingsPage} from './settings-tabs.mjs';
import {openHexcrawlTab} from './hexcrawl-tabs.mjs';
import {openEditorTab} from './editor-tabs.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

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

const out=process.env.CONTROL_EVIDENCE;
const screens=[[1363,936],[936,1363],[768,1024],[1024,768],[390,844],[844,390],[320,640]];
const failures=[];
async function verifyLanguage(page,lang) {
 await selectSettingsPage(page,'general');
 const label=locale=>locale==='ru'?'Язык интерфейса':'Interface language';
 const group=page.getByRole('group',{name:label(lang),exact:true});
 const choice=locale=>page.locator(`[data-workspace-language="${locale}"]`);
 assert.equal(await group.getByRole('button').count(),2);
 assert.equal(await choice(lang).getAttribute('aria-pressed'),'true');
 const other=lang==='ru'?'en':'ru';
 await choice(other).press('Enter');
 await page.getByRole('group',{name:label(other),exact:true}).waitFor();
 assert.equal(await choice(other).getAttribute('aria-pressed'),'true');
 assert.equal(await choice(lang).getAttribute('aria-pressed'),'false');
 assert.equal(await page.locator('html').getAttribute('lang'),other);
 await choice(lang).click();
 assert.equal(await page.locator('html').getAttribute('lang'),lang);
}
async function scan(page,role,state,lang) {
 const result=await page.evaluate(()=>{
  const data=[];
  for(const el of document.querySelectorAll('button,input,textarea,select,summary,[role=button],a[href],[role=separator],dialog,h1,h2,h3,h4,legend')){
   if(!el.getClientRects().length || el.closest('[hidden],[inert]') || getComputedStyle(el).visibility==='hidden')continue;
   const name=el.getAttribute('aria-label')||el.getAttribute('aria-labelledby')?.split(' ').map(id=>document.getElementById(id)?.innerText).join(' ')||el.labels?.[0]?.textContent||el.innerText||el.textContent||el.title||el.getAttribute('placeholder')||el.querySelector('title')?.textContent||'';
   const kind=el.getAttribute('role')||el.localName;
   const id=el.id||el.className?.baseVal||el.className||el.getAttribute('name')||'';
   data.push([kind,String(id),name.trim().replace(/\s+/g,' ').slice(0,72),el.disabled?'disabled':el.getAttribute('aria-pressed')||el.getAttribute('aria-expanded')||el.getAttribute('aria-selected')||'',el.querySelectorAll('svg:not([aria-hidden=true])').length]);
  }
  return data;
 });
 console.log(JSON.stringify({role,state,lang,result}));
 for(const [kind,id,name,,icons] of result)if(['button','tab','a'].includes(kind)&&(!name||icons||/^[×−+↻✎✓↑↓←→]$/.test(name)))failures.push([role,state,lang,kind,id,name,icons]);
 if(out)await page.screenshot({path:join(out,[role,state,lang].join('-')+'.jpg'),quality:80});
}
try {
for(const lang of ['ru','en']){
 const master=await openPage({width:1363,height:936}),guest=await openPage({width:390,height:844},true);
 for(const p of [master,guest])p.setDefaultTimeout(7500);
 await master.goto(origin+'?lang='+lang);
 await master.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
 await openEditorTab(master,'files');
 const upload=master.getByRole('button',{name:lang==='ru'?'Загрузить JSON':'Load JSON',exact:true});
 await upload.focus();await master.keyboard.press('Tab');
 assert.equal(await master.locator('input[type=file]').first().evaluate(e=>e===document.activeElement),false,'Tab must not land on the hidden picker');
 const [picker]=await Promise.all([master.waitForEvent('filechooser'),upload.press('Enter')]);
 assert.equal(await picker.element().evaluate(e=>e.hidden),true);
 await picker.setFiles([]);
 await openEditorTab(master,'generation');
 const mode=value=>master.locator('input[name=world-mode][value='+JSON.stringify(value)+']');
 assert.equal(await master.locator('input[name=world-mode]').count(),4);
 {
  const start=Date.now();await mode('mythic').check();assert.equal(await mode('mythic').isChecked(),true);await mode('classic').check();assert.equal(await mode('classic').isChecked(),true);
  console.log('mode',lang,Date.now()-start);
 }
 await master.locator('input[type=file]').first().setInputFiles({name:'workspace-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
 await master.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
 for(const key of ['generation','files','settings','hexcrawl']){await openEditorTab(master,key);if(key==='settings')await verifyLanguage(master,lang);await scan(master,'editor',key,lang);}
 const edit=master.locator('.direct-mode:enabled').first();
 if(await edit.isVisible()){await edit.click();await scan(master,'editor','edit',lang);await edit.click()}
 await master.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();
 await chooseVttStart(master);
 await tab(master,'settings');
 const invite=new URL(await master.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
 invite.searchParams.set('lang',lang);await guest.goto(invite.href);
 await guest.locator('#weather:not([hidden])').waitFor();
 for(const [role,p] of [['master',master],['guest',guest]]){
  for(const key of await p.locator('[role=tab][data-vtt-tab]').evaluateAll(ls=>ls.map(e=>e.dataset.vttTab))){
   await tab(p,key);if(key==='settings')await verifyLanguage(p,lang);await scan(p,role,key,lang);
   if(role==='master'&&key==='hexcrawl'){await openHexcrawlTab(p,'visibility');await scan(p,role,'hexcrawl-visibility',lang);await openHexcrawlTab(p,'movement');}
  }
  if(role==='guest'){
   const create = p.locator('#create-assigned-hero');
   const isClassicFolio = await p.locator('.classic-hero-strip').count() > 0;
   const isCrows = !isClassicFolio && await p.locator('.crow-hero-strip').count() > 0;
   const names = isClassicFolio ? ['Новый персонаж','New character'] : isCrows ? ['Добавить вручную','Add manually'] : ['Создать героя','Create hero'];
   const createName = await create.textContent();
   if(createName!==names[lang==='ru'?0:1])failures.push([lang,'create-assigned-hero',createName]);
   for(const [id,ru,en] of [['movement','Маршрут','Route'],['export-player-archive','Выгрузить JSON','Export JSON']]){
    const label=await p.locator('#'+id).textContent();
    if(label!==(lang==='ru'?ru:en))failures.push([lang,id,label]);
   }
  }
  const then=Date.now();await tab(p,'chat');await p.locator('[data-vtt-dice-host]').waitFor();
  console.log('chat+dice',role,lang,Date.now()-then);await scan(p,role,'dice',lang);
  for(const [width,height] of screens){
   await p.setViewportSize({width,height});await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const targets=await p.locator('.vtt-panel-header button:visible').evaluateAll(els=>els.map(e=>{
    const b=e.getBoundingClientRect();return [e.getAttribute('aria-label'),e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))]}));
   console.log('hit',role,lang,width,height,JSON.stringify(targets));if(!targets.length||targets.some(([n,h])=>!n||!h))failures.push([role,lang,width,height,targets]);
  }
 }
 await master.context().close();await guest.context().close();
}
console.log('failures',JSON.stringify(failures));assert.deepEqual(failures,[]);
}finally{await browser.close();await server.close()}
