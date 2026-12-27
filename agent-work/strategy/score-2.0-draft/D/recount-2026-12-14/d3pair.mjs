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
let d=one
for(let n=0;n<10&&Object.keys(d.map.crowsSettlements.byPoi).length===1;n++){
 await p.locator('polygon.hex.candidate').first().click();await p.waitForTimeout(400);d=await save()
}
const all=d.map.crowsSettlements.byPoi
const first=home[0][0],second=Object.keys(all).find(k=>k!==first)
assert.ok(second)
const select=p.locator('[data-crows-village] select').first()
async function choose(id){
 await p.locator('polygon.hex[data-hex-key="'+id.split(':').at(-1)+'"]:not(.candidate)').first().click()
 await p.getByRole('button',{name:'Редактировать',exact:true}).click()
 await select.waitFor()
}
const done=()=>p.getByRole('button',{name:'Готово',exact:true}).click()
await choose(second);await select.selectOption('-10');await done()
await choose(first);assert.equal(await select.inputValue(),'0');await select.selectOption('10');await done()
await choose(second);assert.equal(await select.inputValue(),'-10')
assert.equal(await select.locator('option[value="11"]').count(),0)
await select.selectOption('11',{timeout:500}).then(()=>assert.fail(),e=>assert.equal(e.name,'TimeoutError'))
await done();const file=await save()
await p.reload();await p.locator('.language-toggle').click()
await p.locator('input[type=file]').first().setInputFiles({name:'world.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))})
await p.locator('[data-crows-village]').waitFor()
const final=(await save()).map.crowsSettlements.byPoi
assert.equal(final[first].prosperity,10);assert.equal(final[second].prosperity,-10)
console.log(JSON.stringify({first,second,invalid11Rejected:true,restored:[10,-10]}))
}finally{await browser.close();await server.close()}
