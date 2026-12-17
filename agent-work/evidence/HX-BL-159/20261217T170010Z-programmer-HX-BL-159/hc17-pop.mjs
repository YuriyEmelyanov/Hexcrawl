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

 const dice=p.locator('[data-vtt-dice-toggle]')
 for(const [width,height] of [[320,568],[568,320],[375,667],[390,844]]){
 await p.setViewportSize({width,height})
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 for(const [trigger,panel] of [[p.getByRole('button',{name:/^(Дата|Date):/}),'.vtt-calendar-editor'],[p.locator('.vtt-weather-control summary'),'.vtt-widget-popover']]){
 await trigger.tap()
 const pop=p.locator(panel).first()
 await pop.waitFor()
 console.log(trip,width,panel,JSON.stringify(await pop.boundingBox()),await pop.evaluate(el=>[...el.querySelectorAll('button,input,select')].filter(e=>{let b=e.getBoundingClientRect();return b.width&&!e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}).length))
 await p.screenshot({path:'../hc17-pop-'+trip+width+panel+'.jpg'})
 await trigger.tap()
 }
 }
 }
}finally{await browser.close();await server.close()}
