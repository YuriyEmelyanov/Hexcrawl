import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';
import {clickVttNeighbor} from './vtt-movement.mjs';

const server = await preview({
  ...(process.env.VTT_DIST_DIR && {build:{outDir:process.env.VTT_DIST_DIR}}),
  preview:{host:'127.0.0.1',port:0},
});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const origin=server.resolvedUrls.local[0];
const fixture=JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url),'utf8'));
fixture.ui.selectedHex={q:0,r:1};
const loopback=createVttLoopbackFixture();
const out=process.env.UNIFIED_EVIDENCE;
if(out) await mkdir(out,{recursive:true});
const results=[];
const modes=[
  {name:'desktop-left',v:{width:1363,height:936},side:'left'},
  {name:'desktop-right',v:{width:1363,height:936},side:'right'},
  {name:'tablet-768',v:{width:768,height:1024},side:'left',touch:true},
  {name:'tablet-1024',v:{width:1024,height:768},side:'right',touch:true},
  {name:'phone-320',v:{width:320,height:640},side:'left',touch:true},
  {name:'phone-390',v:{width:390,height:844},side:'right',touch:true},
  {name:'landscape-844',v:{width:844,height:390},side:'right',touch:true},
];
function collapse(p) {return p.locator('.side-panel-toggle');}
function mapMode(p){return p.getByRole('button',{name:/^(Создание карты|К редактору|Map tools|Map editor|Back to editor)$/});}
function gameMode(p){return p.getByRole('button',{name:/^(Гекскроул|В игру|Hexcrawl|Play|Return to game)$/});}
function tab(p,id) {return p.locator('[role=tab][data-vtt-tab="'+id+'"]');}
function settings(p) {return p.getByRole('tab',{name:/^(Настройки|Settings)$/,exact:true}).or(p.getByRole('button',{name:/^(Настройки|Settings)$/,exact:true}));}
function locale(p) {return p.getByLabel(/^(Язык интерфейса|Interface language)$/);}
function draft(p) {return p.locator('.vtt-chat [name=message]');}
function send(p) {return p.locator('.vtt-chat [data-message] button');}
const settle=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))));
async function snap(p,id){if(out)await p.screenshot({path:join(out,id+'.png')});}
async function point(locator){
  const n=await locator.count();
  if(n!==1)return {n};
  return locator.evaluate(el=>{
    const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    const hit=el.contains(document.elementFromPoint(x,y));
    return {n:1,x,y,w:r.width,h:r.height,hit};
  });
}
async function mount(cfg,language='ru'){
  const ctx=await browser.newContext({viewport:cfg.v,hasTouch:!!cfg.touch});
  await loopback.attach(ctx);
  const p=await ctx.newPage(); p.setDefaultTimeout(7500);
  await p.goto(origin);
  await p.evaluate(({side,lang})=>{
    localStorage.setItem('hexcrawl:workspace-panel:v1:author',JSON.stringify({side,collapsed:false,width:document.documentElement.dataset.qaWidth ? Number(document.documentElement.dataset.qaWidth) : 329,height:224}));
    localStorage.setItem('hexcrawl-ui-language',lang);
  },{side:cfg.side,lang:language});
  await p.reload();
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
const near=(a,b,t,msg)=>assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=t,`${msg}: ${a} vs ${b}`);
const compare=(a,b,msg)=>{assert.equal(a.n,1,msg+' absent before');assert.equal(b.n,1,msg+' absent after');for(const k of ['x','y','w','h'])near(a[k],b[k],2,msg+' '+k);assert.ok(a.hit&&b.hit,msg+' center not hit-testable');};
function noteError(name,e,errors){errors.push({name,error:e instanceof Error?e.message:String(e)});}
async function trial(name,errors,fn){try{await fn();}catch(e){noteError(name,e,errors);}}
async function readCamera(p){return p.locator('#map').evaluate(svg=>{
  const v=svg.viewBox.baseVal,c=svg.getScreenCTM();
  return {x:v.x+v.width/2,y:v.y+v.height/2,scale:Math.hypot(c.a,c.b),w:v.width,h:v.height};
});}
function compareCamera(a,b,msg){near(a.x,b.x,.25,msg+' x');near(a.y,b.y,.25,msg+' y');near(a.scale,b.scale,.02,msg+' scale');}
async function visibleMapRatio(p) {
  return p.locator('.map-viewport').evaluate(map=>{
    const nominal=map.closest('[data-workspace-panel]').getBoundingClientRect();
    const m=map.getBoundingClientRect();
    const eligible=[...document.querySelectorAll('.workspace-map-overlay :is(button,a,select),.vtt-panel-header :is(button,a),.vtt-map-widgets :is(button,a,summary)')];
    const rects=eligible.filter(e=>getComputedStyle(e).visibility==='visible'&&e.getClientRects().length).map(e=>e.getBoundingClientRect())
      .map(r=>[Math.max(m.left,r.left),Math.max(m.top,r.top),Math.min(m.right,r.right),Math.min(m.bottom,r.bottom)])
      .filter(([l,t,r,b])=>r>l&&b>t);
    const xs=[...new Set(rects.flatMap(([l,,r])=>[l,r]))].sort((a,b)=>a-b);
    let coverage=0;
    for(let i=1;i<xs.length;i++){
      const left=xs[i-1],right=xs[i];
      const yranges=rects.filter(([l,,r])=>l<=left&&r>=right).map(([,t,,b])=>[t,b]).sort((a,b)=>a[0]-b[0]);
      let height=0,end=-Infinity;
      for(const [t,b] of yranges){if(b>Math.max(t,end))height+=b-Math.max(t,end);end=Math.max(end,b);}
      coverage+=(right-left)*height;
    }
    return {ratio:(m.width*m.height-coverage)/(nominal.width*nominal.height),map:[m.width,m.height],workspace:[nominal.width,nominal.height],covered:coverage};
  });
}
async function keyboardRail(p, cfg){
  // The main workspace rail, never the character folio's local navigation.
  const rail=p.locator('.vtt-panel-header').getByRole('tablist');
  assert.equal(await rail.count(),1);
  const tabs=rail.getByRole('tab');
  const first=tabs.first(),last=tabs.last();
  const vertical=cfg.v.width>900;
  assert.equal(await rail.getAttribute('aria-orientation'),vertical?'vertical':'horizontal');
  const state=async t=>{
    assert.equal(await t.getAttribute('aria-selected'),'true');
    assert.equal(await t.getAttribute('tabindex'),'0');
    assert.equal(await t.evaluate(x=>x===document.activeElement),true);
  };
  await last.press('Home');await state(first);
  await first.press(vertical?'ArrowUp':'ArrowLeft');await state(last);
  await last.press(vertical?'ArrowDown':'ArrowRight');await state(first);
  if(!vertical){await first.press('ArrowDown');await state(first);}
  assert.equal(await rail.locator('[aria-selected=true]').count(),1);
}
async function entryState(p){
  return {
    collapse:await point(collapse(p)),settings:await point(settings(p)),
    grip:await point(p.locator('.workspace-panel-grip')),
    geometry:await p.locator('[data-workspace-panel]').first().getAttribute('data-panel-side'),
    expanded:await collapse(p).getAttribute('aria-expanded'),
  };
}

try{
  const {p,ctx}=await mount(modes[0],'en');
  const grip=p.locator('.workspace-panel-grip');
  const map=p.locator('.map-viewport');
  const width=()=>p.locator('.side-panel').evaluate(el=>el.getBoundingClientRect().width);
  const sizes=[300,320,340];
  const setWidth=async desired=>{
    // Exact sizes via existing pointer grip; 1363x936 left-side panel.
    const delta=desired-await width();
    const b=await grip.boundingBox();
    await p.mouse.move(b.x+b.width/2,b.y+b.height/2);
    await p.mouse.down();await p.mouse.move(b.x+b.width/2+delta,b.y+b.height/2,{steps:10});await p.mouse.up();
    await settle(p);
    near(await width(),desired,2,'panel width');
  };
  const observations=[];
  for(const size of sizes){
    await setWidth(size);
    const editor=await visibleMapRatio(p);
    const reg=p.getByRole('button',{name:/regenerate.*region/i}).first();
    const editorTexts=await reg.evaluate(el=>({text:el.textContent,scroll:el.scrollWidth,client:el.clientWidth})).catch(()=>null);
    await snap(p,'sweep-editor-'+size);
    await into(p);
    const play=await visibleMapRatio(p);
    await snap(p,'sweep-game-'+size);
    await collapse(p).click();await settle(p);
    const collapsed=await visibleMapRatio(p);
    await snap(p,'sweep-game-collapsed-'+size);
    await collapse(p).click();
    await mapMode(p).click();await gameMode(p).waitFor();
    observations.push({size,editor,play,collapsed,editorTexts});
  }
  console.log(JSON.stringify(observations,null,2));
  if(out)await writeFile(join(out,'layout-sweep.json'),JSON.stringify(observations,null,2));
  await ctx.close();
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r));}
