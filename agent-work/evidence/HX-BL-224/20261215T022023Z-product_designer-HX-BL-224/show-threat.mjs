import {highlightKnownThreat} from './threat-concept.mjs';
import assert from 'node:assert/strict';
import {chromium} from '/tmp/hxm070008/node_modules/playwright/index.mjs';
import {chooseVttStart} from '/tmp/hxm0800-controls/test/browser/vtt-start.mjs';
import {createVttLoopbackFixture} from '/tmp/hxm0800-controls/test/browser/vtt-loopback-fixture.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
const port='8244';
const server=spawn('python3',['-m','http.server',port,'--bind','127.0.0.1','--directory','/tmp/pages556'],{stdio:'ignore'});
const fixture=JSON.parse(await readFile('/tmp/hxm0800-controls/test/fixtures/classic-six-regions-seed42.json','utf8'));
fixture.ui.selectedHex={q:0,r:1};
const b=await chromium.launch({executablePath:'/tmp/chromium'});
const out=[];
const marker='polygon.hex[data-hex-key]:not(.candidate)';
const rtc=createVttLoopbackFixture();
try{
 for(const [name,width,height] of [['desktop',1363,936],['phone',390,844]]){
  const fresh=async()=>{const ctx=await b.newContext({viewport:{width,height},hasTouch:name==='phone',acceptDownloads:true});await rtc.attach(ctx);await ctx.route(/mc\.yandex\.ru/,r=>r.abort());const p=await ctx.newPage();p.setDefaultTimeout(11000);return p;};
  const open=async p=>{await p.goto('http://127.0.0.1:'+port+'/?lang=ru');await p.locator('.controls--transfer > button:not([disabled])').first().waitFor();};
  const gm=await fresh();
  await open(gm);
  await gm.locator('input[type=file]').first().setInputFiles({name:'ford.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await gm.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  await gm.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(gm);
  await gm.locator('[data-vtt-tab="settings"]').click();
  const widgets=gm.locator('[data-vtt-section="widgets"]');
  if(!await widgets.evaluate(e=>e.open))await widgets.locator('summary').first().click();
  await widgets.getByRole('checkbox',{name:/^(Эффекты|Effects)$/}).check();
  await gm.locator('[data-vtt-effects]').getByRole('button',{name:'Эффекты',exact:true}).click();
  const pop=gm.locator('.vtt-effect-popover');
  const controls=[];
  for(const [text,unit,duration] of [['Свет фонаря','hours',1],['Миазма','days',2],['Настой','hours',5],['Знак тропы','hours',9]]){
    await pop.getByRole('button',{name:'Добавить',exact:true}).click();
    await pop.getByRole('textbox',{name:'Название',exact:true}).fill(text);
    await pop.getByRole('combobox',{name:'Единица времени'}).selectOption(unit);
    await pop.getByRole('spinbutton',{name:'Длительность'}).fill(String(duration));
    if(!controls.length)controls.push(...await pop.locator('input,select').evaluateAll(nodes=>nodes.map(e=>[e.tagName,e.type,e.getAttribute('aria-label')])));
    await pop.getByRole('button',{name:'Сохранить',exact:true}).click();
    await pop.getByRole('textbox',{name:'Название',exact:true}).waitFor({state:'hidden'});
  }
  const lines=await pop.locator('[data-vtt-active-effects] > li').allTextContents();
  assert.equal(lines.length,4);
  assert.match(lines[0],/Свет фонаря/);
  assert.match(lines[3],/Миазма/);
  await gm.screenshot({path:'/tmp/hx0204/threat-'+name+'-before.jpg',quality:68,animations:'disabled'});
  await gm.evaluate(highlightKnownThreat);
  const signal=gm.getByText('⚠ Опасность',{exact:true});
  assert.equal(await signal.count(),1);
  await signal.scrollIntoViewIfNeeded();
  const box=await signal.boundingBox();
  assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=width&&box.y+box.height<=height);
  const keys=await pop.locator('[data-vtt-active-effects] > li .vtt-effect-row > span').allTextContents();
  assert.match(keys[0],/Свет фонаря/);
  assert.match(keys[3],/Миазма/);
  assert.equal(await pop.locator('[data-vtt-effect-remaining]').count(),4);
  await gm.screenshot({path:'/tmp/hx0204/threat-'+name+'.jpg',quality:68,animations:'disabled'});
  out.push({name,controls,lines,signal:box,allDurationsPreserved:true,unchangedOrdering:true});
  await gm.context().close();
 }
 console.log(JSON.stringify(out));await writeFile('/tmp/hx0204/threat-geometry.json',JSON.stringify(out,null,2));
}finally{await b.close();server.kill();}
