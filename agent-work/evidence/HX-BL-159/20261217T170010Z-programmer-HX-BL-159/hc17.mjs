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
 for(const [width,height] of [[1363,936],[320,568],[568,320],[375,667],[390,844]]){
 await p.setViewportSize({width,height})
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 const shot=async n=>p.screenshot({path:'../hc17-'+process.argv[2]+'-'+trip+width+n+'.jpg'})
 await shot('chat')
 const tap=async l=>{const b=await l.boundingBox();await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2)}
 await tap(dice)
 const opened=await dice.getAttribute('aria-expanded')
 await shot('dice')
 console.log(trip,width,'dice',opened)
 if(opened==='false'){await p.keyboard.press('Escape');if(await p.locator('.vtt-weather-control[open]').count())await p.locator('.vtt-weather-control summary').click();continue}
 await dice.press('Escape')
 await p.locator('[data-vtt-tab="characters"]').press('Enter')
 console.log('selected',await p.locator('[data-vtt-tab][aria-selected=true]').getAttribute('data-vtt-tab'))
 await p.locator('[data-vtt-tab="chat"]').press('Enter')
 }
 }
}finally{await browser.close();await server.close()}
