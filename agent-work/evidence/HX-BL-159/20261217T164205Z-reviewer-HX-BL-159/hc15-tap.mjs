import {chromium} from 'playwright'
import {preview} from 'vite'
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs'
const server=await preview({preview:{host:'127.0.0.1',port:0}})
const origin=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true})
const context=await browser.newContext({hasTouch:true,viewport:{width:1363,height:936}})
await createVttLoopbackFixture().attach(context)
const p=await context.newPage()
const D=p.locator('.jr-dialog'),w=p.locator('[data-party-widget]')
const btn=name=>D.getByRole('button',{name,exact:true}).click()
const fill=(n,v)=>D.locator('[name='+n+']').fill(String(v))
p.setDefaultTimeout(10500)
try{
 for(const trip of ['crossing','caravan']){
 await p.setViewportSize({width:1363,height:936})
 await p.goto(origin+'?lang=ru&trip='+trip)
 await w.waitFor()
 await p.locator('[data-vtt-tab="chat"]').click()

 for(const width of [320,375]){
 await p.setViewportSize({width,height:width===320?568:667})
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 const toggle=p.locator('[data-vtt-dice-toggle]')
 const box=await toggle.boundingBox()
 const before=await toggle.getAttribute('aria-expanded')
 const hit=await toggle.evaluate(el=>{const b=el.getBoundingClientRect();return document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.closest('button,summary')?.className})
 await p.touchscreen.tap(box.x+box.width/2,box.y+box.height/2)
 const weather=p.locator('.vtt-weather-control[open]')
 console.log(JSON.stringify({width,trip,hit,before,after:await toggle.getAttribute('aria-expanded'),weather:await weather.count()}))
 if(await weather.count())await weather.locator('summary').click()
 }
 }
}finally{await browser.close();await server.close()}
