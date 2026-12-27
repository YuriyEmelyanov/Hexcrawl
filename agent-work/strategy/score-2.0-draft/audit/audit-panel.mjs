import {chromium} from 'playwright'
import {preview} from 'vite'
import {readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH})
const fixture=JSON.parse(await readFile('test/fixtures/classic-six-regions-seed42.json'))
fixture.ui.selectedHex={q:0,r:1}
const audit={}
try{
 for (const [label,dist] of [['before',process.argv[2]],['after','dist']]){
 const s=await preview({build:{outDir:resolve(dist)},preview:{host:'127.0.0.1',port:0}})
 try{
 for (const lang of ['en','ru']){
 const p=await browser.newPage({viewport:{width:1363,height:936}})
 p.setDefaultTimeout(12000)
 await p.goto(s.resolvedUrls.local[0])
 await p.locator('.controls--transfer > button:not([disabled])').first().waitFor()
 if(lang==='ru')await p.locator('.language-toggle').click()
 await p.locator('input[type=file]').first().setInputFiles({name:'map.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))})
 await p.locator('[data-selected-hex="0,1"]').waitFor({state:'attached'})
 const pause=()=>p.waitForTimeout(600)
 const box=async()=>{await pause();const b=await p.locator('.side-panel').first().boundingBox();return b?[Math.round(b.x),Math.round(b.width)]:null}
 const start=await box()
 const b=await p.locator('.side-panel-toggle').first().boundingBox(),y=b.y+b.height/2
 await p.mouse.move(b.x+b.width/2,y);await p.mouse.down();await p.mouse.move(1363*.64,y,{steps:10});await p.mouse.up()
 const end=await box()
 await p.reload();await p.locator('.side-panel-toggle').first().waitFor()
 audit[label+'-'+lang]={start,end,reopened:await box()}
 await p.close()
 }
 }finally{await s.close()}
 }
 console.log(JSON.stringify(audit,null,2))
}finally{await browser.close()}
