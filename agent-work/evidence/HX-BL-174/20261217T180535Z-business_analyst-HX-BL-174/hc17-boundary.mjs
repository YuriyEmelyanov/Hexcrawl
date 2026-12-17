import {chromium} from 'playwright'
import {preview} from 'vite'
import fs from 'node:fs'
import {TraceMap,originalPositionFor} from '@jridgewell/trace-mapping'
const file=process.argv[2]||'full.json'
const server=await preview({preview:{host:'127.0.0.1',port:0}})
const b=await chromium.launch({executablePath:'/tmp/chromium',headless:true})
const p=await b.newPage({viewport:{width:1363,height:936}})
const c=await b.newBrowserCDPSession(),d=await p.context().newCDPSession(p)
try{
 await p.goto(server.resolvedUrls.local[0]+'?lang=ru')
 await p.locator('.controls--transfer > button:enabled').waitFor()
 await d.send('Debugger.enable')
 const bp=await d.send('Debugger.setBreakpointByUrl',{urlRegex:'editor-BNAGJIaF.js$',lineNumber:34,columnNumber:144879,condition:'(window.hxSeen=1+(window.hxSeen||0),window.hxSeen<=3&&console.log("CHECK",window.hxSeen,e.length,t.length),false)'})
 console.log(file,JSON.parse(fs.readFileSync(file)).map.candidateHexes.length,bp.locations)
 p.on('console',m=>{if(m.text().startsWith('CHECK'))console.log(m.text())})
 await p.locator('input[type=file]').first().setInputFiles(file)
 await new Promise(r=>setTimeout(r,4500))
}finally{await b.close();await server.close()}
