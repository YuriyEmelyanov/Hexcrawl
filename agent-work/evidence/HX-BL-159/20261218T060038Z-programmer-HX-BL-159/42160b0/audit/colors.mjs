import {chromium} from 'playwright'
import {preview} from 'vite'
import {createVttLoopbackFixture} from '../app/test/browser/vtt-loopback-fixture.mjs'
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
 await p.goto(origin+'?lang='+lang+'&trip=crossing')
 await w.click();await D.locator('[data-members]').click()
 await D.locator('.jr-group .jr-token button:enabled').first().click()
 await p.setViewportSize({width:320,height:640})
 await D.locator('.jr-palette summary').tap()
 const choices=D.locator('.jr-color')
 const names=await choices.evaluateAll(nodes=>nodes.map(n=>n.ariaLabel))
 console.log(lang,names)
 if(new Set(names).size!==8||names.some(n=>!n||n.startsWith('#')))throw Error('labels')
 const unselected=D.locator('.jr-color[aria-pressed=false]').first()
 const name=await unselected.getAttribute('aria-label')
 await unselected.tap()
 const chosen=D.locator('.jr-color[aria-pressed=true]')
 await D.getByRole('button',{name,pressed:true}).waitFor()
 if(await chosen.count()!==1)throw Error('state')
 console.log('selected',name,await chosen.evaluate(n=>getComputedStyle(n).boxShadow))
 await p.screenshot({path:'../qa/final/colors-'+lang+'.jpg',quality:85})
 await p.setViewportSize({width:1363,height:936})
}
}finally{await browser.close();await server.close()}
