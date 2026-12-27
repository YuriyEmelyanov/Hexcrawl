import {chromium} from 'playwright'
import {preview} from 'vite'
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs'
const server=await preview({preview:{host:'127.0.0.1',port:0}})
const origin=server.resolvedUrls.local[0]
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true})
const context=await browser.newContext({viewport:{width:1363,height:936}})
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
 await p.locator('[data-vtt-dice-toggle]').click()
 for(const [width,height] of [[320,568],[375,667],[390,844],[480,320],[568,320],[599,320],[640,320],[679,320],[680,320],[780,431],[844,390],[900,390]]){
 await p.setViewportSize({width,height})
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 const result=await p.evaluate(()=>{
 const targets=[...document.querySelectorAll('.vtt-panel-header button,.vtt-map-widgets :is(.jr-widget,.vtt-calendar-widget,.vtt-weather-widget),[data-vtt-dice-host] [data-die]')]
 const hits=[]
 for(const el of targets){
 const b=el.getBoundingClientRect()
 if(!b.width)continue
 for(const y of [.15,.5,.85]){
 const other=document.elementFromPoint(b.x+b.width/2,b.y+y*b.height)
 if(!el.contains(other))hits.push([el.getAttribute('aria-label')||el.className,y,other?.closest('button,summary')?.className])
 }}
 return {hits,overflow:document.documentElement.scrollWidth-window.innerWidth}
 })
 console.log(JSON.stringify({trip,width,height,...result}))
 if(result.hits.length||width===320||width===680)await p.screenshot({path:'../hc17-stress-'+trip+width+'.jpg'})
 }
 }
}finally{await browser.close();await server.close()}
