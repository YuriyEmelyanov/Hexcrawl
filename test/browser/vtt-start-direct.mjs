import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {uploadEditorMap} from './editor-tabs.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {waitVttResume} from './vtt-start.mjs';

const server = await preview({preview:{host:'127.0.0.1',port:0}});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
const origin = server.resolvedUrls.local[0]+'?lang=en';
const fixture=JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url)));
const errors=[];
try {
  for (const mobile of [false,true]) {
    const gmCtx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1363,height:930},hasTouch:mobile});
    const guestCtx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
    const loop=createVttLoopbackFixture();
    await loop.attach(gmCtx); await loop.attach(guestCtx);
    const gm=await gmCtx.newPage(),guest=await guestCtx.newPage();
    for(const page of [gm,guest]) page.on('pageerror',e=>errors.push(e.message));
    const map=structuredClone(fixture);
    map.ui.selectedHex={q:0,r:1}; map.ui.crowsEnabled=mobile; map.ui.knaveEnabled=false;
    map.map.gmNotesByHexKey['0,1']='GM-start-secret';
    await gm.goto(origin);
    await uploadEditorMap(gm,{name:'start.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(map))});
    await gm.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'});
    await gm.locator('[data-vtt-enter-game]').click();
    const start=gm.getByRole('button',{name:'Start here',exact:true});
    await start.waitFor();
    assert.ok(await start.isEnabled());
    await gm.locator('[data-vtt-start-target="0,1"]').waitFor({state:'attached'});
    assert.equal(await gm.locator('[data-vtt-party]').count(),0);
    assert.equal(await gm.locator('[data-vtt-start-cancel],[data-vtt-start-pick]').count(),0);
    await gm.locator('[data-vtt-tab="settings"]').click();
    const link=await gm.getByRole('link',{name:'Player link',exact:true}).getAttribute('href');
    await guest.goto(link);
    await guest.waitForFunction(()=>document.querySelector('#position')?.value==='—');
    assert.equal(await guest.locator('[data-vtt-start],[data-party]').count(),0);
    assert.doesNotMatch(await guest.locator('body').textContent(),/GM-start-secret/);
    const toggle=gm.locator('button.side-panel-toggle:visible');
    if(await toggle.getAttribute('aria-expanded')==='true') await toggle.click();
    assert.equal(await toggle.getAttribute('aria-expanded'),'false');
    assert.ok(await start.isEnabled(),'panel is collapsed but map action remains operable');
    const invalid=gm.locator('polygon.hex.candidate[data-hex-key]').first();
    // Try ungenerated candidate only if its center is unobstructed.
    const rejected=await invalid.evaluate(el=>{
      const r=el.getBoundingClientRect();return document.elementsFromPoint(r.x+r.width/2,r.y+r.height/2).includes(el);
    });
    if(rejected) {await invalid.click();assert.equal(await gm.locator('[data-vtt-start-target]').getAttribute('data-vtt-start-target'),'0,1');}
    const chosen=mobile?'1,1':'0,1';
    if(mobile) {
      await gm.locator('polygon.hex[data-hex-key="1,1"]:not(.candidate)').tap();
      await gm.locator('[data-vtt-start-target="1,1"]').waitFor({state:'attached'});
      assert.equal(await toggle.getAttribute('aria-expanded'),'false','tap cannot force panel open');
      assert.equal(await gm.locator('[data-vtt-party]').count(),0);
      assert.equal(await guest.locator('[data-party]').count(),0);
    }
    const box=await start.boundingBox();
    assert.ok(box && box.width>70 && box.height>=44 && box.x>=0 && box.x+box.width<= (mobile?390:1363));
    const widgetBoxes=await gm.locator('.vtt-map-widgets button:visible').evaluateAll(nodes=>nodes.map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}}));
    for (const w of widgetBoxes) assert.ok(!(w.x<box.x+box.width&&box.x<w.x+w.width&&w.y<box.y+box.height&&box.y<w.y+w.height),'start action does not cover map widgets');
    if(process.env.VTT_EVIDENCE_DIR) await gm.screenshot({path:process.env.VTT_EVIDENCE_DIR+'/start-'+(mobile?'mobile':'desktop')+'.png'});
    await start.click();
    await gm.locator('[data-vtt-party="'+chosen+'"]').waitFor({state:'attached'});
    await guest.waitForFunction(k=>document.querySelector('#position')?.value===k,chosen);
    assert.equal(await start.count(),0);
    assert.equal(await gm.locator('[data-vtt-start-target]').count(),0);
    await gm.reload();await waitVttResume(gm);
    assert.equal(await gm.locator('[data-vtt-party]').getAttribute('data-vtt-party'),chosen);
    assert.equal(await start.count(),0);
    await guest.reload();await guest.waitForFunction(k=>document.querySelector('#position')?.value===k,chosen);
    assert.doesNotMatch(await guest.locator('body').textContent(),/GM-start-secret/);
    await gm.locator('[data-vtt-map-edit]').click();
    await gm.locator('[data-vtt-enter-game]').click();
    await gm.locator('[data-vtt-party="'+chosen+'"]').waitFor({state:'attached'});
    assert.equal(await start.count(),0);
    console.log(mobile?'Crows mobile: alternate touch start, explicit confirm and same resumed game':'Classic desktop: default candidate one-click start, same resumed game');
    await gmCtx.close(); await guestCtx.close();
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); await new Promise(resolve=>server.httpServer.close(resolve)); }
