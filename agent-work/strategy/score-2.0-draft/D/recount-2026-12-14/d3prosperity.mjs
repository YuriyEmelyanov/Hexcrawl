import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server = await preview({preview:{host:'127.0.0.1', port:0}});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
try{
const loop=createVttLoopbackFixture()
async function open(){
 const c=await browser.newContext({viewport:{width:1363,height:936}})
 await loop.attach(c,{simulateRtc:true})
 const p=await c.newPage();p.setDefaultTimeout(15000)
 await p.goto(server.resolvedUrls.local[0]);await p.locator('.language-toggle').click()
 await p.locator('.controls--transfer > button:not([disabled])').first().waitFor()
 return p
}
const p=await open()
await p.getByLabel('Crows (Cornath)',{exact:true}).check()
const seed=p.getByLabel('Seed мира',{exact:true})
await seed.fill('42');await seed.blur()
await p.locator('polygon.hex.candidate').first().click()
await p.locator('polygon.hex[data-hex-key]:not(.candidate)').first().waitFor()
async function save(){
 const menu=p.locator('details.export-menu')
 if(!await menu.locator('[data-export="map"]').isVisible())await menu.locator('summary').click()
 const [file]=await Promise.all([p.waitForEvent('download'),menu.locator('[data-export="map"]').click()])
 return JSON.parse(await readFile(await file.path()))
}
const one=await save()
assert.equal(one.ui.crowsEnabled,true)
const layer=one.map.crowsSettlements
const home=Object.entries(layer.byPoi).filter(([,v])=>v.home)
const region=one.map.regions[0]
const [id,settlement]=home[0]
assert.equal(settlement.prosperity,0)
await p.locator('polygon.hex[data-hex-key="3,-2"]:not(.candidate)').first().click()
await p.getByRole('button',{name:'Редактировать',exact:true}).click()
const select=p.locator('[data-crows-village] select').first()
const options=await select.locator('option').allTextContents()
assert.deepEqual(options,Array.from({length:21},(_,i)=>String(i-10)))
const results=[]
for(const n of [-10,10]){
 await select.selectOption(String(n))
 const data=await save()
 assert.equal(data.map.crowsSettlements.byPoi[id].prosperity,n)
 const q=await open()
 await q.locator('input[type=file]').first().setInputFiles({name:'Crows.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})
 await q.locator('[data-selected-hex="3,-2"]').waitFor({state:'attached'})
 const line=await q.locator('[data-crows-village]').innerText()
 assert.ok(line.includes('Процветание: '+n),line)
 await q.context().close()
 results.push(n)
}
for(const bad of ['11','-11'])assert.equal(await select.locator('option[value="'+bad+'"]').count(),0)
assert.equal((await save()).map.crowsSettlements.byPoi[id].prosperity,10)
console.log(JSON.stringify({id,initial:0,permitted:options.length,restored:results,outOfRangeUnavailable:true}))
}finally{await browser.close();await server.close()}
