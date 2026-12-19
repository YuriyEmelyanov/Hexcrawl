import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const origin=server.resolvedUrls.local[0], fixture=regionFixture();
fixture.ui.crowsEnabled=true;
const connect=createVttLoopbackFixture();
const source=await readFile(process.env.PT3_TABLE,'utf8');
const ordered=[...source.matchAll(/(?<!\S)([1-6])\s{2,}([1-6])\s{2,}(\D.*?)\s*$/gm)].map(([,a,b,n])=>[+a,+b,n.trim()]);
assert.equal(ordered.length,36);
const tab=(page,name)=>page.locator('[role=tab][data-vtt-tab="'+name+'"]').click();

try{
 for(let row=1;row<=6;row++){
  const ctx=await browser.newContext({viewport:{width:1363,height:936}});
  await connect.attach(ctx);
  const p=await ctx.newPage();p.setDefaultTimeout(16000);
  await p.goto(origin);
  await p.locator('.controls--transfer > button:not([disabled])').waitFor();
  await p.locator('input[type=file]').first().setInputFiles({name:'review-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await p.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
  await p.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();await chooseVttStart(p);
  for(const [a,b,name] of ordered.filter(pair=>pair[0]===row)){
   await tab(p,'characters');
   const button=p.getByRole('button',{name:/^(Сгенерировать героя|Generate hero)$/});
   // Only the test controls sampled dice. Restore randomness immediately after the generator writes.
   await p.evaluate(([a,b])=>{
     const random=window.__beforeReviewRandom??Math.random;
     window.__beforeReviewRandom=random;
     const values=[a,b,1,1,1].map(n=>(n-.5)/6);
     Math.random=()=>values.length?values.shift():random();
   },[a,b]);
   await button.click();
   await p.locator('.crow-position-pack').waitFor();
   await p.getByRole('link',{name:/^Crows PT3/}).waitFor();
   await p.evaluate(()=>{Math.random=window.__beforeReviewRandom;});
  }
  await tab(p,'settings');
  const files=p.locator('[data-vtt-section=files]');
  if(!await files.evaluate(el=>el.open))await files.locator('summary').click();
  const [dl]=await Promise.all([p.waitForEvent('download'),files.getByRole('button',{name:/^(JSON игры мастера|Master game JSON)$/}).click()]);
  const raw=await readFile(await dl.path());
  const snap=JSON.parse(raw).vttMaster.snapshot.recovery;
  assert.equal(snap.heroes.cards.length,6);
  assert.equal(new Set(snap.heroes.cards.map(c=>c.id)).size,6);
  for(const [a,b,name] of ordered.filter(pair=>pair[0]===row)){
    const c=snap.heroes.cards.find(c=>c.crow?.rolls[0]===a&&c.crow?.rolls[1]===b);
    assert.ok(c,'pair not persisted '+a+','+b+' actual '+JSON.stringify(snap.heroes.cards.map(c=>c.crow?.rolls)));
    assert.equal(c.crow.background,name);
    assert.equal(c.crow.speed,5);
    assert.equal(c.crow.maxEffort,2);
    const stock=snap.inventory.entries.filter(x=>x.holder===c.id);
    assert.equal(stock.filter(x=>/^Рацион$|^Ration$/.test(x.name)).length,1);
    assert.equal(stock.find(x=>/^Рацион$|^Ration$/.test(x.name)).quantity,6);
    console.log(JSON.stringify({pair:[a,b],speed:c.crow.speed,effort:c.crow.maxEffort,kitEntries:stock.length,committed:true}));
  }
  if(row===6){
   const restored=await browser.newContext({viewport:{width:1363,height:936}});
   await connect.attach(restored);
   const p2=await restored.newPage();
   await p2.goto(origin);await p2.locator('.controls--transfer > button:not([disabled])').waitFor();
   await p2.locator('input[type=file]').first().setInputFiles({name:'review-pt3-restore.json',mimeType:'application/json',buffer:raw});
   await tab(p2,'characters');for(const c of snap.heroes.cards)await p2.locator('[data-vtt-section=heroes]').getByRole('button',{name:c.name,exact:true}).waitFor();
   await restored.close();
  }
  await ctx.close();
 }
 console.log('HERO-02: 36 ordered source pairs from the actual Generate button; six clean rooms, stock and saved records, last six opened in restored session.');
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r));}
