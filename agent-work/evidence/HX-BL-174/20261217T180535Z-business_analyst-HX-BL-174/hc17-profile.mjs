import {chromium} from 'playwright'
import {preview} from 'vite'
import fs from 'node:fs'
import {TraceMap,originalPositionFor} from '@jridgewell/trace-mapping'
const file=process.argv[2]||'full.json'
const server=await preview({preview:{host:'127.0.0.1',port:0}})
const b=await chromium.launch({executablePath:'/tmp/chromium',headless:true})
const p=await b.newPage({viewport:{width:1363,height:936}})
const c=await b.newBrowserCDPSession(),d=await p.context().newCDPSession(p)
const data=[]
try{
 p.on('crash',()=>console.log('crash'))
 await p.goto(server.resolvedUrls.local[0]+'?lang=ru')
 await p.locator('.controls--transfer > button:enabled').waitFor()
 await d.send('Debugger.enable')
 const bp=await d.send('Debugger.setBreakpointByUrl',{urlRegex:'editor-BNAGJIaF.js$',lineNumber:36,columnNumber:55697,condition:'(performance.mark("HXqueued"),requestAnimationFrame(()=>requestAnimationFrame(()=>performance.mark("HXframe"))),false)'})
 console.log(file,bp.locations)
 if(!bp.locations.length)throw Error('missing code')
 c.on('Tracing.dataCollected',e=>data.push(...e.value))
 await c.send('Tracing.start',{categories:'devtools.timeline,blink.user_timing,disabled-by-default-v8.cpu_profiler,disabled-by-default-devtools.timeline',transferMode:'ReportEvents'})
 const done=new Promise(resolve=>c.once('Tracing.tracingComplete',resolve))
 await p.locator('input[type=file]').first().setInputFiles(file)
 await new Promise(r=>setTimeout(r,12000))
 await c.send('Tracing.end')
 await done
 fs.writeFileSync(file+'.trace',JSON.stringify(data))
 console.log('events',data.length)
}finally{await b.close();await server.close()}
