import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0},
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const origin=server.resolvedUrls.local[0];
const fixture=JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
fixture.ui.selectedHex={q:0,r:1};
const loopback=createVttLoopbackFixture();

const modes=[{v:{width:1363,height:936},side:'left'}];
function mapMode(p){return p.getByRole('button',{name:/^(Создание карты|К редактору|Map tools|Map editor|Back to editor)$/});}
function gameMode(p){return p.getByRole('button',{name:/^(Гекскроул|В игру|Hexcrawl|Play|Return to game)$/});}
function tab(p,id) {return p.locator('[role=tab][data-vtt-tab="'+id+'"]');}
function settings(p) {return p.getByRole('tab',{name:/^(Настройки|Settings)$/,exact:true}).or(p.getByRole('button',{name:/^(Настройки|Settings)$/,exact:true}));}
const settle=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))));
async function mount(cfg,language='ru'){
  const ctx=await browser.newContext({viewport:cfg.v,hasTouch:!!cfg.touch});
  await loopback.attach(ctx);
  const p=await ctx.newPage(); p.setDefaultTimeout(7500);
  await p.goto(origin);
  await p.evaluate(({side,lang})=>{
    localStorage.setItem('hexcrawl:workspace-panel:v1:author',JSON.stringify({side,collapsed:false,width:329,height:224}));
    localStorage.setItem('hexcrawl-ui-language',lang);
  },{side:cfg.side,lang:language});
  await p.reload();
  // A real user cannot open Load while the author document is busy.
  // setInputFiles bypasses that disabled button, so wait for the real
  // document-ready state rather than drop a file during startup hydration.
  await p.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
  await p.locator('input[type=file]').first().setInputFiles({name:'review-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await p.locator('[data-selected-hex="0,1"]').first().waitFor({state:'attached'});
  return {ctx,p};
}
async function into(p){
  await gameMode(p).click();
  const chooser=p.locator('[data-vtt-start]');
  const back=mapMode(p);
  await chooser.or(back).first().waitFor();
  if(await chooser.isVisible())await chooseVttStart(p);
  await back.waitFor();
  await settle(p);
}
const near=(a,b,t,msg)=>assert.ok(Math.abs(a-b)<=t,`${msg}: ${a} vs ${b}`);
try{const {p,ctx}=await mount(modes[0],'en');await into(p);
const local=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
  await loopback.attach(local);
  const guest=await local.newPage(); guest.setDefaultTimeout(7500);
  await settings(p).click();
  await guest.goto(await p.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).first().getAttribute('href'));
  await guest.locator('#weather:not([hidden])').waitFor();
  await tab(guest,'reference').click();
  await tab(p,'reference').click();
  const reference=p.locator('#vtt-panel-reference');
  const panel=reference.locator('[data-vtt-reference-table]');
  const file={schema:'hexcrawl-reference-tables',version:1,
    cards:[{id:'card-review',type:'creature',title:'Review Crane',text:'QA Crane only',tableLink:{id:'table-other',title:'Aardvark Road'}},
      {id:'card-deep',type:'creature',title:'Road Raven',text:'Private Raven'}],
    tables:[{id:'table-review',title:'Audit Fen',method:'uniform',public:false,rows:Array.from({length:45},(_, i)=>({id:'row-review-'+i,text:'Fen encounter '+i,cardId:'card-review'}))},
      {id:'table-other',title:'Aardvark Road',method:'uniform',public:false,rows:[{id:'row-other',text:'Private Road encounter',cardId:'card-deep'}]}]};
  await reference.getByText('Table files',{exact:true}).click();
  await reference.locator('[data-vtt-reference-import]').setInputFiles({name:'review-tables.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
  await reference.getByText('Search and filters',{exact:true}).first().click();
  const query=reference.getByLabel('Search tables',{exact:true});
  await query.fill('Audit Fen');
  await panel.getByRole('heading',{name:'Audit Fen',exact:true}).waitFor();
  await panel.locator('[data-vtt-reference-roll]').click();
  const result=reference.locator('[data-vtt-reference-result]');
  const button=result.getByRole('button',{name:'Open card'});
  await button.scrollIntoViewIfNeeded();
  await settle(p);
  const top=()=>reference.evaluate(e=>e.closest('.side-panel').scrollTop);
  const listTop=await top(); assert.ok(listTop>50);
  await button.click();
  const card=reference.locator('[data-vtt-reference-card]');
  await card.getByRole('heading',{name:'Review Crane',exact:true}).waitFor();
  await card.locator('[data-vtt-reference-reading]').click();
  const visibleCard=guest.locator('[data-reference-reading-id]').filter({hasText:"Review Crane"});
  await visibleCard.locator('summary').click();
  assert.match(await visibleCard.innerText(),/QA Crane only/);
  assert.doesNotMatch(await guest.locator('#vtt-panel-reference').textContent(),/Aardvark Road|Private Road|Private Raven/);
  const link=card.getByRole('button',{name:'Aardvark Road',exact:true});
  await link.click();
  const linked=reference.locator('[data-vtt-reference-table-preview]');
  await linked.getByRole('heading',{name:'Aardvark Road',exact:true}).waitFor();
  await linked.getByRole('button',{name:'Open card',exact:true}).click();
  const deep=reference.locator('[data-vtt-reference-related-card]');
  await deep.getByRole('heading',{name:'Road Raven',exact:true}).waitFor();
  await tab(p,'characters').click();await tab(p,'reference').click();
  await deep.getByRole('heading',{name:'Road Raven',exact:true}).waitFor();
  await deep.getByRole('button',{name:'Back',exact:true}).click();
  await linked.getByRole('heading',{name:'Aardvark Road',exact:true}).waitFor();
  await linked.getByRole('button',{name:'Back',exact:true}).click();
  await card.getByRole('heading',{name:'Review Crane',exact:true}).waitFor();
  await p.waitForFunction(()=>document.activeElement?.textContent==='Aardvark Road');
  await card.locator('[data-vtt-reference-reading]').click();
  await visibleCard.waitFor({state:'detached'});
  await card.getByRole('button',{name:'Back',exact:true}).click();
  await settle(p);
  assert.equal(await query.inputValue(),'Audit Fen');
  assert.equal(await result.isVisible(),true);
  near(await top(),listTop,4,'same scroll');
  console.log('HX-BL-130 master result→card→related table→related card→Back; guest readable source only, then removed on revocation');
  await ctx.close();await local.close();
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r));}
