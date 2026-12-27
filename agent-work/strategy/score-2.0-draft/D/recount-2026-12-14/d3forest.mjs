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
async function save(){
 const menu=p.locator('details.export-menu')
 if(!await menu.locator('[data-export="map"]').isVisible())await menu.locator('summary').click()
 const [file]=await Promise.all([p.waitForEvent('download'),menu.locator('[data-export="map"]').click()])
 return JSON.parse(await readFile(await file.path()))
}
const {regionFixture}=await import('../helpers/region-fixture.mjs')
const {createGenerationState}=await import('../../src/worldRandom.ts')
const {newKnaveLayer}=await import('../../src/knaveClassic.ts')
const data=regionFixture();data.version=10;data.generation=createGenerationState(42);data.map.seas=[];data.map.nextSeaId=1;data.map.editorNames={};data.map.knave=newKnaveLayer()
data.map.regions[0].pointOfInterestKinds['2,0']='ruins'
data.map.biomeOverrideByHexKey['2,0']='lowland_jungle'
const load=async d=>{await p.locator('input[type=file]').first().setInputFiles({name:'knave.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(d))});await p.locator('[data-knave-panel]').waitFor();await p.waitForTimeout(500)}
await load(data)
async function change(v){
 await p.getByRole('button',{name:'Редактировать',exact:true}).click()
 await p.getByRole('combobox',{name:'Проходимость',exact:true}).selectOption(v)
 await p.getByRole('button',{name:'Готово',exact:true}).click()
}
async function check(expected){
 const d=await save()
 assert.equal(d.map.regions[0].pointOfInterestKinds['2,0'],'ruins')
 assert.equal(d.map.biomeOverrideByHexKey['2,0'],'lowland_jungle')
 assert.equal(d.map.knave.difficultyByHex['2,0']==='difficult',expected)
 return d
}
await check(false);await change('difficult');const d=await check(true)
await p.reload();await p.locator('.language-toggle').click();await load(d);await check(true)
await change('normal');await check(false)
await p.getByRole('button',{name:'Отменить',exact:true}).click();await check(true)
console.log(JSON.stringify({id:'KNAVE2-006-L1',terrain:'lowland_jungle',poi:'ruins',saved:true,reopened:true,cleared:true,undo:true}))
}finally{await browser.close();await server.close()}
