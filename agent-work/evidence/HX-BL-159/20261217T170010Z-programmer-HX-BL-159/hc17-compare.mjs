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
 for(const lang of ['ru','en']){
 await p.setViewportSize({width:1363,height:936})
 await p.goto(origin+'?lang='+lang+'&trip=crossing')
 await w.waitFor()
 await p.locator('[data-vtt-tab="chat"]').click()
 for(const [width,height] of [[1363,936],[936,1363],[768,1024],[1024,768],[390,844],[844,390],[320,640],[320,568]]){
 await p.setViewportSize({width,height})
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 const result=await p.evaluate(()=>{
 const els=[...document.querySelectorAll('.vtt-panel-header button,.vtt-map-widgets :is(.jr-widget,.vtt-calendar-widget,.vtt-weather-widget)')]
 const blocked=[]
 for(const el of els){
 const b=el.getBoundingClientRect()
 if(!b.width)continue
 for(const y of [.1,.5,.9]){
 const target=document.elementFromPoint(b.x+b.width/2,b.y+y*b.height)
 if(!el.contains(target))blocked.push([el.getAttribute('aria-label')||el.className,y,target?.className])
 }}
 const m=document.querySelector('.map-viewport').getBoundingClientRect()
 return {language:document.documentElement.lang,map:[m.width,m.height],blocked,overflow:document.documentElement.scrollWidth-window.innerWidth}
 })
 console.log(JSON.stringify({width,height,...result}))
 await p.screenshot({path:'../hc17-'+process.argv[2]+'-'+lang+width+'.jpg'})
 }
 }
}finally{await browser.close();await server.close()}
