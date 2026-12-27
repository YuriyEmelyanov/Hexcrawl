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
 await p.goto(origin+'?lang=ru&trip=crossing')
 const val=async txt=>w.filter({hasText:txt}).waitFor()
 await val('Ива');console.log('started',await w.innerText());
 await val('Замедлены');await val('2 гекса/день')
 if((await w.innerText()).includes('База'))throw Error('Unexplained speed in widget')
 for(const [width,height] of [[320,568],[480,320],[568,320],[599,320],[640,320],[780,431],[844,390],[375,667],[390,844],[1363,936]]){
  await p.setViewportSize({width,height})
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  const bounds=await w.boundingBox()
  const date=await p.locator('.vtt-map-widgets .vtt-calendar-widget').first().boundingBox()

  const hits=await p.evaluate(()=>Array.from(document.querySelectorAll('.vtt-panel-header button,.vtt-map-widgets :is(.jr-widget,.vtt-weather-widget,.vtt-calendar-widget)')).filter(el=>{const b=el.getBoundingClientRect();return b.width&&!el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}).map(el=>el.getAttribute('aria-label')||el.className))
  console.log(JSON.stringify({width,height,bounds,hits}))
  await p.screenshot({path:'../party-'+width+'.jpg'})
 }
}finally{await browser.close();await server.close()}
