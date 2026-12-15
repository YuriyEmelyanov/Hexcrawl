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
const range={}
await p.locator('polygon.hex.candidate').first().click()
await p.waitForFunction(()=>document.querySelectorAll('polygon.hex[data-hex-key]:not(.candidate)').length>0)
const two=await save()
const later=Object.entries(two.map.crowsSettlements.byPoi).filter(([,v])=>v.home)
const q=await open()
for(const v of Object.values(layer.byPoi))v.buildings=v.buildings.filter(b=>b.type!=="beacon")
assert.deepEqual(layer.standaloneByPoi["poi:1:4,-2"],{type:"beacon",level:1})
await q.locator('input[type=file]').first().setInputFiles({name:'PT3.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(one))})
await q.locator('[data-selected-hex="3,-2"]').waitFor({state:'attached'})
for(const k of ["4,-2","3,-2","2,-2"]){
 await q.locator("polygon.hex[data-hex-key=\""+k+"\"]:not(.candidate)").first().click()
 await q.locator("[data-selected-hex=\""+k+"\"]").waitFor({state:"attached"})
 range[k]=await q.locator("[data-crows-miasma]").first().getAttribute("data-crows-miasma")
}
await q.getByRole('button',{name:/^(Гекскроул|Hexcrawl)$/}).click()
await chooseVttStart(q)
await q.locator('[data-vtt-tab=settings]').click()
const invite=await q.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href')
const g=await open()
await g.goto(invite)
await g.locator('[data-vtt-tab=characters]').click()
await g.locator("#create-assigned-hero").waitFor()
const options=await g.locator("button:visible").allInnerTexts()
await g.locator('#create-assigned-hero').click()
await g.locator('#assigned-hero-name').waitFor()
const hero=()=>g.locator('#assigned-hero-form').innerText()
const fields=await g.locator('#assigned-hero-form input,#assigned-hero-form textarea').evaluateAll(es=>es.map(e=>e.id))
console.log(JSON.stringify({version:browser.version(),grid:one.map.physicalGrid.viewStep,crows:one.ui.crowsEnabled,center:region.centerHex,kind:region.centralPoiKind,home,regions:two.map.regions.length,later,standalone:layer.standaloneByPoi,range,options,fields,form:await hero()},null,2))
}finally{await browser.close();await server.close()}
