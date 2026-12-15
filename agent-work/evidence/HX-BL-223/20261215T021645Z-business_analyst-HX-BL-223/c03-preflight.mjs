import {clickVttNeighbor} from '/tmp/hxm0800-controls/test/browser/vtt-movement.mjs';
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
  await gm.locator('input[type=file]').first().setInputFiles({name:'route-map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
  await gm.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
  const model=await gm.evaluate(()=>{
    const within=n=>{const b=n.getBoundingClientRect();return b.width>0&&b.height>0&&b.x<innerWidth&&b.right>0&&b.y<innerHeight&&b.bottom>0;};
    return {
     riverWidths:[...new Set([...document.querySelectorAll('.river-polyline')].filter(within).map(e=>e.getAttribute('stroke-width')))],
     roads:[...new Set([...document.querySelectorAll('[data-road-id]')].filter(within).map(e=>e.getAttribute('data-road-id')))],
     crossings:[...document.querySelectorAll('[data-vtt-road-segment]')].filter(within).map(e=>[e.getAttribute('data-road-id'),e.getAttribute('data-vtt-road-segment')]),
     points:[...document.querySelectorAll('[data-engraved-poi]')].filter(within).map(e=>[e.dataset.engravedPoi,e.dataset.legendLabel])
    };
  });
  const ready=gm.locator('polygon.hex[data-hex-key="0,1"]').first();
  await ready.waitFor();
  await gm.screenshot({path:'/tmp/hx0204/c03-'+name+'-rivers.jpg',quality:68,animations:'disabled'});
  await gm.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click();
  await chooseVttStart(gm);
  const mark=async(key,tag)=>{
    const g=gm.locator('[data-vtt-party="'+key+'"]').first();
    await g.waitFor({state:'attached'});
    const p=gm.locator('polygon.hex[data-hex-key="'+key+'"]').first();
    const [party,cell]=await Promise.all([g.boundingBox(),p.boundingBox()]);
    const dist=Math.hypot(party.x+(party.width-cell.width)/2-cell.x,party.y+(party.height-cell.height)/2-cell.y);
    assert.ok(dist<1);
    const poiPresent=await gm.locator('[data-engraved-poi="'+key+'"]').count()>0;
    await gm.screenshot({path:'/tmp/hx0204/c03-'+name+'-'+tag+'.jpg',quality:68,animations:'disabled'});
    return {key,poiPresent,centerDiffPx:dist};
  };
  const partyWith=await mark('0,1','poi');
  await clickVttNeighbor(gm,1);
  await gm.locator('[data-vtt-confirm]').click();
  const partyWithout=await mark('1,0','no-poi');
  assert.equal(partyWith.poiPresent,true);
  assert.equal(partyWithout.poiPresent,false);
  out.push({name,model,partyWith,partyWithout});
  await gm.context().close();
 }
 console.log(JSON.stringify(out));await writeFile('/tmp/hx0204/c03-actual.json',JSON.stringify(out,null,2));
}finally{await b.close();server.kill();}
